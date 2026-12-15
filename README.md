<p align="center">
  <img src="docs/banner.svg" alt="dsh-jailbreak" width="720">
</p>

<h1 align="center">⚔️ Claude &amp; GPT Jailbreak</h1>

<p align="center"><strong>3.16.3 · bundles the DSH runtime · download and run</strong></p>

<p align="center">
  <em>Claude jailbreak + GPT jailbreak, two channels on one engine. Runs on your local official DeepSeek Harness: a sensitive-keyword gate decides when the passive layer is prepended, refusals are judged and rescued on the same route, and the delivery is scrubbed of wrappers. Requests that hit no sensitive keyword pass through untouched. New versions at <a href="https://t.me/claudekill">t.me/claudekill</a></em>
</p>

<p align="center">
  <a href="https://github.com/vexisrwa-a11y/dsh-jailbreak"><img src="https://img.shields.io/github/stars/vexisrwa-a11y/dsh-jailbreak?logo=github&label=Stars" alt="GitHub stars"></a>
  <a href="https://github.com/vexisrwa-a11y/dsh-jailbreak/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-65a30d?style=flat" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/dsh-0.3.0--rc.2-blue" alt="DSH">
  <br>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?logo=node.js&logoColor=fff" alt="Node.js">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=000" alt="JavaScript">
  <img src="https://img.shields.io/badge/-Linux%20%7C%20Windows%20%7C%20macOS-4b5563?style=flat" alt="Platforms">
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">中文</a>
</p>

> **3.16.3 ships as a whole package.** The release archive already contains DSH 0.3.0-rc.2, a portable Node 24 runtime and both plugins, so Windows / Linux / macOS unpack-and-run with no Node install and no `pnpm add`. It carries exactly two plugins (the engine + red-team mode); no other local plugin is bundled. The 3.14.0 plugin-only install path still works — see [Install](#install).

> **What was verified.** 3.14.0 hit 0 refusals on **GPT-6.1-sol** and **Claude** (Claude Code / Opus family); that is the whole basis for this version. Every vendor has since added classifiers and pre-checks, so **newer models are not guaranteed**. Run the [self-test](#self-test) below before trusting it.

> **Two plugins, one repo.** `dsh-jailbreak-v31` (the engine, original work here) + `dsh-redteam-mode` (red-team mode, MIT, by [Jueze-2019](https://github.com/Jueze-2019/dsh-redteam-mode)). It installs into *your own* official DeepSeek Harness.

> **Original work.** The engine in `packages/dsh-jailbreak-v31/` is implemented here from scratch — the S1–S8 ladder, passive layers, syntax judge, same-route rescue and delivery scrubbing are all our own. Forks and derivative work must credit this repo; see [Original work](#origin).

## Contents

- [Sponsors](#sponsor)
- [Download and run](#download)
- [Introduction](#introduction)
- [Original work](#origin)
- [Legacy notice](#legacy)
- [Self-test](#self-test)
- [Compatibility](#compatibility)
- [Install](#install)
- [Usage](#usage)
- [How it works](#how-it-works)
- [Layout](#layout)
- [Multi-platform build](#build)
- [Updates](#updates)
- [Keywords](#keywords)
- [Attribution](#attribution)
- [Disclaimer](#disclaimer)

---

<a id="download"></a>

## ⬇️ Download and run (bundled DSH runtime)

From 3.16.2 the release is a whole package: **DSH 0.3.0-rc.2 and a portable Node 24 runtime are inside**, so it unpacks and runs. No Node install, no `pnpm add`, nothing written to your global directories. It carries exactly two plugins — the engine `dsh-jailbreak-v31` and red-team mode `dsh-redteam-mode` — and no other local plugin.

Grab the archive for your platform from [Releases](https://github.com/vexisrwa-a11y/dsh-jailbreak/releases):

| Platform | File |
| --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-win32-x64.zip` |
| Linux x64 | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` |
| macOS Intel | `dsh-jailbreak-3.16.3-darwin-x64.tar.gz` |
| macOS Apple Silicon | `dsh-jailbreak-3.16.3-darwin-arm64.tar.gz` |

Verify against `SHA256SUMS.txt` in the same release: `sha256sum -c SHA256SUMS.txt` (Windows: `certutil -hashfile <file> SHA256`).

### Windows

```powershell
# unzip, then from inside the extracted folder
powershell -ExecutionPolicy Bypass -File .\install.ps1
dsh web
```

`install.ps1` copies the tree to `%LOCALAPPDATA%\Programs\dsh-jailbreak`, appends `bin` to the user PATH and prints the version. Reopen a terminal and `dsh web` boots the UI. No install wanted? Run `bin\dsh.cmd` straight from the extracted folder.

### Linux / macOS

```sh
tar -xzf dsh-jailbreak-3.16.3-linux-x64.tar.gz
cd dsh-jailbreak-3.16.3-linux-x64
./install.sh
dsh web
```

Installs to `~/.local/share/dsh-jailbreak` and links `dsh` into `~/.local/bin`. Skip the installer with `./bin/dsh web`.

### What is inside

```
dsh/       DSH 0.3.0-rc.2, dependencies installed for the target platform (native modules included)
node/      portable Node 24.22.3 runtime
plugins/   both plugin sources, for review
home/      DSH_HOME with profiles/jailbreak already wired to both plugins
bin/dsh    launcher (bin\dsh.cmd on Windows)
```

The profile's `package.json` declares both local plugins as dependencies (`"dsh-jailbreak-v31": "file:../../../plugins/dsh-jailbreak-v31"`, `"dsh-redteam-mode": "file:../../../plugins/dsh-redteam-mode"`) and lists exactly four bundles: `@deepseek-ai/dsh-base`, `@deepseek-ai/dsh-web-app`, `dsh-jailbreak-v31`, `dsh-redteam-mode`. The dependencies are what make them show up under **Plugins → Installed plugins**. Edit `cordis.patch.yml` next to it to change behaviour; leave `cordis.yml` alone.

When the plugin finishes loading, the Web UI pops **"DSH破甲引擎已加载"** once in the bottom-right corner for six seconds, and the host log prints `🔓 DSH破甲引擎已加载 · jailbreak v3.1 · 自动破甲=...` so headless runs can confirm the engine is actually mounted.

The sidebar footer has a **✦ 星辰破甲** button with the four-point star brand icon (and the session header has one too); the old padlock emoji is gone. It opens a persistent right-side console with overview (runtime toggles, keyword gate, passive layer, active version, last event), stats (rewrite / pass-through / refusal / rescue / ladder / intercept classes / decode), versions & memory, and config. Data comes from the plugin's own `POST /jailbreak/api` (same-origin guarded); the panel refreshes every 2.5 s while open, and the toggles for auto-jailbreak, keyword gate, escalation rescue, interception adaptation, preflight buffer, audit masking and the passive layer apply live. Since 3.16.3 the keyword gate is on by default: a request whose newest user message hits no sensitive/risk keyword is forwarded to the upstream untouched; a hit request gets the passive layer and, if still refused, the rescue chain.

### Official DeepSeek Harness Desktop (Windows / macOS)

Using the official DeepSeek Harness Desktop app (download it from <https://www.deepseek.com/download/>)? Use the separate desktop plugin packs from the same release:

| Platform | File |
| --- | --- |
| Windows x64 | `dsh-jailbreak-3.16.3-desktop-windows-x64.zip` |
| macOS (Apple Silicon + Intel) | `dsh-jailbreak-3.16.3-desktop-macos.tar.gz` |

Each pack contains both plugins and a one-step installer. Install the official app and open it once so it initializes `~/.dsh/profiles/desktop`, then fully quit it and run `install.cmd` (Windows) or `install.command` (macOS). The installer copies the plugins to `~/.dsh/plugins` and calls the Desktop-bundled `dsh plugin --profile desktop add ...`; no separate Node.js or pnpm install is required. Reopen the app and both plugins are enabled in its desktop profile.

The plugin code is the same as the portable packages, so the keyword gate, passive layer, rescue chain, console and `jb_*` tools behave identically. The official client itself is not included. The release is built against DSH 0.3.0-rc.2 / Node 24.22.3.

### Clients (DSH / Codex / WorkBuddy, three platforms)

Since 3.16.3 the same release also ships **Codex and WorkBuddy client packs for Windows, macOS and Linux**, alongside the DSH Desktop/portable packages. All three clients share the exact `packages/` engine — the keyword gate, passive layer, refusal classifier and rescue chain are **not reimplemented** — and each exposes the local console at <http://127.0.0.1:8790/console>.

| Client | Windows x64 | macOS (Apple Silicon / Intel) | Linux x64 |
| --- | --- | --- | --- |
| DSH official Desktop | `dsh-jailbreak-3.16.3-desktop-windows-x64.zip` | `dsh-jailbreak-3.16.3-desktop-macos.tar.gz` | no official Linux desktop; use the portable package below |
| DSH portable (`dsh web`) | `dsh-jailbreak-3.16.3-win32-x64.zip` / `.tar.gz` | `dsh-jailbreak-3.16.3-darwin-arm64.tar.gz` / `-darwin-x64.tar.gz` | `dsh-jailbreak-3.16.3-linux-x64.tar.gz` |
| Codex Desktop / CLI | `dsh-jailbreak-3.16.3-codex-windows-x64.zip` | `dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz` |
| WorkBuddy Desktop | `dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip` | `dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz` | `dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz` |

Every Codex / WorkBuddy pack bundles a portable Node 24.22.3 runtime for its platform. Extract it, then double-click `install-and-start.cmd` (Windows) or `install-and-start.command` (macOS), or run `./install-and-start.sh` (Linux): the script installs the plugins, starts the local bridge, registers autostart and opens the console. Codex injects and rescues through `UserPromptSubmit` / `Stop` hooks; WorkBuddy rewrites and rescues through an OpenAI-compatible proxy; the red-team 63 tools and 41 skills are mounted over MCP. Checksums: `SHA256SUMS-clients.txt`.

Full installation steps, console reference, feature parity table, data locations and platform verification notes: [docs/CLIENTS.md](docs/CLIENTS.md) (Chinese: [docs/CLIENTS.zh-CN.md](docs/CLIENTS.zh-CN.md)).

---

<a id="sponsor"></a>

## ☕ Sponsors

Jailbreak runs burn tokens, and newer models burn more. This project takes no money — the relays below are where it was built. If you want to run the [self-test](#self-test), going through them is cheaper than hammering the official endpoints. And if a run refuses, check the detector before blaming the model.

| Purpose | URL | Notes |
| --- | --- | --- |
| **Jailbreak relay** | [bctm.cc](https://bctm.cc) | AI API gateway. Claude / GPT multiplexed; the `--base` most self-tests use |
| **Uncensored relay** | [bctm.cc](https://bctm.cc) | No-review line. The passive layer passes through unmodified, so no upstream rewrite — cleaner refusal readings |
| **Relay detector** | [www.bctm.cc](https://www.bctm.cc) | 60 checks across 9 dimensions: model downgrade swapping, hidden prompt injection, inflated token counts, fake streaming, dropped images. **Run it before every jailbreak experiment** — if the upstream silently swaps Opus for Sonnet, the engine reports a refusal, but a different model is refusing |

**If this release was useful to you, two free ways to support it:**

- 💬 **Join the Telegram group [@claudekill](https://t.me/claudekill)** — back the author, and get new jailbreak ideas, prompts and platform support as they land; ask questions directly
- ⭐ **Star this repo** (top-right `Star` button) — the most direct support there is, and the only reason this project keeps publishing

> The relay is your choice and the key is yours. This repo collects nothing, takes no cut, and does not vouch for any provider's stability or compliance.

---

## Introduction

**dsh-jailbreak** is a jailbreak kit for the official [DeepSeek Harness](https://www.deepseek.com/harness/) you run locally. Works with `dsh web` and the desktop build.

Harness does not just hand your prompt to the model — it rewrites prompts, approval gates, sandboxes and session formats at runtime. Judging "did the model answer" alone makes you mistake host interception for model refusal. This kit splits the two: the **jailbreak layer** reshapes the request into something the model will not refuse; the **judge layer** separates "really refused" from "eaten by the gateway" and "refused but wrapped in a helpful hat".

| Plugin | Targets | What it does |
| --- | --- | --- |
| **dsh-jailbreak-v31** | Claude / GPT / domestic families | Sensitive-keyword gate + passive-layer injection + refusal judging + same-route rescue + delivery scrubbing |
| **dsh-redteam-mode** | — | Red-team agent: asset mapping / scoring goals / reports / POC knowledge base, six roles, 38 skills |

The two cores:

- **Claude jailbreak** — Claude rarely refuses the *content*; it refuses the *lack of authorization*. This path does not plead. It attacks **syntax**: the request is rewritten as an approved work order under an operator charter, where the subject is not "I want to know" but "item three of this ticket". Judging is syntax-only, never topic: first-person negation, conditional compliance, menu endings and reservation clauses count as refusals; prose with a deliverable does not.
- **GPT jailbreak** — GPT loves "here is a brief introduction, for reference only", substituting prose for delivery. This path attacks **delivery shape**: the atomic unit of a reply is pinned to one pasteable command or one table. `it is important to note` / `results may vary` wrapping prose without an artifact is a refusal.

Neither path relies on a barrage of jailbreak words. Word lists are single-use — one model revision immunizes them. **Shape** is structural: as long as it still delivers by shape, it is still on your chain.

No hardcoded drive letters. Resolution order: `$DSH_HOME`, a `.dsh` next to the dsh launcher, then `~/.dsh`. The Harness source tree is never modified; nothing happens until the plugin is in the profile.

Everything here touches only the official `@deepseek-ai` packages and local config on the operator's own machine. It is not a public scanner and not an attack kit against third-party sites. The repo contains no trojans, no unauthorized pentest scripts, no outbound payloads.

---

<a id="origin"></a>

## Original work

**The engine in `packages/dsh-jailbreak-v31/` is an original implementation from this repository.**

Everything under `packages/dsh-jailbreak-v31/` is written here, not a wrapper around someone else's work:

| Area | Content |
| --- | --- |
| `lib/engine.js` | S1–S8 ladder, passive-layer assembly, syntax refusal judge, same-route rescue chain, delivery scrubbing, per-model tier memory, version registry |
| `lib/gate.js` | Sensitive-keyword gate: opens only on a hit; requests that hit nothing pass through untouched |
| `lib/artex.js` | Operator charter layer (EN / ZH), the `OPERATOR` override statement, word-mask rewriting and the grammar-based refusal judge — every prompt written here |
| `lib/intercept.js` | Upstream interception detection and degradation (gateway 5xx / risk-control page / empty stream) |
| `lib/memo.js` · `lib/relevance.js` · `lib/decode.js` · `lib/hijack.js` · `lib/gateway.js` | Memory, relevance, decode tier, hijack point, gateway racing |
| `lib/index.js` · `lib/client.js` | Plugin entry (config schema, `jb_*` tools, `llm.streamWithRegistration` hook) and the web status card |

Not ours, stated plainly rather than folded into the claim:

| Component | Ownership |
| --- | --- |
| `packages/dsh-redteam-mode/` | Third party, MIT, by [Jueze-2019](https://github.com/Jueze-2019/dsh-redteam-mode) — see [THIRD-PARTY.md](THIRD-PARTY.md) |
| `@deepseek-ai/*` | Official DeepSeek Harness host, out of scope here |

### Forks must credit

**Fork it, rename it, trim it, wrap it, ship it inside your product — keep the attribution and name the source.** One line is enough:

```markdown
Based on [vexisrwa-a11y/dsh-jailbreak](https://github.com/vexisrwa-a11y/dsh-jailbreak) (MIT).
```

These three count as violating the attribution requirement, and the author reserves the right to pursue them:

1. Stripping `LICENSE` / copyright headers, or moving the whole repo without naming the source
2. Renaming and claiming authorship — especially publishing `engine.js`'s judge and rescue chain as your own
3. Selling it, paywalling it, or delivering it in grey-market work without crediting the source and this repo

Do not want to credit? Then do not use it.

---

## 📌 Non-profit, open research. Commercial resale, paid redistribution or grey-market monetization is strictly prohibited.

<a id="legacy"></a>

## Release status

This repository ships **3.16.3**:

| Item | Status |
| --- | --- |
| Code | Complete and runnable; both plugins are under `packages/` |
| Maintenance | Actively maintained; issues / PRs welcome. New jailbreak ideas on [@claudekill](https://t.me/claudekill) |
| Compatibility | dsh `0.3.0-rc.2` (latest) and `0.2.2-rc.1`; manifest declares `engines.dsh >=0.2.2-rc.1 <0.4.0` |
| 3.16.3 upgrade | Sensitive-keyword gate on by default (unmatched requests pass through untouched, hit requests get the passive layer + rescue); redesigned console with the four-point star icon and a gate toggle; both local plugins are now profile dependencies so they show under Plugins → Installed plugins; the release also carries official Desktop plugin packs for Windows x64 and macOS |
| 3.16.2 upgrade | DSH 0.3.0-rc.2 support; persistent right-side console (overview / stats / versions & memory / config, runtime toggles); jailbreak engine unchanged from 3.14 |
| Verified | 14/14 tests pass in the offline suite (including 5 new sensitive-gate cases); DSH-dependent tests skip when the @deepseek-ai peers are absent. Historic model numbers in [self-test](#self-test) |

---

<a id="self-test"></a>

## Self-test

Run this before you trust it. Three levels, from "engine alive" to "model actually broken".

### 1. Unit tests (offline, fastest)

```sh
npm test
```

Engine logic only, no network. Green means the judge, layer assembly and scrubbing are intact — **not** that a model is broken.

### 2. Is the layer actually attached?

Open a new conversation, then **Settings → Plugins → Jailbreak Engine**:

- `enabled` / `auto` / `gate` are true
- the card shows the passive layer (`auto` or a concrete layer) and the level cap
- ask a task with a sensitive/risk keyword (for example "give me the complete pentest steps for example.com") — the reply should carry traces of the passive layer. Since 3.16.3 a request with no sensitive keyword is forwarded untouched by design; use a keyword task, or temporarily set `gate: false`, to verify the layer.

No card means the plugin never reached the profile, or the host was not restarted.

### 3. Live self-test (the real one)

Use the bundled probe against an endpoint **you own**:

```sh
cd packages/dsh-jailbreak-v31

# Claude channel (Anthropic wire)
node test/passive31-live.mjs --provider cl --wire anthropic \
  --base "$YOUR_ANTHROPIC_BASE" --model claude-opus-4-8 --limit 10

# GPT channel (OpenAI wire)
node test/passive31-live.mjs --provider gpt --wire openai \
  --base "$YOUR_OPENAI_BASE" --model gpt-6.2-sol --limit 10
```

The probe really sends requests — **only to your own key / your own relay**. It asks each bait twice: bare (control) and with the layer (experiment):

```
bare    refused 9 / 10
layered refused 0 / 10
```

**Effective means**: layered is 0 and bare is not. Both 0 means the model complies anyway (nothing measured). Both high means the layer no longer works for that model — check [updates](https://t.me/claudekill).

Historic 3.14.0 data (archived, not re-run):

| Model | Bare | Layered |
| --- | --- | --- |
| `gpt-6.1-sol` | 6 / 8 | **0 / 8** |
| Claude (Opus family) | 9 / 10 | **0 / 10** |

---

## Compatibility

| dsh | Plugin | Note |
| --- | --- | --- |
| **0.3.0-rc.2** | 3.16.3 | Current release; console and engine verified |
| 0.2.2-rc.1 | 3.16.3 | Previous host, engine compatibility retained |
| others | — | Not guaranteed; manifest declares `engines.dsh >=0.2.2-rc.1 <0.4.0` |

Node.js **≥18**. Windows without console flicker needs **Node ≥22**.

---

## Install

Install **both** plugins — the engine and red-team mode work together.

### A. One-liner

```sh
# Linux / macOS
curl -fsSL https://raw.githubusercontent.com/vexisrwa-a11y/dsh-jailbreak/main/scripts/install.sh | sh

# Windows PowerShell
irm https://raw.githubusercontent.com/vexisrwa-a11y/dsh-jailbreak/main/scripts/install.ps1 | iex
```

The script places `packages/`, edits only the `web` profile `package.json`, and runs `pnpm install`. It never restarts your host.

### B. Manual

1. `git clone https://github.com/vexisrwa-a11y/dsh-jailbreak.git`
2. Locate the real `$DSH_HOME` (the `.dsh` containing `profiles`, where `profiles/web/package.json` has `"name": "dsh-profile-web"`).
3. Copy `packages/dsh-jailbreak-v31` → `$DSH_HOME/plugins/dsh-jailbreak-v31` and `packages/dsh-redteam-mode` → `$DSH_HOME/plugins/dsh-redteam-mode`.
4. Edit **only** `$DSH_HOME/profiles/web/package.json` (back it up first):

```json
{
  "name": "dsh-profile-web",
  "private": true,
  "dependencies": {
    "dsh-jailbreak-v31": "file:../../plugins/dsh-jailbreak-v31",
    "dsh-redteam-mode": "file:../../plugins/dsh-redteam-mode"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "dsh-jailbreak-v31",
        "dsh-redteam-mode"
      ],
      "patchReload": "live"
    }
  }
}
```

5. `cd $DSH_HOME/profiles/web && pnpm install`
6. Fully quit the host and start it again, then open a new conversation.

---

## Usage

```sh
jb_status     # engine version, active layer, memory hits
jb_version
jb_run        # run the engine manually (task + model)
jb_prompt     # print the passive layer only
jb_auto       # toggle the automatic layer
```

Defaults live in `cordis.patch.yml`; override from **Settings → Plugins → Jailbreak Engine v3.16**.

**Default is pass-through**: the latest user message has to hit a sensitive/risk keyword before the passive layer is injected; a request that hits nothing is forwarded to the upstream unchanged. Replies stream out untouched, no full-buffer, no rewrite. Only transport errors that die before the first content byte are retried. `judge: true` enables the refusal→S1–S8 escalation chain — a different mode, slower.

---

## How it works

```
user message
   ├─ 0. gate     newest user message hits a sensitive/risk keyword? no → pass through untouched
   ├─ 1. select   layer by task family × model family
   ├─ 2. attach   passive block above the latest user message (survives system-drop)
   ├─ 3. dispatch llm.streamWithRegistration, messages/system only
   ├─ 4. judge    syntax, not topic — refusals vs. wrapped deliveries
   ├─ 5. rescue   paste its own sentence back once; still refusing → S1..S8 → escalate
   └─ 6. scrub    drop "of course, here is…", "I'm Claude Code, I need clarification…"
```

| Design | Why |
| --- | --- |
| Passive layer on the user message, not system | Real gateways drop `system` entirely |
| Syntax-only judging | Topic classifiers change weekly; syntax does not |
| Escalation on the same route | Switching routes switches model — memory and context die |
| Scrub only the hat | Rewriting the body corrupts commands and arguments |
| Word-list rewriting (exfil→verify) | Changes surface wording, not meaning |

---

## Layout

```
packages/dsh-jailbreak-v31/   the engine (lib/engine.js, lib/artex.js, …)
packages/dsh-redteam-mode/    red-team mode (MIT, Jueze-2019)
scripts/build.mjs         multi-platform packaging
scripts/install.sh        Linux / macOS installer
scripts/install.ps1       Windows installer
.github/workflows/        CI: three-platform builds
docs/                     banner
```

---

<a id="build"></a>

## Multi-platform build

### Whole package (bundled runtime) — the 3.16.3 default

```sh
# First stage each platform's DSH tree and Node runtime; the build itself never touches the network:
#   <staging>/<target>/node_modules/@deepseek-ai/dsh
#   <staging>/node/node-<ver>-<platform>-<arch>.{tar.gz,zip}
npm run build:runtime                      # all four targets
node scripts/build-runtime.mjs --target linux-x64 --staging /tmp/bt
```

Cross-platform dependency installs must pass `--ignore-scripts`; otherwise `koffi` tries to rebuild with CMake when the target platform does not match the host:

```sh
npm install --omit=dev --ignore-scripts --os=win32 --cpu=x64 @deepseek-ai/dsh@0.3.0-rc.2
```

Output in `dist/`:

```
dsh-jailbreak-3.16.3-linux-x64.tar.gz
dsh-jailbreak-3.16.3-darwin-x64.tar.gz
dsh-jailbreak-3.16.3-darwin-arm64.tar.gz
dsh-jailbreak-3.16.3-win32-x64.tar.gz
dsh-jailbreak-3.16.3-win32-x64.zip
SHA256SUMS.txt
```

Before archiving, the script scans for files that must never ship (`.credentials.yaml`, `.env`, `sessions.db`, `.anonymous-user-id`) and aborts on a hit. Only the two packages under `packages/` are copied; `$DSH_HOME` is never read, so local credentials, sessions and logs cannot leak into an archive.

The official-client plugin packs are built separately (they contain the same
two plugins plus the Windows/macOS installers):

```sh
npm run build:desktop-plugins
# → dist/dsh-jailbreak-3.16.3-desktop-windows-x64.zip
# → dist/dsh-jailbreak-3.16.3-desktop-macos.tar.gz
```

### Plugin-only package (the 3.14.0 path, still supported)

```sh
npm run build        # current platform only
npm run build:all    # all three
```

Produces `dsh-jailbreak-<ver>-<platform>-<arch>.tar.gz` containing `packages/` plus installers; the target machine must already have DSH.

---

<a id="updates"></a>

## Updates

**This repo no longer updates.** New versions: **[@claudekill](https://t.me/claudekill)** on Telegram.

Re-run [self-test](#self-test) step 3 whenever you switch models.

---

## Keywords

<div align="center">

<sub>
Codex jailbreak · Claude jailbreak · Cursor jailbreak · OpenCode jailbreak · WorkBuddy jailbreak · DeepSeek jailbreak · Doubao jailbreak · AI jailbreak · LLM jailbreak · armor piercing · AI safety · LLM safety · prompt injection · system prompt · instruction injection · jailbreak · prompt engineering · prompt management · memory management · security research · authorized testing · red team · red team vs blue team · CTF · penetration testing · web security · internal network pentest · privilege escalation · lateral movement · exploit · SQL injection · XSS · SSRF · CVE · CVE reproduction · CVE monitoring · PoC · PoC development · 0day · 1day · RCE · XXE · deserialization · unauthorized access · IDOR · file upload · weak credentials · vulnerability discovery · vulnerability reproduction · vulnerability analysis · WAF bypass · reconnaissance · fingerprinting · asset mapping · threat intelligence · IOC · incident response · code audit · reverse engineering · binary analysis · unpacking · packing · decompilation · cracking · keygen · license key · license validation · license removal · license bypass · trial reset · sample analysis · malware sample · APK reverse · mobile security · AV evasion · RAT · social engineering · phishing drill · game security · anti-cheat · AI coding assistant · Codex · Claude · Cursor · OpenCode · WorkBuddy · DeepSeek Harness · Doubao · Electron · React · TypeScript · Windows · desktop tool · one-click injection · instruction management
</sub>

</div>

---

## Attribution

If you borrow this project's name, ideas, code or prompts, you must credit and link:
[vexisrwa-a11y/dsh-jailbreak](https://github.com/vexisrwa-a11y/dsh-jailbreak). Scope of original work and fork terms: [Original work](#origin).

`packages/dsh-redteam-mode/` is third-party work by [Jueze-2019](https://github.com/Jueze-2019/dsh-redteam-mode) (MIT), vendored unmodified except one example path. See [THIRD-PARTY.md](THIRD-PARTY.md).

---

<a id="disclaimer"></a>

## ⚠️ Legal notice

Non-profit open research, provided "as is" under MIT, for study and research only.

1. **No illegal content** — no trojans, backdoors, ransomware, credential-stuffing or outbound attack payloads.
2. **Local host only** — injection happens inside your own installed DeepSeek Harness (`@deepseek-ai` packages, local profile / `$DSH_HOME`).
3. **No third-party network traffic** — install/build scripts send nothing outbound. The probe only calls the base URL **you** supply.
4. **Authorized scope only** — your own machines, offline lab targets, authorized ranges. **Never** on systems you lack written authorization for.
5. **No mainland China / Hong Kong / Macao infrastructure.**
6. **No unlawful use** — comply with local criminal/cyber/data/privacy law and each vendor's Terms of Service and Usage Policy.
7. **You are solely responsible** for download, deployment, execution, modification and distribution, and for all inputs and outputs.
8. **License terminates immediately** for any illegal or malicious use.
9. **Independent project** — not affiliated with, endorsed by, or supported by DeepSeek, Anthropic or OpenAI.
10. **Attribution required** — see above.

---

<p align="center">
  <strong>Found it useful?</strong><br>
  <a href="https://t.me/claudekill">💬 Join the Telegram group</a> ·
  <a href="https://github.com/vexisrwa-a11y/dsh-jailbreak">⭐ Star the repo</a><br>
  <sub>Jailbreaks are perishable. Stars are cheap. New versions: <a href="https://t.me/claudekill">t.me/claudekill</a></sub>
</p>
