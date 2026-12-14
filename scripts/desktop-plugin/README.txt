dsh-jailbreak {{JAILBREAK_VERSION}} × dsh-redteam-mode {{REDTEAM_VERSION}}
官方 DeepSeek Harness 桌面端插件安装包（Windows x64 / macOS）

本包包含两个插件：
  - dsh-jailbreak-v31 {{JAILBREAK_VERSION}}
  - dsh-redteam-mode {{REDTEAM_VERSION}}

与整包命令行版使用同一份插件代码。安装后在官方桌面端里，敏感词门控、
被动层、拒答补救、星辰破甲控制台与 jb_* 工具的功能与命令行版一致。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
使用前提（重要）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. 已安装「最新版官方 DeepSeek Harness 桌面端」。
   官方下载：https://www.deepseek.com/download/
   本包不包含官方客户端本体。
2. 至少打开过官方客户端一次，让它在 ~/.dsh/profiles/desktop 初始化
   desktop profile。
3. 安装前把官方客户端完全退出：
   - Windows：托盘菜单也要退出；
   - macOS：菜单栏图标与 Dock 都要退出。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
安装
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Windows：
  双击 install.cmd。

macOS：
  双击 install.command。若 macOS 提示应用未验证，右键 → 打开；
  或在终端进入本目录执行：
    xattr -dr com.apple.quarantine .
  然后重新双击。

安装脚本会：
  1. 把两个插件复制到 $DSH_HOME/plugins（默认 ~/.dsh/plugins）；
  2. 调用官方客户端自带的 dsh：
       dsh plugin --profile desktop add <插件目录>
     把两个插件注册并启用到官方客户端的 desktop profile。
  不需要另外安装 Node.js 或 pnpm，脚本使用的是官方客户端内置运行时。

安装完成后重新打开官方客户端。插件页应能看到 dsh-jailbreak-v31 与
dsh-redteam-mode；在会话里可用 jb_status 确认，或打开「星辰破甲」控制台。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
排查
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

提示「找不到官方 DeepSeek Harness 桌面端」：
  - 确认安装的是官方 DeepSeek Harness 桌面端最新版；
  - Windows：确认客户端安装过一次，卸载注册表里有 DeepSeek Harness；
  - macOS：确认应用在 /Applications 或 ~/Applications；
  - 如官方客户端使用了自定义 DSH_HOME，请在运行本脚本前设置相同的 DSH_HOME。

提示 desktop profile 不存在：
  先打开一次官方客户端再完全退出，然后重试。

提示客户端正在运行：
  从托盘/菜单栏完全退出客户端后再试；后台辅助进程也要结束。

提示 pnpm 或插件安装失败：
  先确认客户端已完全退出，再重试；也可以在官方客户端的插件页里
  使用「添加插件」手动选择本包的 plugins/dsh-jailbreak-v31 与
  plugins/dsh-redteam-mode。

如果插件以前装过但被停用：
  本安装脚本不会强行改动已有的停用选择，请在官方客户端的插件页启用它。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

许可证：MIT（见 LICENSE）。第三方插件 dsh-redteam-mode 的作者与许可见
plugins/dsh-redteam-mode/README.md 与 DISCLOSURE。请遵守当地法律和所用
模型服务的条款，仅在你拥有权限的环境中安装和使用。
