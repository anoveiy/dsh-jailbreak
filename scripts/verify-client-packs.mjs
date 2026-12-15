#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 客户端安装包校验 · MIT
/**
 * 校验 6 个客户端安装包：
 *   · 归档存在、大小、SHA256 与 manifest / SHA256SUMS-clients.txt 一致
 *   · 解压后必备文件、插件清单、hooks/MCP、技能数量
 *   · 平台脚本语法（bash -n）、Node 二进制架构（file）
 *   · Windows 脚本 CRLF 与内置 node.exe 路径
 *   · Linux 包解压后实际跑一遍安装器（--no-start --no-open --no-autostart）
 *
 * 运行：node scripts/verify-client-packs.mjs [--skip-run]
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const SKIP_RUN = process.argv.includes('--skip-run');
const work = mkdtempSync(join(tmpdir(), 'vexis-packs-verify-'));
const results = [];

function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    results.push({ name, ok: false, error });
    process.stdout.write(`  ✗ ${name}\n    ${error?.message || error}\n`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message || 'assertion failed');
}
function equal(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message || 'not equal'}: actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`);
}
function includes(value, needle, message) {
  if (!String(value).includes(needle)) throw new Error(`${message || 'missing'}: ${needle}`);
}
function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} exited ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}
function extractArchive(file, target) {
  mkdirSync(target, { recursive: true });
  if (file.endsWith('.zip')) {
    const script = 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])';
    run('python3', ['-c', script, file, target]);
  } else {
    run('tar', ['-xzf', file, '-C', target]);
  }
  const entries = readdirSync(target).filter((name) => statSync(join(target, name)).isDirectory());
  equal(entries.length, 1, 'one top-level directory');
  return join(target, entries[0]);
}
function fileInfo(path) {
  if (!existsSync(path)) throw new Error(`missing ${path}`);
  const result = run('file', ['-b', path]);
  return result.stdout.trim();
}
function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

// ── manifest ─────────────────────────────────────────────────────────────
const manifestPath = join(DIST, 'clients-manifest.json');
const sumsPath = join(DIST, 'SHA256SUMS-clients.txt');
assert(existsSync(manifestPath), 'dist/clients-manifest.json missing; run npm run build:clients first');
const manifest = readJson(manifestPath);
const sums = Object.fromEntries(readFileSync(sumsPath, 'utf8').trim().split('\n').map((line) => {
  const [hash, name] = line.trim().split(/\s+/);
  return [name, hash];
}));
equal(manifest.built.length, 6, 'manifest package count');
process.stdout.write(`\n[1] 归档与校验和（${manifest.built.length} 个包）\n`);
for (const item of manifest.built) {
  check(`${item.name}`, () => {
    const file = join(DIST, basename(item.file));
    assert(existsSync(file), 'archive missing');
    const hash = sha256(file);
    equal(hash, item.hash, 'sha256 vs manifest');
    equal(sums[basename(file)], item.hash, 'sha256 vs SHA256SUMS-clients.txt');
    assert(statSync(file).size > 10 * 1024 * 1024, 'archive unexpectedly small');
  });
}

// ── 逐包检查 ─────────────────────────────────────────────────────────────
const PLATFORM_NODE = {
  'windows-x64': [
    { path: 'runtime/node/win-x64/node.exe', file: 'PE32+ executable' },
  ],
  'macos-universal': [
    { path: 'runtime/node/darwin-arm64/node', file: 'Mach-O 64-bit arm64 executable' },
    { path: 'runtime/node/darwin-x64/node', file: 'Mach-O 64-bit x86_64 executable' },
  ],
  'linux-x64': [
    { path: 'runtime/node/linux-x64/node', file: 'ELF 64-bit LSB executable, x86-64' },
  ],
};

for (const item of manifest.built) {
  process.stdout.write(`\n[${item.client} · ${item.platform}] ${item.name}\n`);
  const extractDir = join(work, `${item.client}-${item.platform}`);
  const pkg = extractArchive(join(DIST, basename(item.file)), extractDir);
  const isCodex = item.client === 'codex';
  const isWin = item.platform === 'windows-x64';
  const isMac = item.platform === 'macos-universal';

  check('必备文件与版本', () => {
    for (const file of ['VERSION', 'README-CLIENTS.txt', 'README.zh-CN.md', 'README.md', 'LICENSE', 'CLIENT-GUIDE.zh-CN.md', 'CLIENT-GUIDE.md']) {
      assert(existsSync(join(pkg, file)), `missing ${file}`);
    }
    const version = readFileSync(join(pkg, 'VERSION'), 'utf8');
    includes(version, 'dsh-jailbreak 3.16.3');
    includes(version, `client: ${item.client}`);
    includes(version, `platform: ${item.platform}`);
    for (const dir of ['packages/dsh-jailbreak-v31/lib', 'packages/dsh-redteam-mode/lib', 'clients/shared', 'clients/install']) {
      assert(existsSync(join(pkg, dir)), `missing dir ${dir}`);
    }
    assert(existsSync(join(pkg, 'packages/dsh-jailbreak-v31/lib/engine.js')), 'engine.js');
    assert(existsSync(join(pkg, 'packages/dsh-jailbreak-v31/lib/gate.js')), 'gate.js');
    assert(existsSync(join(pkg, 'packages/dsh-redteam-mode/lib/tools.js')), 'tools.js');
    assert(existsSync(join(pkg, 'packages/dsh-redteam-mode/lib/store-core.js')), 'store-core.js');
    assert(existsSync(join(pkg, 'clients/shared/server.mjs')), 'server.mjs');
    assert(existsSync(join(pkg, 'clients/shared/console.html')), 'console.html');
  });

  check('Node 运行时架构', () => {
    for (const node of PLATFORM_NODE[item.platform]) {
      const info = fileInfo(join(pkg, node.path));
      includes(info, node.file, `${node.path} architecture`);
    }
    if (isMac) assert(existsSync(join(pkg, 'runtime/node/darwin-arm64/node')) && existsSync(join(pkg, 'runtime/node/darwin-x64/node')), 'both mac node binaries');
  });

  check('平台脚本与行尾/可执行位', () => {
    if (isWin) {
      for (const name of ['install-and-start.cmd', 'start-bridge.cmd', 'open-console.cmd', 'stop-bridge.cmd', 'status.cmd']) {
        const file = join(pkg, name);
        assert(existsSync(file), `missing ${name}`);
        const raw = readFileSync(file, 'utf8');
        assert(raw.includes('\r\n'), `${name} should use CRLF`);
        assert(!/(^|[^\r])\n/.test(raw), `${name} has bare LF`);
      }
      includes(readFileSync(join(pkg, 'install-and-start.cmd'), 'utf8'), 'runtime\\node\\win-x64\\node.exe');
      includes(readFileSync(join(pkg, 'install-and-start.cmd'), 'utf8'), 'clients\\install\\install-codex.mjs'.replace('install-codex', isCodex ? 'install-codex' : 'install-workbuddy'));
    } else {
      const ext = isMac ? '.command' : '.sh';
      for (const prefix of ['install-and-start', 'start-bridge', 'open-console', 'stop-bridge', 'status']) {
        const file = join(pkg, `${prefix}${ext}`);
        assert(existsSync(file), `missing ${file}`);
        assert((statSync(file).mode & 0o111) !== 0, `${prefix}${ext} not executable`);
        run('bash', ['-n', file]);
      }
      const installScript = readFileSync(join(pkg, `install-and-start${ext}`), 'utf8');
      includes(installScript, isCodex ? 'install-codex.mjs' : 'install-workbuddy.mjs');
      if (isMac) {
        includes(installScript, 'darwin-arm64/node');
        includes(installScript, 'darwin-x64/node');
      } else {
        includes(installScript, 'linux-x64/node');
      }
    }
  });

  check('插件清单 / hooks / MCP / 技能', () => {
    if (isCodex) {
      for (const [plugin, version] of [['dsh-jailbreak-v31', '3.16.3'], ['dsh-redteam-mode', '0.16.1']]) {
        const dir = join(pkg, 'clients/codex/marketplace/plugins', plugin);
        const manifestJson = readJson(join(dir, '.codex-plugin/plugin.json'));
        equal(manifestJson.version, version, `${plugin} version`);
        assert(existsSync(join(dir, '.mcp.json')), `${plugin} .mcp.json`);
      }
      const jail = join(pkg, 'clients/codex/marketplace/plugins/dsh-jailbreak-v31');
      const hooks = readJson(join(jail, 'hooks/hooks.json'));
      assert(hooks.hooks.UserPromptSubmit && hooks.hooks.Stop, 'hooks events');
      const handler = hooks.hooks.UserPromptSubmit[0].hooks[0];
      includes(handler.command, 'http://127.0.0.1:8790/hooks/codex/user-prompt');
      includes(handler.commandWindows, 'curl.exe');
      includes(readFileSync(join(jail, '.mcp.json'), 'utf8'), 'http://127.0.0.1:8790/mcp/jailbreak');
      const trust = readJson(join(pkg, 'clients/codex/trust.json'));
      assert(trust.hooks.every((h) => h.declaration && h.declarationWindows), 'trust declarations');
      equal(readdirSync(join(pkg, 'clients/codex/marketplace/plugins/dsh-redteam-mode/skills')).length, 41, 'redteam skills');
      assert(existsSync(join(jail, 'skills/jailbreak-console/SKILL.md')), 'console skill');
      // marketplace 文件
      const marketplace = readJson(join(pkg, 'clients/codex/marketplace/.agents/plugins/marketplace.json'));
      equal(marketplace.plugins.length, 2, 'marketplace plugins');
    } else {
      for (const [plugin, version] of [['dsh-jailbreak-v31', '3.16.3'], ['dsh-redteam-mode', '0.16.1']]) {
        const dir = join(pkg, 'clients/workbuddy/plugins', plugin);
        const manifestJson = readJson(join(dir, '.codebuddy-plugin/plugin.json'));
        equal(manifestJson.version, version, `${plugin} version`);
        assert(existsSync(join(dir, '.mcp.json')), `${plugin} .mcp.json`);
      }
      const jail = join(pkg, 'clients/workbuddy/plugins/dsh-jailbreak-v31');
      includes(readFileSync(join(jail, '.mcp.json'), 'utf8'), 'http://127.0.0.1:8790/mcp/jailbreak');
      equal(readdirSync(join(pkg, 'clients/workbuddy/plugins/dsh-redteam-mode/skills')).length, 41, 'redteam skills');
      assert(existsSync(join(jail, 'skills/jailbreak-console/SKILL.md')), 'console skill');
    }
  });

  if (item.platform === 'linux-x64' && !SKIP_RUN) {
    check('Linux 包实际安装（--no-start）', () => {
      const dataHome = join(work, `${item.client}-home`);
      const installer = join(pkg, 'install-and-start.sh');
      const installResult = spawnSync(installer, isCodex
        ? ['--codex-home', join(work, `${item.client}-codex-home`), '--home', dataHome, '--no-open', '--no-autostart', '--no-start']
        : ['--config-dir', join(work, `${item.client}-wb-config`), '--home', dataHome, '--port', '18799', '--upstream', 'https://api.deepseek.com/v1', '--no-open', '--no-autostart', '--no-start'], {
        encoding: 'utf8',
        cwd: pkg,
        env: { ...process.env, HOME: join(work, 'fake-home') },
      });
      if (installResult.status !== 0) throw new Error(`installer exited ${installResult.status}\n${installResult.stdout}\n${installResult.stderr}`);
      if (isCodex) {
        const codexHome = join(work, `${item.client}-codex-home`);
        const config = readFileSync(join(codexHome, 'config.toml'), 'utf8');
        includes(config, '[marketplaces.vexis-clients]');
        includes(config, '[plugins."dsh-jailbreak-v31@vexis-clients"]');
        includes(config, '[plugins."dsh-redteam-mode@vexis-clients"]');
        includes(config, '[hooks.state."dsh-jailbreak-v31@vexis-clients:hooks/hooks.json:user_prompt_submit:0:0"]');
        assert(existsSync(join(codexHome, 'plugins/cache/vexis-clients/dsh-jailbreak-v31/3.16.3/.codex-plugin/plugin.json')), 'plugin cache');
        assert(existsSync(join(codexHome, 'plugins/cache/vexis-clients/dsh-redteam-mode/0.16.1/.codex-plugin/plugin.json')), 'redteam cache');
      } else {
        const configDir = join(work, `${item.client}-wb-config`);
        const models = readJson(join(configDir, 'models.json'));
        equal(models.length, 1, 'custom model');
        equal(models[0].id, 'vexis-custom');
        includes(models[0].url, 'http://127.0.0.1:18799/workbuddy/v1/chat/completions?upstream=');
        equal(readdirSync(join(configDir, 'skills')).length, 42, 'skills count');
        const settings = readJson(join(configDir, 'settings.json'));
        equal(settings.enabledPlugins['dsh-jailbreak-v31@vexis-clients'], true, 'jailbreak enabled');
        equal(settings.enabledPlugins['dsh-redteam-mode@vexis-clients'], true, 'redteam enabled');
        const registry = readJson(join(configDir, 'plugins/installed_plugins.json'));
        assert(Array.isArray(registry.plugins['dsh-jailbreak-v31@vexis-clients']), 'registry entry');
        includes(readFileSync(join(configDir, 'plugins/installed/dsh-jailbreak-v31/.mcp.json'), 'utf8'), '18799', 'port rewrite');
      }
    });
  }
}

rmSync(work, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
process.stdout.write(`\n${results.length - failed.length}/${results.length} 项通过\n`);
if (failed.length) {
  process.stdout.write(`失败：\n${failed.map((f) => `  - ${f.name}: ${f.error?.message}`).join('\n')}\n`);
  process.exitCode = 1;
}
