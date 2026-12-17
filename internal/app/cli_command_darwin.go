//go:build darwin && !mas

package app

import (
	"context"
	"errors"
	"net"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"ssh-connect/internal/desktop/keys"
	"ssh-connect/internal/ipc"
	"ssh-connect/internal/service"
)

var errPasswordRequired = errors.New("PASSWORD_REQUIRED")
var errPassphraseRequired = errors.New("PASSPHRASE_REQUIRED")
var sshAddress = regexp.MustCompile(`^[A-Za-z0-9_:][A-Za-z0-9_.:-]*$`)

func sshPort(port int) int {
	if port == 0 {
		return 22
	}
	return port
}

func quoteProxyArg(s string) string { return "'" + strings.ReplaceAll(s, "'", "'\\''") + "'" }

func (a *App) sshCommand(ctx, lease context.Context, route service.SSHRoute, in ipc.Request, result *ipc.Result) error {
	hosts := route.Hosts()
	var proxy []string
	for i := len(hosts) - 1; i >= 0; i-- {
		h := hosts[i]
		if !sshAddress.MatchString(h.HostName) || strings.ContainsAny(h.User, "\x00\r\n%") {
			return errors.New("INVALID_SSH_ENDPOINT")
		}
		args := []string{"-F", "/dev/null", "-o", "ForwardAgent=no", "-p", strconv.Itoa(sshPort(h.Port))}
		if in.Batch {
			args = append(args, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes")
		} else {
			args = append(args, "-o", "StrictHostKeyChecking=ask")
		}
		if h.Compression {
			args = append(args, "-C")
		}
		for _, opt := range []struct {
			name  string
			value int
		}{{"ConnectTimeout", h.ConnectTimeout}, {"ServerAliveInterval", h.ServerAliveInterval}, {"ServerAliveCountMax", h.ServerAliveCountMax}} {
			if opt.value > 0 {
				args = append(args, "-o", opt.name+"="+strconv.Itoa(opt.value))
			}
		}
		if os.Getenv("ATERM_DATA_DIR") != "" {
			paths, err := defaultAppPaths()
			if err != nil {
				return err
			}
			file := filepath.Join(paths.sshDir, "known_hosts")
			if strings.ContainsAny(file, "\r\n%\"\\") {
				return errors.New("INVALID_TRUST_PATH")
			}
			args = append(args, "-o", "UserKnownHostsFile=\""+file+"\"")
		}
		if h.User != "" {
			args = append(args, "-l", h.User)
		}

		switch {
		case h.PasswordAuth:
			if in.Batch {
				return errPasswordRequired
			}
			args = append(args, "-o", "PubkeyAuthentication=no", "-o", "PreferredAuthentications=password,keyboard-interactive", "-o", "BatchMode=no")
		case strings.HasPrefix(h.IdentityFile, keys.Prefix):
			signer, err := a.svc.ManagedSSHSigner(ctx, h.IdentityFile, func(context.Context, service.CredentialPrompt) ([]string, error) {
				if pass, ok := in.Passphrases[h.IdentityFile]; ok {
					return []string{pass}, nil
				}
				result.Identity = h.IdentityFile
				result.Label = a.desktopKeys.IdentityName(h.IdentityFile)
				return nil, errPassphraseRequired
			})
			if err != nil {
				return err
			}
			socket, err := serveLeaseSigner(lease, signer)
			if err != nil {
				return err
			}
			args = append(args, "-o", "IdentityAgent="+socket, "-o", "IdentityFile=none", "-o", "PreferredAuthentications=publickey")
		case h.IdentityFile != "":
			if strings.ContainsAny(h.IdentityFile, "\r\n%") {
				return errors.New("INVALID_IDENTITY_PATH")
			}
			args = append(args, "-o", "IdentitiesOnly=yes", "-i", h.IdentityFile)
		}
		if len(proxy) > 0 {
			escaped := make([]string, len(proxy))
			for j, arg := range proxy {
				escaped[j] = quoteProxyArg(strings.ReplaceAll(arg, "%", "%%"))
			}
			args = append(args, "-o", "ProxyCommand="+strings.Join(escaped, " "))
		}
		if i == 0 {
			result.Args = append(args, "--", h.HostName)
			break
		}
		target := hosts[i-1]
		proxy = append([]string{"/usr/bin/ssh"}, args...)
		proxy = append(proxy, "-W", net.JoinHostPort(target.HostName, strconv.Itoa(sshPort(target.Port))), "--", h.HostName)
	}
	return nil
}
