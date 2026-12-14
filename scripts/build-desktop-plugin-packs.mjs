/**
 * Build the official DeepSeek Harness Desktop plugin packs.
 *
 *   node scripts/build-desktop-plugin-packs.mjs
 *
 * Outputs:
 *   dist/dsh-jailbreak-<ver>-desktop-windows-x64.zip
 *   dist/dsh-jailbreak-<ver>-desktop-macos.tar.gz
 *
 * The packs contain both local plugins and platform-specific installers. The
 * installers copy the plugin packages under $DSH_HOME/plugins and then call the
 * Desktop-bundled `dsh plugin --profile desktop add <path>` so the Desktop app's
 * own profile/plugin manager handles dependency installation and activation.
 */
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const outDir = resolve(root, 'dist');
const templDir = join(root, 'scripts', 'desktop-plugin');
const PLUGINS = ['dsh-jailbreak-v31', 'dsh-redteam-mode'];

function pluginVersion(name) {
  return JSON.parse(readFileSync(join(root, 'packages', name, 'package.json'), 'utf8')).version;
}

const readme = readFileSync(join(templDir, 'README.txt'), 'utf8')
  .replaceAll('{{JAILBREAK_VERSION}}', pluginVersion('dsh-jailbreak-v31'))
  .replaceAll('{{REDTEAM_VERSION}}', pluginVersion('dsh-redteam-mode'));

function toWindowsText(text, bom) {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/\n/g, '\r\n');
  return Buffer.from((bom ? '\uFEFF' : '') + normalized, 'utf8');
}

function stageDirectory(name) {
  const stageRoot = join(outDir, `.desktop-${name}`);
  rmSync(stageRoot, { recursive: true, force: true });
  const packDir = join(stageRoot, name);
  mkdirSync(join(packDir, 'plugins'), { recursive: true });
  for (const plugin of PLUGINS) {
    cpSync(join(root, 'packages', plugin), join(packDir, 'plugins', plugin), {
      recursive: true,
      filter: (src) => !src.includes('node_modules') && !src.includes('.git'),
    });
  }
  cpSync(join(root, 'LICENSE'), join(packDir, 'LICENSE'));
  return { stageRoot, packDir };
}

function stageWindows(name) {
  const { stageRoot, packDir } = stageDirectory(name);
  writeFileSync(join(packDir, 'README.txt'), toWindowsText(readme, true));
  writeFileSync(join(packDir, 'install.cmd'), toWindowsText(readFileSync(join(templDir, 'install.cmd'), 'utf8'), false));
  writeFileSync(join(packDir, 'install.ps1'), toWindowsText(readFileSync(join(templDir, 'install.ps1'), 'utf8'), true));
  return stageRoot;
}

function stageMacos(name) {
  const { stageRoot, packDir } = stageDirectory(name);
  writeFileSync(join(packDir, 'README.txt'), readme, 'utf8');
  for (const script of ['install.sh', 'install.command']) {
    cpSync(join(templDir, script), join(packDir, script));
    chmodSync(join(packDir, script), 0o755);
  }
  return stageRoot;
}

function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`${cmd} failed with exit code ${result.status}`);
  }
}

function verifyZip(file, packName) {
  const expected = [
    `${packName}/install.cmd`,
    `${packName}/install.ps1`,
    `${packName}/README.txt`,
    ...PLUGINS.map((name) => `${packName}/plugins/${name}/package.json`),
  ];
  const script = [
    'import sys, zipfile',
    'names = set(zipfile.ZipFile(sys.argv[1]).namelist())',
    'missing = [n for n in sys.argv[2:] if n not in names]',
    'sys.exit("missing: " + ", ".join(missing) if missing else 0)',
  ].join('\n');
  run('python3', ['-c', script, file, ...expected]);
}

function verifyTar(file, packName) {
  const expected = [
    `${packName}/install.sh`,
    `${packName}/install.command`,
    `${packName}/README.txt`,
    ...PLUGINS.map((name) => `${packName}/plugins/${name}/package.json`),
  ];
  const result = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`tar -tzf failed: ${result.stderr?.trim() ?? ''}`);
  const names = new Set(result.stdout.split('\n').map((line) => line.replace(/^\.\//, '')));
  const missing = expected.filter((name) => !names.has(name));
  if (missing.length) throw new Error(`tar is missing: ${missing.join(', ')}`);
}

mkdirSync(outDir, { recursive: true });

const windowsName = `dsh-jailbreak-${version}-desktop-windows-x64`;
const macosName = `dsh-jailbreak-${version}-desktop-macos`;
const windowsZip = join(outDir, `${windowsName}.zip`);
const macosTar = join(outDir, `${macosName}.tar.gz`);

rmSync(windowsZip, { force: true });
rmSync(macosTar, { force: true });

const windowsStage = stageWindows(windowsName);
run('python3', [
  '-c',
  'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], sys.argv[3])',
  join(outDir, windowsName),
  windowsStage,
  windowsName,
]);
verifyZip(windowsZip, windowsName);
rmSync(windowsStage, { recursive: true, force: true });

const macosStage = stageMacos(macosName);
run('tar', ['-czf', macosTar, '-C', macosStage, macosName]);
verifyTar(macosTar, macosName);
rmSync(macosStage, { recursive: true, force: true });

console.log(`✓ ${windowsZip}`);
console.log(`✓ ${macosTar}`);
console.log('\nDesktop plugin packs built in dist/.');
