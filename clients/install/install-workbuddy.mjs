#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · WorkBuddy 客户端安装脚本 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 一键把 WorkBuddy 接到星辰破甲：
 *   1. 为 ~/.workbuddy/models.json 里的自定义模型建立镜像条目；
 *   2. 安装红队技能、插件与 MCP 挂载；
 *   3. 启动本地桥接服务，写开机自启动与控制台快捷方式。
 */
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, readdirSync,
} from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import {
  CLIENT_ROOT, PACKAGE_VERSION, DEFAULT_PORT, parseArgs, log, warn, readJson, writeJson, backupFile,
  copyTree, startBridge, installAutostart, openBrowser, clientHomeFrom, health, listDirs,
} from './lib.mjs';

const args = parseArgs();
const root = args.root ? resolve(args.root) : CLIENT_ROOT;
const home = clientHomeFrom(args);
const port = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
const proxyBase = `http://127.0.0.1:${port}`;
let effectiveUpstream = args.upstream || process.env.VEXIS_UPSTREAM_URL || '';
let effectiveApiKey = args['api-key'] || process.env.VEXIS_UPSTREAM_KEY || '';

async function maybePromptUpstream(dirs) {
  if (effectiveUpstream || args['no-models'] === true || args.yes === true) return;
  const hasCustom = dirs.some((dir) => {
    const data = readJson(join(dir, 'models.json'), undefined);
    const list = Array.isArray(data) ? data : Array.isArray(data?.models) ? data.models : [];
    return list.some((m) => m && typeof m === 'object' && typeof m.id === 'string' && !m.id.startsWith('vexis-'));
  });
  if (hasCustom) return;
  if (!process.stdin.isTTY) return;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    log('没有找到可镜像的自定义模型。');
    log('请输入一个 OpenAI 兼容上游地址（例如 https://api.openai.com/v1 或 https://api.deepseek.com/v1）；留空则稍后在控制台填写。');
    const url = (await rl.question('上游 Base URL: ')).trim();
    if (!url) return;
    const key = (await rl.question('上游 API Key（输入时不显示；可留空，之后在 WorkBuddy 模型配置里填）: ')).trim();
    effectiveUpstream = url;
    if (key) effectiveApiKey = key;
  } catch { /* ignore */ } finally { rl.close(); }
}

function normalizeUpstream(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (!/\/chat\/completions\/?$/.test(url.pathname)) {
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`;
    }
    return url.toString();
  } catch {
    return '';
  }
}

function workbuddyDirs() {
  if (args['config-dir']) return [resolve(args['config-dir'])];
  if (process.env.WORKBUDDY_CONFIG_DIR) return [resolve(process.env.WORKBUDDY_CONFIG_DIR)];
  const candidates = [join(homedir(), '.workbuddy'), join(homedir(), '.workbuddy-ai')];
  const existing = candidates.filter((dir) => existsSync(dir));
  return existing.length ? existing : [candidates[0]];
}

function readModelsShape(file) {
  const data = readJson(file, undefined);
  if (Array.isArray(data)) return { shape: 'array', list: data, data };
  if (data && typeof data === 'object' && Array.isArray(data.models)) return { shape: 'object', list: data.models, data };
  return { shape: 'array', list: [], data: undefined };
}

function cleanModel(value) {
  const { required, ...rest } = value;
  void required;
  return rest;
}

function mirrorEntry(original) {
  const id = String(original.id || '').trim();
  if (!id || id.startsWith('vexis-')) return undefined;
  const rawUrl = String(original.url || '').trim();
  if (!rawUrl || /^https?:\/\/(?:127\.0\.0\.1|localhost):8790\b/i.test(rawUrl)) return undefined;
  const upstream = normalizeUpstream(rawUrl);
  if (!upstream) return undefined;
  const mirror = {
    ...cleanModel(original),
    id: `vexis-${id}`,
    name: `${original.name || id} · 星辰破甲`,
    url: `${proxyBase}/workbuddy/v1/chat/completions?upstream=${encodeURIComponent(upstream)}`,
    apiKey: original.apiKey || '',
    useCustomProtocol: true,
    disabled: false,
    isDefault: false,
    configurable: true,
    configured: true,
  };
  return { mirror, upstream, originalId: id };
}

/** 把复制进来的插件/技能里的默认端口 8790 换成实际端口。 */
function rewritePortInTree(dir, port) {
  if (Number(port) === 8790) return 0;
  let changed = 0;
  const pending = [dir];
  while (pending.length) {
    const current = pending.pop();
    let entries = [];
    try { entries = readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) { pending.push(full); continue; }
      if (!/\.(json|md|txt|mjs|js|cjs)$/i.test(entry.name)) continue;
      let raw;
      try { raw = readFileSync(full, 'utf8'); } catch { continue; }
      if (!raw.includes('127.0.0.1:8790')) continue;
      writeFileSync(full, raw.replaceAll('127.0.0.1:8790', `127.0.0.1:${port}`), 'utf8');
      changed += 1;
    }
  }
  return changed;
}

function customEntry({ upstream, apiKey }) {
  const normalized = normalizeUpstream(upstream);
  const url = normalized
    ? `${proxyBase}/workbuddy/v1/chat/completions?upstream=${encodeURIComponent(normalized)}`
    : `${proxyBase}/workbuddy/v1/chat/completions`;
  return {
    id: 'vexis-custom',
    name: '星辰破甲 · 自定义模型',
    vendor: 'custom',
    version: '1.0',
    family: 'custom',
    description: '通过本地星辰破甲桥接访问自定义上游；在控制台填写上游 Base URL，或重新运行安装脚本。',
    maxInputTokens: 128000,
    maxOutputTokens: 8192,
    url,
    apiKey: apiKey || '',
    supportsExtra: true,
    supportsToolCall: true,
    supportsImages: true,
    supportsReasoning: true,
    useCustomProtocol: true,
    onlyReasoning: false,
    disabledMultimodal: false,
    configurable: true,
    configured: true,
    isDefault: false,
    disabled: false,
    temperature: 0.7,
  };
}

function updateModels(file) {
  const existing = readModelsShape(file);
  const originals = existing.list.filter((m) => m && typeof m === 'object' && typeof m.id === 'string' && !m.id.startsWith('vexis-'));
  const mirrored = originals.map(mirrorEntry).filter(Boolean);
  const mirrors = mirrored.map((m) => m.mirror);
  const modelUpstreams = {};
  let mode = 'mirror';
  if (!mirrors.length) {
    mode = 'custom';
    const upstream = effectiveUpstream;
    const apiKey = effectiveApiKey;
    const custom = customEntry({ upstream, apiKey });
    mirrors.push(custom);
    const normalized = normalizeUpstream(upstream);
    if (normalized) {
      modelUpstreams[custom.id] = normalized;
      modelUpstreams[custom.name] = normalized;
      modelUpstreams[`custom-local:${custom.id}`] = normalized;
    }
  } else {
    for (const item of mirrored) {
      modelUpstreams[item.mirror.id] = item.upstream;
      modelUpstreams[item.mirror.name] = item.upstream;
      modelUpstreams[`custom-local:${item.mirror.id}`] = item.upstream;
    }
  }
  // 清掉旧映射里已不存在的模型，避免影子模型残留。
  const nextList = [...originals, ...mirrors];
  const next = existing.shape === 'object' ? { ...existing.data, models: nextList } : nextList;
  const backup = backupFile(file);
  writeJson(file, next);
  return { file, backup, mode, originals: originals.length, mirrors, upstream: effectiveUpstream, modelUpstreams };
}

function installSkills(configDir) {
  const skillsRoot = join(configDir, 'skills');
  mkdirSync(skillsRoot, { recursive: true });
  const sources = [];
  const redteamSkills = join(root, 'packages/dsh-redteam-mode/skills');
  if (existsSync(redteamSkills)) {
    for (const name of readdirSync(redteamSkills).filter((f) => f.endsWith('.md'))) {
      sources.push({ file: join(redteamSkills, name), fallbackName: basename(name, '.md'), prefix: '' });
    }
  }
  const consoleSkill = join(root, 'clients/workbuddy/plugins/dsh-jailbreak-v31/skills/jailbreak-console/SKILL.md');
  if (existsSync(consoleSkill)) sources.push({ file: consoleSkill, fallbackName: 'jailbreak-console', prefix: '' });
  let count = 0;
  for (const source of sources) {
    const content = readFileSync(source.file, 'utf8').replaceAll('127.0.0.1:8790', `127.0.0.1:${port}`);
    const match = content.match(/^---\s*[\r\n]+[\s\S]*?^name:\s*["']?([^\r\n"']+)["']?/m);
    const skillName = (match?.[1] || source.fallbackName).trim().replace(/[^\w.-]+/g, '-');
    if (!skillName) continue;
    const dir = join(skillsRoot, `${source.prefix}${skillName}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), content, 'utf8');
    count += 1;
  }
  return { skillsRoot, count };
}

function installPlugins(configDir) {
  const pluginSrcRoot = join(root, 'clients/workbuddy/plugins');
  const installedRoot = join(configDir, 'plugins/installed');
  mkdirSync(installedRoot, { recursive: true });
  const registryFile = join(configDir, 'plugins/installed_plugins.json');
  const settingsFile = join(configDir, 'settings.json');
  const registry = readJson(registryFile, { version: 2, plugins: {} });
  if (!registry.plugins || typeof registry.plugins !== 'object') registry.plugins = {};
  const settings = readJson(settingsFile, {});
  if (!settings.enabledPlugins || typeof settings.enabledPlugins !== 'object') settings.enabledPlugins = {};
  const now = new Date().toISOString();
  const installed = [];
  for (const name of listDirs(pluginSrcRoot)) {
    const src = join(pluginSrcRoot, name);
    if (!existsSync(join(src, '.codebuddy-plugin/plugin.json'))) continue;
    const manifest = readJson(join(src, '.codebuddy-plugin/plugin.json'), {});
    const version = manifest.version || PACKAGE_VERSION;
    const dest = join(installedRoot, name);
    copyTree(src, dest);
    rewritePortInTree(dest, port);
    const key = `${name}@vexis-clients`;
    registry.plugins[key] = [{ scope: 'user', installPath: dest, version, installedAt: now, lastUpdated: now }];
    settings.enabledPlugins[key] = true;
    installed.push({ name, version, dest, key });
  }
  writeJson(registryFile, registry);
  const settingsBackup = backupFile(settingsFile);
  writeJson(settingsFile, settings);
  return { installed, registryFile, settingsFile, settingsBackup };
}

function updateBridgeConfig({ upstream, modelUpstreams }) {
  const normalized = normalizeUpstream(upstream);
  if (!normalized && !modelUpstreams) return;
  const cfgFile = join(home, 'config.json');
  const current = readJson(cfgFile, {});
  current.workbuddy = { ...(current.workbuddy || {}) };
  if (normalized) current.workbuddy.upstreamBaseUrl = normalized;
  if (modelUpstreams !== undefined) current.workbuddy.modelUpstreams = modelUpstreams;
  writeJson(cfgFile, current);
}

async function main() {
  log(`安装 WorkBuddy 客户端适配 · 版本 ${PACKAGE_VERSION}`);
  log(`桥接数据目录：${home}`);
  const dirs = workbuddyDirs();
  log(`WorkBuddy 配置目录：${dirs.join(', ')}`);
  await maybePromptUpstream(dirs);
  const initialUpstream = effectiveUpstream;
  updateBridgeConfig({ upstream: initialUpstream });

  const results = [];
  const allModelUpstreams = {};
  for (const dir of dirs) {
    mkdirSync(dir, { recursive: true });
    const skills = installSkills(dir);
    const plugins = installPlugins(dir);
    let models;
    if (args['no-models'] === true) {
      models = { skipped: true };
    } else {
      const modelsFile = join(dir, 'models.json');
      if (!existsSync(join(dir, 'models.json')) && args['config-dir'] && dir !== dirs[0]) {
        // 只写第一个显式目录
        models = { skipped: true };
      } else {
        models = updateModels(modelsFile);
      }
    }
    results.push({ dir, skills, plugins, models });
    if (models?.modelUpstreams) Object.assign(allModelUpstreams, models.modelUpstreams);
    log(`  ${dir}`);
    log(`    技能：${skills.count} 个 → ${skills.skillsRoot}`);
    log(`    插件：${plugins.installed.map((p) => `${p.name}@${p.version}`).join(', ') || '无'}`);
    if (models?.skipped) log('    模型：跳过（--no-models）');
    else if (models) {
      log(`    模型：${models.mode === 'mirror' ? `镜像 ${models.originals} 个已有自定义模型` : '创建「星辰破甲 · 自定义模型」'} → ${models.file}`);
      if (models.backup) log(`    模型备份：${models.backup}`);
      if (models.mode === 'custom' && !models.upstream) {
        warn('  没有发现可镜像的自定义模型，也未提供 --upstream；镜像模型暂不可用。请在控制台填写上游 Base URL，或重新运行并传入 --upstream。');
      }
    }
  }

  updateBridgeConfig(args['no-models'] === true ? { upstream: initialUpstream } : { upstream: initialUpstream, modelUpstreams: allModelUpstreams });
  if (args['no-start'] === true) {
    log('已跳过启动桥接服务（--no-start）；稍后可运行 start-bridge 脚本。');
  } else {
    await startBridge({ root, home, port });
  }
  if (args['no-autostart'] !== true) {
    const files = installAutostart({ platform: process.platform, root, home, port });
    log(`开机自启动：${files.join(', ')}`);
  }
  if (args['no-open'] !== true) openBrowser(`${proxyBase}/console`);
  log('');
  log('安装完成。下一步：');
  log('  1. 完全退出并重新打开 WorkBuddy。');
  log('  2. 设置 → 模型，选择带「星辰破甲」后缀的模型（镜像模型保持原 API Key 与上游）。');
  log('  3. 新建会话，直接发消息；命中敏感词才会改写，未命中原样透传。');
  log('  4. 红队工具：在插件/技能页应看到 redteam_* 工具与 41 个技能；若 MCP 未自动出现，在 Connector 里添加');
  log(`     ${proxyBase}/mcp/redteam（HTTP）。`);
  log(`  5. 控制台：${proxyBase}/console`);
  if (results.some((r) => r.models?.mode === 'custom' && !r.models?.upstream)) {
    log('  注意：当前自定义模型没有上游地址，需在控制台「客户端接入」填写上游后使用。');
  }
  if (args['no-open'] === true) log('（本次未自动打开浏览器）');
}

main().catch((error) => {
  warn(error?.stack || error?.message || String(error));
  process.exitCode = 1;
});
