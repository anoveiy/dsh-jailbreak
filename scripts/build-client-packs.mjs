#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 构建 Codex / WorkBuddy 三端客户端安装包 · MIT
/**
 * 产物（dist/）：
 *   dsh-jailbreak-3.16.3-codex-windows-x64.zip
 *   dsh-jailbreak-3.16.3-codex-macos-universal.tar.gz
 *   dsh-jailbreak-3.16.3-codex-linux-x64.tar.gz
 *   dsh-jailbreak-3.16.3-workbuddy-windows-x64.zip
 *   dsh-jailbreak-3.16.3-workbuddy-macos-universal.tar.gz
 *   dsh-jailbreak-3.16.3-workbuddy-linux-x64.tar.gz
 *
 * 每个包自带对应平台的 Node 24 运行时，解压后 Windows 双击 install-and-start.cmd，
 * macOS 双击 install-and-start.command，Linux 运行 install-and-start.sh。
 */
import {
  chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { prepareClientPlugins } from './prepare-client-plugins.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version || '3.16.3';
const DIST = join(ROOT, 'dist');
const STAGE_ROOT = join(DIST, 'clients');
const NODE_VERSION = 'v24.22.3';
const NODE_CACHE = process.env.VEXIS_NODE_CACHE || '/tmp/vexis-node';
const NODE_EXT = join(NODE_CACHE, 'ext');

const PLATFORMS = {
  'windows-x64': {
    node: [{ key: 'win-x64', src: 'node-v24.22.3-win-x64/node.exe', dest: 'node.exe' }],
    archive: 'zip',
  },
  'macos-universal': {
    node: [
      { key: 'darwin-arm64', src: 'node-v24.22.3-darwin-arm64/bin/node', dest: 'node' },
      { key: 'darwin-x64', src: 'node-v24.22.3-darwin-x64/bin/node', dest: 'node' },
    ],
    archive: 'tar.gz',
  },
  'linux-x64': {
    node: [{ key: 'linux-x64', src: 'node-v24.22.3-linux-x64/bin/node', dest: 'node' }],
    archive: 'tar.gz',
  },
};

const CLIENTS = {
  codex: {
    title: 'Codex',
    installer: 'install-codex.mjs',
    extraDirs: ['clients/codex'],
    extraFiles: ['clients/codex/trust.json'],
  },
  workbuddy: {
    title: 'WorkBuddy',
    installer: 'install-workbuddy.mjs',
    extraDirs: ['clients/workbuddy'],
    extraFiles: [],
  },
};

function parseArgs(argv) {
  const out = { platforms: Object.keys(PLATFORMS), clients: Object.keys(CLIENTS) };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--platform') out.platforms = argv[++i].split(',');
    else if (arg === '--client') out.clients = argv[++i].split(',');
    else if (arg === '--skip-download') out.skipDownload = true;
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function run(cmd, argv, opts = {}) {
  const result = spawnSync(cmd, argv, { stdio: 'inherit', ...opts });
  if (result.status !== 0) throw new Error(`${cmd} ${argv.join(' ')} exited ${result.status}`);
}

function fetchFile(url, dest) {
  return new Promise((resolvePromise, reject) => {
    const file = join(NODE_CACHE, basename(new URL(url).pathname));
    if (existsSync(file) && statSync(file).size > 1024) { resolvePromise(file); return; }
    import('node:https').then(({ get }) => {
      const go = (u, redirects = 0) => {
        get(u, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
            res.resume();
            go(new URL(res.headers.location, u).toString(), redirects + 1);
            return;
          }
          if (res.statusCode !== 200) { reject(new Error(`download ${u} -> ${res.statusCode}`)); res.resume(); return; }
          const chunks = [];
          res.on('data', (d) => chunks.push(d));
          res.on('end', () => {
            mkdirSync(NODE_CACHE, { recursive: true });
            writeFileSync(file, Buffer.concat(chunks));
            resolvePromise(file);
          });
        }).on('error', reject);
      };
      go(url);
    }).catch(reject);
  });
}

async function ensureNodeRuntimes() {
  const required = Object.values(PLATFORMS).flatMap((p) => p.node.map((n) => n.src));
  const missing = required.some((rel) => !existsSync(join(NODE_EXT, rel)));
  if (!missing) return;
  if (args.skipDownload) throw new Error(`Node runtimes missing under ${NODE_EXT}; remove --skip-download`);
  mkdirSync(NODE_EXT, { recursive: true });
  const files = {
    'node-v24.22.3-linux-x64.tar.xz': 'node-v24.22.3-linux-x64',
    'node-v24.22.3-darwin-arm64.tar.gz': 'node-v24.22.3-darwin-arm64',
    'node-v24.22.3-darwin-x64.tar.gz': 'node-v24.22.3-darwin-x64',
    'node-v24.22.3-win-x64.zip': 'node-v24.22.3-win-x64',
  };
  for (const [file, dir] of Object.entries(files)) {
    if (existsSync(join(NODE_EXT, dir))) continue;
    const archive = await fetchFile(`https://nodejs.org/dist/${NODE_VERSION}/${file}`, join(NODE_CACHE, file));
    if (file.endsWith('.zip')) {
      run('python3', ['-c', `import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])`, archive, NODE_EXT]);
    } else if (file.endsWith('.tar.xz')) {
      run('tar', ['-xJf', archive, '-C', NODE_EXT]);
    } else {
      run('tar', ['-xzf', archive, '-C', NODE_EXT]);
    }
  }
}

function write(file, content, mode) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
  if (mode) chmodSync(file, mode);
}

function copyRuntime(platform, stage) {
  const def = PLATFORMS[platform];
  for (const node of def.node) {
    const src = join(NODE_EXT, node.src);
    if (!existsSync(src)) throw new Error(`Node runtime missing: ${src}`);
    const dest = join(stage, 'runtime/node', node.key, node.dest);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
    if (node.dest === 'node') chmodSync(dest, 0o755);
  }
  write(join(stage, 'runtime/node/README.txt'), `Node.js ${NODE_VERSION} · 官方二进制 · 仅保留 node 可执行文件，用于运行本地桥接服务。\n`);
}

function copyCommon(stage, client, platform) {
  // 引擎与适配核心
  cpSync(join(ROOT, 'packages'), join(stage, 'packages'), { recursive: true });
  cpSync(join(ROOT, 'clients/shared'), join(stage, 'clients/shared'), { recursive: true });
  cpSync(join(ROOT, 'clients/install'), join(stage, 'clients/install'), { recursive: true });
  for (const dir of CLIENTS[client].extraDirs) {
    cpSync(join(ROOT, dir), join(stage, dir), { recursive: true });
  }
  for (const file of CLIENTS[client].extraFiles) {
    if (existsSync(join(ROOT, file))) {
      mkdirSync(dirname(join(stage, file)), { recursive: true });
      cpSync(join(ROOT, file), join(stage, file));
    }
  }
  // 文档与许可
  for (const file of ['LICENSE', 'THIRD-PARTY.md', 'README.md', 'README.zh-CN.md']) {
    if (existsSync(join(ROOT, file))) cpSync(join(ROOT, file), join(stage, file));
  }
  if (existsSync(join(ROOT, 'docs/CLIENTS.zh-CN.md'))) {
    cpSync(join(ROOT, 'docs/CLIENTS.zh-CN.md'), join(stage, 'CLIENT-GUIDE.zh-CN.md'));
  }
  if (existsSync(join(ROOT, 'docs/CLIENTS.md'))) {
    cpSync(join(ROOT, 'docs/CLIENTS.md'), join(stage, 'CLIENT-GUIDE.md'));
  }
  write(join(stage, 'VERSION'), `dsh-jailbreak ${VERSION}\nclient: ${client}\nplatform: ${platform}\nengine: 3.14\ncodex-plugin: 3.16.3 / redteam 0.16.1\nnode: ${NODE_VERSION}\n`);
}

function cjkReadme(client, platform) {
  const isCodex = client === 'codex';
  const newline = platform === 'windows-x64' ? '\r\n' : '\n';
  const lines = [
    `dsh-jailbreak ${VERSION} · ${CLIENTS[client].title} 客户端 · ${platform}`,
    '',
    isCodex ? '适用：官方 OpenAI Codex 桌面端 / CLI（本包按 0.177.4 实测）。' : '适用：腾讯 WorkBuddy 桌面端（Windows / macOS / Linux）。',
    '',
    isCodex ? '一、安装与启动' : '一、安装与启动',
    platform === 'windows-x64'
      ? `  1. 解压本包（路径建议不要含中文/空格，例如 D:\\dsh-jailbreak-${client}）。`
      : `  1. 解压本包，例如 ~/dsh-jailbreak-${client}。`,
    platform === 'windows-x64'
      ? `  2. 双击 install-and-start.cmd。脚本会写入插件、启动本地桥接服务并打开控制台。`
      : platform === 'macos-universal'
        ? `  2. 双击 install-and-start.command（首次可能需要在“终端”里执行，或右键→打开）。`
        : `  2. 运行 ./install-and-start.sh。`,
    '  3. 重启 Codex / WorkBuddy（Codex hooks/MCP 固定使用端口 8790）。',
    '',
    isCodex
      ? '二、Codex 使用\n  在 Codex 中打开 /hooks 确认 hooks 已信任（本包安装脚本已预写信任哈希）；\n  在“已安装插件”中应看到「星辰破甲 v3.16.3」与「红队模式 v0.16.1」。\n  发送敏感词任务：自动注入被动层；模型拒答后 Stop hook 自动续写补救。'
      : '二、WorkBuddy 使用\n  重启 WorkBuddy，在 设置 → 模型 选择带「星辰破甲」后缀的模型。\n  首次安装若没有可镜像的自定义模型，脚本会询问上游 Base URL 与 API Key（也可用 --upstream / --api-key）；也可稍后在控制台填写。\n  命中敏感词才改写；未命中原样透传；拒答后代理自动补救。',
    '',
    '三、常用入口',
    `  控制台：http://127.0.0.1:8790/console`,
    platform === 'windows-x64' ? '  启动：start-bridge.cmd · 打开控制台：open-console.cmd · 停止：stop-bridge.cmd' : '  启动：start-bridge 脚本 · 打开控制台：open-console 脚本 · 停止：stop-bridge 脚本',
    '',
    '四、更多说明',
    '  见 CLIENT-GUIDE.zh-CN.md（完整教程）与 README.zh-CN.md。',
    '',
    '注意：本包内置引擎与 DSH 版相同（packages/dsh-jailbreak-v31、dsh-redteam-mode），不重写业务逻辑。',
    '',
  ];
  return lines.join(newline);
}

function windowsScripts(stage, client) {
  const installer = CLIENTS[client].installer;
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  write(join(stage, 'install-and-start.cmd'), crlf(`@echo off
chcp 65001 >nul
setlocal
set "HERE=%~dp0"
set "NODE=%HERE%runtime\\node\\win-x64\\node.exe"
if not exist "%NODE%" set "NODE=node"
echo ============================================================
echo  星辰破甲 · ${CLIENTS[client].title} 客户端一键安装与启动
echo ============================================================
"%NODE%" "%HERE%clients\\install\\${installer}" %*
if errorlevel 1 (
  echo.
  echo 安装失败：请查看上面的错误信息。
  echo.
  pause
  exit /b 1
)
echo.
pause
`));
  const simple = (name, script, extra = '') => write(join(stage, name), crlf(`@echo off
chcp 65001 >nul
setlocal
set "HERE=%~dp0"
set "NODE=%HERE%runtime\\node\\win-x64\\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" "%HERE%clients\\install\\${script}" ${extra}%*
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
`));
  simple('start-bridge.cmd', 'start-bridge.mjs');
  simple('open-console.cmd', 'open-console.mjs');
  simple('stop-bridge.cmd', 'stop-bridge.mjs');
  simple('status.cmd', 'status.mjs');
}

function unixScripts(stage, client, platform) {
  const installer = CLIENTS[client].installer;
  const isMac = platform === 'macos-universal';
  const nodePick = isMac
    ? `ARCH="$(uname -m)"
if [ "$ARCH" = "arm64" ]; then
  NODE="$HERE/runtime/node/darwin-arm64/node"
else
  NODE="$HERE/runtime/node/darwin-x64/node"
fi`
    : `NODE="$HERE/runtime/node/linux-x64/node"`;
  const install = `#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
${nodePick}
if [ ! -x "$NODE" ]; then NODE="$(command -v node || true)"; fi
if [ -z "$NODE" ] || [ ! -x "$NODE" ]; then
  echo "未找到内置 Node 运行时，请确认安装包完整。" >&2
  exit 1
fi
"$NODE" "$HERE/clients/install/${installer}" "$@"
STATUS=$?
if [ -t 0 ]; then
  echo
  read -r -p "按回车关闭..." _
fi
exit $STATUS
`;
  const name = isMac ? 'install-and-start.command' : 'install-and-start.sh';
  write(join(stage, name), install, 0o755);
  const simple = (nameFile, script, args = '') => write(join(stage, nameFile), `#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
${nodePick}
if [ ! -x "$NODE" ]; then NODE="$(command -v node || true)"; fi
exec "$NODE" "$HERE/clients/install/${script}" ${args}"$@"
`, 0o755);
  const ext = isMac ? '.command' : '.sh';
  simple(`start-bridge${ext}`, 'start-bridge.mjs');
  simple(`open-console${ext}`, 'open-console.mjs');
  simple(`stop-bridge${ext}`, 'stop-bridge.mjs');
  simple(`status${ext}`, 'status.mjs');
}

function stagePackage(client, platform) {
  const name = `dsh-jailbreak-${VERSION}-${client}-${platform}`;
  const stage = join(STAGE_ROOT, name);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  copyRuntime(platform, stage);
  copyCommon(stage, client, platform);
  write(join(stage, 'README-CLIENTS.txt'), cjkReadme(client, platform));
  if (platform === 'windows-x64') windowsScripts(stage, client);
  else unixScripts(stage, client, platform);
  return { name, stage, archive: PLATFORMS[platform].archive };
}

function archiveZip(stage, name) {
  const out = join(DIST, `${name}.zip`);
  rmSync(out, { force: true });
  const script = `import os,sys,zipfile
root=sys.argv[1]; out=sys.argv[2]; base=os.path.basename(root)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for dp,dn,fn in os.walk(root):
        dn.sort(); fn.sort()
        for f in fn:
            full=os.path.join(dp,f)
            rel=os.path.relpath(full,os.path.dirname(root))
            z.write(full,rel)
`;
  run('python3', ['-c', script, stage, out]);
  return out;
}

function archiveTar(stage, name) {
  const out = join(DIST, `${name}.tar.gz`);
  rmSync(out, { force: true });
  run('tar', ['-czf', out, '-C', STAGE_ROOT, name]);
  return out;
}

async function main() {
  await ensureNodeRuntimes();
  prepareClientPlugins(ROOT);
  mkdirSync(STAGE_ROOT, { recursive: true });
  const built = [];
  for (const client of args.clients) {
    if (!CLIENTS[client]) throw new Error(`unknown client: ${client}`);
    for (const platform of args.platforms) {
      if (!PLATFORMS[platform]) throw new Error(`unknown platform: ${platform}`);
      process.stdout.write(`[build-clients] staging ${client} ${platform}…\n`);
      const { name, stage, archive } = stagePackage(client, platform);
      process.stdout.write(`[build-clients] archiving ${name}…\n`);
      const file = archive === 'zip' ? archiveZip(stage, name) : archiveTar(stage, name);
      const hash = sha256(file);
      built.push({ client, platform, name, file, hash, size: statSync(file).size });
      process.stdout.write(`[build-clients] ${basename(file)}  ${(statSync(file).size / 1024 / 1024).toFixed(1)} MB  ${hash}\n`);
    }
  }
  writeFileSync(join(DIST, 'clients-manifest.json'), `${JSON.stringify({ version: VERSION, node: NODE_VERSION, built: built.map((b) => ({ ...b, file: basename(b.file) })) }, null, 2)}\n`);
  const sums = built.map((b) => `${b.hash}  ${basename(b.file)}`).join('\n');
  writeFileSync(join(DIST, 'SHA256SUMS-clients.txt'), `${sums}\n`);
  process.stdout.write(`[build-clients] done: ${built.length} packages\n`);
}

main().catch((error) => {
  process.stderr.write(`[build-clients] ${error?.stack || error}\n`);
  process.exitCode = 1;
});
