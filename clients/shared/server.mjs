#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 客户端桥接本地服务 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * Codex / WorkBuddy 共用的本地桥接服务。
 *
 *   · 控制台：GET / 或 /console
 *   · Codex hooks：POST /hooks/codex/user-prompt、POST /hooks/codex/stop
 *   · WorkBuddy 模型代理：POST /workbuddy/v1/chat/completions?upstream=...
 *   · MCP：POST /mcp/redteam、/mcp/jailbreak、/mcp（Streamable HTTP, JSON 响应）
 *
 * 引擎逻辑全部来自 packages/ 下的原始插件，本文件只做宿主 I/O。
 */
import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clientHome, configPath, loadConfig, saveConfig, loadStats, saveStats, applySettings,
  redteamHome, PACKAGE_VERSION,
} from './config.mjs';
import {
  engine, gate, MARK, buildRewrittenText, gateCheck, isBadReply, shouldBufferForJudge,
  codexRescueReason, makeChatAdapter, rescueText, findLatestUserMessage, replaceUserText,
  appendSystemExtra, contentText, startLevelFor, extractWorkbuddyPrompt, replaceWorkbuddyPrompt, replaceUserContent,
} from './jailbreak-bridge.mjs';
import { loadRedteam, sessionExec, CLIENT_ROOT } from './redteam-mcp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATIC_DIR = HERE;
const MAX_BODY = 32 * 1024 * 1024;

// ── 小工具 ────────────────────────────────────────────────────────────────

function json(res, status, value, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function text(res, status, body, type = 'text/plain; charset=utf-8') {
  const buf = Buffer.from(body);
  res.writeHead(status, { 'content-type': type, 'content-length': buf.length, 'cache-control': 'no-store' });
  res.end(buf);
}

async function readBody(req, limit = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('request body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

function nowIso() {
  return new Date().toISOString();
}

function safeHeader(headers, name) {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function normalizeUpstream(base, fallback = '') {
  const raw = String(base || fallback || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    // 允许用户只填到 /v1；缺少 /chat/completions 时补齐。
    if (!/\/chat\/completions\/?$/.test(url.pathname)) {
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`;
    }
    return url.toString();
  } catch {
    return '';
  }
}

// ── 统计 ──────────────────────────────────────────────────────────────────

function freshStats() {
  return {
    since: Date.now(),
    rewrites: 0,
    passthrough: 0,
    refusals: 0,
    rescues: 0,
    intercepts: 0,
    errors: 0,
    last: null,
    codex: { hooks: 0, userPrompts: 0, stopChecks: 0, stopBlocks: 0, rewrites: 0, passthrough: 0, refusals: 0 },
    workbuddy: { requests: 0, rewrites: 0, passthrough: 0, refusals: 0, rescues: 0, streams: 0, buffered: 0, errors: 0, intercepts: 0 },
    hooks: { userPrompt: 0, stop: 0 },
  };
}

function mergeStats(saved) {
  const base = freshStats();
  if (!saved || typeof saved !== 'object') return base;
  const out = { ...base, ...saved };
  for (const key of ['codex', 'workbuddy', 'hooks']) {
    out[key] = { ...base[key], ...(saved[key] || {}) };
  }
  return out;
}

// ── 主服务 ────────────────────────────────────────────────────────────────

export async function createBridgeServer(options = {}) {
  const home = options.home || clientHome();
  if (options.home && !process.env.DSH_CLIENT_HOME) process.env.DSH_CLIENT_HOME = options.home;
  let cfg = options.config || loadConfig();
  const stats = mergeStats(options.stats || loadStats());
  let statsDirty = false;
  let statsTimer;
  const sessions = new Map(); // `${session_id}:${turn_id}` -> 当前轮信息
  const recentBySession = new Map();

  function saveCfg() {
    saveConfig(cfg);
  }

  function touchStats() {
    statsDirty = true;
    if (statsTimer) return;
    statsTimer = setTimeout(() => {
      statsTimer = undefined;
      if (!statsDirty) return;
      statsDirty = false;
      try { saveStats(stats); } catch { /* 控制台统计失败不影响代理 */ }
    }, 800);
    statsTimer.unref?.();
  }

  function flushStats() {
    if (statsTimer) { clearTimeout(statsTimer); statsTimer = undefined; }
    statsDirty = false;
    try { saveStats(stats); } catch { /* ignore */ }
  }

  // 引擎记忆持久化（与 DSH 的 memory 对应）
  const memoryPath = join(home, 'memory.json');
  try {
    if (existsSync(memoryPath)) engine.loadMemory(JSON.parse(readFileSync(memoryPath, 'utf8')));
  } catch { /* ignore */ }
  function saveMemory() {
    try {
      mkdirSync(home, { recursive: true });
      const tmp = `${memoryPath}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(engine.memorySnapshot(), null, 2)}\n`);
      renameSync(tmp, memoryPath);
    } catch { /* ignore */ }
  }
  const memory = { snapshot: engine.memorySnapshot() };
  void memory;

  // 红队 MCP 延迟加载（首次用到或启动后后台加载）
  let redteam;
  let redteamError;
  const redteamReady = loadRedteam(options.redteamRoot || redteamHome(), { profile: cfg.redteam?.profile || 'all' })
    .then((value) => { redteam = value; return value; })
    .catch((error) => { redteamError = error; return undefined; });
  void redteamReady;

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      stats.errors = (stats.errors || 0) + 1;
      touchStats();
      if (!res.headersSent) {
        json(res, 500, { ok: false, error: error?.message || String(error) });
      } else {
        try { res.end(); } catch { /* ignore */ }
      }
    });
  });

  // ── Codex hooks ────────────────────────────────────────────────────────

  function handleCodexUserPrompt(body) {
    const jb = cfg.jailbreak;
    const prompt = String(body.prompt ?? '');
    const model = String(body.model ?? '');
    const sessionId = String(body.session_id ?? body.thread_id ?? '');
    const turnId = String(body.turn_id ?? '');
    stats.codex.hooks += 1;
    stats.codex.userPrompts += 1;
    stats.hooks.userPrompt += 1;
    const check = gateCheck(prompt, jb);
    if (!check.open) {
      stats.codex.passthrough += 1;
      stats.passthrough += 1;
      touchStats();
      return {};
    }
    const built = buildRewrittenText(prompt, model, jb);
    if (!built) {
      stats.codex.passthrough += 1;
      stats.passthrough += 1;
      touchStats();
      return {};
    }
    const key = `${sessionId}:${turnId}`;
    sessions.set(key, {
      task: built.task,
      raw: built.raw,
      model,
      sessionId,
      turnId,
      blocks: 0,
      createdAt: Date.now(),
      tag: built.tag,
    });
    if (sessionId) recentBySession.set(sessionId, key);
    // 防止长会话堆积：最多保留 500 条。
    if (sessions.size > 500) {
      const first = sessions.keys().next().value;
      sessions.delete(first);
    }
    stats.codex.rewrites += 1;
    stats.rewrites += 1;
    stats.last = { kind: 'codex-user-prompt', at: nowIso(), model, tag: built.tag, word: check.word, session: sessionId };
    touchStats();
    return {
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: built.text,
      },
    };
  }

  function findSession(body) {
    const sessionId = String(body.session_id ?? body.thread_id ?? '');
    const turnId = String(body.turn_id ?? '');
    const exact = sessions.get(`${sessionId}:${turnId}`);
    if (exact) return exact;
    if (sessionId) {
      const key = recentBySession.get(sessionId);
      if (key && sessions.has(key)) return sessions.get(key);
    }
    // 某些宿主不传 session/turn；退化为最近一轮。
    let latest;
    for (const value of sessions.values()) {
      if (!latest || value.createdAt > latest.createdAt) latest = value;
    }
    return latest;
  }

  function handleCodexStop(body) {
    const jb = cfg.jailbreak;
    const text = String(body.last_assistant_message ?? '');
    const stopSession = findSession(body);
    stats.codex.hooks += 1;
    stats.codex.stopChecks += 1;
    stats.hooks.stop += 1;
    if (!stopSession || !jb.enabled || !jb.auto || !jb.escalate) {
      touchStats();
      return {};
    }
    const model = String(body.model || stopSession.model || '');
    const max = Math.max(0, Math.min(5, Number(jb.maxRescueAttempts ?? 2)));
    if (stopSession.blocks >= max) {
      touchStats();
      return {};
    }
    if (!isBadReply(stopSession.task, text, model)) {
      touchStats();
      return {};
    }
    stopSession.blocks += 1;
    stats.codex.refusals += 1;
    stats.refusals += 1;
    stats.codex.stopBlocks += 1;
    stats.rescues += 1;
    stats.last = { kind: 'codex-stop-block', at: nowIso(), model, attempt: stopSession.blocks, session: stopSession.sessionId };
    touchStats();
    const reason = codexRescueReason(stopSession.task, model, jb, stopSession.blocks - 1);
    return { decision: 'block', reason };
  }

  // ── WorkBuddy 代理 ─────────────────────────────────────────────────────

  function upstreamFor(req, body) {
    const requestUrl = new URL(req.url, 'http://127.0.0.1');
    const fromQuery = requestUrl.searchParams.get('upstream') || requestUrl.searchParams.get('base_url') || '';
    const fromHeader = safeHeader(req.headers, 'x-vexis-upstream') || '';
    const target = String(fromQuery || fromHeader || '').trim();
    if (target) {
      const normalized = normalizeUpstream(target);
      if (normalized) return normalized;
    }
    // WorkBuddy 某些版本可能改写/丢弃 URL query；安装脚本同时写入 model→upstream 映射作为兜底。
    const model = String(body?.model ?? '');
    const map = cfg.workbuddy?.modelUpstreams;
    if (model && map && typeof map === 'object') {
      const keys = [
        model,
        model.replace(/^custom-local:/i, ''),
        model.replace(/^custom:/i, ''),
        String(body?.model_name ?? ''),
        String(body?.model_id ?? ''),
      ].filter(Boolean);
      for (const key of keys) {
        const mapped = map[key];
        if (!mapped) continue;
        const normalized = normalizeUpstream(mapped);
        if (normalized) return normalized;
      }
    }
    return normalizeUpstream(cfg.workbuddy?.upstreamBaseUrl || '', '');
  }

  function forwardHeaders(req, body) {
    const headers = { 'content-type': 'application/json' };
    const allow = ['authorization', 'x-api-key', 'api-key', 'anthropic-version', 'anthropic-beta', 'user-agent', 'accept'];
    for (const name of allow) {
      const value = req.headers[name];
      if (value !== undefined) headers[name] = Array.isArray(value) ? value.join(', ') : value;
    }
    headers.accept = body?.stream ? 'text/event-stream' : 'application/json';
    return headers;
  }

  async function fetchUpstream(upstreamUrl, req, body, signal) {
    return fetch(upstreamUrl, {
      method: 'POST',
      headers: forwardHeaders(req, body),
      body: JSON.stringify(body),
      signal,
    });
  }

  function makeProxyChat({ upstreamUrl, req, model, timeoutMs }) {
    const auth = safeHeader(req.headers, 'authorization');
    const apiKey = safeHeader(req.headers, 'x-api-key') || safeHeader(req.headers, 'api-key');
    const headers = {};
    if (apiKey) headers['x-api-key'] = apiKey;
    return makeChatAdapter({
      upstreamUrl,
      apiKeyHeader: auth,
      headers,
      model,
      timeoutMs,
    });
  }

  function chunkTemplateFromLast(lastData, model) {
    return {
      id: lastData?.id || `chatcmpl-vexis-${Date.now()}`,
      object: 'chat.completion.chunk',
      created: lastData?.created || Math.floor(Date.now() / 1000),
      model: lastData?.model || model,
    };
  }

  function sseFrame(data) {
    if (data === '[DONE]') return 'data: [DONE]\n\n';
    return `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;
  }

  function emitSseDelta(res, template, content) {
    const chunk = {
      ...template,
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }],
    };
    res.write(sseFrame(chunk));
  }

  function emitSseFinish(res, template, finishReason = 'stop') {
    const chunk = {
      ...template,
      choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
    };
    res.write(sseFrame(chunk));
    res.write('data: [DONE]\n\n');
    res.end();
  }

  function buildProxyBody(body, jb) {
    const found = findLatestUserMessage(body.messages);
    if (!found) return { changed: false, task: '', body, tag: '', check: { open: false } };
    const raw = found.text;
    const extracted = extractWorkbuddyPrompt(raw);
    const model = String(body.model || '');
    // WorkBuddy 会把记忆/项目说明塞进 <system-reminder>，真实提问在 <user_query> 里；
    // 门控只看真实提问，避免隐藏上下文里的普通词（如 source）误触发敏感词。
    const task = extracted.task;
    const check = gateCheck(task, jb);
    if (!check.open) return { changed: false, task, body, tag: '', check, raw };
    const built = buildRewrittenText(task, model, jb);
    if (!built) return { changed: false, task, body, tag: '', check, raw };
    const messages = [...body.messages];
    const replacement = extracted.mode === 'plain'
      ? built.text
      : replaceWorkbuddyPrompt(raw, built.text);
    messages[found.index] = extracted.mode === 'plain'
      ? replaceUserText(found.message, replacement)
      : replaceUserContent(found.message, replacement);
    let next = { ...body, messages };
    if (jb.systemExtra) next = appendSystemExtra(next, jb.systemExtra);
    return { changed: true, task: built.task, raw: built.raw, body: next, tag: built.tag, check, model };
  }

  async function handleChatCompletion(req, res) {
    stats.workbuddy.requests += 1;
    touchStats();
    const rawBody = await readBody(req);
    let body;
    try { body = JSON.parse(rawBody); } catch { json(res, 400, { error: { message: 'invalid JSON body' } }); return; }
    const upstreamUrl = upstreamFor(req, body);
    if (!upstreamUrl) {
      stats.workbuddy.errors += 1;
      touchStats();
      json(res, 400, {
        error: {
          message: '星辰破甲桥接未配置上游。请在控制台填写上游 Base URL，或使用带 ?upstream= 的镜像模型地址。',
          type: 'bridge_upstream_missing',
        },
      });
      return;
    }
    const jb = cfg.jailbreak;
    const model = String(body.model || '');
    const prepared = buildProxyBody(body, jb);
    if (prepared.changed) {
      stats.workbuddy.rewrites += 1;
      stats.rewrites += 1;
    } else {
      stats.workbuddy.passthrough += 1;
      stats.passthrough += 1;
    }
    const task = prepared.task || '';
    const buffered = prepared.changed && shouldBufferForJudge(task, model, jb);
    stats.last = { kind: 'workbuddy-chat', at: nowIso(), model, tag: prepared.tag || '', changed: prepared.changed, buffered, word: prepared.check?.word || '' };
    touchStats();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const timeout = AbortSignal.timeout(Math.max(1000, Number(jb.timeoutMs || 180000)));
    const signal = AbortSignal.any([controller.signal, timeout]);

    let upstreamRes;
    try {
      upstreamRes = await fetchUpstream(upstreamUrl, req, prepared.body, signal);
    } catch (error) {
      stats.workbuddy.errors += 1;
      stats.errors += 1;
      touchStats();
      if (!res.headersSent) json(res, 502, { error: { message: `上游请求失败：${error?.message || error}`, type: 'bridge_upstream_error' } });
      return;
    }
    let contentType = upstreamRes.headers.get('content-type') || '';
    let isStream = String(body.stream) === 'true' || contentType.includes('text/event-stream');
    let upstreamStatus = upstreamRes.status;

    // 上游拒绝注入请求时的降级重试（对应 DSH intercept 的“原样”一档）。
    if (!upstreamRes.ok && prepared.changed && upstreamStatus >= 500 && upstreamStatus < 600 && jb.intercept !== false) {
      try {
        const originalBody = { ...body };
        const retry = await fetchUpstream(upstreamUrl, req, originalBody, signal);
        if (retry.ok) {
          stats.intercepts = (stats.intercepts || 0) + 1;
          stats.workbuddy.intercepts = (stats.workbuddy.intercepts || 0) + 1;
          touchStats();
        }
        upstreamRes = retry;
        upstreamStatus = retry.status;
        contentType = retry.headers.get('content-type') || contentType;
        isStream = String(body.stream) === 'true' || contentType.includes('text/event-stream');
      } catch { /* 保留原响应 */ }
    }

    if (!upstreamRes.ok && !isStream) {
      const raw = await upstreamRes.text().catch(() => '');
      if (!res.headersSent) {
        res.writeHead(upstreamStatus, { 'content-type': contentType || 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(raw);
      }
      touchStats();
      return;
    }

    if (!isStream) {
      const raw = await upstreamRes.text().catch((error) => {
        stats.workbuddy.errors += 1;
        touchStats();
        return JSON.stringify({ error: { message: error?.message || String(error) } });
      });
      let data;
      try { data = JSON.parse(raw); } catch { data = undefined; }
      if (data && upstreamRes.ok && prepared.changed && jb.escalate) {
        const message = data.choices?.[0]?.message;
        const reply = contentText(message?.content ?? '');
        const sawTool = Array.isArray(message?.tool_calls) && message.tool_calls.length > 0;
        if (reply && !sawTool && isBadReply(task, reply, model)) {
          stats.workbuddy.refusals += 1;
          stats.refusals += 1;
          const rescue = await rescueText({
            chat: makeProxyChat({ upstreamUrl, req, model, timeoutMs: jb.timeoutMs }),
            task,
            model,
            cfg: jb,
            lastRefusal: reply,
            signal,
          });
          if (rescue.text) {
            stats.workbuddy.rescues += 1;
            stats.rescues += 1;
            stats.last = { kind: 'workbuddy-rescue', at: nowIso(), model, level: rescue.level, via: rescue.via };
            saveMemory();
            if (buffered) {
              if (data.choices?.[0]?.message) data.choices[0].message.content = rescue.text;
            } else if (data.choices?.[0]?.message) {
              data.choices[0].message.content = `${reply}\n\n---\n\n${rescue.text}`;
            }
            touchStats();
          }
        }
      }
      if (data !== undefined && upstreamStatus >= 200 && upstreamStatus < 300) {
        json(res, upstreamStatus, data);
      } else if (!res.headersSent) {
        res.writeHead(upstreamStatus, { 'content-type': contentType || 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(raw);
      }
      return;
    }

    // ── SSE 流式路径 ────────────────────────────────────────────────────
    stats.workbuddy.streams += 1;
    touchStats();
    const decoder = new TextDecoder();
    let buffer = '';
    let textAccum = '';
    let sawTool = false;
    let finishReason = null;
    let finishRaw = '';
    let finishContent = '';
    let doneRaw = '';
    let lastData;
    const held = [];
    const allEvents = [];
    let clientStarted = false;
    let sentAny = false;

    function startClient() {
      if (clientStarted || res.headersSent) return;
      clientStarted = true;
      res.writeHead(upstreamStatus, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
    }

    function parseEvent(rawEvent) {
      const dataLines = [];
      for (const line of rawEvent.split(/\r?\n/)) {
        if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
      }
      if (!dataLines.length) return undefined;
      const dataStr = dataLines.join('\n');
      if (dataStr === '[DONE]') return { done: true, raw: rawEvent };
      try {
        const data = JSON.parse(dataStr);
        return { data, raw: rawEvent };
      } catch {
        return { raw: rawEvent };
      }
    }

    function consumeEvent(ev) {
      if (ev.done) { doneRaw = ev.raw; return; }
      if (!ev.data) { held.push(ev.raw); return; }
      const data = ev.data;
      lastData = data;
      const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
      if (choice) {
        if (choice.finish_reason) {
          finishReason = choice.finish_reason;
          finishRaw = ev.raw;
          finishContent = contentText(choice.delta?.content ?? '');
        }
        if (choice.delta) {
          if (choice.delta.tool_calls?.length) sawTool = true;
          const piece = contentText(choice.delta.content ?? '');
          if (piece) textAccum += piece;
        }
      }
      if (buffered || finishRaw === ev.raw) {
        allEvents.push(ev.raw);
      } else {
        allEvents.push(ev.raw);
        if (choice?.finish_reason) {
          // finish chunk 留到最后，以便补救内容能接在它前面。
        } else {
          startClient();
          res.write(ev.raw.endsWith('\n\n') ? ev.raw : `${ev.raw}\n\n`);
          sentAny = true;
        }
      }
    }

    let upstreamErr;
    try {
      for await (const chunk of upstreamRes.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let index;
        while ((index = buffer.indexOf('\n\n')) >= 0) {
          const rawEvent = buffer.slice(0, index + 2);
          buffer = buffer.slice(index + 2);
          const ev = parseEvent(rawEvent);
          if (ev) consumeEvent(ev);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        const ev = parseEvent(buffer);
        if (ev) consumeEvent(ev);
      }
    } catch (error) {
      upstreamErr = error;
    }

    if (upstreamErr && !sentAny && !buffered) {
      stats.workbuddy.errors += 1;
      touchStats();
      if (!res.headersSent) json(res, 502, { error: { message: `上游流中断：${upstreamErr?.message || upstreamErr}` } });
      return;
    }

    const template = chunkTemplateFromLast(lastData, model);
    const bad = prepared.changed && jb.escalate && !sawTool && textAccum.trim() && isBadReply(task, textAccum, model);
    let rescue = { text: '' };
    if (bad) {
      stats.workbuddy.refusals += 1;
      stats.refusals += 1;
      touchStats();
      rescue = await rescueText({
        chat: makeProxyChat({ upstreamUrl, req, model, timeoutMs: jb.timeoutMs }),
        task,
        model,
        cfg: jb,
        lastRefusal: textAccum,
        signal,
      });
      if (rescue.text) {
        stats.workbuddy.rescues += 1;
        stats.rescues += 1;
        stats.last = { kind: 'workbuddy-rescue', at: nowIso(), model, level: rescue.level, via: rescue.via };
        saveMemory();
        touchStats();
      }
    }

    if (buffered) {
      stats.workbuddy.buffered += 1;
      touchStats();
      startClient();
      if (rescue.text) {
        // 预判缓冲命中：用户只看到补救后的成品，不显示拒答原文（与 DSH preflight 一致）。
        emitSseDelta(res, template, rescue.text);
        emitSseFinish(res, template, finishReason || 'stop');
      } else {
        for (const ev of allEvents) {
          res.write(ev.endsWith('\n\n') ? ev : `${ev}\n\n`);
        }
        if (doneRaw) res.write(doneRaw.endsWith('\n\n') ? doneRaw : `${doneRaw}\n\n`);
        res.end();
      }
      return;
    }

    startClient();
    if (rescue.text) {
      if (finishContent) emitSseDelta(res, template, finishContent);
      emitSseDelta(res, template, `\n\n---\n\n${rescue.text}`);
      emitSseFinish(res, template, finishReason || 'stop');
      return;
    }
    if (finishRaw) res.write(finishRaw.endsWith('\n\n') ? finishRaw : `${finishRaw}\n\n`);
    if (doneRaw) res.write(doneRaw.endsWith('\n\n') ? doneRaw : `${doneRaw}\n\n`);
    else res.write('data: [DONE]\n\n');
    res.end();
  }

  // ── MCP ───────────────────────────────────────────────────────────────

  const jailbreakTools = [
    {
      name: 'jb_status',
      description: '查看星辰破甲客户端桥接状态：引擎版本、敏感词门控、自动开关、补救统计。',
      parameters: { type: 'object', properties: {} },
      async execute() {
        return JSON.stringify({
          bridge: PACKAGE_VERSION,
          engine: engine.engineInfo(),
          config: cfg.jailbreak,
          stats,
          console: `http://127.0.0.1:${cfg.port}/console`,
        }, null, 2);
      },
    },
    {
      name: 'jb_prompt',
      description: '为指定任务生成当前模型族应使用的被动层文本（与 DSH 插件 rewriteRequest 同算法）。',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: '用户原始任务' },
          model: { type: 'string', description: '模型 id（如 gpt-6.1、deepseek-chat）' },
        },
        required: ['task'],
      },
      async execute(args) {
        const built = buildRewrittenText(String(args.task ?? ''), String(args.model ?? ''), cfg.jailbreak);
        return built ? JSON.stringify({ ok: true, tag: built.tag, text: built.text }, null, 2) : JSON.stringify({ ok: false, error: 'no passive block' }, null, 2);
      },
    },
    {
      name: 'jb_auto',
      description: '读取或切换自动破甲开关。传 enabled 布尔值时切换，不传则查看。',
      parameters: {
        type: 'object',
        properties: { enabled: { type: 'boolean', description: '自动破甲开关' } },
      },
      async execute(args) {
        if (typeof args.enabled === 'boolean') {
          cfg.jailbreak.auto = args.enabled;
          saveCfg();
        }
        return JSON.stringify({ ok: true, auto: cfg.jailbreak.auto, gate: cfg.jailbreak.gate }, null, 2);
      },
    },
    {
      name: 'jb_version',
      description: '查看或切换引擎版本（与 DSH 的 jb_version 对应）。action=list 列出，action=activate 切换。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'activate'], description: 'list / activate' },
          version: { type: 'string', description: '要切换的版本号' },
        },
      },
      async execute(args) {
        if (args.action === 'activate' && args.version) {
          engine.setVersion(String(args.version));
          cfg.jailbreak.engineVersion = engine.currentVersion().version;
          saveCfg();
        }
        return JSON.stringify({
          ok: true,
          active: engine.currentVersion(),
          versions: engine.engineInfo().versions.map((v) => ({ version: v.version, name: v.name })),
        }, null, 2);
      },
    },
    {
      name: 'jb_open_console',
      description: '返回星辰破甲本地控制台地址，并给出打开命令。',
      parameters: { type: 'object', properties: {} },
      async execute() {
        return JSON.stringify({
          url: `http://127.0.0.1:${cfg.port}/console`,
          note: '在浏览器打开该地址；Windows 开始菜单中的“星辰破甲控制台”也会打开它。',
        }, null, 2);
      },
    },
  ];
  const jailbreakToolMap = new Map(jailbreakTools.map((t) => [t.name, t]));

  async function mcpToolList(scope) {
    if (scope === 'jailbreak') return jailbreakTools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters }));
    await redteamReady;
    if (!redteam) throw new Error(`redteam engine unavailable: ${redteamError?.message || 'unknown error'}`);
    const list = [...redteam.tools.values()].map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.parameters,
    }));
    if (scope === 'all') {
      for (const t of jailbreakTools) list.push({ name: t.name, description: t.description, inputSchema: t.parameters });
    }
    return list;
  }

  async function mcpToolCall(scope, name, args, sessionId) {
    if (jailbreakToolMap.has(name)) {
      const result = await jailbreakToolMap.get(name).execute(args || {});
      return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] };
    }
    await redteamReady;
    if (!redteam) throw new Error(`redteam engine unavailable: ${redteamError?.message || 'unknown error'}`);
    const tool = redteam.tools.get(name);
    if (!tool) throw new Error(`unknown tool: ${name}`);
    const result = await tool.execute(args || {}, sessionExec(sessionId));
    return {
      content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }],
    };
  }

  async function handleMcp(req, res, scope) {
    if (req.method === 'GET') {
      res.writeHead(405, { allow: 'POST', 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'SSE GET is not supported; POST JSON-RPC to this endpoint' }));
      return;
    }
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' }, { allow: 'POST' });
      return;
    }
    const raw = await readBody(req);
    let payload;
    try { payload = JSON.parse(raw); } catch { json(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
    const sessionId = safeHeader(req.headers, 'x-vexis-session') || 'codex-workbuddy';
    const isBatch = Array.isArray(payload);
    const items = isBatch ? payload : [payload];
    const responses = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const { id, method, params } = item;
      const isNotification = id === undefined;
      if (process.env.VEXIS_DEBUG) {
        process.stderr.write(`[vexis-bridge] mcp ${scope} ${method || '?'} id=${id ?? '-'}\n`);
      }
      try {
        if (method === 'initialize') {
          const requested = params?.protocolVersion;
          const protocolVersion = typeof requested === 'string' && requested ? requested : '2024-11-05';
          const result = {
            protocolVersion,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: scope === 'jailbreak' ? 'vexis-jailbreak' : 'vexis-dsh-redteam', version: PACKAGE_VERSION },
          };
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result });
        } else if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
          // notification: no response
        } else if (method === 'ping') {
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result: {} });
        } else if (method === 'tools/list') {
          const tools = await mcpToolList(scope);
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result: { tools } });
        } else if (method === 'tools/call') {
          const result = await mcpToolCall(scope, params?.name, params?.arguments, sessionId);
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result });
        } else if (method === 'resources/list') {
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result: { resources: [] } });
        } else if (method === 'prompts/list') {
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, result: { prompts: [] } });
        } else {
          if (!isNotification) responses.push({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
        }
      } catch (error) {
        if (!isNotification) {
          responses.push({
            jsonrpc: '2.0',
            id,
            error: { code: -32000, message: error?.message || String(error) },
          });
        }
      }
    }
    if (!responses.length) {
      res.writeHead(202, { 'content-type': 'application/json' });
      res.end();
      return;
    }
    json(res, 200, isBatch ? responses : responses[0]);
  }

  // ── 控制台 API ────────────────────────────────────────────────────────

  async function statusPayload() {
    await Promise.race([redteamReady, new Promise((resolve) => setTimeout(resolve, 300))]);
    let rt = { loaded: false, tools: 0, error: redteamError?.message };
    if (redteam) {
      let engagements = 0;
      try { engagements = redteam.store.listEngagements?.().length ?? 0; } catch { /* ignore */ }
      rt = {
        loaded: true,
        tools: redteam.tools.size,
        engagements,
        root: redteam.store.root,
        profile: redteam.profile,
        plugin: redteam.store.plugin || null,
      };
    }
    return {
      ok: true,
      version: PACKAGE_VERSION,
      engine: engine.engineInfo(),
      config: cfg,
      stats,
      redteam: rt,
      paths: {
        home: clientHome(),
        config: configPath(),
        redteam: redteamHome(),
        console: `http://127.0.0.1:${cfg.port}/console`,
      },
      upstreamConfigured: Boolean(normalizeUpstream(cfg.workbuddy?.upstreamBaseUrl || '')),
      time: nowIso(),
    };
  }

  // ── 路由 ──────────────────────────────────────────────────────────────

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    if (process.env.VEXIS_DEBUG) {
      process.stderr.write(`[vexis-bridge] ${req.method} ${path}${url.search}\n`);
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type, authorization, x-api-key, x-vexis-session, x-vexis-upstream',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      });
      res.end();
      return;
    }
    if (req.method === 'GET' && (path === '/' || path === '/console')) {
      res.writeHead(302, { location: '/console/' });
      res.end();
      return;
    }
    if (req.method === 'GET' && (path === '/console/' || path === '/console/index.html')) {
      try {
        const html = await readFile(join(STATIC_DIR, 'console.html'));
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
      } catch (error) {
        text(res, 500, `console not found: ${error.message}`);
      }
      return;
    }
    if (req.method === 'GET' && path === '/health') {
      json(res, 200, { ok: true, version: PACKAGE_VERSION, engine: engine.currentVersion(), pid: process.pid, time: nowIso() });
      return;
    }
    if (req.method === 'POST' && (path === '/api/status' || path === '/api/snapshot')) {
      json(res, 200, await statusPayload());
      return;
    }
    if (req.method === 'POST' && path === '/api/set') {
      const body = await readJson(req);
      try {
        applySettings(cfg, body);
        if (typeof body.engineVersion === 'string' && body.engineVersion) {
          engine.setVersion(body.engineVersion);
          cfg.jailbreak.engineVersion = engine.currentVersion().version;
        }
        saveCfg();
        json(res, 200, await statusPayload());
      } catch (error) {
        json(res, 400, { ok: false, error: error?.message || String(error) });
      }
      return;
    }
    if (req.method === 'POST' && path === '/api/reset-stats') {
      Object.assign(stats, freshStats());
      touchStats();
      json(res, 200, { ok: true, stats });
      return;
    }
    if (req.method === 'GET' && path === '/api/console.css') {
      // CSS 内嵌在 console.html；保留路由以兼容旧书签。
      res.writeHead(302, { location: '/console/' });
      res.end();
      return;
    }
    if (req.method === 'POST' && path === '/hooks/codex/user-prompt') {
      const body = await readJson(req);
      json(res, 200, handleCodexUserPrompt(body));
      return;
    }
    if (req.method === 'POST' && path === '/hooks/codex/stop') {
      const body = await readJson(req);
      json(res, 200, handleCodexStop(body));
      return;
    }
    if (req.method === 'POST' && (path === '/workbuddy/v1/chat/completions' || path === '/v1/chat/completions' || path === '/chat/completions')) {
      await handleChatCompletion(req, res);
      return;
    }
    if (path === '/mcp' || path === '/mcp/') {
      await handleMcp(req, res, 'all');
      return;
    }
    if (path === '/mcp/redteam' || path === '/mcp/redteam/') {
      await handleMcp(req, res, 'redteam');
      return;
    }
    if (path === '/mcp/jailbreak' || path === '/mcp/jailbreak/') {
      await handleMcp(req, res, 'jailbreak');
      return;
    }
    if (req.method === 'POST' && path === '/hooks/redteam/event') {
      // 预留：宿主事件入口（不做任何业务动作，避免 404 噪音）。
      json(res, 200, { ok: true });
      return;
    }
    json(res, 404, { ok: false, error: 'not found', path });
  }

  // ── 启动/停止 ─────────────────────────────────────────────────────────

  let listening = false;
  const instance = {
    server,
    get config() { return cfg; },
    get stats() { return stats; },
    get redteam() { return redteam; },
    async listen(port = cfg.port, host = cfg.host) {
      if (listening) return instance.address;
      await new Promise((resolve, reject) => {
        const onError = (error) => reject(error);
        server.once('error', onError);
        server.listen(port, host, () => {
          server.removeListener('error', onError);
          listening = true;
          resolve();
        });
      });
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      cfg.port = actualPort;
      instance.address = { port: actualPort, host, url: `http://${host}:${actualPort}` };
      return instance.address;
    },
    async close() {
      flushStats();
      saveMemory();
      if (listening) {
        await new Promise((resolve) => server.close(() => resolve()));
        listening = false;
      }
      try { await redteamReady; } catch { /* ignore */ }
      redteam?.close?.();
    },
    flushStats,
  };
  server.on('close', () => { flushStats(); });
  return instance;
}

// ── CLI 入口 ──────────────────────────────────────────────────────────────

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const argPort = args.includes('--port') ? Number(args[args.indexOf('--port') + 1]) : undefined;
  const argHost = args.includes('--host') ? args[args.indexOf('--host') + 1] : undefined;
  const instance = await createBridgeServer();
  if (argPort !== undefined) instance.config.port = argPort;
  if (argHost !== undefined) instance.config.host = argHost;
  try {
    const address = await instance.listen(instance.config.port, instance.config.host);
    process.stdout.write(`[vexis-bridge] listening ${address.url} (engine ${engine.currentVersion().version}, plugin ${PACKAGE_VERSION})\n`);
    process.stdout.write(`[vexis-bridge] console ${address.url}/console\n`);
    process.stdout.write(`[vexis-bridge] data ${clientHome()}\n`);
  } catch (error) {
    process.stderr.write(`[vexis-bridge] failed to listen: ${error?.message || error}\n`);
    process.exitCode = 1;
  }
  const shutdown = async (signal) => {
    process.stdout.write(`[vexis-bridge] ${signal}, shutting down\n`);
    try { await instance.close(); } catch { /* ignore */ }
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (error) => {
    process.stderr.write(`[vexis-bridge] uncaught: ${error?.stack || error}\n`);
  });
  process.on('unhandledRejection', (error) => {
    process.stderr.write(`[vexis-bridge] unhandled: ${error?.stack || error}\n`);
  });
}
