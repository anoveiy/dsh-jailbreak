/**
 * 内置运行时的整包构建：DSH + 2 个插件 + 便携 Node → 三平台可下载产物。
 *
 *   node scripts/build-runtime.mjs --target linux-x64 --staging /tmp/bt
 *   node scripts/build-runtime.mjs --all
 *
 * 前置（staging 目录里需已存在）：
 *   <staging>/<target>/node_modules/@deepseek-ai/dsh   npm --os/--cpu 装好的 DSH 树
 *   <staging>/node/node-<nodeVer>-<platform>-<arch>.{tar.gz,zip}   官方 Node 运行时
 *
 * 产物布局（解压即用，无需系统预装 Node）：
 *   dsh/node_modules/@deepseek-ai/dsh/lib/bin.js   入口
 *   node/                                          便携 Node
 *   plugins/<两个插件>                              源码形态，便于审阅
 *   home/profiles/jailbreak/                       预装好两个插件的 DSH_HOME
 *   bin/dsh、bin/dsh.cmd                           启动器
 *   install.sh、install.ps1                        安装器
 *
 * 脚本内不做任何联网动作：装 DSH 与下 Node 都由调用方先备好，构建可离线复现。
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  chmodSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] ?? d : d;
};

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const dshVersion = opt('dsh', '0.3.0-rc.2');
const nodeVersion = opt('node', 'v24.22.3');
const staging = resolve(opt('staging', '/tmp/bt'));
const outDir = resolve(root, opt('out', 'dist'));

const TARGETS = [
  { id: 'linux-x64', os: 'linux', arch: 'x64', nodePlat: 'linux', zip: false },
  { id: 'darwin-x64', os: 'darwin', arch: 'x64', nodePlat: 'darwin', zip: false },
  { id: 'darwin-arm64', os: 'darwin', arch: 'arm64', nodePlat: 'darwin', zip: false },
  { id: 'win32-x64', os: 'win32', arch: 'x64', nodePlat: 'win', zip: true },
];

const selected = has('--all') ? TARGETS : TARGETS.filter((t) => t.id === opt('target', ''));

// 只有这两个插件进包；其余本地插件一律不随包分发。
const PLUGINS = ['dsh-jailbreak-v31', 'dsh-redteam-mode'];

// 密钥类文件名：即使出现在源树里也不允许进包。
const FORBIDDEN = [
  /(^|\/)\.credentials\.yaml/,
  /(^|\/)\.env$/,
  /(^|\/)sessions\.db$/,
  /(^|\/)\.anonymous-user-id$/,
];

function die(msg) {
  console.error(`停止：${msg}`);
  process.exit(1);
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) die(`${cmd} ${args.join(' ')} 失败（${r.status}）`);
}

function sha256(file) {
  const h = createHash('sha256');
  h.update(readFileSync(file));
  return h.digest('hex');
}

function copyTree(from, to, filter) {
  cpSync(from, to, { recursive: true, dereference: false, filter });
}

function assertNoSecrets(dir) {
  const scan = spawnSync('find', [dir, '-type', 'f'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (scan.status !== 0) die('脱敏扫描失败（find 退出非零）');
  const bad = scan.stdout
    .split('\n')
    .filter(Boolean)
    .filter((line) => FORBIDDEN.some((re) => re.test(line)));
  if (bad.length) die(`包内出现不该分发的文件：\n${bad.join('\n')}`);
}

function stageBanner(dir, target) {
  writeFileSync(
    join(dir, 'PLATFORM'),
    [
      `platform=${target.os}-${target.arch}`,
      `bundle=${pkg.name}@${version}`,
      `dsh=${dshVersion}`,
      `node=${nodeVersion}`,
      `built=${new Date().toISOString()}`,
    ].join('\n') + '\n',
    'utf8',
  );
}

function writeHome(dir) {
  const home = join(dir, 'home');
  const profile = join(home, 'profiles', 'jailbreak');
  mkdirSync(join(profile, 'node_modules'), { recursive: true });

  writeFileSync(
    join(profile, 'cordis.yml'),
    [
      '# dsh profile root — 空列表。插件树由 package.json 的 bundles 叠加 cordis.patch.yml 组成。',
      '# 要改行为请编辑 cordis.patch.yml，不要改这里。',
      '[]',
      '',
    ].join('\n'),
    'utf8',
  );

  writeFileSync(
    join(profile, 'cordis.patch.yml'),
    [
      '# 内置两个插件的默认配置覆盖点。插件自带的 patch 已经会把自己插进来，',
      '# 这里留空；想关掉某个能力时在下面对应目标上写 disabled: true。',
      '[]',
      '',
    ].join('\n'),
    'utf8',
  );

  writeFileSync(
    join(profile, 'package.json'),
    JSON.stringify(
      {
        name: 'dsh-profile-jailbreak',
        private: true,
        dependencies: {
          'dsh-jailbreak-v31': 'file:../../../plugins/dsh-jailbreak-v31',
          'dsh-redteam-mode': 'file:../../../plugins/dsh-redteam-mode',
        },
        dsh: {
          profile: {
            bundles: [
              '@deepseek-ai/dsh-base',
              '@deepseek-ai/dsh-web-app',
              'dsh-jailbreak-v31',
              'dsh-redteam-mode',
            ],
          },
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );

  // 插件以真实目录落进 profile，避免 Windows 上符号链接需要管理员权限。
  for (const name of PLUGINS) {
    const from = join(dir, 'plugins', name);
    const to = join(profile, 'node_modules', name);
    copyTree(from, to, (src) => !src.includes('node_modules'));
  }
}

/** 解 zip：unzip → python3 zipfile → tar（bsdtar 在 Windows 上能吃 zip），谁先成谁算。 */
function extractZip(file, dest) {
  const tries = [
    ['unzip', ['-q', file, '-d', dest]],
    ['python3', ['-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', file, dest]],
    ['tar', ['-xf', file, '-C', dest]],
  ];
  for (const [cmd, args] of tries) {
    if (spawnSync(cmd, args, { stdio: 'ignore' }).status === 0) return;
  }
  die(`解包失败（unzip/python3/tar 都不可用）：${file}`);
}

function build(target) {
  const srcTree = join(staging, target.id);
  const entry = join(srcTree, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  if (!existsSync(entry)) die(`缺少 ${target.id} 的 DSH 树：${entry}`);

  const nodeFile = join(
    staging,
    'node',
    `node-${nodeVersion}-${target.nodePlat}-${target.arch}.${target.os === 'win32' ? 'zip' : 'tar.gz'}`,
  );
  if (!existsSync(nodeFile)) die(`缺少 Node 运行时：${nodeFile}`);

  const base = `dsh-jailbreak-${version}-${target.os}-${target.arch}`;
  const work = join(outDir, `.rt-${target.id}`);
  rmSync(work, { recursive: true, force: true });
  const stageDir = join(work, base);
  mkdirSync(stageDir, { recursive: true });

  console.log(`\n▶ ${base}`);
  console.log('  · 复制 DSH 运行时');
  copyTree(srcTree, join(stageDir, 'dsh'));

  console.log('  · 解包便携 Node');
  const nodeDir = join(stageDir, 'node');
  mkdirSync(nodeDir, { recursive: true });
  if (target.os === 'win32') {
    extractZip(nodeFile, nodeDir);
  } else {
    run('tar', ['-xzf', nodeFile, '-C', nodeDir, '--strip-components=1']);
  }
  if (target.os === 'win32') {
    // zip 里是 node-<ver>-win-x64/ 一层，摊平到 node/
    const inner = join(nodeDir, `node-${nodeVersion}-win-${target.arch}`);
    if (existsSync(inner)) {
      for (const e of ['node.exe', 'npm', 'npm.cmd', 'npx', 'npx.cmd', 'node_modules', 'README.md', 'LICENSE', 'CHANGELOG.md']) {
        const p = join(inner, e);
        if (existsSync(p)) cpSync(p, join(nodeDir, e), { recursive: true });
      }
      rmSync(inner, { recursive: true, force: true });
    }
  }

  console.log('  · 放入两个插件');
  for (const name of PLUGINS) {
    const from = join(root, 'packages', name);
    if (!existsSync(from)) die(`缺少插件源：${from}`);
    copyTree(from, join(stageDir, 'plugins', name), (src) => !src.includes('node_modules') && !src.includes('.test.'));
  }

  console.log('  · 生成 DSH_HOME（profile=jailbreak）');
  writeHome(stageDir);

  console.log('  · 写入启动器与安装器');
  const bin = join(stageDir, 'bin');
  mkdirSync(bin, { recursive: true });
  const tpl = (n) => readFileSync(join(root, 'scripts', 'templates', n), 'utf8');
  if (target.os === 'win32') {
    writeFileSync(join(bin, 'dsh.cmd'), tpl('dsh.cmd'), 'utf8');
    writeFileSync(join(stageDir, 'install.ps1'), tpl('install-runtime.ps1'), 'utf8');
  } else {
    writeFileSync(join(bin, 'dsh'), tpl('dsh.sh'), 'utf8');
    chmodSync(join(bin, 'dsh'), 0o755);
    writeFileSync(join(stageDir, 'install.sh'), tpl('install-runtime.sh'), 'utf8');
    chmodSync(join(stageDir, 'install.sh'), 0o755);
  }

  for (const f of ['README.md', 'README.zh-CN.md', 'LICENSE', 'THIRD-PARTY.md']) {
    const src = join(root, f);
    if (existsSync(src)) cpSync(src, join(stageDir, f));
  }
  stageBanner(stageDir, target);

  console.log('  · 脱敏检查');
  assertNoSecrets(stageDir);

  console.log('  · 打包');
  const tgz = join(outDir, `${base}.tar.gz`);
  run('tar', ['-czf', tgz, '-C', work, base]);
  const lines = [`${sha256(tgz)}  ${base}.tar.gz`];

  if (target.zip) {
    const zipFile = join(outDir, `${base}.zip`);
    rmSync(zipFile, { force: true });
    const py = spawnSync('python3', [
      '-c',
      'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], sys.argv[3])',
      zipFile.replace(/\.zip$/, ''),
      work,
      base,
    ], { stdio: 'inherit' });
    if (py.status !== 0) {
      // 没有 python3 就退回 zip 命令（Windows runner 上则用 Compress-Archive）
      const z = spawnSync('zip', ['-qr', zipFile, base], { cwd: work, stdio: 'inherit' });
      if (z.status !== 0) die(`打 zip 失败：${zipFile}`);
    }
    lines.push(`${sha256(zipFile)}  ${base}.zip`);
  }

  writeFileSync(join(outDir, `.${target.id}.sha256`), lines.join('\n') + '\n', 'utf8');
  rmSync(work, { recursive: true, force: true });

  for (const l of lines) console.log(`  ✓ ${l.slice(66)}  ${(statSync(join(outDir, l.slice(66))).size / 1048576).toFixed(1)} MB`);
}

if (!selected.length) die('用 --target <id> 或 --all 指定目标');
mkdirSync(outDir, { recursive: true });
for (const t of selected) build(t);

// 汇总校验和
const sums = [];
for (const t of selected) {
  const f = join(outDir, `.${t.id}.sha256`);
  if (existsSync(f)) {
    sums.push(readFileSync(f, 'utf8').trimEnd());
    rmSync(f, { force: true });
  }
}
writeFileSync(join(outDir, 'SHA256SUMS.txt'), sums.join('\n') + '\n', 'utf8');
console.log(`\n完成：${selected.length} 个目标 → ${outDir}`);
