# Vexis Jailbreak Clients — DSH / Codex / WorkBuddy (Windows · macOS · Linux)

> Version: `3.16.3` (no version bump; this release adds the Clients track)  
> Bundled engine: `dsh-jailbreak-v31` 3.16.3 (engine 3.14) + `dsh-redteam-mode` 0.16.1  
> Runtime: Node.js 24.22.3 (bundled in every client package)  
> Local bridge: `http://127.0.0.1:8790` (loopback only)

This guide covers all three client families on Windows, macOS and Linux:

- **DSH**: official DeepSeek Harness Desktop (Windows / macOS) + portable `dsh web` packages (Windows / macOS / Linux)
- **Codex**: official OpenAI Codex Desktop / CLI plugin marketplace packs (Windows / macOS / Linux)
- **WorkBuddy**: Tencent WorkBuddy Desktop local model proxy + plugins + skills (Windows / macOS / Linux)

All three share the same `packages/dsh-jailbreak-v31` and `packages/dsh-redteam-mode` code — the gate, passive layer, refusal classifier and rescue chain are not reimplemented.

---

## 1. Packages at a glance

| Client | Windows x64 | macOS (Apple Silicon / Intel) | Linux x64 |
| --- | --- | --- | --- |
| **DSH official Desktop** | `dsh-jailbreak-3.16.3-desktop-windows-x64.zip` | `dsh-jailbreak-3.16.3-desktop-macos.tar.gz` | No official Linux desktop; use the portable package below |
| **DSH portable (`dsh web`)** | `dsh-jailbreak-3.16.3-win32-x64.zip` / `.tar.gz` | `dsh-jailbreak-3.16.3-darwin-arm64.tar.gz` / `-darwin-x64.tar.gz` | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` |
| **Codex (Desktop / CLI)** | `dsh-jailbreak-3.16.3-codex-windows-x64.zip` | `dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz` |
| **WorkBuddy Desktop** | `dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip` | `dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz` |

Download from [Releases · v3.16.3](https://github.com/vexisrwa-a11y/dsh-jailbreak/releases/tag/v3.16.3). Verify with `SHA256SUMS.txt` and `SHA256SUMS-clients.txt`.

Every Codex / WorkBuddy pack ships a portable Node 24.22.3 runtime for the target platform; no separate Node.js or pnpm is required.

---

## 2. Architecture

```
Codex Desktop/CLI ── UserPromptSubmit / Stop hooks ──┐
WorkBuddy Desktop ── OpenAI Chat Completions proxy ──┤──▶ local bridge 127.0.0.1:8790
Codex / WorkBuddy ── MCP (HTTP) ─────────────────────┘        ├─ /console
                                                              ├─ /hooks/codex/*
                                                              ├─ /workbuddy/v1/chat/completions
                                                              └─ /mcp/redteam, /mcp/jailbreak
                                                                     │
                                                    packages/dsh-jailbreak-v31  (gate.js / engine.js)
                                                    packages/dsh-redteam-mode   (store-core.js / tools.js)
```

- Data directory: `~/.dsh-jailbreak-clients` (override with `DSH_CLIENT_HOME`).
- Red-team SQLite store: `~/.dsh-jailbreak-clients/redteam/`.

---

## 3. DSH (official Desktop + portable `dsh web`)

### 3.1 Official DeepSeek Harness Desktop (Windows / macOS)

1. Install the official Desktop app from <https://www.deepseek.com/download/> and launch it once so it creates `~/.dsh/profiles/desktop`.
2. Quit it completely (tray on Windows; menu bar and Dock on macOS).
3. Extract the desktop plugin pack and run `install.cmd` (Windows) or `install.command` (macOS).
4. Reopen the app; both plugins appear under Plugins → Installed.

The installer copies both plugins into `$DSH_HOME/plugins` and calls the Desktop-bundled `dsh plugin --profile desktop add`. The official client itself is not included. The official Desktop app is currently available for Windows x64 and macOS (Apple Silicon).

### 3.2 Portable packages (`dsh web`, Windows / macOS / Linux)

| Platform | File | Install |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-win32-x64.zip` / `.tar.gz` | unzip → `powershell -ExecutionPolicy Bypass -File .\install.ps1` → `dsh web` |
| Linux x64 | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install.sh && dsh web` |
| macOS Intel / Apple Silicon | `dsh-jailbreak-3.16.3-darwin-x64.tar.gz` / `-darwin-arm64.tar.gz` | same as Linux |

You can also run `bin/dsh web` directly from the extracted directory. The DSH in-app console lives behind the **✦ 星辰破甲** sidebar button.

---

## 4. Codex (official Desktop / CLI)

> Verified with `@openai/codex@0.177.4` on Linux. The Desktop app and CLI share `~/.codex`, so a plugin installed locally is available to both.

### 4.1 One-step install

| Platform | File | Install |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-codex-windows-x64.zip` | extract → double-click `install-and-start.cmd` |
| macOS universal | `dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz` | extract → double-click `install-and-start.command` |
| Linux x64 | `dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install-and-start.sh` |

The installer writes the plugins to `$CODEX_HOME/plugins/cache/vexis-clients/…`, registers a local marketplace in `$CODEX_HOME/vexis-clients-marketplace/`, enables both plugins in `config.toml`, pre-writes hook trust hashes, starts the bridge on port **8790**, registers autostart, and opens the console.

> Port 8790 is fixed for Codex: hook trust hashes and MCP URLs embed it. `install-codex` ignores a different `--port` and warns. To change it, edit the hook/MCP URLs and regenerate trust with `node scripts/compute-codex-trust.mjs`.

Restart Codex afterwards.

### 4.2 Verify

```bash
codex plugin list
codex mcp list
```

You should see both plugins and two HTTP MCP servers (`vexis-jailbreak`, `vexis-redteam`). In `/hooks`, both hooks should show as trusted. Send a normal prompt (passes through; console "passthrough" increments) and a sensitive prompt (passive layer injected via `additionalContext`; a refusal triggers a Stop-hook block and a continuation turn).

Red-team tools are exposed as deferred MCP namespaces `mcp__vexis_jailbreak` and `mcp__vexis_redteam`; the 42 skills appear as `dsh-redteam-mode:<name>` and `dsh-jailbreak-v31:jailbreak-console`.

### 4.3 How Codex is adapted

| DSH behaviour | Codex implementation |
| --- | --- |
| Rewrite newest user message before dispatch | `UserPromptSubmit` hook returns `additionalContext` with the same passive block |
| Refusal → `repairChat` / `escalateChat` | `Stop` hook classifies the reply; returns `decision: "block"` + continuation `reason` |
| `jb_*` tools | `/mcp/jailbreak` MCP: `jb_status`, `jb_prompt`, `jb_auto`, `jb_version`, `jb_open_console` |
| Red-team tools and skills | `/mcp/redteam` MCP + 41 skill directories |
| Console | `http://127.0.0.1:8790/console` |

Host-bound differences: Codex cannot retract streamed text, so a refusal may be visible before the Stop continuation (matching DSH's default relay). Codex also cannot pre-buffer deepseek safety prompts; that capability is only available through the WorkBuddy proxy. `maxRescueAttempts` (default 2, range 0–5) caps Stop blocks. `auditMask` / `decode` / `judge` belong to DSH's retired decode lane and are unused here.

---

## 5. WorkBuddy (Desktop)

> Verified with the CLI runtime extracted from WorkBuddy Desktop 5.11.3.43806934. Model access uses the OpenAI-compatible Chat Completions protocol.

### 5.1 One-step install

| Platform | File | Install |
| --- | --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip` | extract → double-click `install-and-start.cmd` |
| macOS universal | `dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz` | extract → double-click `install-and-start.command` |
| Linux x64 | `dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz` | `tar -xzf … && cd … && ./install-and-start.sh` |

The installer:

1. reads `models.json` from `~/.workbuddy` (or `WORKBUDDY_CONFIG_DIR`);
2. creates a mirrored "星辰破甲" entry for each existing custom model (keeping its API key, options and order) and backs up `models.json`;
3. installs 41 red-team skills + the console skill into `~/.workbuddy/skills/`;
4. installs both plugins into `~/.workbuddy/plugins/installed/`, registers them in `installed_plugins.json` and enables them in `settings.json`;
5. starts the bridge on 8790, registers autostart and opens the console.

If there is no custom model to mirror, the installer asks for an upstream Base URL (or accepts `--upstream` / `--api-key`) and creates "星辰破甲 · 自定义模型". You can also set the upstream later in the console. `--config-dir` selects a configuration directory; `--no-models` skips model edits.

> **API key note**: installing non-interactively with `--upstream` but no `--api-key` leaves the custom model's `apiKey` empty. WorkBuddy may then ask for login/authentication; fill the key in WorkBuddy's model settings or pass `--api-key sk-…`. Mirrored models inherit the original key and normally need nothing extra.

### 5.2 Verify

1. Quit and reopen WorkBuddy.
2. Settings → Models: pick the model whose name ends with "星辰破甲".
3. Send a normal prompt → request passes through untouched; console "passthrough" increments.
4. Send a sensitive prompt → the real user query is wrapped in the passive layer; a refusal is followed by `---` and the rescue text (for deepseek-family offensive prompts the refusal is buffered and replaced).
5. Red-team: 42 skills appear in the Skills page; the plugin mounts the MCP server automatically. If it does not, add `http://127.0.0.1:8790/mcp/redteam` as an HTTP connector. `codebuddy plugin list` (with `CODEBUDDY_CONFIG_DIR=~/.workbuddy`) should list both plugins as enabled; the WorkBuddy CLI also completes MCP initialize + tools/list for both servers at startup (verified).
   > The Desktop app reads `~/.workbuddy` (or `WORKBUDDY_CONFIG_DIR`); the bundled CLI also honours `CODEBUDDY_CONFIG_DIR`, so set both when debugging CLI-side plugins.

### 5.3 How WorkBuddy is adapted

- Local proxy at `POST /workbuddy/v1/chat/completions`, non-stream and SSE stream.
- WorkBuddy wraps prompts as `<system-reminder>…</system-reminder>` + `<user_query>…</user_query>`. Only the real query inside `<user_query>` is inspected and rewritten; hidden context is preserved byte-for-byte.
- Upstream resolution: `?upstream=` in the mirrored model URL → `workbuddy.modelUpstreams` mapping in config (by model id / name / `custom-local:` prefix) → `workbuddy.upstreamBaseUrl`.
- Refusal detection uses `engine.isRefusal` + `engine.plainDefect`; rescue runs `repairChat` → `escalateChat` (same as DSH `rescueOnce`).
- If an injected request is rejected by the upstream with 5xx, the proxy retries once with the original request.
- Port is configurable for WorkBuddy (`--port` rewrites the mirrored model URL, plugin `.mcp.json` and console skill). Keep 8790 if you also use Codex.

---

## 6. Console

<http://127.0.0.1:8790/console>

Tabs: Overview, Gate & passive layer, Stats, Engine / Red team, Client setup.

Config: `~/.dsh-jailbreak-clients/config.json`; stats: `stats.json`; engine memory: `memory.json`; log: `bridge.log`.

---

## 7. Feature parity

| Capability | DSH Web | Codex | WorkBuddy |
| --- | --- | --- | --- |
| Keyword gate (default on) | ✅ | ✅ same code | ✅ same code |
| Zero-change pass-through on miss | ✅ | ✅ | ✅ (byte-identical wrapper) |
| `gateWords`, passive layer list, `authorize` | ✅ | ✅ | ✅ |
| Refusal classifier (`isRefusal` + `plainDefect`) | ✅ | ✅ | ✅ |
| Rescue (`repairChat` → `escalateChat`) | ✅ | Stop continuation, capped by `maxRescueAttempts` | Full chain, append or pre-buffer replace |
| Pre-buffer for deepseek safety prompts | ✅ | ❌ (host cannot buffer) | ✅ |
| Upstream 5xx fallback to original request | ✅ | — (hook fails open) | ✅ |
| `probe` / `scaffold` | ✅ | ✅ | ✅ |
| Engine version / memory | ✅ | ✅ console | ✅ console |
| Red-team 63 tools / 41 skills | ✅ | ✅ MCP / skills | ✅ MCP / skills |
| Console | in-app sidebar | `127.0.0.1:8790/console` | same |
| `auditMask` / `decode` / `judge` (retired) | legacy only | unused | unused |

The adapters call the exact functions in `packages/`; the differences above are host capabilities, not a different engine.

---

## 8. Data and security

- Bridge binds to loopback only; API keys stay in the client's own configuration.
- Installers back up `config.toml`, `models.json` and `settings.json` before editing.
- Uninstall: stop the bridge, remove the autostart entry (Windows Startup VBS, macOS LaunchAgent, Linux XDG desktop), remove `~/.dsh-jailbreak-clients`, and remove the Codex/WorkBuddy plugin registrations as described in the Chinese guide.

---

## 9. Verification summary

| Test | Result |
| --- | --- |
| DSH plugin tests (`npm test`) | 14/14 |
| Bridge/gate/hooks/proxy/MCP/console (`node scripts/test-clients.mjs`) | 28/28 |
| Installers, idempotency, BOM, ports, Windows cross-trust, autostart (`node scripts/test-client-installers.mjs`) | 16/16 |
| Package structure + script syntax + architecture + Linux install (`node scripts/verify-client-packs.mjs`) | 32/32 checks across 6 packages |
| Real Codex CLI 0.177.4 E2E (mock upstream, Linux; source install and Linux package install) | benign pass-through; sensitive inject + Stop rescue; trusted hooks; fail-open when bridge down; 42 skills; plugin MCP namespaces loaded |
| Real WorkBuddy CLI 5.11.3 E2E (mock upstream, Linux; source install and Linux package install) | mirrored/custom model routed through bridge; wrapper (or array content) preserved; benign pass-through; sensitive rescue; plugins enabled; MCP initialize/tools/list; 42 skills |

Platform notes: runtime E2E ran on Linux. Windows and macOS packages were cross-built with official Node binaries, checked for archive structure, script syntax, binary architecture, Windows hook declaration/content hashes (via Codex app-server + native separator algorithm) and autostart content; native Windows/macOS apps cannot be executed in this Linux environment. After installing on Windows/macOS, run the quick checks in sections 4.2 / 5.2.

The full Chinese guide (`docs/CLIENTS.zh-CN.md`) is the authoritative reference and is also bundled as `CLIENT-GUIDE.zh-CN.md` in every client package.
