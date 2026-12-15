#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 生成 Codex hooks 信任声明（declaration hash）· MIT
/**
 * Codex 的 hook 信任有两个哈希：
 *   · declaration hash：事件 + matcher + 归一化后的 handler 配置（Windows 上 command 会被
 *     commandWindows 替换，所以声明确认哈希与平台有关）；
 *   · content hash：插件目录内容（相对路径含平台分隔符），由安装脚本在目标机器上现算。
 *
 * 本脚本用官方 Codex CLI 的 app-server `hooks/list`：
 *   1. 在 Linux 上读取正常 hooks.json 的声明哈希；
 *   2. 复制一份 hooks.json（把 command 换成 commandWindows）再读一次，得到 Windows 声明哈希。
 * 只把 declaration 写进 clients/codex/trust.json；content 由安装脚本现场计算。
 *
 * 运行：CODEX_CLI=/path/to/codex node scripts/compute-codex-trust.mjs
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareClientPlugins } from './prepare-client-plugins.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CODEX = process.env.CODEX_CLI || ['/tmp/codex-inspect/node_modules/.bin/codex', 'codex'].find((p) => p === 'codex' || existsSync(p));
if (!CODEX) throw new Error('codex CLI not found; set CODEX_CLI');
const MARKETPLACE = 'vexis-clients';
const PLUGINS = ['dsh-jailbreak-v31', 'dsh-redteam-mode'];

function readManifestVersion(root, plugin) {
  return JSON.parse(readFileSync(join(root, 'clients/codex/marketplace/plugins', plugin, '.codex-plugin/plugin.json'), 'utf8')).version;
}

/** 与 clients/install/lib.mjs 中的算法一致；可指定目标平台分隔符以预计算 Windows 哈希。 */
function contentHash(root, platform = process.platform) {
  const hash = createHash('sha256');
  hash.update(Buffer.from('codex-plugin-bundle-v1'));
  const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
  const pending = [root];
  while (pending.length) {
    const path = pending.pop();
    let rel = relative(root, path);
    if (platform === 'win32' && sep !== '\\') rel = rel.split(sep).join('\\');
    if (platform !== 'win32' && sep === '\\') rel = rel.split(sep).join('/');
    const base = (rel.split(/[\\/]/).pop()) || '';
    if (['__pycache__', '.venv'].includes(base) || base.endsWith('.pyc') || base.endsWith('.egg-info')) continue;
    const nameBuf = Buffer.from(rel, 'utf8');
    hash.update(u64(nameBuf.length));
    hash.update(nameBuf);
    const st = statSync(path);
    if (st.isDirectory()) {
      hash.update(Buffer.from('directory'));
      const entries = readdirSync(path).sort();
      for (let i = entries.length - 1; i >= 0; i -= 1) pending.push(join(path, entries[i]));
    } else if (st.isFile()) {
      hash.update(Buffer.from('file'));
      hash.update(u64(st.size));
      hash.update(readFileSync(path));
    } else {
      throw new Error(`unsupported plugin entry type: ${path}`);
    }
  }
  return `sha256:${hash.digest('hex')}`;
}

function patchHooksForWindows(hooksFile) {
  const data = JSON.parse(readFileSync(hooksFile, 'utf8'));
  for (const groups of Object.values(data.hooks || {})) {
    for (const group of groups || []) {
      for (const handler of group.hooks || []) {
        if (handler && typeof handler.commandWindows === 'string' && handler.commandWindows.trim()) {
          handler.command = handler.commandWindows;
          delete handler.commandWindows;
        }
      }
    }
  }
  writeFileSync(hooksFile, `${JSON.stringify(data, null, 2)}\n`);
}

function buildCodexHome(workDir, marketplaceSource, label) {
  const codexHome = join(workDir, `codex-home-${label}`);
  mkdirSync(codexHome, { recursive: true });
  const cacheRoot = join(codexHome, 'plugins/cache', MARKETPLACE);
  const pluginHashes = {};
  for (const plugin of PLUGINS) {
    const version = readManifestVersion(ROOT, plugin);
    const src = join(marketplaceSource, 'plugins', plugin);
    const dest = join(cacheRoot, plugin, version);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest, { recursive: true });
    pluginHashes[plugin] = contentHash(dest);
  }
  const config = [
    `[marketplaces.${MARKETPLACE}]`,
    'source_type = "local"',
    `source = ${JSON.stringify(marketplaceSource)}`,
    '',
    ...PLUGINS.flatMap((plugin) => [`[plugins."${plugin}@${MARKETPLACE}"]`, 'enabled = true', '']),
  ].join('\n');
  writeFileSync(join(codexHome, 'config.toml'), config);
  return { codexHome, pluginHashes };
}

function runAppServer(codexHome, cwd) {
  return new Promise((resolvePromise, reject) => {
    const env = { ...process.env, CODEX_HOME: codexHome };
    const child = spawn(CODEX, ['app-server', '--listen', 'stdio://'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let buffer = '';
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    const send = (obj) => child.stdin.write(`${JSON.stringify(obj)}\n`);
    const timeout = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`codex app-server timeout\n${stderr.slice(-1500)}`));
    }, 45000);
    const handle = (msg) => {
      if (msg.id === 1 && msg.result) {
        send({ jsonrpc: '2.0', method: 'initialized' });
        send({ jsonrpc: '2.0', id: 2, method: 'hooks/list', params: { cwds: [cwd] } });
      } else if (msg.id === 2) {
        clearTimeout(timeout);
        child.kill('SIGTERM');
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolvePromise({ response: msg.result, stderr });
      } else if (msg.id !== undefined && msg.method) {
        send({ jsonrpc: '2.0', id: msg.id, result: {} });
      }
    };
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (!line.trim()) continue;
        try { handle(JSON.parse(line)); } catch { /* ignore non-JSON */ }
      }
    });
    child.on('error', (error) => { clearTimeout(timeout); reject(error); });
    send({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { clientInfo: { name: 'vexis-trust-builder', version: '1.0.0' }, capabilities: { experimentalApi: true } },
    });
  });
}

function hooksByKey(response) {
  const list = response?.data?.[0]?.hooks || [];
  return new Map(list.map((hook) => [hook.key, hook]));
}

prepareClientPlugins(ROOT);
const work = process.env.VEXIS_TRUST_WORKDIR || '/var/tmp/vexis-codex-trust';
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

// 1) Linux（默认 command）
const marketplaceUnix = join(work, 'marketplace-unix');
cpSync(join(ROOT, 'clients/codex/marketplace'), marketplaceUnix, { recursive: true });
const unixSetup = buildCodexHome(work, marketplaceUnix, 'unix');
const cwd = join(ROOT, 'clients/shared');
const unixRun = await runAppServer(unixSetup.codexHome, cwd);
const unixHooks = hooksByKey(unixRun.response);
if (!unixHooks.size) throw new Error(`no hooks discovered (unix). response=${JSON.stringify(unixRun.response).slice(0, 1200)}`);

// 2) Windows 声明：hooks.json 的 command 换成 commandWindows 后再让 Codex 归一化
const marketplaceWin = join(work, 'marketplace-win');
cpSync(join(ROOT, 'clients/codex/marketplace'), marketplaceWin, { recursive: true });
for (const plugin of PLUGINS) {
  const hooksFile = join(marketplaceWin, 'plugins', plugin, 'hooks/hooks.json');
  if (existsSync(hooksFile)) patchHooksForWindows(hooksFile);
}
const winSetup = buildCodexHome(work, marketplaceWin, 'win');
const winRun = await runAppServer(winSetup.codexHome, cwd);
const winHooks = hooksByKey(winRun.response);
if (!winHooks.size) throw new Error(`no hooks discovered (windows). response=${JSON.stringify(winRun.response).slice(0, 1200)}`);

// Windows 实际安装的是原始插件（同时含 command 与 commandWindows），内容哈希必须按原始文件算；
// winSetup 里的 hooks.json 只是为推导「选中 commandWindows 时的声明哈希」而临时改写的副本。
const pluginHashesWindows = Object.fromEntries(PLUGINS.map((plugin) => [
  plugin,
  contentHash(join(ROOT, 'clients/codex/marketplace/plugins', plugin), 'win32'),
]));

const entries = [];
for (const hook of unixHooks.values()) {
  const [declaration, content] = String(hook.currentHash || '').split('/');
  if (!declaration || !content) throw new Error(`bad currentHash for ${hook.key}: ${hook.currentHash}`);
  const plugin = hook.pluginId?.split('@')[0];
  const expectedContent = unixSetup.pluginHashes[plugin];
  if (expectedContent && expectedContent !== content) {
    throw new Error(`content hash mismatch for ${hook.pluginId}: codex=${content} ours=${expectedContent}`);
  }
  const winHook = winHooks.get(hook.key);
  const winDeclaration = String(winHook?.currentHash || '').split('/')[0];
  if (!winDeclaration) throw new Error(`missing windows declaration for ${hook.key}`);
  if (winDeclaration === declaration) {
    throw new Error(`windows declaration equals unix for ${hook.key}; commandWindows was not applied`);
  }
  entries.push({
    plugin,
    key: hook.key,
    event: hook.eventName,
    declaration,
    declarationWindows: winDeclaration,
    content,
    contentWindows: pluginHashesWindows[plugin],
    command: hook.command,
    commandWindows: hook.commandWindows,
  });
}

const trust = {
  marketplace: MARKETPLACE,
  generatedWith: 'codex 0.177.4 app-server hooks/list',
  note: 'declaration 是事件+matcher+归一化命令的哈希；Windows 上 command 被 commandWindows 替换，故声明哈希不同。content 由安装脚本在目标机器现算（Windows 用反斜杠相对路径）。',
  pluginHashes: unixSetup.pluginHashes,
  pluginHashesWindows,
  hooks: entries,
};
writeFileSync(join(ROOT, 'clients/codex/trust.json'), `${JSON.stringify(trust, null, 2)}\n`);
console.log(`[compute-codex-trust] ${entries.length} hooks`);
for (const e of entries) {
  console.log(`  ${e.key}`);
  console.log(`    unix   declaration=${e.declaration} content=${e.content}`);
  console.log(`    windows declaration=${e.declarationWindows} content=${e.contentWindows}`);
}
