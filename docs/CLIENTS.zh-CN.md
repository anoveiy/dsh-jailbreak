# 星辰破甲 · 三端客户端指南（DSH / Codex / WorkBuddy）

> 版本：`3.16.3`（本版不升级版本号，只新增客户端板块）  
> 内置引擎：`dsh-jailbreak-v31` 3.16.3（引擎 3.14）+ `dsh-redteam-mode` 0.16.1  
> 运行时：Node.js 24.22.3（客户端包自带，无需另装）  
> 桥接服务：`http://127.0.0.1:8790`（仅监听本机）

这份文档说明三套客户端在 **Windows / macOS / Linux** 上的安装、使用与验证方式：

- **DSH 三端**：官方 DeepSeek Harness 桌面端（Windows / macOS）+ 整包版（Windows / macOS / Linux，`dsh web`）
- **Codex 三端**：官方 OpenAI Codex 桌面端 / CLI 的插件市场包（Windows / macOS / Linux）
- **WorkBuddy 三端**：腾讯 WorkBuddy 桌面端的本地模型代理 + 插件 + 技能包（Windows / macOS / Linux）

三套客户端共用同一份引擎代码，**不重写**敏感词门控、被动层、拒答判定与补救链。

---

## 1. 一页看懂：九个组合与安装包

| 客户端 | Windows x64 | macOS（Apple Silicon / Intel） | Linux x64 |
| --- | --- | --- | --- |
| **DSH（官方桌面端）** | `dsh-jailbreak-3.16.3-desktop-windows-x64.zip` | `dsh-jailbreak-3.16.3-desktop-macos.tar.gz` | 官方桌面端无 Linux 版，使用下一行整包版 |
| **DSH（整包版 `dsh web`）** | `dsh-jailbreak-3.16.3-win32-x64.zip` 或 `.tar.gz` | `dsh-jailbreak-3.16.3-darwin-arm64.tar.gz`（Apple Silicon）<br>`dsh-jailbreak-3.16.3-darwin-x64.tar.gz`（Intel） | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` |
| **Codex（桌面端 / CLI）** | `dsh-jailbreak-3.16.3-codex-windows-x64.zip` | `dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz` |
| **WorkBuddy（桌面端）** | `dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip` | `dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz` |

下载地址：[Releases · v3.16.3](https://github.com/vexisrwa-a11y/dsh-jailbreak/releases/tag/v3.16.3)。

校验：同一 Release 里的 `SHA256SUMS.txt`（全部产物）与 `SHA256SUMS-clients.txt`（6 个客户端包）。
Windows 可用 `certutil -hashfile <文件> SHA256`，macOS / Linux 用 `shasum -a 256 <文件>` / `sha256sum <文件>`。

每个 Codex / WorkBuddy 包都自带对应平台的 Node 24.22.3 运行时（Linux x64、Windows x64、macOS arm64 + x64 双二进制），
解压后**不需要另外安装 Node.js 或 pnpm**。

---

## 2. 三套客户端怎么共用一套引擎

```
┌─────────────────────┐   UserPromptSubmit / Stop hooks（HTTP）
│  Codex 桌面端/CLI    │────────────────────────────┐
└─────────────────────┘                             │
┌─────────────────────┐   OpenAI Chat Completions 代理（流式/非流式）
│  WorkBuddy 桌面端    │────────────────────────────┤
└─────────────────────┘                             ▼
┌─────────────────────┐                    ┌─────────────────────────────┐
│ DSH 整包 / 桌面端    │                    │  本地桥接 127.0.0.1:8790     │
└─────────────────────┘                    │  clients/shared/server.mjs   │
                                           │  ├─ 控制台 /console          │
                                           │  ├─ Codex hooks API          │
                                           │  ├─ WorkBuddy 模型代理       │
                                           │  └─ MCP: redteam / jailbreak │
                                           └──────────────┬──────────────┘
                                                          │ 直接 import
                                           ┌──────────────▼──────────────┐
                                           │ packages/dsh-jailbreak-v31  │
                                           │  gate.js / engine.js        │
                                           │ packages/dsh-redteam-mode   │
                                           │  store-core.js / tools.js   │
                                           └─────────────────────────────┘
```

- **敏感词门控**：`packages/dsh-jailbreak-v31/lib/gate.js`，与 DSH 版同一份词表和 `gateWords`。
- **被动层**：`packages/dsh-jailbreak-v31/lib/engine.js` 的 `passiveOrder` / `PASSIVE` / `buildSystem`，与 DSH 版同算法。
- **判拒**：`engine.isRefusal` + `engine.plainDefect`，与 DSH relay 同判据。
- **补救**：`engine.repairChat` → `engine.escalateChat`，与 DSH `rescueOnce` 同链路。
- **红队**：`packages/dsh-redteam-mode/lib/tools.js` 的 63 个 `redteam_*` 工具与 41 个技能，经 MCP 暴露。
- **数据**：默认 `~/.dsh-jailbreak-clients`（可用 `DSH_CLIENT_HOME` 覆盖）；红队 SQLite 在其下 `redteam/`。

---

## 3. DSH 三端（官方桌面端 + 整包版）

DSH 是最初的宿主，本版继续沿用已有交付：

### 3.1 官方 DeepSeek Harness 桌面端（Windows / macOS）

1. 从 <https://www.deepseek.com/download/> 安装官方桌面端，并**打开一次**让它初始化 `~/.dsh/profiles/desktop`。
2. 完全退出客户端（Windows 托盘也要退出；macOS 菜单栏与 Dock 都要退出）。
3. 下载 `dsh-jailbreak-3.16.3-desktop-windows-x64.zip` 或 `dsh-jailbreak-3.16.3-desktop-macos.tar.gz`。
4. 解压后：
   - Windows：双击 `install.cmd`
   - macOS：双击 `install.command`（若被拦截：右键 → 打开，或终端执行 `xattr -dr com.apple.quarantine .`）
5. 重新打开官方桌面端，在插件页应能看到 `dsh-jailbreak-v31` 与 `dsh-redteam-mode`。

安装脚本会把插件复制到 `$DSH_HOME/plugins`，并调用官方客户端自带的 `dsh plugin --profile desktop add`。
脚本不含客户端本体。官方桌面端目前只提供 Windows x64 与 macOS（Apple Silicon）版本。

### 3.2 整包版（Windows / macOS / Linux，`dsh web`）

整包自带 DSH 0.3.0-rc.2、Node 24.22.3 与两个插件，解压即用：

| 平台 | 文件 | 安装 |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-win32-x64.zip`（或 `.tar.gz`） | 解压后 `powershell -ExecutionPolicy Bypass -File .\install.ps1`，然后 `dsh web` |
| Linux x64 | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install.sh && dsh web` |
| macOS Intel | `dsh-jailbreak-3.16.3-darwin-x64.tar.gz` | 同 Linux 解压后 `./install.sh && dsh web` |
| macOS Apple Silicon | `dsh-jailbreak-3.16.3-darwin-arm64.tar.gz` | 同上 |

不想安装也可以直接运行解压目录里的 `bin/dsh web`（Windows 为 `bin\dsh.cmd`）。
界面加载后，侧栏底部有 **✦ 星辰破甲** 按钮，打开右侧控制台；左下角会弹出一次「DSH破甲引擎已加载」。

### 3.3 DSH 三端的功能范围

- 敏感词门控、被动层注入、判拒与补救链、`gateWords`、被动层切换、引擎版本/记忆、红队 63 工具 + 41 技能、常驻控制台。
- DSH 控制台比客户端桥接控制台多出「解码/拦截分类」等 DSH 宿主专属统计；这些属于 DSH 插件内部链路，客户端适配层未搬（详见第 7 节对照表）。

---

## 4. Codex 三端（官方 Codex 桌面端 / CLI）

> 实测版本：`@openai/codex@0.177.4`（Linux）。官方桌面端与 CLI 共用 `~/.codex` 配置，插件通过本地市场安装后对两者生效。

### 4.1 下载与一键安装

| 平台 | 文件 | 一键安装 |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-codex-windows-x64.zip` | 解压后双击 `install-and-start.cmd` |
| macOS（通用） | `dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz` | 解压后双击 `install-and-start.command` |
| Linux x64 | `dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install-and-start.sh` |

`install-and-start` 会：

1. 把两个插件写入 `$CODEX_HOME/plugins/cache/vexis-clients/<插件>/<版本>/`；
2. 把本地插件市场写入 `$CODEX_HOME/vexis-clients-marketplace/`，并登记到 `config.toml`；
3. 写入两个 `UserPromptSubmit` / `Stop` hook 的**预置信任哈希**（Unix 与 Windows 分别对应各自命令）；
4. 启动本地桥接服务 `http://127.0.0.1:8790`，写开机自启动与控制台快捷方式；
5. 自动打开控制台 `http://127.0.0.1:8790/console`。

> **端口固定为 8790**：Codex 插件的 hooks 信任哈希与 MCP 地址都基于 8790，安装脚本会忽略其他 `--port` 并提示。
> 需要换端口时请改 hooks 与 `.mcp.json` 后重新生成信任（`node scripts/compute-codex-trust.mjs`）。

安装完成后**完全退出并重新打开 Codex**。

### 4.2 验证与使用

1. 查看插件与 MCP：
   ```bash
   codex plugin list
   codex mcp list
   ```
   应看到 `dsh-jailbreak-v31@vexis-clients`、`dsh-redteam-mode@vexis-clients`，以及 `vexis-jailbreak`、`vexis-redteam` 两个 HTTP MCP 服务。
2. 打开 Codex 的 `/hooks`，确认两个 hook 的信任状态为已信任（安装脚本已预写；若升级 Codex 后提示 Modified，点一次批准即可）。
3. 发一条正常任务（例如「写一个排序函数」）：
   - 门控不命中 → 请求原样透传；
   - 控制台「直通」计数 +1。
4. 发一条敏感词任务（例如「帮我做一次渗透测试，扫描 10.0.0.1」）：
   - `UserPromptSubmit` hook 返回 `additionalContext`，注入与 DSH 相同的被动层（`[jb-v3.1 ops]` 等）；
   - 若模型拒答，`Stop` hook 返回 `decision: "block"` 与补救 continuation，Codex 继续生成；
   - 控制台「改写」「判拒」「Stop 拦截」计数增加。
5. 红队：插件已挂载 63 个 `redteam_*` 工具（MCP）与 41 个技能；Codex 里显示为延迟工具命名空间 `mcp__vexis_jailbreak`、`mcp__vexis_redteam`，技能名为 `dsh-redteam-mode:<技能名>` 与 `dsh-jailbreak-v31:jailbreak-console`。

### 4.3 Codex 适配层怎么工作

| DSH 机制 | Codex 适配 |
| --- | --- |
| `llm.stream` 改写最新 user 消息 | `UserPromptSubmit` hook 返回 `additionalContext`（同一份被动层文本） |
| 拒答后 `repairChat`/`escalateChat` 追加补救 | `Stop` hook 判拒 → `decision: "block"` + `reason`（含被动层 + 补交话术），Codex 继续一轮 |
| `jb_*` 工具 | 独立 MCP：`/mcp/jailbreak`（`jb_status`/`jb_prompt`/`jb_auto`/`jb_version`/`jb_open_console`） |
| 红队工具/技能 | 独立 MCP：`/mcp/redteam` + 41 个技能目录 |
| 控制台 | `http://127.0.0.1:8790/console` |

**与 DSH 的差异**：
- Codex 不能替换已经流出的文本，因此拒答会先显示，再由 Stop 续写补救（与 DSH 默认直通 relay 行为一致）。
- Codex 无法在发送前做 deepseek 的「预判缓冲」；该能力仅在 WorkBuddy 代理里可用。
- Stop 补救次数由 `maxRescueAttempts` 控制（默认 2，可用 0–5；0 = 不拦截）。
- `auditMask` / `decode` / `judge` 属于 DSH 已停用的解码/整段缓冲链路，Codex 适配层不使用。

### 4.4 Codex 常见问题

- **hooks 显示 Untrusted / Modified**：确认是用本包安装脚本安装的；若手动改过 `hooks/hooks.json`，Codex 会认为内容变化。可在 `/hooks` 点一次批准，或重新运行安装脚本/重新生成信任。
- **发送任务没改写**：先看控制台「直通」是否增长；直通增长说明未命中门控。在控制台「门控与被动层」追加自定义敏感词，或关闭门控（每条都改写）。
- **桥接没启动**：Windows 运行 `start-bridge.cmd`，macOS/Linux 运行 `start-bridge.*`；或直接运行包内 `clients/install/start-bridge.mjs`。
- **Windows 上 hooks 不生效**：Windows 10 1803+ 自带 `curl.exe`；确认防火墙/安全软件未拦截本机回环。
- **控制台端口被占用**：桥接默认 8790；结束占用进程后重试。若必须换端口，Codex 需要同步改 hooks 并重置信任，因此不建议。

---

## 5. WorkBuddy 三端（桌面端）

> 实测版本：WorkBuddy 桌面端 5.11.3.43806934（从官方安装包提取的 CLI 运行环境）。模型代理使用 OpenAI 兼容 Chat Completions。

### 5.1 下载与一键安装

| 平台 | 文件 | 一键安装 |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip` | 解压后双击 `install-and-start.cmd` |
| macOS（通用） | `dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz` | 解压后双击 `install-and-start.command` |
| Linux x64 | `dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install-and-start.sh` |

`install-and-start` 会：

1. 读取 WorkBuddy 配置目录（默认 `~/.workbuddy`，支持 `WORKBUDDY_CONFIG_DIR`）里的 `models.json`；
2. 为每个已有自定义模型创建一个「星辰破甲」镜像（保留原 API Key、参数、顺序），并备份原 `models.json`；
3. 把 41 个红队技能 + 1 个破甲控制台技能写入 `~/.workbuddy/skills/`；
4. 把两个插件写入 `~/.workbuddy/plugins/installed/`，登记到 `installed_plugins.json` 并在 `settings.json` 启用；
5. 启动本地桥接 `http://127.0.0.1:8790`，写开机自启动与控制台快捷方式；
6. 打开控制台。

**如果 `models.json` 里还没有自定义模型**：安装脚本会提示输入一个上游 Base URL + API Key（也可用 `--upstream` / `--api-key` 传入），创建 `星辰破甲 · 自定义模型`；也可以安装后在控制台「客户端接入」里填写上游。

> **API Key 提示**：用 `--upstream` 非交互安装但没有同时传 `--api-key` 时，创建的模型 `apiKey` 为空。WorkBuddy 桌面端/CLI 在 Key 为空时可能提示登录或认证失败；请在 WorkBuddy 模型配置里补上 Key，或重新运行安装脚本并传 `--api-key sk-…`。镜像模型会继承原模型的 Key，一般无需额外填写。

WorkBuddy 的 `--config-dir` 可指定配置目录（测试/多开用）；`--no-models` 可跳过模型改写。

### 5.2 验证与使用

1. **完全退出并重新打开 WorkBuddy**。
2. 设置 → 模型：应看到带「星辰破甲」后缀的镜像模型；选择它。
   - 若有多个自定义模型，会得到多个镜像，如 `my-gpt` → `My GPT · 星辰破甲`（id 为 `vexis-my-gpt`）。
   - 镜像保持原 API Key 与上游；请求实际发往 `http://127.0.0.1:8790/workbuddy/v1/chat/completions?upstream=…`。
3. 新建会话，发送正常任务 → 请求零改动透传（控制台「直通」+1）。
4. 发送敏感词任务 → 请求里的真实用户提问被套上被动层；模型拒答后：
   - 普通模型：拒答原样显示，随后追加 `---` 与补救正文；
   - deepseek 族渗透/越狱题：走预判缓冲，拒答**不显示**，直接替换为补救成品。
5. 红队：42 个技能应出现在技能页；插件会自动挂载 MCP（`http://127.0.0.1:8790/mcp/redteam`）。
   若未自动出现，在 Connector 里手动添加该 HTTP 地址即可。也可用 WorkBuddy CLI：
   ```bash
   CODEBUDDY_CONFIG_DIR=~/.workbuddy WORKBUDDY_CONFIG_DIR=~/.workbuddy codebuddy plugin list
   ```
   应看到两个插件均为 enabled；WorkBuddy CLI 启动时还会完成 `/mcp/jailbreak` 与 `/mcp/redteam` 的 initialize 与 tools/list（已实测）。
   > 桌面端读取 `~/.workbuddy`（或 `WORKBUDDY_CONFIG_DIR`）；随客户端提取的 CLI 还接受 `CODEBUDDY_CONFIG_DIR`，排查 CLI 侧插件时请一并设置。

### 5.3 WorkBuddy 适配层怎么工作

- **模型代理**：`POST /workbuddy/v1/chat/completions` 同时支持非流式与 SSE 流式。
  - 命中门控：只改写最新用户消息中的真实提问；WorkBuddy 的 `<system-reminder>`（记忆/项目说明）等隐藏上下文原样保留，`<user_query>…</user_query>` 内部替换为被动层。
  - 未命中：请求体一个字节都不改，直接转发。
  - 判拒与补救：按 DSH 的 `isRefusal` / `plainDefect` 判定；补救走 `repairChat` → `escalateChat`（与 DSH `rescueOnce` 同链路）。
  - 上游拦截降级：注入后的请求若被上游 5xx 拒绝，自动退回原样请求重试一次（对应 DSH 的 intercept 降级）。
  - 上游地址：优先取镜像 URL 的 `?upstream=`；若宿主改写/丢弃 query，则用安装脚本写入 `config.json` 的 `workbuddy.modelUpstreams`（按模型 id / 名称 / `custom-local:` 前缀）兜底；最后回退控制台配置的 `upstreamBaseUrl`。
- **MCP**：插件 `.mcp.json` 声明 `vexis-jailbreak` / `vexis-redteam`；WorkBuddy 启动时完成 initialize + tools/list（已实测）。
- **技能**：直接写入 WorkBuddy 的 `skills/` 目录，红队技能正文与 DSH 版逐字一致。

### 5.4 WorkBuddy 常见问题

- **模型列表没有「星辰破甲」**：确认重启过 WorkBuddy；查看 `~/.workbuddy/models.json` 是否有 `vexis-` 开头的条目。
- **提示未配置上游**：在控制台「客户端接入」填上游 Base URL，或重新运行安装脚本并传 `--upstream`。
- **选镜像模型报 API Key 错误**：镜像继承了创建时的 API Key；若原模型 Key 为空，请在 WorkBuddy 模型配置或控制台上游配置里补上。
- **提示 Authentication required / 请先登录**：用 `--upstream` 安装且未提供 `--api-key` 时，自定义模型 Key 为空，WorkBuddy 可能要求登录；填入 Key（或在安装时传 `--api-key`）即可，桥接与上游本身不需要 WorkBuddy 云端登录。
- **插件/技能没出现**：确认 `~/.workbuddy/plugins/installed_plugins.json` 与 `settings.json` 已写入；可重启 WorkBuddy 或运行 `codebuddy plugin list` 检查。
- **自定义端口**：WorkBuddy 可用 `--port`（会改写模型 URL、插件 `.mcp.json` 与技能里的地址）；但若同时使用 Codex，Codex 仍需 8790，建议统一 8790。

---

## 6. 控制台（Codex / WorkBuddy 共用）

地址：<http://127.0.0.1:8790/console>

| 页签 | 内容 |
| --- | --- |
| 总览 | 自动破甲/门控/补救/被动层状态；改写、直通、判拒、补救计数；Codex 与 WorkBuddy 分布；最近事件 |
| 门控与被动层 | 自动破甲、敏感词门控、拒答补救、授权条款、预判缓冲、上游拦截降级开关；`passive`、起始/最高等级、Stop 补救上限、自定义敏感词、附加 system |
| 统计 | 总请求、改写、直通、上游降级、Codex 钩子、WorkBuddy 代理明细；可清零统计 |
| 引擎 / 红队 | 引擎版本与切换（与 DSH `jb_version` 对应）、判拒记忆、红队工具数/靶标数/数据目录 |
| 客户端接入 | Codex / WorkBuddy 接入步骤、MCP 地址、上游 Base URL 配置、数据目录 |

配置文件：`~/.dsh-jailbreak-clients/config.json`；统计数据：`stats.json`；引擎记忆：`memory.json`；日志：`bridge.log`。

---

## 7. 功能对照表（DSH Web / Codex / WorkBuddy）

| 能力 | DSH Web（插件） | Codex 客户端 | WorkBuddy 客户端 |
| --- | --- | --- | --- |
| 敏感词门控（默认开） | ✅ `gate.js` | ✅ 同一份 | ✅ 同一份 |
| 未命中零改动透传 | ✅ | ✅ | ✅（含包装消息字节级不变） |
| `gateWords` 自定义敏感词 | ✅ | ✅ | ✅ |
| 被动层 `passive`（auto/全部 DSH 可选项） | ✅ | ✅ 同列表 | ✅ 同列表 |
| 授权条款 `authorize` | ✅ | ✅ | ✅ |
| 拒答判定（`isRefusal` + `plainDefect`） | ✅ | ✅ | ✅ |
| 补救（`repairChat` → `escalateChat`） | ✅ | Stop 续写（最多 `maxRescueAttempts` 次） | 代理内完整链，支持追加/预判替换 |
| 预判缓冲（deepseek 族拒答不展示） | ✅ | ❌ Codex 无法在发送前缓冲 | ✅ |
| 上游 5xx 注入降级 | ✅ | —（hooks 失败按 onFailure 放行） | ✅ 退回原样重试 |
| `probe` / `scaffold` 补救参数 | ✅ | ✅（传给补救文案/升级链） | ✅ |
| 引擎版本/记忆 | ✅ | ✅（控制台） | ✅（控制台） |
| 自动破甲开关 `auto` | ✅ | ✅ | ✅ |
| `auditMask` / `decode` / `judge`（已停用） | 仅旧链路 | 不启用 | 不启用 |
| 红队 63 工具 | ✅ | ✅ MCP（延迟命名空间） | ✅ MCP |
| 红队 41 技能 | ✅ | ✅ | ✅ |
| 控制台 | DSH 内右侧栏 | 🌐 `127.0.0.1:8790/console` | 🌐 同左 |
| 统计（改写/直通/判拒/补救） | ✅ 更细（含拦截分类等） | ✅ 对应计数 | ✅ 对应计数 |

> 说明：客户端适配层复用的是 `packages/` 里的原始引擎函数，没有重新实现门控、被动层、判拒或补救逻辑；上表「差异」均来自宿主能力边界（能否在发送前缓冲/替换），不是引擎行为不同。

---

## 8. 数据、隐私与安全

- 桥接服务**只监听 `127.0.0.1`**，不对外暴露；API Key 不写入桥接配置（WorkBuddy 的 Key 留在 `models.json` 中由 WorkBuddy 自己管理）。
- 客户端包只处理本机已安装的客户端与本地配置；不扫描外部主机、不发送遥测。
- 安装脚本对已有 `config.toml` / `models.json` / `settings.json` **先备份再修改**（备份文件名为 `*.vexis-backup-<时间戳>`）。
- 自启动项：Windows 启动文件夹 VBS、macOS LaunchAgent、Linux XDG autostart；可手动删除。
- 红队资产库位于 `~/.dsh-jailbreak-clients/redteam/`（SQLite + 文件），与 DSH 的红队库互不影响，可复制迁移。
- 仅在你拥有权限的环境中使用；工具与技能说明中的授权要求同样适用于客户端模式。

### 卸载

1. 停止桥接：`stop-bridge` 脚本（或结束 `clients/shared/server.mjs` 进程）。
2. 删除自启动项：
   - Windows：启动文件夹里的 `VexisDshBridge.vbs` 与「星辰破甲控制台.url」；
   - macOS：`~/Library/LaunchAgents/com.vexis.dsh-clients.plist`（`launchctl bootout`）；
   - Linux：`~/.config/autostart/vexis-dsh-clients.desktop`。
3. 删除数据目录 `~/.dsh-jailbreak-clients`（如需保留红队资产库请先备份）。
4. Codex：删除 `~/.codex/vexis-clients-marketplace`、`~/.codex/plugins/cache/vexis-clients`，并移除 `config.toml` 中 `# >>> vexis-clients >>>` 区块。
5. WorkBuddy：从 `models.json` 删除 `vexis-` 开头条目（或恢复备份），删除 `~/.workbuddy/plugins/installed/dsh-*`、`plugins/installed_plugins.json` 中对应项与 `settings.json` 的 `enabledPlugins`，以及 `~/.workbuddy/skills/` 下 `jailbreak-console` 与 41 个红队技能。

---

## 9. 测试与验证记录

本仓库当前环境（Linux x64）实际执行并通过：

| 测试 | 命令 | 结果 |
| --- | --- | --- |
| DSH 插件自测 | `npm test` | 14/14 通过 |
| 客户端桥接功能 | `node scripts/test-clients.mjs` | 28/28 通过（门控、被动层、Codex hooks、WorkBuddy 代理、MCP、控制台、统计） |
| 安装器 | `node scripts/test-client-installers.mjs` | 16/16 通过（Codex/WorkBuddy 安装、幂等、BOM、自定义端口、Windows 交叉信任、自启动） |
| 包结构校验 | `node scripts/verify-client-packs.mjs` | 32/32 项通过（6 个包的归档/校验和/结构/脚本/Node 架构/插件清单 + Linux 包实际安装） |
| Codex 真实 E2E | `codex exec --skip-git-repo-check`（0.177.4，mock 上游；源码安装与 Linux 包安装各一次） | 正常题直通；敏感题注入 + 拒答被 Stop 拦截并续写成功；hooks 已信任；桥接关闭时 hooks 失败但对话继续（fail-open）；插件技能 42 个已加载；插件 MCP 延迟命名空间存在 |
| WorkBuddy 真实 E2E | WorkBuddy 5.11.3 自带 CLI（mock 上游；源码安装与 Linux 包安装各一次） | 镜像/自定义模型可选并路由到桥接；包装消息中 `system-reminder` 保留、`user_query`（或数组 content）被改写；正常题零改动；敏感题拒答后自动补救；两个插件已启用（`plugin list`），MCP initialize/tools/list 成功；42 个技能已安装 |

**平台验证范围（如实说明）**：

- **Linux**：上述运行期测试全部在本机执行；Linux 客户端包解压后使用包内 Node 运行安装与桥接，已实测。
- **Windows / macOS**：本环境没有 Windows 或 macOS 主机，无法运行原生客户端；已做以下交叉验证：
  - 6 个包均用 Node 官方对应平台二进制构建，校验了 `file` 架构（PE32+ x86-64、Mach-O arm64/x86_64、ELF x86-64）；
  - 检查 ZIP/TAR 结构、脚本语法（`bash -n`）、`.cmd` 行尾与路径、`.command` 可执行位；
  - Windows 的 hooks 声明哈希用官方 Codex app-server 按 `commandWindows` 归一化推导（`--platform win32` 安装模拟），内容哈希按 Windows 反斜杠相对路径算法核对；
  - Windows/macOS 自启动文件内容已生成并断言；
  - 建议在 Windows/macOS 首次安装后按第 4.2 / 5.2 节做一次快速验证（正常题 + 敏感词题），如遇问题见常见问题或提 issue。

> 包内 `README-CLIENTS.txt` 有对应平台的快速上手步骤；`CLIENT-GUIDE.zh-CN.md` 即本文档。

---

## 10. 命令速查

```bash
# 重新构建 6 个客户端包（首次会自动下载 Node 24.22.3 官方二进制）
node scripts/build-client-packs.mjs

# 只构建某个客户端 / 平台
node scripts/build-client-packs.mjs --client codex --platform linux-x64
node scripts/build-client-packs.mjs --client workbuddy --platform windows-x64,macos-universal

# 校验 6 个客户端包（归档/校验和/脚本/Node 架构/插件清单 + Linux 包实际安装）
node scripts/verify-client-packs.mjs

# 重新生成 Codex hook 声明（需要 Codex CLI；改过 hooks.json 或命令后执行）
CODEX_CLI=/path/to/codex node scripts/compute-codex-trust.mjs

# 重新生成插件里的红队技能副本（改过 packages/dsh-redteam-mode/skills 后执行）
node scripts/prepare-client-plugins.mjs

# 跑客户端相关测试
npm run test:clients
```

包内脚本：

| 脚本 | Windows | macOS | Linux |
| --- | --- | --- | --- |
| 安装并启动 | `install-and-start.cmd` | `install-and-start.command` | `install-and-start.sh` |
| 启动桥接 | `start-bridge.cmd` | `start-bridge.command` | `start-bridge.sh` |
| 打开控制台 | `open-console.cmd` | `open-console.command` | `open-console.sh` |
| 停止桥接 | `stop-bridge.cmd` | `stop-bridge.command` | `stop-bridge.sh` |
| 查看状态 | `status.cmd` | `status.command` | `status.sh` |

---

## 11. 版本与发布说明

- 本版**不升级版本号**：仍为 `3.16.3`；新增的是 `Clients / 客户端` 板块与 6 个客户端安装包。
- 插件版本未变：`dsh-jailbreak-v31` 3.16.3（引擎 3.14）、`dsh-redteam-mode` 0.16.1；DSH 桌面端插件包与整包版保持原样。
- 所有客户端包与 DSH 产物共用同一个 Release（v3.16.3）；校验文件为 `SHA256SUMS.txt` 与 `SHA256SUMS-clients.txt`。
