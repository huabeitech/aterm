//go:build darwin && !mas

package main

import (
	"os"
	"ssh-connect/internal/cli"
)

func main() { os.Exit(cli.Run(os.Args[1:])) }
