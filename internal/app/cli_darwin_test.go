//go:build darwin && !mas

package app

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"

	"ssh-connect/internal/ipc"
	"ssh-connect/internal/service"
)

func TestCLIResolve(t *testing.T) {
	hosts := []service.Host{
		{ID: "h1", Name: "Production", Alias: "db", HostName: "localhost", User: "root", DirectoryID: "d", Remark: "primary", IdentityFile: "/private/key"},
		{ID: "h2", Name: "Production", Alias: "other", HostName: "localhost", PasswordAuth: true},
	}
	dirs := []service.Directory{{ID: "d", ParentID: "p", Name: "child"}, {ID: "p", Name: "parent"}}
	for _, term := range []string{"DB", "prim", "Root", "ent/ch", "h1"} {
		out := matchCLIHosts(hosts, dirs, ipc.Request{Search: term})
		if len(out.Hosts) != 1 || out.Hosts[0].IdentityName != "" {
			t.Fatal(term, out)
		}
	}
	for _, term := range []string{"Production", "localhost"} {
		if got := matchCLIHosts(hosts, dirs, ipc.Request{Target: term}); got.Error != "HOST_AMBIGUOUS" || len(got.Hosts) != 2 {
			t.Fatal(got)
		}
	}
	for _, term := range []string{"Prod", "primary", "parent/child"} {
		if got := matchCLIHosts(hosts, dirs, ipc.Request{Target: term}); got.Error != "HOST_NOT_FOUND" {
			t.Fatal(got)
		}
	}
	if got := matchCLIHosts(hosts, dirs, ipc.Request{ID: true, Target: "h1"}); len(got.Hosts) != 1 || got.Hosts[0].IdentityName != "key" || got.Hosts[0].Group != "parent/child" {
		t.Fatal(got)
	}
	if got := matchCLIHosts(hosts, dirs, ipc.Request{ID: true, Target: "db"}); got.Error != "HOST_NOT_FOUND" {
		t.Fatal(got)
	}
}

func TestCLILifecycle(t *testing.T) {
	d, err := os.MkdirTemp("/tmp", "cli-app-")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(d)
	a := &App{ctx: context.Background(), svc: service.NewAppService(service.AppServiceOptions{LocalVaultPath: filepath.Join(d, "absent")})}
	if err = a.startCLI(d); err != nil || a.cli.server != nil {
		t.Fatal(err)
	}
	defer a.stopCLI()
	if err = a.setCLI(true); err != nil {
		t.Fatal(err)
	}
	if info, err := os.Stat(a.cli.socket()); err != nil || info.Mode().Perm() != 0600 {
		t.Fatal(info, err)
	}
	a.stopCLI()
	if err = a.startCLI(d); err != nil || a.cli.server == nil {
		t.Fatal(err)
	}
	for _, action := range []string{"lock", "disable"} {
		_, secret, err := ed25519.GenerateKey(rand.Reader)
		if err != nil {
			t.Fatal(err)
		}
		signer, err := ssh.NewSignerFromKey(secret)
		if err != nil {
			t.Fatal(err)
		}
		path, err := serveLeaseSigner(a.cli.leaseRoot, signer)
		if err != nil {
			t.Fatal(err)
		}
		conn, err := net.Dial("unix", path)
		if err != nil {
			t.Fatal(err)
		}
		sshAgent := agent.NewClient(conn)
		if _, err = sshAgent.Sign(signer.PublicKey(), []byte("test")); err != nil {
			t.Fatal(err)
		}
		if action == "lock" {
			a.cliCall(a.ctx, "/v1/vault/lock", ipc.Request{})
		} else if err = a.setCLI(false); err != nil {
			t.Fatal(err)
		}
		deadline := time.Now().Add(time.Second)
		for time.Now().Before(deadline) {
			if _, err = os.Stat(path); os.IsNotExist(err) {
				break
			}
			time.Sleep(time.Millisecond)
		}
		conn.SetDeadline(deadline)
		if _, err = sshAgent.Sign(signer.PublicKey(), []byte("test")); err == nil {
			t.Fatal("signer survived", action)
		}
		conn.Close()
	}
	if _, err = os.Stat(a.cli.socket()); !os.IsNotExist(err) {
		t.Fatal(err)
	}
}
