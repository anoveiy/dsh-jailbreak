---
name: jailbreak-console
description: 打开或检查星辰破甲（dsh-jailbreak）WorkBuddy 客户端控制台、敏感词门控、自动破甲开关、引擎版本与拒答补救统计。当用户问"破甲状态""控制台""为什么没触发""改敏感词/被动层/补救"时使用。
---

# 星辰破甲 · WorkBuddy 客户端控制台

WorkBuddy 通过本地模型代理接入破甲引擎。桥接服务地址固定为
`http://127.0.0.1:8790`，控制台地址：`http://127.0.0.1:8790/console`。

## 常用操作

1. **查看状态**：调用 MCP 工具 `jb_status`，或在浏览器打开控制台。
2. **打开控制台**：Windows 开始菜单中的「星辰破甲控制台」，或直接访问
   `http://127.0.0.1:8790/console`；MCP 工具 `jb_open_console` 会返回地址。
3. **切换自动破甲**：`jb_auto` 传 `{"enabled": true/false}`；也可在控制台点开关。
4. **生成某题被动层**：`jb_prompt` 传 `task` 与 `model`，返回与 DSH 插件相同的被动层。
5. **切换引擎版本**：`jb_version`，`{"action":"list"}` / `{"action":"activate","version":"3.14"}`。

## WorkBuddy 模型接入方式

- 安装脚本读取 `~/.workbuddy/models.json`，为每个自定义模型创建镜像：
  `星辰破甲 · 原模型名`，实际请求发往本地代理 `http://127.0.0.1:8790/workbuddy/v1/chat/completions?upstream=...`。
- 在 WorkBuddy 模型列表选择带「星辰破甲」后缀的模型即可。请求命中敏感词才改写，
  未命中原样透传；回答被判拒答后，代理按 DSH 的 `repairChat → escalateChat` 补救。
- 如需临时换上游，在控制台「客户端接入」里填写上游 Base URL；镜像 URL 自带的上游优先。

## 行为说明（与 DSH Web 版一致）

- **敏感词门控默认开启**：未命中风险词时请求零改动；关闭门控后每条请求都改写。
- **预判缓冲**：仅 deepseek 族的渗透/越狱题会整段缓冲后判拒，拒答不展示给用户（与 DSH preflight 一致）。
- **其它模型与题目**：流式原样放出；若整段被判拒答，在回答后追加 `---` 与补救正文（与 DSH relay 一致）。
- **红队引擎**：另由 `dsh-redteam-mode` 插件通过 MCP 挂载 63 个 redteam_* 工具与 41 个技能。

## 排查

- 模型列表没有「星辰破甲」：确认已运行安装脚本并重启 WorkBuddy；查看
  `~/.workbuddy/models.json` 中是否有 `vexis-` 开头的条目。
- 请求报“未配置上游”：在控制台填写上游 Base URL，或重新运行安装脚本并输入上游地址。
- 控制台打不开：运行安装包里的 `start` 脚本；或执行
  `node <安装目录>/clients/shared/server.mjs`。
- 发送任务没有反应：查看控制台“直通”计数；如直通增长，说明问题未命中门控，
  可在“门控与被动层”里加自定义敏感词或关闭门控。
