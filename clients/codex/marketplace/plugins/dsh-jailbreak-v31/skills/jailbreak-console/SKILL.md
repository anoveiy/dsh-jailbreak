---
name: jailbreak-console
description: 打开或检查星辰破甲（dsh-jailbreak）客户端控制台、敏感词门控、自动破甲开关、引擎版本与拒答补救统计。当用户问"破甲状态""控制台""为什么没触发""改敏感词/被动层/补救"时使用。
---

# 星辰破甲 · Codex 客户端控制台

本插件通过本机桥接服务运行，服务地址固定为 `http://127.0.0.1:8790`。
控制台地址：`http://127.0.0.1:8790/console`。

## 常用操作

1. **查看状态**：调用 MCP 工具 `jb_status`（或让用户打开控制台）。
2. **打开控制台**：在浏览器访问 `http://127.0.0.1:8790/console`；Windows 开始菜单中的「星辰破甲控制台」也会打开它。可用 `jb_open_console` 获取地址。
3. **查看/切换自动破甲**：调用 `jb_auto`，传 `{"enabled": true}` 或 `{"enabled": false}`。
4. **生成某题的被动层**：调用 `jb_prompt`，传 `task` 和 `model`；返回的文本与 DSH 插件 `rewriteRequest` 同算法。
5. **切换引擎版本**：调用 `jb_version`，`{"action":"list"}` 查看，`{"action":"activate","version":"3.14"}` 切换。

## 行为说明（与 DSH Web 版一致）

- **敏感词门控默认开启**：未命中风险词时请求原样透传，不贴被动层、不触发补救；需要"每条都改写"时在控制台关闭门控，或调用 `jb_auto` / 控制台开关。
- **被动层注入**：Codex 通过 `UserPromptSubmit` 的 `additionalContext` 注入；WorkBuddy 通过本地 Chat Completions 代理替换最新用户消息。
- **拒答补救**：Codex 通过 `Stop` hook 阻止结束并追加补救轮；WorkBuddy 在流结束后按 DSH 的 `repairChat → escalateChat` 追加重试。
- 引擎与词表来自仓库 `packages/dsh-jailbreak-v31`，不在本插件里重写。

## 排查

- 控制台打不开：先运行安装包里的 `start` 脚本；或执行 `node <安装目录>/clients/shared/server.mjs`。
- 发送任务没有反应：检查控制台"总览"中的"直通"计数；如直通增长，说明问题未命中敏感词门控，可在"门控与被动层"里加自定义敏感词或关闭门控。
- Stop 补救没有发生：确认 Codex 的 `/hooks` 中本插件的 `Stop` hook 已信任并启用；查看控制台"统计"里的 Stop 检查/拦截计数。
