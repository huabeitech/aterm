//go:build darwin && !mas

package app

import (
	"context"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"golang.org/x/sys/unix"

	"ssh-connect/internal/desktop/keys"
	"ssh-connect/internal/desktop/product"
	"ssh-connect/internal/fsutil"
	"ssh-connect/internal/ipc"
	"ssh-connect/internal/service"
)

type cliState struct {
	mu        sync.RWMutex
	dir       string
	server    *http.Server
	leaseRoot context.Context
	revoke    context.CancelFunc
}

func (s *cliState) socket() string { return filepath.Join(s.dir, "cli.sock") }

func (s *cliState) config() string { return filepath.Join(s.dir, "cli.json") }

func (a *App) startCLI(dir string) error {
	s := &a.cli
	s.dir = dir
	data, err := os.ReadFile(s.config())
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	var cfg ipc.Config
	if err = json.Unmarshal(data, &cfg); err != nil {
		return err
	}
	if cfg.Enabled {
		if !a.svc.VaultUnlocked() {
			a.svc.TryAutoUnlockSecureData(a.ctx)
		}
		return a.listenCLI()
	}
	return nil
}

func (a *App) stopCLI() {
	s := &a.cli
	s.mu.Lock()
	defer s.mu.Unlock()
	s.stop()
}

func (s *cliState) stop() {
	if s.server != nil {
		s.revoke()
		s.server.Close()
		s.server = nil
	}
}

func (a *App) setCLI(enabled bool) error {
	s := &a.cli
	if enabled == (s.server != nil) {
		return nil
	}
	if enabled {
		if err := a.listenCLI(); err != nil {
			return err
		}
	}
	data, _ := json.Marshal(ipc.Config{Enabled: enabled})
	if err := fsutil.AtomicWriteFile(s.config(), data, 0600); err != nil {
		if enabled {
			s.stop()
		}
		return err
	}
	if !enabled {
		s.stop()
	}
	return nil
}

func (a *App) listenCLI() error {
	s := &a.cli
	// The desktop profile lock is held until shutdown.
	path := s.socket()
	if info, err := os.Lstat(path); err == nil {
		if info.Mode()&os.ModeSocket == 0 {
			return errors.New("invalid CLI socket path")
		}
		conn, err := net.DialTimeout("unix", path, time.Second)
		if err == nil {
			conn.Close()
			return errors.New("CLI socket already active")
		}
		if err = os.Remove(path); err != nil {
			return err
		}
	}
	l, err := net.ListenUnix("unix", &net.UnixAddr{Name: path, Net: "unix"})
	if err != nil {
		return err
	}
	if err = os.Chmod(path, 0600); err != nil {
		l.Close()
		return err
	}
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 10 * time.Second, Handler: http.HandlerFunc(a.cliHTTP), ConnState: func(c net.Conn, state http.ConnState) {
		if state != http.StateNew {
			return
		}
		raw, err := c.(*net.UnixConn).SyscallConn()
		ok := false
		if err == nil {
			_ = raw.Control(func(fd uintptr) {
				cred, e := unix.GetsockoptXucred(int(fd), unix.SOL_LOCAL, unix.LOCAL_PEERCRED)
				ok = e == nil && cred.Uid == uint32(os.Getuid())
			})
		}
		if !ok {
			c.Close()
		}
	}}
	s.leaseRoot, s.revoke = context.WithCancel(context.Background())
	s.server = server
	go server.Serve(l)
	return nil
}

func cliDirectoryPaths(directories []service.Directory) map[string]string {
	byID := make(map[string]service.Directory, len(directories))
	for _, directory := range directories {
		byID[directory.ID] = directory
	}
	paths := make(map[string]string, len(byID))
	for start := range byID {
		id := start
		var parts []string
		for id != "" {
			directory, ok := byID[id]
			if !ok {
				break
			}
			if len(parts) >= len(byID) {
				break
			}
			parts = append(parts, directory.Name)
			id = directory.ParentID
		}
		slices.Reverse(parts)
		paths[start] = strings.Join(parts, "/")
	}
	return paths
}

func (a *App) cliHTTP(w http.ResponseWriter, r *http.Request) {
	var in ipc.Request
	if r.Method != "POST" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 65536)).Decode(&in) != nil {
		w.WriteHeader(400)
		return
	}
	out := a.cliCall(r.Context(), r.URL.Path, in)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(out)
}

func (a *App) cliCall(ctx context.Context, path string, in ipc.Request) ipc.Result {
	s := &a.cli
	// Exclude lock/unlock and shutdown from preparations. No terminal input while holding a lock.
	if path == "/v1/vault/lock" || path == "/v1/vault/unlock" {
		s.mu.Lock()
		defer s.mu.Unlock()
	} else {
		s.mu.RLock()
		defer s.mu.RUnlock()
	}
	if s.server == nil {
		return ipc.Result{Error: "CLI_DISABLED"}
	}
	switch path {
	case "/v1/status":
		return ipc.Result{Version: product.Info().Version, Unlocked: a.svc.VaultUnlocked()}
	case "/v1/vault/lock":
		s.revoke()
		s.leaseRoot, s.revoke = context.WithCancel(context.Background())
		a.svc.LockSecureData()
		a.emitEvent("vault:changed", false)
		return ipc.Result{}
	case "/v1/vault/unlock":
		if !a.svc.VaultUnlocked() {
			if err := a.svc.UnlockLocalSession(ctx, in.Password); err != nil {
				return ipc.Result{Error: "VAULT_UNLOCK_FAILED"}
			}
			a.emitEvent("vault:changed", true)
		}
		return ipc.Result{Unlocked: true}
	case "/v1/hosts", "/v1/ssh/prepare":
	default:
		return ipc.Result{Error: "INVALID_ARGUMENT"}
	}
	if path == "/v1/ssh/prepare" && in.Target == "" {
		return ipc.Result{Error: "HOST_NOT_FOUND"}
	}
	hosts, err := a.svc.ListHosts(ctx)
	if err != nil {
		return ipc.Result{Error: "LIBRARY_UNAVAILABLE"}
	}
	dirs, err := a.svc.ListDirectories(ctx)
	if err != nil {
		return ipc.Result{Error: "LIBRARY_UNAVAILABLE"}
	}
	out := matchCLIHosts(hosts, dirs, in)
	if out.Error != "" || in.Target == "" {
		return out
	}
	h := &out.Hosts[0]
	if path == "/v1/hosts" {
		if strings.HasPrefix(h.IdentityName, keys.Prefix) {
			name := a.desktopKeys.IdentityName(h.IdentityName)
			if name == h.IdentityName {
				name = ""
			}
			h.IdentityName = name
		}
		return out
	}
	route, err := a.svc.PrepareSSHRoute(ctx, h.ID)
	if err != nil {
		return ipc.Result{Error: "SSH_FAILED"}
	}
	managed := route.RequiresVault()
	if managed && !a.svc.VaultUnlocked() {
		return ipc.Result{Error: "VAULT_LOCKED"}
	}
	lease, revoke := context.WithCancel(s.leaseRoot)
	out = ipc.Result{}
	err = a.sshCommand(ctx, lease, route, in, &out)
	if err != nil || !managed || ctx.Err() != nil {
		revoke()
	} else {
		// OpenSSH connects after this request returns. Locking or disabling
		// the CLI cancels the parent and stops the expiry timer early.
		expiry := time.AfterFunc(2*time.Minute, revoke)
		context.AfterFunc(lease, func() { expiry.Stop() })
	}
	if err != nil {
		out.Error = "SSH_FAILED"
		if errors.Is(err, errPassphraseRequired) {
			out.Error = "PASSPHRASE_REQUIRED"
		} else if errors.Is(err, errPasswordRequired) {
			out.Error = "PASSWORD_REQUIRED"
		}
	}
	return out
}

func matchCLIHosts(hosts []service.Host, dirs []service.Directory, in ipc.Request) ipc.Result {
	var out ipc.Result
	groupFor := cliDirectoryPaths(dirs)
	names := map[string]string{}
	for _, h := range hosts {
		names[h.ID] = h.DisplayName()
	}
	for _, h := range hosts {
		if in.Target != "" && h.ID != in.Target && (in.ID || (h.Name != in.Target && h.Alias != in.Target && h.HostName != in.Target)) {
			continue
		}
		group := groupFor[h.DirectoryID]
		if in.Group != "" && !strings.EqualFold(group, in.Group) {
			continue
		}
		if in.Search != "" && !strings.Contains(strings.ToLower(strings.Join([]string{h.Name, h.Alias, h.HostName, h.User, h.Remark, group}, "\n")), strings.ToLower(in.Search)) && h.ID != in.Search {
			continue
		}
		item := ipc.Host{ID: h.ID, Name: h.DisplayName(), Alias: h.Alias, Address: h.HostName, Port: sshPort(h.Port), User: h.User, Group: group, Remark: h.Remark, AuthType: "key", JumpHost: names[h.JumpHostID]}
		if item.JumpHost == "" {
			item.JumpHost = h.ProxyJump
		}
		if h.PasswordAuth {
			item.AuthType = "password"
		} else if in.Target != "" && h.IdentityFile != "" {
			item.IdentityName = h.IdentityFile
			if !strings.HasPrefix(h.IdentityFile, keys.Prefix) {
				item.IdentityName = filepath.Base(h.IdentityFile)
			}
		}
		out.Hosts = append(out.Hosts, item)
	}
	if in.Target != "" {
		if len(out.Hosts) == 0 {
			out.Error = "HOST_NOT_FOUND"
		}
		if len(out.Hosts) > 1 {
			for i := range out.Hosts {
				out.Hosts[i].IdentityName = ""
			}
			out.Error = "HOST_AMBIGUOUS"
		}
	}
	return out
}
