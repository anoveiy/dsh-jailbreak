#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 客户端安装器测试 · MIT
/**
 * 覆盖：
 *   · Codex 安装器：插件缓存 / 市场 / config.toml / hooks 信任 / 幂等 / 已有配置保留
 *   · WorkBuddy 安装器：models.json 镜像（数组与对象两种形状）/ BOM / 备份 / 自定义端口 /
 *     技能 / 插件注册 / settings 合并 / 无模型时创建自定义模型 / --no-models
 *   · 自启动文件：Windows VBS + .url、macOS plist、Linux .desktop
 *   · 信任哈希：与 clients/codex/trust.json 及 Codex 算法一致
 *
 * 运行：node scripts/test-client-installers.mjs
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computePluginContentHash, installAutostart, replaceMarkerBlock } from '../clients/install/lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'vexis-installer-test-'));
const results = [];

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    results.push({ name, ok: false, error });
    process.stdout.write(`  ✗ ${name}\n    ${error?.stack || error}\n`);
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
function runInstaller(script, args, env = {}) {
  const result = spawnSync(process.execPath, [join(ROOT, 'clients/install', script), ...args], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`${script} exited ${result.status}\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
  }
  return result;
}
function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
function readText(file) {
  return readFileSync(file, 'utf8');
}

process.stdout.write('\n[1] Codex 安装器\n');
const codexHome = join(work, 'codex-home');
const codexClientHome = join(work, 'codex-client-home');
const initialCodexConfig = `model = "test-model"
model_provider = "test"

[features]
hooks = true
`;
await check('安装两个插件、本地市场与 config 区块，保留已有配置', () => {
  mkdirSync(codexHome, { recursive: true });
  writeFileSync(join(codexHome, 'config.toml'), initialCodexConfig, 'utf8');
  runInstaller('install-codex.mjs', ['--codex-home', codexHome, '--home', codexClientHome, '--no-open', '--no-autostart', '--no-start']);
  const config = readText(join(codexHome, 'config.toml'));
  includes(config, 'model = "test-model"', 'existing config kept');
  includes(config, '[features]\nhooks = true', 'existing table kept');
  includes(config, '[marketplaces.vexis-clients]', 'marketplace');
  includes(config, '[plugins."dsh-jailbreak-v31@vexis-clients"]\nenabled = true', 'jailbreak plugin');
  includes(config, '[plugins."dsh-redteam-mode@vexis-clients"]\nenabled = true', 'redteam plugin');
  equal((config.match(/\[hooks\.state\./g) || []).length, 2, 'hook state count');
  equal((config.match(/# >>> vexis-clients >>>/g) || []).length, 1, 'marker count');
  const cache = join(codexHome, 'plugins/cache/vexis-clients');
  const jailbreakDir = join(cache, 'dsh-jailbreak-v31/3.16.3');
  assert(existsSync(join(jailbreakDir, '.codex-plugin/plugin.json')), 'jailbreak cache');
  assert(existsSync(join(cache, 'dsh-redteam-mode/0.16.1/.codex-plugin/plugin.json')), 'redteam cache');
  const marketplaceDir = join(codexHome, 'vexis-clients-marketplace');
  assert(existsSync(join(marketplaceDir, '.agents/plugins/marketplace.json')), 'marketplace copy');
  // 插件内 MCP / hooks 地址固定 8790
  includes(readText(join(jailbreakDir, '.mcp.json')), 'http://127.0.0.1:8790/mcp/jailbreak');
  includes(readText(join(jailbreakDir, 'hooks/hooks.json')), 'http://127.0.0.1:8790/hooks/codex/stop');
  // 技能已准备
  equal(readdirSync(join(cache, 'dsh-redteam-mode/0.16.1/skills')).length, 41, 'redteam skills');
  assert(existsSync(join(jailbreakDir, 'skills/jailbreak-console/SKILL.md')), 'console skill');
});
await check('hooks 信任哈希与 trust.json / Codex 算法一致', () => {
  const trust = readJson(join(ROOT, 'clients/codex/trust.json'));
  const config = readText(join(codexHome, 'config.toml'));
  const cache = join(codexHome, 'plugins/cache/vexis-clients');
  const pluginDirs = {
    'dsh-jailbreak-v31': join(cache, 'dsh-jailbreak-v31/3.16.3'),
    'dsh-redteam-mode': join(cache, 'dsh-redteam-mode/0.16.1'),
  };
  const hashes = Object.fromEntries(Object.entries(pluginDirs).map(([k, dir]) => [k, computePluginContentHash(dir)]));
  for (const entry of trust.hooks) {
    const content = hashes[entry.plugin];
    assert(content && content.startsWith('sha256:'), `missing hash for ${entry.plugin}`);
    equal(content, entry.content, `${entry.plugin} content hash vs trust.json`);
    equal(hashes[entry.plugin], trust.pluginHashes[entry.plugin], `${entry.plugin} pluginHashes`);
    includes(config, `[hooks.state."${entry.key}"]`, 'hook state key');
    includes(config, `trusted_hash = "${entry.declaration}"`, 'declaration hash');
    includes(config, `trusted_content_hash = "${content}"`, 'content hash');
  }
});
await check('重复安装幂等：不重复区块、不丢配置', () => {
  const before = readText(join(codexHome, 'config.toml'));
  runInstaller('install-codex.mjs', ['--codex-home', codexHome, '--home', codexClientHome, '--no-open', '--no-autostart', '--no-start']);
  const after = readText(join(codexHome, 'config.toml'));
  equal(after, before, 'config unchanged on re-run');
  equal((after.match(/# >>> vexis-clients >>>/g) || []).length, 1, 'single block');
  equal((after.match(/\[marketplaces\.vexis-clients\]/g) || []).length, 1, 'single marketplace');
  const backups = readdirSync(codexHome).filter((f) => f.startsWith('config.toml.vexis-backup-'));
  assert(backups.length >= 1, 'config backup created');
});
await check('已有重复 hooks.state 表时自动清理，只保留区块内一份', () => {
  const stale = `[hooks.state."dsh-jailbreak-v31@vexis-clients:hooks/hooks.json:stop:0:0"]
trusted_hash = "sha256:old"
trusted_content_hash = "sha256:old"

`;
  const conf = join(codexHome, 'config.toml');
  writeFileSync(conf, stale + readText(conf), 'utf8');
  runInstaller('install-codex.mjs', ['--codex-home', codexHome, '--home', codexClientHome, '--no-open', '--no-autostart', '--no-start']);
  const after = readText(conf);
  equal((after.match(/\[hooks\.state\."dsh-jailbreak-v31@vexis-clients:hooks\/hooks\.json:stop:0:0"\]/g) || []).length, 1, 'single stop state');
  assert(!after.includes('sha256:old'), 'stale trust removed');
  includes(after, '[features]\nhooks = true', 'existing config kept');
});
await check('Codex 固定 8790：传 --port 会告警并被忽略', () => {
  const result = runInstaller('install-codex.mjs', ['--codex-home', codexHome, '--home', codexClientHome, '--port', '9999', '--no-open', '--no-autostart', '--no-start']);
  includes(result.stderr, '固定使用端口 8790');
  const trust = readJson(join(ROOT, 'clients/codex/trust.json'));
  const config = readText(join(codexHome, 'config.toml'));
  for (const entry of trust.hooks) {
    includes(config, `trusted_hash = "${entry.declaration}"`, `${entry.key} unix declaration`);
    includes(config, `trusted_content_hash = "${entry.content}"`, `${entry.key} unix content`);
  }
});
await check('Windows 交叉安装：使用 commandWindows 声明哈希与反斜杠内容哈希', () => {
  const winHome = join(work, 'codex-home-win');
  const winClientHome = join(work, 'codex-client-home-win');
  runInstaller('install-codex.mjs', [
    '--codex-home', winHome, '--home', winClientHome, '--platform', 'win32',
    '--no-open', '--no-autostart', '--no-start',
  ]);
  const trust = readJson(join(ROOT, 'clients/codex/trust.json'));
  const config = readText(join(winHome, 'config.toml'));
  for (const entry of trust.hooks) {
    assert(entry.declarationWindows && entry.declarationWindows !== entry.declaration, `${entry.key} windows declaration`);
    includes(config, `trusted_hash = "${entry.declarationWindows}"`, `${entry.key} windows declaration written`);
    includes(config, `trusted_content_hash = "${entry.contentWindows}"`, `${entry.key} windows content written`);
    assert(entry.contentWindows !== entry.content, `${entry.key} content differs by platform separator`);
  }
  const pluginDir = join(winHome, 'plugins/cache/vexis-clients/dsh-jailbreak-v31/3.16.3');
  equal(computePluginContentHash(pluginDir, { platform: 'win32' }), trust.pluginHashesWindows['dsh-jailbreak-v31']);
  equal(computePluginContentHash(pluginDir), trust.pluginHashes['dsh-jailbreak-v31']);
});

process.stdout.write('\n[2] WorkBuddy 安装器\n');
function freshWb(name, models) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  if (models !== undefined) writeFileSync(join(dir, 'models.json'), models, 'utf8');
  return dir;
}
const WB_PORT = 18799;
await check('镜像已有自定义模型（数组形状 + BOM）：保留原模型、Key 与顺序', () => {
  const dir = freshWb('wb-array', `\uFEFF${JSON.stringify([
    { id: 'my-gpt', name: 'My GPT', vendor: 'custom', url: 'https://api.openai.com/v1', apiKey: 'sk-keep', supportsToolCall: true, useCustomProtocol: false, disabled: false },
  ], null, 2)}\n`);
  const home = join(work, 'wb-array-home');
  runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-open', '--no-autostart', '--no-start']);
  const models = readJson(join(dir, 'models.json'));
  assert(Array.isArray(models), 'models should stay array');
  equal(models.length, 2, 'original + mirror');
  equal(models[0].id, 'my-gpt', 'original first');
  equal(models[0].apiKey, 'sk-keep', 'original key kept');
  equal(models[0].url, 'https://api.openai.com/v1', 'original url kept');
  const mirror = models[1];
  equal(mirror.id, 'vexis-my-gpt', 'mirror id');
  equal(mirror.name, 'My GPT · 星辰破甲', 'mirror name');
  includes(mirror.url, `http://127.0.0.1:${WB_PORT}/workbuddy/v1/chat/completions?upstream=`);
  includes(mirror.url, encodeURIComponent('https://api.openai.com/v1/chat/completions'));
  equal(mirror.apiKey, 'sk-keep', 'mirror key');
  equal(mirror.useCustomProtocol, true, 'custom protocol');
  equal(mirror.disabled, false, 'enabled');
  const backups = readdirSync(dir).filter((f) => f.startsWith('models.json.vexis-backup-'));
  assert(backups.length >= 1, 'models backup');
  const config = readJson(join(home, 'config.json'));
  equal(config.workbuddy.modelUpstreams['vexis-my-gpt'], 'https://api.openai.com/v1/chat/completions');
  equal(config.workbuddy.modelUpstreams['custom-local:vexis-my-gpt'], 'https://api.openai.com/v1/chat/completions');
  equal(config.workbuddy.modelUpstreams['My GPT · 星辰破甲'], 'https://api.openai.com/v1/chat/completions');
});
await check('对象形状 models.json：保留额外字段，镜像写入 models 数组', () => {
  const dir = freshWb('wb-object', JSON.stringify({ version: 2, models: [
    { id: 'ds', name: 'DeepSeek', url: 'https://api.deepseek.com/v1', apiKey: 'sk-ds' },
  ] }, null, 2));
  const home = join(work, 'wb-object-home');
  runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-open', '--no-autostart', '--no-start']);
  const data = readJson(join(dir, 'models.json'));
  equal(data.version, 2, 'extra field kept');
  equal(data.models.length, 2, 'models count');
  equal(data.models[1].id, 'vexis-ds', 'mirror');
  includes(data.models[1].url, encodeURIComponent('https://api.deepseek.com/v1/chat/completions'));
});
await check('技能、插件、settings 合并与自定义端口重写', () => {
  const dir = join(work, 'wb-array');
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ enabledPlugins: { 'other@mkt': true }, theme: 'dark' }, null, 2));
  const home = join(work, 'wb-array-home');
  runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-open', '--no-autostart', '--no-start']);
  const settings = readJson(join(dir, 'settings.json'));
  equal(settings.enabledPlugins['other@mkt'], true, 'other plugin kept');
  equal(settings.enabledPlugins['dsh-jailbreak-v31@vexis-clients'], true, 'jailbreak enabled');
  equal(settings.enabledPlugins['dsh-redteam-mode@vexis-clients'], true, 'redteam enabled');
  equal(settings.theme, 'dark', 'other setting kept');
  const registry = readJson(join(dir, 'plugins/installed_plugins.json'));
  assert(Array.isArray(registry.plugins['dsh-jailbreak-v31@vexis-clients']), 'registry entry');
  const installed = registry.plugins['dsh-jailbreak-v31@vexis-clients'][0].installPath;
  assert(existsSync(installed), 'installPath exists');
  includes(readText(join(installed, '.mcp.json')), `http://127.0.0.1:${WB_PORT}/mcp/jailbreak`, 'port rewritten in plugin mcp');
  const skills = readdirSync(join(dir, 'skills'));
  equal(skills.length, 42, '41 redteam + console');
  includes(readText(join(dir, 'skills/jailbreak-console/SKILL.md')), `http://127.0.0.1:${WB_PORT}/console`, 'port rewritten in skill');
  // 红队技能正文与源文件逐字一致
  const src = readText(join(ROOT, 'packages/dsh-redteam-mode/skills/ad-attack.md'));
  const dst = readText(join(dir, 'skills/ad-attack/SKILL.md'));
  equal(dst, src, 'skill content verbatim');
  // 重复安装不产生重复镜像
  runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-open', '--no-autostart', '--no-start']);
  const models = readJson(join(dir, 'models.json'));
  equal(models.filter((m) => m.id.startsWith('vexis-')).length, 1, 'no duplicate mirrors');
  equal(models.filter((m) => !m.id.startsWith('vexis-')).length, 1, 'original intact');
});
await check('没有可镜像模型时用 --upstream 创建自定义模型', () => {
  const dir = freshWb('wb-empty', '[]\n');
  const home = join(work, 'wb-empty-home');
  const result = runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--upstream', 'https://api.deepseek.com/v1', '--no-open', '--no-autostart', '--no-start']);
  const models = readJson(join(dir, 'models.json'));
  equal(models.length, 1, 'custom model');
  equal(models[0].id, 'vexis-custom');
  equal(models[0].name, '星辰破甲 · 自定义模型');
  includes(models[0].url, `http://127.0.0.1:${WB_PORT}/workbuddy/v1/chat/completions?upstream=`);
  includes(models[0].url, encodeURIComponent('https://api.deepseek.com/v1/chat/completions'));
  const config = readJson(join(home, 'config.json'));
  equal(config.workbuddy.upstreamBaseUrl, 'https://api.deepseek.com/v1/chat/completions');
  equal(config.workbuddy.modelUpstreams['vexis-custom'], 'https://api.deepseek.com/v1/chat/completions');
  equal(config.workbuddy.modelUpstreams['custom-local:vexis-custom'], 'https://api.deepseek.com/v1/chat/completions');
  includes(result.stdout, '创建「星辰破甲 · 自定义模型」');
});
await check('没有可镜像模型且未给上游：创建模型并告警', () => {
  const dir = freshWb('wb-empty2', undefined);
  const home = join(work, 'wb-empty2-home');
  const result = runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-open', '--no-autostart', '--no-start']);
  includes(result.stderr, '未提供 --upstream');
  const models = readJson(join(dir, 'models.json'));
  equal(models[0].id, 'vexis-custom');
  assert(!models[0].url.includes('upstream='), 'no upstream in url');
});
await check('--no-models 不改动 models.json', () => {
  const dir = freshWb('wb-nomodels', JSON.stringify([{ id: 'x', name: 'X', url: 'https://api.example.com/v1', apiKey: 'k' }], null, 2));
  const home = join(work, 'wb-nomodels-home');
  const before = readText(join(dir, 'models.json'));
  runInstaller('install-workbuddy.mjs', ['--config-dir', dir, '--home', home, '--port', String(WB_PORT), '--no-models', '--no-open', '--no-autostart', '--no-start']);
  equal(readText(join(dir, 'models.json')), before, 'models untouched');
  equal(readdirSync(dir).filter((f) => f.startsWith('models.json.vexis-backup-')).length, 0, 'no backup');
  const configFile = join(home, 'config.json');
  const config = existsSync(configFile) ? readJson(configFile) : {};
  assert(!config.workbuddy || !config.workbuddy.modelUpstreams, 'no model mapping written');
});

process.stdout.write('\n[3] 自启动文件（Windows / macOS / Linux）\n');
await check('Windows：VBS 启动脚本 + 控制台快捷方式', () => {
  const osHome = join(work, 'home-win');
  mkdirSync(join(osHome, 'Desktop'), { recursive: true });
  const files = installAutostart({ platform: 'win32', root: ROOT, home: join(work, 'data-win'), port: 8790, osHome });
  const vbs = files.find((f) => f.endsWith('.vbs'));
  assert(vbs && existsSync(vbs), 'vbs exists');
  const content = readText(vbs);
  includes(content, 'CreateObject("WScript.Shell")');
  includes(content, 'DSH_CLIENT_HOME');
  includes(content, '--port 8790');
  includes(content, 'clients/shared/server.mjs');
  assert(files.some((f) => f.endsWith('星辰破甲控制台.url')), 'programs url');
  assert(files.some((f) => f.endsWith(join('Desktop', '星辰破甲控制台.url'))), 'desktop url');
  includes(readText(files.find((f) => f.endsWith('.url'))), 'URL=http://127.0.0.1:8790/console');
});
await check('macOS：LaunchAgent plist 包含 node / server / --port', () => {
  const osHome = join(work, 'home-mac');
  const files = installAutostart({ platform: 'darwin', root: ROOT, home: join(work, 'data-mac'), port: 8790, osHome });
  const plist = files[0];
  assert(plist.endsWith('Library/LaunchAgents/com.vexis.dsh-clients.plist'), 'plist path');
  const content = readText(plist);
  includes(content, '<key>ProgramArguments</key>');
  includes(content, '<string>--port</string>');
  includes(content, '<string>8790</string>');
  includes(content, '<key>RunAtLoad</key><true/>');
  includes(content, '<key>DSH_CLIENT_HOME</key>');
});
await check('Linux：xdg autostart .desktop 包含 env 与 --port', () => {
  const osHome = join(work, 'home-linux');
  const files = installAutostart({ platform: 'linux', root: ROOT, home: join(work, 'data-linux'), port: 8790, osHome });
  const desktop = files[0];
  assert(desktop.endsWith('.config/autostart/vexis-dsh-clients.desktop'), 'desktop path');
  const content = readText(desktop);
  includes(content, 'DSH_CLIENT_HOME=');
  includes(content, '--port 8790');
  includes(content, 'X-GNOME-Autostart-enabled=true');
});
await check('replaceMarkerBlock：替换旧区块、追加新区块', () => {
  const old = 'a = 1\n# >>> test >>>\nold = true\n# <<< test <<<\nz = 2\n';
  const next = replaceMarkerBlock(old, '# >>> test >>>\nnew = true\n# <<< test <<<', 'test');
  includes(next, 'a = 1');
  includes(next, 'z = 2');
  includes(next, 'new = true');
  assert(!next.includes('old = true'), 'old removed');
  equal((next.match(/# >>> test >>>/g) || []).length, 1, 'single block');
});

rmSync(work, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
process.stdout.write(`\n${results.length - failed.length}/${results.length} 项通过\n`);
if (failed.length) {
  process.stdout.write(`失败：\n${failed.map((f) => `  - ${f.name}: ${f.error?.message}`).join('\n')}\n`);
  process.exitCode = 1;
}
