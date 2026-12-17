# aTerm

[English](README.md) | 简体中文

aTerm 是一款面向服务器管理的终端应用，也是 Termius 的替代方案。你可以在同一个工作区管理 SSH 主机、使用本地和远程终端，以及通过 SFTP 处理远程文件。

### 首页

从侧栏或固定连接中查找并打开已保存的 SSH 主机。

| 默认浅色 | 默认深色 |
| --- | --- |
| ![首页 · 默认浅色](docs/images/aterm-home-light.png) | ![首页 · 默认深色](docs/images/aterm-home-dark.png) |

### SSH 终端

查看预发布主机上的 Nginx 状态和访问日志。

| 默认浅色 | 默认深色 |
| --- | --- |
| ![SSH 终端 · 默认浅色](docs/images/aterm-terminal-light.png) | ![SSH 终端 · 默认深色](docs/images/aterm-terminal-dark.png) |

### SFTP 文件

浏览同一台主机上的远程目录和配置文件。

| 默认浅色 | 默认深色 |
| --- | --- |
| ![SFTP 文件 · 默认浅色](docs/images/aterm-sftp-light.png) | ![SFTP 文件 · 默认深色](docs/images/aterm-sftp-dark.png) |

## 主要功能

- **终端。** 在标签页或分屏中打开本地 Shell 和 SSH 会话。
- **主机管理。** 分组和搜索主机，导入 SSH 配置，使用 SSH 密钥和跳板机连接。
- **远程文件。** 通过 SFTP 浏览、上传和下载文件，直接编辑远程文本文件。
- **SSH 隧道。** 保存和管理[本地端口转发](docs/ssh-tunnels.md)，访问内网服务。
- **插件扩展。** 安装插件并管理插件权限。
- **偏好与备份。** 自定义终端主题，导出和恢复加密备份。

## 下载与安装

[从 GitHub Releases 下载](https://github.com/huabeitech/aterm/releases/latest)。

- **macOS 12 或更高版本。** 下载 Apple Silicon 或 Intel 版 ZIP，然后解压应用。
- **Windows。** 下载 x64 或 ARM64 版 ZIP，解压后运行 `aTerm.exe`，需要 WebView2。
- **Ubuntu 24.04。** 下载 x64 或 ARM64 版 DEB，然后执行 `sudo apt install ./<文件名>.deb`。

更多安装说明见对应版本的发布说明。

## 命令行工具

macOS 非 App Store 版可在「设置 → 命令行工具」中启用 CLI。首次启用会将 `aterm` 链接到 `~/.local/bin`。如果找不到命令，请将该目录加入 `PATH`。

**启用后，当前用户下的本机程序（包括 AI 助手）可以读取所有主机和备注，使用可用凭据建立 SSH 连接，无需逐台授权。** 关闭开关会阻止新请求并撤销临时签名，已连接的 SSH 会话继续运行。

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

将 `staging` 换成主机别名、名称、地址或 ID。多个结果匹配时用 `aterm ssh --id HOST_ID` 指定目标。CLI 会按需在后台启动 aTerm，与桌面端共享保险库。解锁只影响当前会话，不修改下次启动的自动解锁偏好。

密码和私钥口令在终端输入。自动化请使用 `--non-interactive`，需要人工输入或遇到未知 SSH 主机指纹时命令会失败。查询命令支持 `--json`。`exec` 直接传递标准输入、输出、错误和 SSH 退出码，远程命令由远端 Shell 解析。运行 `aterm --help` 查看用法。

## 反馈与许可证

欢迎在 [GitHub Issues](https://github.com/huabeitech/aterm/issues) 提交问题或建议。aTerm 采用 [Apache 2.0 许可证](LICENSE)。
