//go:build !darwin || mas

package app

import "errors"

type cliState struct{}

func (*App) startCLI(string) error { return nil }

func (*App) stopCLI() {}

func (*App) cliDesktop(string) (any, error) {
	return nil, errors.New("CLI_DISABLED")
}
