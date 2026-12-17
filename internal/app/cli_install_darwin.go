//go:build darwin && !mas

package app

import (
	"errors"
	"os"
	"path/filepath"

	"ssh-connect/internal/fsutil"
)

type cliInstall struct {
	Enabled   bool   `json:"enabled"`
	Installed bool   `json:"installed"`
	Path      string `json:"path"`
}

func (a *App) cliDesktop(op string) (any, error) {
	s := &a.cli
	s.mu.Lock()
	defer s.mu.Unlock()
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	exe, err := os.Executable()
	if err != nil {
		return nil, err
	}
	target := filepath.Join(filepath.Dir(filepath.Dir(exe)), "Helpers", "aterm")
	path := filepath.Join(home, ".local", "bin", "aterm")
	receipt := filepath.Join(s.dir, "cli-link")
	recorded, _ := os.ReadFile(receipt)
	link, _ := os.Readlink(path)
	owned := link != "" && link == string(recorded)
	switch op {
	case "enable", "install":
		info, err := os.Stat(target)
		if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0111 == 0 {
			return nil, errors.New("CLI_MISSING")
		}
		if err = os.MkdirAll(filepath.Dir(path), 0755); err != nil {
			return nil, err
		}
		if !owned || link != target {
			if owned {
				if err = os.Remove(path); err != nil {
					return nil, err
				}
			}
			if err = os.Symlink(target, path); err != nil {
				return nil, errors.New("CLI_CONFLICT")
			}
			if err = fsutil.AtomicWriteFile(receipt, []byte(target), 0600); err != nil {
				os.Remove(path)
				return nil, err
			}
		}
		if op == "enable" {
			if err = a.setCLI(true); err != nil {
				return nil, err
			}
		}
	case "disable", "uninstall":
		if err = a.setCLI(false); err != nil {
			return nil, err
		}
		if op == "uninstall" && owned {
			if err = os.Remove(path); err != nil {
				return nil, err
			}
			_ = os.Remove(receipt)
		}
	case "status":
	default:
		return nil, errors.New("INVALID_ARGUMENT")
	}
	link, _ = os.Readlink(path)
	_, statErr := os.Stat(path)
	return cliInstall{s.server != nil, link == target && statErr == nil, path}, nil
}
