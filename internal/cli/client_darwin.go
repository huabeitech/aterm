//go:build darwin && !mas

package cli

/*
#include <libproc.h>
*/
import "C"

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/sys/unix"

	"ssh-connect/internal/desktop/product"
	"ssh-connect/internal/ipc"
)

// Authenticate the connected peer before sending credentials, even on reconnect.
func verifyPeer(c *net.UnixConn, executable string) bool {
	raw, err := c.SyscallConn()
	if err != nil {
		return false
	}
	var ok bool
	err = raw.Control(func(fd uintptr) {
		cred, e := unix.GetsockoptXucred(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERCRED)
		if e != nil || cred.Uid != uint32(os.Getuid()) {
			return
		}
		pid, e := unix.GetsockoptInt(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERPID)
		if e != nil {
			return
		}
		var path [C.PROC_PIDPATHINFO_MAXSIZE]C.char
		if C.proc_pidpath(C.int(pid), unsafe.Pointer(&path[0]), C.uint(len(path))) <= 0 {
			return
		}
		actual, e := os.Stat(C.GoString(&path[0]))
		if e != nil {
			return
		}
		expected, e := os.Stat(executable)
		ok = e == nil && os.SameFile(actual, expected)
	})
	return err == nil && ok
}

type client struct{ http *http.Client }

func connect() (*client, string) {
	dir := strings.TrimSpace(os.Getenv("ATERM_DATA_DIR"))
	if dir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return nil, "APP_UNAVAILABLE"
		}
		dir = filepath.Join(home, "Library", "Application Support", product.Info().Name+profileSuffix)
	}
	if !filepath.IsAbs(dir) {
		return nil, "INVALID_ARGUMENT"
	}
	var cfg ipc.Config
	data, err := os.ReadFile(filepath.Join(dir, "cli.json"))
	if os.IsNotExist(err) {
		return nil, "CLI_DISABLED"
	}
	if err != nil || json.Unmarshal(data, &cfg) != nil {
		return nil, "APP_UNAVAILABLE"
	}
	if !cfg.Enabled {
		return nil, "CLI_DISABLED"
	}
	exe, err := os.Executable()
	if err != nil {
		return nil, "APP_UNAVAILABLE"
	}
	exe, err = filepath.EvalSymlinks(exe)
	if err != nil {
		return nil, "APP_UNAVAILABLE"
	}
	contents := filepath.Dir(filepath.Dir(exe))
	appExe := filepath.Join(contents, "MacOS", product.Info().Name)
	if _, err = os.Stat(appExe); err != nil {
		return nil, "APP_UNAVAILABLE"
	}
	socket := filepath.Join(dir, "cli.sock")
	if code := ensureRunning(dir, socket, filepath.Dir(contents)); code != "" {
		return nil, code
	}
	tr := &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
		conn, err := (&net.Dialer{}).DialContext(ctx, "unix", socket)
		if err != nil {
			return nil, err
		}
		if !verifyPeer(conn.(*net.UnixConn), appExe) {
			conn.Close()
			return nil, errors.New("APP_UNAVAILABLE")
		}
		return conn, nil
	}}
	return &client{&http.Client{Transport: tr, Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, ""
}

func ensureRunning(dir, socket, bundle string) string {
	ready := func() bool {
		c, err := net.DialTimeout("unix", socket, 200*time.Millisecond)
		if err != nil {
			return false
		}
		c.Close()
		return true
	}
	if ready() {
		return ""
	}
	f, err := os.OpenFile(filepath.Join(dir, "cli-launch.lock"), os.O_CREATE|os.O_RDWR|unix.O_NOFOLLOW, 0600)
	if err != nil {
		return "APP_UNAVAILABLE"
	}
	defer f.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	for {
		err = unix.Flock(int(f.Fd()), unix.LOCK_EX|unix.LOCK_NB)
		if err == nil {
			break
		}
		if !errors.Is(err, unix.EWOULDBLOCK) {
			return "APP_UNAVAILABLE"
		}
		if ctx.Err() != nil {
			return "APP_START_TIMEOUT"
		}
		time.Sleep(100 * time.Millisecond)
	}
	if ready() {
		return ""
	}
	args := []string{"-g", "-j", "-a", bundle, "--args", "--background"}
	if os.Getenv("ATERM_DATA_DIR") != "" {
		args = append(args, dir)
	}
	if exec.CommandContext(ctx, "/usr/bin/open", args...).Run() != nil {
		return "APP_UNAVAILABLE"
	}
	for ctx.Err() == nil {
		if ready() {
			return ""
		}
		time.Sleep(100 * time.Millisecond)
	}
	return "APP_START_TIMEOUT"
}

func (c *client) call(path string, in ipc.Request) ipc.Result {
	data, err := json.Marshal(in)
	if err != nil {
		return ipc.Result{Error: "INVALID_ARGUMENT"}
	}
	res, err := c.http.Post("http://localhost/v1/"+path, "application/json", bytes.NewReader(data))
	if err != nil {
		return ipc.Result{Error: "APP_UNAVAILABLE"}
	}
	defer res.Body.Close()
	var out ipc.Result
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 16<<20)).Decode(&out) != nil {
		return ipc.Result{Error: "APP_UNAVAILABLE"}
	}
	return out
}
