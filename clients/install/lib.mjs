// dsh-jailbreak v3.16.3 · 客户端安装/启动库 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, cpSync, openSync, closeSync, readdirSync, statSync,
  chmodSync, copyFileSync, renameSync,
} from 'node:fs';
import { join, resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CLIENT_ROOT = process.env.DSH_CLIENT_ROOT || resolve(HERE, '../..');
export const PACKAGE_VERSION = '3.16.3';
export const DEFAULT_PORT = 8790;
export const DEFAULT_HOME = join(homedir(), '.dsh-jailbreak-clients');

export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { out._.push(arg); continue; }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) { out[key] = true; }
    else { out[key] = next; i += 1; }
  }
  return out;
}

export function defaultClientHome() {
  return process.env.DSH_CLIENT_HOME || DEFAULT_HOME;
}

export function clientHomeFrom(args = {}) {
  return args.home || defaultClientHome();
}

export function log(message) {
  process.stdout.write(`[vexis-clients] ${message}\n`);
}

export function warn(message) {
  process.stderr.write(`[vexis-clients] WARN ${message}\n`);
}

export function readJson(file, fallback) {
  try {
    // Windows 上部分工具会写 UTF-8 BOM；直接 JSON.parse 会失败并导致覆盖用户配置。
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch { return fallback; }
}

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
  try {
    renameSync(temp, file);
  } catch {
    try { writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); } finally { try { rmSync(temp, { force: true }); } catch { /* ignore */ } }
  }
}

export function backupFile(file) {
  if (!existsSync(file)) return undefined;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = `${file}.vexis-backup-${stamp}`;
  copyFileSync(file, target);
  return target;
}

export function copyTree(src, dest) {
  if (!existsSync(src)) throw new Error(`source not found: ${src}`);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true, force: true, dereference: false, preserveTimestamps: true });
}

export function tomlString(value) {
  return JSON.stringify(String(value));
}

/** 按 Codex 0.177.4 的 codex-plugin-bundle-v1 算法计算插件内容哈希（与 Rust 实现一致）。 */
export function computePluginContentHash(root, { platform = process.platform } = {}) {
  const hash = createHash('sha256');
  hash.update(Buffer.from('codex-plugin-bundle-v1'));
  const u64 = (n) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(n));
    return b;
  };
  const pending = [root];
  while (pending.length) {
    const path = pending.pop();
    let rel = relative(root, path);
    // 与 Codex 的 plugin_content_hash 对齐：相对路径用目标平台的路径分隔符。
    if (platform === 'win32' && sep !== '\\') rel = rel.split(sep).join('\\');
    if (platform !== 'win32' && sep === '\\') rel = rel.split(sep).join('/');
    const base = rel.split(/[\\/]/).pop() || '';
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

export async function health(port = DEFAULT_PORT, host = '127.0.0.1', timeoutMs = 1200) {
  try {
    const res = await fetch(`http://${host}:${port}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return undefined;
    return await res.json();
  } catch {
    return undefined;
  }
}

export async function waitForHealth(port = DEFAULT_PORT, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const h = await health(port);
    if (h?.ok) return h;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return undefined;
}

export function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return true;
  } catch {
    return false;
  }
}

export function defaultCodexHome() {
  return process.env.CODEX_HOME || join(homedir(), '.codex');
}

export function workbuddyConfigDirs() {
  if (process.env.WORKBUDDY_CONFIG_DIR) return [process.env.WORKBUDDY_CONFIG_DIR];
  const candidates = [join(homedir(), '.workbuddy'), join(homedir(), '.workbuddy-ai')];
  const existing = candidates.filter((dir) => existsSync(dir));
  return existing.length ? existing : [candidates[0]];
}

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 把配置里已有的 `# >>> vexis-clients >>>` 区块替换为新内容；没有就追加。 */
export function replaceMarkerBlock(content, block, marker = 'vexis-clients') {
  const start = `# >>> ${marker} >>>`;
  const end = `# <<< ${marker} <<<`;
  const re = new RegExp(`(?:^|\\n)${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n?`, 'm');
  const bare = content.replace(/^\uFEFF/, '');
  if (re.test(bare)) return bare.replace(re, `\n${block}\n`);
  return `${bare.replace(/\s*$/, '')}${bare.trim() ? '\n\n' : ''}${block}\n`;
}

// ── 服务启动/停止 ────────────────────────────────────────────────────────

export function serverScriptPath(root = CLIENT_ROOT) {
  return join(root, 'clients/shared/server.mjs');
}

export function bridgePidPath(home) {
  return join(home, 'bridge.pid');
}

export async function startBridge({ root = CLIENT_ROOT, home = defaultClientHome(), port = DEFAULT_PORT, quiet = false } = {}) {
  mkdirSync(home, { recursive: true });
  const existing = await health(port);
  if (existing?.ok) {
    writeFileSync(bridgePidPath(home), `${existing.pid}\n`);
    if (!quiet) log(`桥接服务已在运行（${port}，pid ${existing.pid}）`);
    return { started: false, pid: existing.pid, port };
  }
  const server = serverScriptPath(root);
  if (!existsSync(server)) throw new Error(`bridge server not found: ${server}`);
  const logFile = join(home, 'bridge.log');
  const fd = openSync(logFile, 'a');
  const child = spawn(process.execPath, [server, '--port', String(port)], {
    detached: true,
    stdio: ['ignore', fd, fd],
    env: { ...process.env, DSH_CLIENT_HOME: home },
    windowsHide: true,
  });
  child.unref();
  try { closeSync(fd); } catch { /* ignore */ }
  const h = await waitForHealth(port, 20000);
  if (!h?.ok) {
    throw new Error(`bridge failed to start. See ${logFile}`);
  }
  writeFileSync(bridgePidPath(home), `${h.pid}\n`);
  if (!quiet) log(`桥接服务已启动：http://127.0.0.1:${port}（pid ${h.pid}）`);
  return { started: true, pid: h.pid, port };
}

export async function stopBridge({ home = defaultClientHome(), port = DEFAULT_PORT } = {}) {
  const h = await health(port);
  let pid = h?.pid;
  if (!pid && existsSync(bridgePidPath(home))) {
    pid = Number(readFileSync(bridgePidPath(home), 'utf8').trim());
  }
  if (!pid) {
    log('桥接服务未运行');
    return { stopped: false };
  }
  try { process.kill(pid); } catch { /* ignore */ }
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    if (!(await health(port))) break;
    await wait(200);
  }
  try { rmSync(bridgePidPath(home), { force: true }); } catch { /* ignore */ }
  log(`桥接服务已停止（pid ${pid}）`);
  return { stopped: true, pid };
}

// ── 自启动 ───────────────────────────────────────────────────────────────

function writeFileSafe(file, content, mode) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  if (mode) { try { chmodSync(file, mode); } catch { /* ignore */ } }
}

export function installAutostart({ platform = process.platform, root = CLIENT_ROOT, home = defaultClientHome(), port = DEFAULT_PORT, osHome = homedir() } = {}) {
  const server = serverScriptPath(root);
  const node = process.execPath;
  const results = [];
  if (platform === 'win32') {
    const appData = process.env.VEXIS_APPDATA || process.env.APPDATA || join(osHome, 'AppData/Roaming');
    const startup = process.env.VEXIS_STARTUP_DIR || join(appData, 'Microsoft/Windows/Start Menu/Programs/Startup');
    const vbs = join(startup, 'VexisDshBridge.vbs');
    const vbsStr = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const vbsQuote = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const cmd = `${vbsQuote(node)} ${vbsQuote(server)} --port ${Number(port)}`;
    const runLine = `WshShell.Run ${vbsQuote(cmd)}, 0, False`;
    const content = [
      'Set WshShell = CreateObject("WScript.Shell")',
      `WshShell.Environment("PROCESS")("DSH_CLIENT_HOME") = ${vbsStr(home)}`,
      runLine,
      '',
    ].join('\r\n');
    writeFileSafe(vbs, content);
    results.push(vbs);
    const programs = process.env.VEXIS_PROGRAMS_DIR || join(appData, 'Microsoft/Windows/Start Menu/Programs');
    const urlFile = join(programs, '星辰破甲控制台.url');
    writeFileSafe(urlFile, `[InternetShortcut]\r\nURL=http://127.0.0.1:${port}/console\r\n`);
    results.push(urlFile);
    try {
      const desktop = join(osHome, 'Desktop');
      if (existsSync(desktop)) {
        const deskUrl = join(desktop, '星辰破甲控制台.url');
        writeFileSafe(deskUrl, `[InternetShortcut]\r\nURL=http://127.0.0.1:${port}/console\r\n`);
        results.push(deskUrl);
      }
    } catch { /* ignore */ }
  } else if (platform === 'darwin') {
    const plist = join(osHome, 'Library/LaunchAgents/com.vexis.dsh-clients.plist');
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.vexis.dsh-clients</string>
  <key>ProgramArguments</key>
  <array>
    <string>${esc(node)}</string>
    <string>${esc(server)}</string>
    <string>--port</string>
    <string>${esc(String(port))}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>DSH_CLIENT_HOME</key><string>${esc(home)}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${esc(join(home, 'bridge.log'))}</string>
  <key>StandardErrorPath</key><string>${esc(join(home, 'bridge.log'))}</string>
</dict>
</plist>
`;
    writeFileSafe(plist, content);
    results.push(plist);
    if (process.platform === 'darwin') {
      try {
        spawnSync('launchctl', ['bootstrap', `gui/${process.getuid?.() ?? 501}`, plist], { stdio: 'ignore' });
        spawnSync('launchctl', ['enable', `gui/${process.getuid?.() ?? 501}/com.vexis.dsh-clients`], { stdio: 'ignore' });
      } catch { /* ignore */ }
    }
  } else {
    const autostartDir = process.env.XDG_CONFIG_HOME ? join(process.env.XDG_CONFIG_HOME, 'autostart') : join(osHome, '.config/autostart');
    const desktop = join(autostartDir, 'vexis-dsh-clients.desktop');
    const quote = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
    const content = `[Desktop Entry]
Type=Application
Name=星辰破甲本地桥接
Comment=DSH / Codex / WorkBuddy 共用破甲引擎
Exec=env DSH_CLIENT_HOME=${quote(home)} ${quote(node)} ${quote(server)} --port ${Number(port)}
Terminal=false
NoDisplay=true
X-GNOME-Autostart-enabled=true
`;
    writeFileSafe(desktop, content, 0o644);
    results.push(desktop);
  }
  return results;
}

export function pluginSourceDir(root, client, plugin) {
  return client === 'codex'
    ? join(root, 'clients/codex/marketplace/plugins', plugin)
    : join(root, 'clients/workbuddy/plugins', plugin);
}

export function listDirs(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
}
