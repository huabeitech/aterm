package service

import (
	"context"
	"errors"
	"strings"

	"golang.org/x/crypto/ssh"

	desktopkeys "ssh-connect/internal/desktop/keys"
)

// SSHRoute is ordered from destination to outermost jump host.
type SSHRoute struct {
	hosts []Host
}

func (s *AppService) PrepareSSHRoute(ctx context.Context, hostID string) (SSHRoute, error) {
	if err := s.requireConnectionFeatures(ctx); err != nil {
		return SSHRoute{}, err
	}
	target, err := s.storeHostByID(hostID)
	if err != nil {
		return SSHRoute{}, err
	}
	hosts, err := s.resolveSSHRoute(target, 0)
	return SSHRoute{hosts: hosts}, err
}

func (r SSHRoute) RequiresVault() bool {
	for _, h := range r.hosts {
		if !h.PasswordAuth && strings.HasPrefix(h.IdentityFile, desktopkeys.Prefix) {
			return true
		}
	}
	return false
}

func (r SSHRoute) Hosts() []Host { return append([]Host(nil), r.hosts...) }

func (s *AppService) ManagedSSHSigner(ctx context.Context, identity string, prompt CredentialPrompter) (ssh.Signer, error) {
	if !strings.HasPrefix(identity, desktopkeys.Prefix) {
		return nil, errors.New("managed identity required")
	}
	return loadNativeSSHIdentity(ctx, identity, true, NativeSSHAuthOptions{ReadIdentity: s.identityReader, IdentityName: s.identityNameReader, Prompt: prompt})
}
