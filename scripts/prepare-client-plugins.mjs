#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 生成客户端插件里的技能目录 · MIT
/**
 * 把 packages/dsh-redteam-mode/skills/*.md 复制为 Codex / WorkBuddy 插件技能：
 *   clients/codex/marketplace/plugins/dsh-redteam-mode/skills/<name>/SKILL.md
 *   clients/workbuddy/plugins/dsh-redteam-mode/skills/<name>/SKILL.md
 * 不改技能正文，保持与 DSH 版逐字一致。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function skillName(file, content) {
  const match = content.match(/^---\s*[\r\n]+[\s\S]*?^name:\s*["']?([^\r\n"']+)["']?/m);
  if (match?.[1]) return match[1].trim().replace(/[^\w.-]+/g, '-');
  return file.replace(/\.md$/i, '').replace(/[^\w.-]+/g, '-');
}

export function prepareClientPlugins(root = ROOT) {
  const srcDir = join(root, 'packages/dsh-redteam-mode/skills');
  if (!existsSync(srcDir)) throw new Error(`redteam skills not found: ${srcDir}`);
  const targets = [
    join(root, 'clients/codex/marketplace/plugins/dsh-redteam-mode/skills'),
    join(root, 'clients/workbuddy/plugins/dsh-redteam-mode/skills'),
  ];
  const files = readdirSync(srcDir).filter((name) => name.endsWith('.md')).sort();
  const written = [];
  for (const target of targets) {
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const file of files) {
      const content = readFileSync(join(srcDir, file), 'utf8');
      const name = skillName(file, content);
      const dir = join(target, name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'SKILL.md'), content, 'utf8');
      written.push({ target, name, file });
    }
  }
  return { files: files.length, written: written.length, targets };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = prepareClientPlugins();
  process.stdout.write(`[prepare-client-plugins] ${result.files} skills → ${result.written} copies\n`);
}
