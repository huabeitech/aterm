//go:build darwin && !mas

package cli

import (
	"net"
	"os"
	"slices"
	"testing"
	"time"

	"ssh-connect/frontend/src/shared/i18n"
)

func TestParseCLI(t *testing.T) {
	for _, argv := range [][]string{
		{"hosts", "--search", "test", "--group", "prod", "--json"},
		{"hosts", "show", "--id", "id"},
		{"ssh", "test", "--non-interactive"},
		{"exec", "--id", "id", "--", "echo", "--help"},
		{"lock"}, {"unlock"}, {"status", "--json"}, {"--version"}, {"-h"},
	} {
		var c command
		if !c.parse(argv) {
			t.Fatal(argv)
		}
		if c.name == "exec" && (!c.in.ID || c.in.Target != "id" || !slices.Equal(c.remote, []string{"echo", "--help"})) {
			t.Fatal(c)
		}
	}
	for _, argv := range [][]string{
		{"hosts", "show"}, {"ssh", "a", "b"}, {"exec", "a"}, {"exec", "a", "--"}, {"exec", "a", "--id", "b", "--", "pwd"},
		{"ssh", "--search", "a"}, {"ssh", "a", "--", "-v"}, {"exec", "a", "--version", "--", "pwd"}, {"show", "x"}, {"unlock", "password"},
	} {
		var c command
		if c.parse(argv) {
			t.Fatal(argv)
		}
	}
}

func TestCLIPeer(t *testing.T) {
	dir, err := os.MkdirTemp("/tmp", "cli-peer-")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(dir)
	l, err := net.Listen("unix", dir+"/c")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	go func() {
		conn, e := l.Accept()
		if e == nil {
			defer conn.Close()
			conn.SetDeadline(time.Now().Add(time.Second))
			conn.Read(make([]byte, 1))
		}
	}()
	c, err := net.Dial("unix", dir+"/c")
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	exe, _ := os.Executable()
	if !verifyPeer(c.(*net.UnixConn), exe) || verifyPeer(c.(*net.UnixConn), "/usr/bin/ssh") {
		t.Fatal("unexpected peer identity")
	}
}

func TestCLILanguage(t *testing.T) {
	for lang, title := range map[string]string{"en": "Command Line Tools", "zh-CN": "命令行工具"} {
		c := command{messages: i18n.NativeMessages("system", []string{lang})}
		if c.t("section") != title || c.t("VAULT_LOCKED") == "" {
			t.Fatal(lang)
		}
	}
}
