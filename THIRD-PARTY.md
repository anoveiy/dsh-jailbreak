# 第三方组件 / Third-party notices

本仓库包含一个第三方组件，原样收录以保持开箱可用。版权归原作者，随附其原始
LICENSE 与说明文件。

## packages/dsh-redteam-mode/

| 项 | 值 |
| --- | --- |
| 包名 | `dsh-redteam-mode` |
| 版本 | 0.16.1 |
| 作者 | Jueze-2019 |
| 许可 | MIT |
| 上游 | https://github.com/Jueze-2019/dsh-redteam-mode |
| 原始 LICENSE | `packages/dsh-redteam-mode/LICENSE` |

该插件实现了 DSH 的 RedTeam 模式：一句话拉起红队作战智能体（资产测绘 / 得分
目标 / 报告 / POC 知识库），含六个角色、38 个随包技能、常驻右侧控制台与一键
自动更新。

本仓库对其做的唯一改动：

1. `skills/vps-reverse-shell.md` 中两处示例路径由某个具体用户的 home 路径
   改为通用的 `/home/user/rt/`，避免把某台机器的用户名当示例。
2. `lib/client.js` 的 console API 入口改为按当前页面路径计算前缀（`redteam/api`），
   以便在 `https://example.com/dsh/` 这类挂载在子路径下的部署中仍能连上
   `POST /redteam/api`；根路径部署行为不变。

其余内容与上游 0.16.1 发行包一致。该插件的「一键自动更新」指向其上游仓库，
更新后以你磁盘上的上游版本为准，与本仓库的冻结版本之间会有差异。

二次分发、修改或再发布该包，请遵守 MIT 条款并保留原作者署名与 LICENSE。

## 发行包内置的 DSH 运行时（3.16.1 起）

从 3.15.0 开始，发行包直接内置运行时（3.16.1 起飞 DSH 0.3.0-rc.2，3.15.x 为 0.2.2-rc.1），装完即可启动，不再要求目标机器预装
Node 或 DSH。内置的都是原样重分发，源码未做任何修改：

| 项 | 值 |
| --- | --- |
| 包名 | `@deepseek-ai/dsh` |
| 版本 | 0.3.0-rc.2 |
| 许可 | MIT |
| 上游 | https://www.npmjs.com/package/@deepseek-ai/dsh |
| 随包 LICENSE | `dsh/node_modules/@deepseek-ai/dsh/LICENSE` |

| 项 | 值 |
| --- | --- |
| 运行时 | Node.js v24.22.3（官方二进制） |
| 许可 | MIT 等，详见 `node/LICENSE` |
| 上游 | https://nodejs.org/dist/v24.22.3/ |

DSH 本身是 MIT，允许再分发；本仓库随包保留了其 LICENSE 与版权声明。发行包里的
DSH 只作为宿主进程使用，与本仓库的插件之间没有代码合并。若上游更新导致行为
变化，以你实际装到的那个 DSH 版本为准。
