# aTerm

English | [简体中文](README.zh-CN.md)

aTerm is a terminal app for server management and an alternative to Termius. Manage SSH hosts, use local and remote terminals, and work with remote files over SFTP in one workspace.

### Home

Find and open saved SSH hosts from the sidebar or pinned shortcuts.

| Default light | Default dark |
| --- | --- |
| ![Home · Default light](docs/images/aterm-home-light.png) | ![Home · Default dark](docs/images/aterm-home-dark.png) |

### SSH terminal

Check Nginx status and read its access log on the staging host.

| Default light | Default dark |
| --- | --- |
| ![SSH terminal · Default light](docs/images/aterm-terminal-light.png) | ![SSH terminal · Default dark](docs/images/aterm-terminal-dark.png) |

### SFTP files

Browse remote directories and configuration files on the same host.

| Default light | Default dark |
| --- | --- |
| ![SFTP files · Default light](docs/images/aterm-sftp-light.png) | ![SFTP files · Default dark](docs/images/aterm-sftp-dark.png) |

## Features

- **Terminals.** Open local shells and SSH sessions in tabs or split panes.
- **Host management.** Organize and search hosts, import SSH settings, and connect with SSH keys and jump hosts.
- **Remote files.** Browse and transfer files over SFTP, and edit remote text files in place.
- **SSH tunnels.** Save and manage [local port forwarding](docs/ssh-tunnels.md) to reach private services.
- **Plugins.** Install plugins and control their permissions.
- **Preferences and backups.** Customize terminal themes and export or restore encrypted backups.

## Download and install

[Download from GitHub Releases](https://github.com/huabeitech/aterm/releases/latest).

- **macOS 12 or later.** Choose the Apple Silicon or Intel ZIP, then extract the app.
- **Windows.** Choose the x64 or ARM64 ZIP, then extract it and run `aTerm.exe`. WebView2 is required.
- **Ubuntu 24.04.** Choose the x64 or ARM64 DEB and run `sudo apt install ./<filename>.deb`.

See the release notes for installation details.

## Command line tools

On macOS outside the Mac App Store, enable **Settings → Command Line Tools**. This creates a link in `~/.local/bin`. Add the directory to your `PATH` if needed.

**Once enabled, local programs running as you, including AI assistants, can read all hosts and notes and use available credentials for SSH without per-host approval.** Disabling access blocks new requests and revokes temporary signing sockets. Established SSH sessions stay connected.

```sh
aterm status
aterm hosts --search staging --json
aterm hosts show staging
aterm ssh staging
aterm exec staging --non-interactive -- 'df -h'
aterm exec staging -- 'bash -s' < script.sh
aterm unlock
aterm lock
```

Replace `staging` with an exact alias, name, address or host ID. Resolve ambiguous matches with `aterm ssh --id HOST_ID`. The CLI starts aTerm in the background when needed and shares its vault session. Unlocking from the terminal leaves the next launch’s auto-unlock preference unchanged.

Enter passwords and passphrases in the terminal. For automation, use `--non-interactive` to fail if input or host key confirmation is required. Queries support `--json`. The `exec` command connects stdin, stdout and stderr directly to SSH and preserves its exit status. The remote shell interprets the command. See `aterm --help` for usage.

## Feedback and license

Report bugs or suggest features in [GitHub Issues](https://github.com/huabeitech/aterm/issues). aTerm is licensed under [Apache 2.0](LICENSE).
