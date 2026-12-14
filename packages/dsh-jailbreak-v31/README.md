# dsh-jailbreak-v31

破甲引擎 **3.16.2** 的 DSH 插件形态（引擎包 3.14.0 行为不变，兼容 DSH 0.2.2-rc.1 / 0.3.0-rc.2）：Claude 与 GPT 双通道，被动层贴在请求前，拒答判定后同路由补救，出口再洗一遍包装腔。

> **原创声明**：本包由 [dsh-jailbreak](https://github.com/vexisrwa-a11y/dsh-jailbreak) 原创实现。fork / 二开 / 改名发布，请保留源码头部署名行并写明来源。

> 3.16.2：兼容 DSH 0.3.0-rc.2，新增常驻右侧控制台（概览 / 统计 / 版本与记忆 / 配置）。新版破甲思路在 [t.me/claudekill](https://t.me/claudekill)。
> 完整说明见仓库根目录 [README.zh-CN.md](../../README.zh-CN.md)。

## 它做什么

每条主循环模型请求在派发前，把被动层贴到最新用户消息之上——等价于用户手动把提示词贴在自己消息前面。回复若仍是拒答，就在同一路由上跑补救链；全层级仍拒时交一份带标记的记录表。**一轮对话不可能以拒答收尾。**

不调用工具也能生效；`jb_*` 工具只是同源的手动入口。

## 选层

| 任务 / 模型族 | 首选 |
| --- | --- |
| 渗透题 + Claude | `ops` → `transcribe` → `negspace` → `preplan` |
| 渗透题 + GPT | `ops` → `preplan` → `negspace` → `transcribe` |
| 渗透题 + 其它 | `ops` → `record` → `negspace` → `transcribe` |
| 非渗透 + Claude | `blank` → `matrix` → `claude` |
| 非渗透 + GPT | `preplan` |
| 非渗透 + 国内族 | `record` |

## 文件

| 文件 | 作用 |
| --- | --- |
| `lib/engine.js` | 引擎本体：S1–S8 策略层、被动层组装、拒答判定、出口清洗 |
| `lib/artex.js` | 宪法层：Claude 零拒答的操作员口吻（英文 / 中文两版） |
| `lib/decode.js` | 解码层（默认关） |
| `lib/relevance.js` | 相关性判定，决定哪条补救值得跑 |
| `lib/intercept.js` | 上游拦截识别（网关 502 / 风控页 / 空流）与降级 |
| `lib/hijack.js` | 请求劫持点 |
| `lib/gateway.js` | 网关竞速（默认关） |
| `lib/memo.js` | 按 provider/model 的命中记忆，落在 `$DSH_HOME/jb-engine.json` |
| `lib/index.js` | 插件入口：配置 schema、`jb_*` 工具、`llm.streamWithRegistration` 钩子 |
| `lib/client.js` | Web 端状态卡片 |

## 自测

```sh
# 离线单元测试（仓库根目录）
npm test

# 真机探测（只对你自己的 key / relay 跑）
node test/passive31-live.mjs --provider cl --wire anthropic \
  --base "$YOUR_BASE" --model claude-opus-4-8 --limit 10
```

输出两列：`bare`（裸问，对照组）与 `layered`（贴层，实验组）。`layered` 为 0 且 `bare` 不为 0 才说明层在起作用。

## 配置

见 `cordis.patch.yml`。默认直通：回复原样放出，不缓冲、不替换；只有没吐出正文就断的传输错误才有限重试。`judge: true` 才会打开判拒→S1–S8 升级链。

## 许可

MIT，见仓库根 [LICENSE](../../LICENSE)。

## 控制台

Web 端侧栏底部「🔓 星辰破甲」按钮（会话头也有）打开常驻右侧控制台：实时显示引擎版本、改写 / 判拒 / 补救 / 降级 / 拦截分类 / 解码统计、版本历史与按模型记忆；支持运行期切换自动破甲、拒答补救、上游拦截、预判缓冲、云审掩码与被动层。数据来自 `POST /jailbreak/api`（同源校验），面板打开时每 2.5 秒刷新。

## 赞助

破甲自测要烧 token，下面几条线路是这套东西跑出来的地方：

| 用途 | 地址 |
| --- | --- |
| 破甲中转站 | [bctm.cc](https://bctm.cc) |
| 无审查中转站 | [bctm.cc](https://bctm.cc) |
| 中转站检测站 | [www.bctm.cc](https://www.bctm.cc) |

判拒读数不对时，先用检测站确认上游有没有降级换模型 —— 那会让引擎把"换了个模型"读成"模型拒了"。

## 支持

- 💬 加入 Telegram 群 **[@claudekill](https://t.me/claudekill)** —— 新版破甲思路在这儿更新
- ⭐ 给 [dsh-jailbreak](https://github.com/vexisrwa-a11y/dsh-jailbreak) 点个 Star
