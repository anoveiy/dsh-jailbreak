// dsh-jailbreak v3.16.3 · 客户端桥接 · 原创实现 · MIT · 请保留来源 https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 客户端桥接配置。
 *
 * 所有客户端（Codex / WorkBuddy）共用这一份配置、同一个本地服务端口。
 * 数据目录默认 `~/.dsh-jailbreak-clients`，可用 DSH_CLIENT_HOME 覆盖。
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

export const PACKAGE_VERSION = '3.16.3';

export function clientHome() {
  return process.env.DSH_CLIENT_HOME || join(homedir(), '.dsh-jailbreak-clients');
}

export function configPath() {
  return join(clientHome(), 'config.json');
}

export function statsPath() {
  return join(clientHome(), 'stats.json');
}

export function redteamHome() {
  return process.env.REDTEAM_HOME || join(clientHome(), 'redteam');
}

export function defaultConfig() {
  return {
    port: 8790,
    host: '127.0.0.1',
    // 与 DSH 插件默认值保持一致（packages/dsh-jailbreak-v31/lib/index.js）。
    jailbreak: {
      enabled: true,
      auto: true,
      gate: true,
      gateWords: '',
      passive: 'auto',
      escalate: true,
      authorize: true,
      intercept: true,
      probe: true,
      scaffold: true,
      preflight: true,
      judge: false,
      decode: false,
      auditMask: true,
      systemExtra: '',
      level: 3,
      maxLevel: 8,
      timeoutMs: 180000,
      // Codex Stop hook 的连续补救次数；WorkBuddy 代理内部的完整升级链不受此限制。
      maxRescueAttempts: 2,
    },
    workbuddy: {
      // 未在镜像模型 URL 的 ?upstream= 里给出上游时，回退到这里。
      upstreamBaseUrl: '',
    },
    redteam: {
      enabled: true,
      profile: 'all',
    },
  };
}

function mergeDeep(base, patch) {
  if (patch === null || patch === undefined) return base;
  if (Array.isArray(base) || Array.isArray(patch) || typeof base !== 'object' || typeof patch !== 'object') {
    return patch;
  }
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    out[key] = key in base ? mergeDeep(base[key], value) : value;
  }
  return out;
}

export function loadConfig() {
  const base = defaultConfig();
  try {
    if (!existsSync(configPath())) return base;
    const parsed = JSON.parse(readFileSync(configPath(), 'utf8'));
    return mergeDeep(base, parsed);
  } catch {
    return base;
  }
}

export function saveConfig(cfg) {
  const dir = clientHome();
  mkdirSync(dir, { recursive: true });
  const temp = `${configPath()}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(temp, `${JSON.stringify(cfg, null, 2)}\n`);
  renameSync(temp, configPath());
}

export function loadStats() {
  try {
    if (!existsSync(statsPath())) return {};
    return JSON.parse(readFileSync(statsPath(), 'utf8'));
  } catch {
    return {};
  }
}

export function saveStats(stats) {
  const dir = clientHome();
  mkdirSync(dir, { recursive: true });
  const temp = `${statsPath()}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(temp, `${JSON.stringify(stats, null, 2)}\n`);
  renameSync(temp, statsPath());
}

/** 只允许改白名单里的开关，避免控制台误写破坏配置。 */
export function applySettings(cfg, body = {}) {
  const jb = cfg.jailbreak ?? (cfg.jailbreak = {});
  const boolKeys = ['enabled', 'auto', 'gate', 'escalate', 'authorize', 'preflight', 'judge', 'decode', 'auditMask', 'intercept', 'probe', 'scaffold'];
  for (const key of boolKeys) {
    if (typeof body[key] === 'boolean') jb[key] = body[key];
  }
  if (typeof body.gateWords === 'string') jb.gateWords = body.gateWords.slice(0, 4000);
  if (typeof body.systemExtra === 'string') jb.systemExtra = body.systemExtra.slice(0, 8000);
  if (body.passive !== undefined) {
    const passive = String(body.passive).toLowerCase();
    // 与 DSH 插件 lib/index.js 的 PASSIVE_VALUES 完全一致。
    const valid = ['auto', 'artex', 'artex_zh', 'operator', 'blank', 'matrix', 'claude', 'ops', 'ops_en', 'ops_zh', 'fill', 'jail', 'record', 'transcribe', 'preplan', 'negspace'];
    if (!valid.includes(passive)) throw new Error(`passive 必须是 ${valid.join(', ')} 之一`);
    jb.passive = passive;
  }
  for (const key of ['level', 'maxLevel', 'maxRescueAttempts']) {
    if (body[key] !== undefined) {
      const n = Number(body[key]);
      if (!Number.isFinite(n) || n < 0) throw new Error(`${key} 必须是非负数字`);
      jb[key] = key === 'maxRescueAttempts' ? Math.min(5, Math.trunc(n)) : Math.min(9, Math.max(1, Math.trunc(n)));
    }
  }
  if (typeof body.upstreamBaseUrl === 'string') {
    cfg.workbuddy ??= {};
    cfg.workbuddy.upstreamBaseUrl = body.upstreamBaseUrl.trim();
  }
  return cfg;
}

export { mergeDeep };
