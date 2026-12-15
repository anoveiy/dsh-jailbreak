#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · Codex 客户端安装脚本 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 把 Codex 版两个插件、hook 信任、本地桥接服务一次性装好。
 *
 * 不依赖 Codex CLI 或 npm：直接按 Codex 的本地市场/缓存布局写入
 *   $CODEX_HOME/plugins/cache/vexis-clients/<plugin>/<version>/
 *   $CODEX_HOME/vexis-clients-marketplace/
 *   $CODEX_HOME/config.toml
 * 本机若装有 official Codex，它下次启动即可看到两个插件与 hooks。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  CLIENT_ROOT, PACKAGE_VERSION, DEFAULT_PORT, parseArgs, log, warn, readJson, copyTree,
  computePluginContentHash, tomlString, replaceMarkerBlock, startBridge, installAutostart, openBrowser,
  defaultClientHome, clientHomeFrom, defaultCodexHome, pluginSourceDir, backupFile, health,
} from './lib.mjs';

const args = parseArgs();
const root = args.root ? resolve(args.root) : CLIENT_ROOT;
const codexHome = resolve(args['codex-home'] || args.codexHome || process.env.CODEX_HOME || defaultCodexHome());
const home = clientHomeFrom(args);
// 默认用当前平台；--platform 仅用于交叉生成/测试（例如在 Linux 上验证 Windows 声明）。
const platform = args.platform || process.platform;
const requestedPort = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
// Codex 插件的 hooks / MCP 地址与信任哈希里写死了 8790；改端口会让 Codex 找不到桥接。
const port = DEFAULT_PORT;
if (requestedPort !== DEFAULT_PORT) {
  warn(`Codex 插件固定使用端口 ${DEFAULT_PORT}（hooks 信任哈希与 MCP 地址依赖它）；已忽略 --port=${requestedPort}。`);
}
const marketplaceName = 'vexis-clients';
const plugins = ['dsh-jailbreak-v31', 'dsh-redteam-mode'];

function pluginVersion(plugin) {
  const manifestPath = join(pluginSourceDir(root, 'codex', plugin), '.codex-plugin/plugin.json');
  const manifest = readJson(manifestPath, {});
  if (!manifest.version) throw new Error(`plugin manifest missing version: ${manifestPath}`);
  return manifest.version;
}

function installPlugins() {
  const marketplaceDest = join(codexHome, 'vexis-clients-marketplace');
  copyTree(join(root, 'clients/codex/marketplace'), marketplaceDest);
  const cacheRoot = join(codexHome, 'plugins/cache', marketplaceName);
  mkdirSync(cacheRoot, { recursive: true });
  const hashes = {};
  for (const plugin of plugins) {
    const src = pluginSourceDir(root, 'codex', plugin);
    if (!existsSync(join(src, '.codex-plugin/plugin.json'))) {
      throw new Error(`missing plugin source: ${src}`);
    }
    const version = pluginVersion(plugin);
    // 清掉本插件旧版本，避免 Codex 读到残留版本。
    for (const old of [plugin]) {
      try {
        // 只删本插件缓存下的版本目录。
        const dir = join(cacheRoot, old);
        if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
      } catch { /* ignore */ }
    }
    const dest = join(cacheRoot, plugin, version);
    copyTree(src, dest);
    hashes[plugin] = computePluginContentHash(dest, { platform });
  }
  return { marketplaceDest, hashes };
}

function hookTrustBlock(hashes) {
  const trustPath = join(root, 'clients/codex/trust.json');
  const trust = readJson(trustPath, { hooks: [] });
  const lines = [];
  for (const entry of trust.hooks || []) {
    const contentHash = hashes[entry.plugin];
    const declaration = platform === 'win32'
      ? (entry.declarationWindows || entry.declaration)
      : entry.declaration;
    if (!contentHash || !declaration) continue;
    lines.push(`[hooks.state.${tomlString(entry.key)}]`);
    lines.push(`trusted_hash = ${tomlString(declaration)}`);
    lines.push(`trusted_content_hash = ${tomlString(contentHash)}`);
    lines.push('');
  }
  return lines;
}

function configBlock({ marketplaceDest, hashes }) {
  const lines = [];
  lines.push('# >>> vexis-clients >>>');
  lines.push('# 星辰破甲 / 红队模式 Codex 客户端适配；由安装脚本维护，请勿手改本区块。');
  lines.push('[marketplaces.vexis-clients]');
  lines.push('source_type = "local"');
  lines.push(`source = ${tomlString(marketplaceDest)}`);
  lines.push('');
  for (const plugin of plugins) {
    lines.push(`[plugins.${tomlString(`${plugin}@${marketplaceName}`)}]`);
    lines.push('enabled = true');
    lines.push('');
  }
  const trust = hookTrustBlock(hashes);
  if (trust.length) lines.push(...trust);
  lines.push('# <<< vexis-clients <<<');
  return lines.join('\n');
}

function installConfig(block) {
  const configFile = join(codexHome, 'config.toml');
  mkdirSync(codexHome, { recursive: true });
  const before = existsSync(configFile) ? readFileSync(configFile, 'utf8') : '';
  let next = replaceMarkerBlock(before, block, 'vexis-clients');
  // 已有的旧版 hook state（例如手动信任过）会造成重复表：同一 key 的旧表删掉。
  for (const key of [
    'dsh-jailbreak-v31@vexis-clients:hooks/hooks.json:user_prompt_submit:0:0',
    'dsh-jailbreak-v31@vexis-clients:hooks/hooks.json:stop:0:0',
  ]) {
    const marker = `[hooks.state."${key}"]`;
    const first = next.indexOf(marker);
    const last = next.lastIndexOf(marker);
    if (first >= 0 && last > first) {
      // 保留 marker 区块里的那一份，删除区块外较早的重复表。
      const blockStart = next.indexOf('# >>> vexis-clients >>>');
      const blockEnd = next.indexOf('# <<< vexis-clients <<<');
      const inBlock = first >= blockStart && last <= blockEnd;
      if (!inBlock) {
        const re = new RegExp(`\\[hooks\\.state\\."${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\][\\s\\S]*?(?=\\n\\[|\\n#|$)`, 'g');
        let seen = 0;
        next = next.replace(re, (m) => (seen++ === 0 ? '' : m));
      }
    }
  }
  const backup = backupFile(configFile);
  writeFileSync(configFile, next, 'utf8');
  return { configFile, backup };
}

async function main() {
  log(`安装 Codex 客户端插件 · 版本 ${PACKAGE_VERSION}`);
  log(`Codex 配置目录：${codexHome}`);
  log(`桥接数据目录：${home}`);
  const { marketplaceDest, hashes } = installPlugins();
  log(`插件与本地市场已写入：${join(codexHome, 'plugins/cache', marketplaceName)}`);
  const block = configBlock({ marketplaceDest, hashes });
  const { configFile, backup } = installConfig(block);
  log(`Codex 配置已更新：${configFile}${backup ? `（备份：${backup}）` : ''}`);
  for (const [plugin, hash] of Object.entries(hashes)) log(`  ${plugin} content ${hash}`);
  if (args['no-start'] === true) {
    log('已跳过启动桥接服务（--no-start）；稍后可运行 start-bridge 脚本。');
  } else if (!(await health(port))) {
    await startBridge({ root, home, port });
  } else {
    log(`桥接服务已在运行（${port}）`);
  }
  if (args['no-autostart'] !== true) {
    const files = installAutostart({ platform, root, home, port });
    log(`已写入开机自启动：${files.join(', ')}`);
  }
  if (args['no-open'] !== true) openBrowser(`http://127.0.0.1:${port}/console`);
  log('');
  log('安装完成。下一步：');
  log('  1. 完全退出并重新打开 Codex 桌面端（或 codex CLI）。');
  log('  2. 在 Codex 的 /hooks 中确认两个 hook 为已信任（安装脚本已预写信任哈希；若 Codex 版本升级后提示未信任，点一次批准即可）。');
  log('  3. 发送一条正常任务（应直通）和一条敏感词任务（应注入被动层）。');
  log(`  4. 控制台：http://127.0.0.1:${port}/console`);
  if (args['no-open'] === true) log('（本次未自动打开浏览器）');
  if (args.quiet !== true) log('提示：若 Codex 正在运行，插件与 hooks 需要重启 Codex 后才会加载。');
}

main().catch((error) => {
  warn(error?.stack || error?.message || String(error));
  process.exitCode = 1;
});
