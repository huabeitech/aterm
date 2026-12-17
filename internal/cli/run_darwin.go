//go:build darwin && !mas

package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/signal"
	"slices"
	"strings"
	"syscall"
	"text/tabwriter"
	"unicode"

	"github.com/spf13/pflag"
	"golang.org/x/term"

	"ssh-connect/frontend/src/shared/i18n"
	"ssh-connect/internal/desktop/product"
	"ssh-connect/internal/ipc"
)

type command struct {
	name     string
	json     bool
	remote   []string
	in       ipc.Request
	messages map[string]string
	tty      *os.File
}

func (c *command) t(key string) string { return c.messages["cli."+key] }

func (c *command) parse(args []string) bool {
	flags := pflag.NewFlagSet("aterm", pflag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.BoolVar(&c.json, "json", false, "")
	flags.BoolVar(&c.in.Batch, "non-interactive", false, "")
	flags.StringVar(&c.in.Group, "group", "", "")
	flags.StringVar(&c.in.Search, "search", "", "")
	flags.StringVar(&c.in.Target, "id", "", "")
	help := flags.BoolP("help", "h", false, "")
	version := flags.BoolP("version", "v", false, "")
	if n := slices.Index(args, "--"); n >= 0 {
		c.remote = args[n+1:]
		args = args[:n]
	}
	if flags.Parse(args) != nil {
		return false
	}
	args = flags.Args()
	if *help || len(args) == 0 && !*version {
		c.name = "help"
		return true
	}
	if *version {
		if len(args) > 0 {
			return false
		}
		args = append(args, "version")
	}
	c.name = args[0]
	args = args[1:]
	if c.name == "show" {
		return false
	}
	if c.name == "hosts" && len(args) > 0 && args[0] == "show" {
		c.name = "show"
		args = args[1:]
	}
	if c.name != "hosts" && (flags.Changed("search") || flags.Changed("group")) {
		return false
	}
	c.in.ID = flags.Changed("id")
	if (c.name == "exec") != (len(c.remote) > 0) || c.name != "exec" && c.remote != nil {
		return false
	}
	switch c.name {
	case "exec", "ssh", "show":
		if c.name != "show" && c.json {
			return false
		}
		if c.in.ID {
			return len(args) == 0 && c.in.Target != ""
		}
		if len(args) != 1 || args[0] == "" {
			return false
		}
		c.in.Target = args[0]
	case "hosts", "status", "version", "unlock", "lock":
		if len(args) != 0 || c.in.ID {
			return false
		}
	default:
		return false
	}
	return true
}

func Run(args []string) int {
	locale := ""
	for _, key := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if locale = os.Getenv(key); locale != "" {
			break
		}
	}
	c := command{messages: i18n.NativeMessages("system", []string{strings.Split(locale, ".")[0]})}
	if !c.parse(args) {
		return c.fail(ipc.Result{Error: "INVALID_ARGUMENT"})
	}
	switch c.name {
	case "help":
		fmt.Println(c.t("section"))
		for _, item := range []struct{ syntax, key string }{
			{"hosts [--search TEXT] [--group PATH]", "hosts"},
			{"hosts show HOST", "show"},
			{"ssh HOST", "ssh"},
			{"exec HOST -- COMMAND", "exec"},
			{"unlock", "unlock"},
			{"lock", "lock"},
			{"status", "status"},
			{"version", "version"},
		} {
			fmt.Printf("  aterm %-38s %s\n", item.syntax, c.t(item.key))
		}
		fmt.Println(c.t("options"))
		return 0
	case "version":
		if c.json {
			printJSON(map[string]string{"version": product.Info().Version})
		} else {
			fmt.Println("aTerm", product.Info().Version)
		}
		return 0
	}
	cl, code := connect()
	if code == "CLI_DISABLED" && c.name == "status" {
		if c.json {
			printJSON(map[string]any{"enabled": false, "version": product.Info().Version})
		} else {
			fmt.Println("aTerm", product.Info().Version, c.t(code))
		}
		return 0
	}
	if code != "" {
		return c.fail(ipc.Result{Error: code})
	}
	if !c.in.Batch {
		c.tty, _ = os.OpenFile("/dev/tty", os.O_RDWR, 0)
		if c.tty == nil {
			c.in.Batch = true
		} else {
			defer c.tty.Close()
		}
	}
	var out ipc.Result
	switch c.name {
	case "status", "unlock", "lock":
		if c.name == "lock" {
			out = cl.call("vault/lock", ipc.Request{})
		} else {
			out = cl.call("status", ipc.Request{})
			if out.Error == "" && c.name == "unlock" && !out.Unlocked {
				out = c.unlock(cl)
			}
		}
		if out.Error != "" {
			return c.fail(out)
		}
		if c.json {
			printJSON(map[string]any{"enabled": true, "running": true, "version": product.Info().Version, "unlocked": out.Unlocked})
		} else {
			if c.name == "status" {
				fmt.Println("aTerm", out.Version, c.t("running"))
			}
			if out.Unlocked {
				fmt.Println(c.t("unlocked"))
			} else {
				fmt.Println(c.t("locked"))
			}
		}
	case "hosts", "show":
		out = cl.call("hosts", c.in)
		if out.Error != "" {
			return c.fail(out)
		}
		if c.name == "show" {
			if len(out.Hosts) != 1 {
				return c.fail(ipc.Result{Error: "HOST_NOT_FOUND"})
			}
			h := out.Hosts[0]
			if c.json {
				printJSON(h)
			} else {
				c.table(os.Stdout, out.Hosts)
				fmt.Println(c.t("auth"), c.t(h.AuthType+"Auth"), clean(h.IdentityName))
				fmt.Println(c.t("jump"), clean(h.JumpHost))
				fmt.Println(c.t("remark"), clean(h.Remark))
			}
		} else if c.json {
			printJSON(append([]ipc.Host{}, out.Hosts...))
		} else {
			c.table(os.Stdout, out.Hosts)
		}
	case "exec", "ssh":
		return c.execute(cl)
	}
	return 0
}

func (c *command) execute(cl *client) int {
	c.in.Passphrases = map[string]string{}
	unlocked := false
	for {
		out := cl.call("ssh/prepare", c.in)
		switch out.Error {
		case "VAULT_LOCKED":
			if unlocked || c.in.Batch {
				return c.fail(out)
			}
			if result := c.unlock(cl); result.Error != "" {
				return c.fail(result)
			}
			unlocked = true
		case "PASSPHRASE_REQUIRED":
			if _, seen := c.in.Passphrases[out.Identity]; seen || c.in.Batch {
				return c.fail(out)
			}
			pass, ok := c.secret(c.t("passphrase") + " " + clean(out.Label))
			if !ok {
				return c.fail(out)
			}
			c.in.Passphrases[out.Identity] = pass
		case "":
			// Replace this process so the terminal, signals and exit status belong to ssh.
			if len(out.Args) == 0 {
				return c.fail(ipc.Result{Error: "SSH_FAILED"})
			}
			argv := append([]string{"ssh"}, out.Args...)
			argv = append(argv, c.remote...)
			os.Setenv("SSH_ASKPASS_REQUIRE", "never")
			_ = syscall.Exec("/usr/bin/ssh", argv, os.Environ())
			return c.fail(ipc.Result{Error: "SSH_FAILED"})
		default:
			return c.fail(out)
		}
	}
}

func (c *command) unlock(cl *client) ipc.Result {
	password, ok := c.secret(c.t("password"))
	if !ok {
		return ipc.Result{Error: "VAULT_LOCKED"}
	}
	return cl.call("vault/unlock", ipc.Request{Password: password})
}

func (c *command) secret(prompt string) (string, bool) {
	if c.tty == nil {
		return "", false
	}
	fd := int(c.tty.Fd())
	state, err := term.GetState(fd)
	if err != nil {
		return "", false
	}
	interrupts := make(chan os.Signal, 1)
	signal.Notify(interrupts, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(interrupts)
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-interrupts:
			term.Restore(fd, state)
			os.Exit(130)
		case <-done:
		}
	}()
	fmt.Fprint(c.tty, prompt, " ")
	value, err := term.ReadPassword(fd)
	fmt.Fprintln(c.tty)
	defer clear(value)
	return string(value), err == nil
}

func printJSON(value any) { _ = json.NewEncoder(os.Stdout).Encode(value) }

func clean(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, s)
}

func (c *command) table(w io.Writer, hosts []ipc.Host) {
	t := tabwriter.NewWriter(w, 0, 4, 2, ' ', 0)
	fmt.Fprintln(t, c.t("columns"))
	for _, h := range hosts {
		fmt.Fprintf(t, "%s\t%s\t%s\t%s\t%s\t%d\t%s\n", clean(h.ID), clean(h.Name), clean(h.Alias), clean(h.User), clean(h.Address), h.Port, clean(h.Group))
	}
	t.Flush()
}

func (c *command) fail(out ipc.Result) int {
	msg := c.t(out.Error)
	if msg == "" {
		msg = c.t("SSH_FAILED")
	}
	if c.json {
		e := map[string]any{"code": out.Error, "message": msg}
		if len(out.Hosts) > 0 {
			e["candidates"] = out.Hosts
		}
		_ = json.NewEncoder(os.Stderr).Encode(e)
	} else {
		fmt.Fprintln(os.Stderr, out.Error, msg)
		if len(out.Hosts) > 0 {
			c.table(os.Stderr, out.Hosts)
		}
	}
	return 1
}
