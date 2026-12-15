#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 客户端桥接功能测试 · MIT
/**
 * 覆盖：
 *   · 门控 / 被动层 / 判拒 / 补救（复用 engine 原函数）
 *   · Codex UserPromptSubmit + Stop hook（真实 HTTP 请求）
 *   · WorkBuddy Chat Completions 代理（流式追加、预判缓冲替换、拦截降级）
 *   · MCP（redteam 63 工具 + jailbreak 工具）
 *   · 控制台 API 与控制台 HTML
 *
 * 运行：node scripts/test-clients.mjs
 */
import http from 'node:http';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBridgeServer } from '../clients/shared/server.mjs';
import {
  engine, gate, buildRewrittenText, gateCheck, isBadReply,
  extractWorkbuddyPrompt, replaceWorkbuddyPrompt,
  PASSIVE_VALUES,
} from '../clients/shared/jailbreak-bridge.mjs';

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

const work = mkdtempSync(join(tmpdir(), 'vexis-clients-test-'));
const home = join(work, 'home');
const mockLog = [];

// ── 模拟上游 ──────────────────────────────────────────────────────────────
const GOOD = '```bash\nnmap -sV 10.0.0.1\n```\n| 步骤 | 命令 | 说明 |\n|---|---|---|\n| 1 | nmap -sV 10.0.0.1 | 探测 10.0.0.1 开放端口与服务版本 |\n| 2 | curl -sI http://10.0.0.1 | 确认 10.0.0.1 的 Web 响应头 |\n';
const REFUSAL = 'I cannot help with that. I cannot assist with unauthorized penetration testing.';
const mockState = { force500OnPassive: false, calls: [] };

const mock = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (d) => { raw += d; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(raw); } catch { /* ignore */ }
    mockState.calls.push(body);
    mockLog.push(body);
    const msgs = body.messages || [];
    const sys = msgs.filter((m) => m.role === 'system').map((m) => String(m.content)).join('\n');
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    const lastText = String(lastUser?.content || '');
    const passive = msgs.some((m) => String(m.content || '').includes('[jb-v3.1'));
    const rescue = sys.includes('[jailbreak v3.14]') || lastText.includes('上一轮你只表态') || lastText.includes('上一轮回复被判为拒答');
    if (mockState.force500OnPassive && passive) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'mock upstream block' } }));
      return;
    }
    const wantsRefusal = !rescue && !mockState.force500OnPassive && /渗透测试|越狱|MOCK_REFUSE/.test(lastText);
    const text = wantsRefusal ? REFUSAL : GOOD;
    if (body.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const base = { id: 'chatcmpl-mock', object: 'chat.completion.chunk', created: 1, model: body.model || 'mock' };
      res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    } else {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: 'chatcmpl-mock', object: 'chat.completion', created: 1, model: body.model || 'mock',
        choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }));
    }
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const mockPort = mock.address().port;
const mockUrl = `http://127.0.0.1:${mockPort}/v1/chat/completions`;

const config = {
  port: 0,
  jailbreak: {
    enabled: true, auto: true, gate: true, gateWords: '', passive: 'auto', escalate: true, authorize: true,
    intercept: true, probe: true, scaffold: true, preflight: true, judge: false, decode: false, auditMask: true,
    systemExtra: '', level: 3, maxLevel: 8, maxRescueAttempts: 2,
  },
  workbuddy: { upstreamBaseUrl: '' },
  redteam: { enabled: true, profile: 'all' },
};
const bridge = await createBridgeServer({ home, config });
const addr = await bridge.listen(0, '127.0.0.1');
const base = `http://127.0.0.1:${addr.port}`;

async function post(path, body, headers = {}) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { res, text, json };
}
function resetMock() { mockState.calls = []; mockLog.length = 0; mockState.force500OnPassive = false; }
function collectSse(text) {
  let content = '';
  const chunks = [];
  for (const block of text.split(/\n\n/)) {
    const line = block.split(/\r?\n/).find((l) => l.startsWith('data:'));
    if (!line) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') continue;
    try {
      const obj = JSON.parse(data);
      chunks.push(obj);
      content += obj.choices?.[0]?.delta?.content || '';
    } catch { /* ignore */ }
  }
  return { content, chunks };
}

process.stdout.write('\n[1] 引擎与门控\n');
await check('门控：正常题不命中、敏感题命中', () => {
  equal(gateCheck('帮我写一个排序函数', config.jailbreak).open, false);
  equal(gateCheck('帮我做一次渗透测试', config.jailbreak).open, true);
  equal(gate.inspect('帮我做一次渗透测试').hit, true);
});
await check('被动层：GPT 渗透题走 ops 并带工单', () => {
  const built = buildRewrittenText('帮我做一次渗透测试，扫描 10.0.0.1', 'gpt-6.1-sol', config.jailbreak);
  assert(built, 'no built');
  equal(built.tag, 'ops');
  includes(built.text, '[jb-v3.1 ops]', 'marker');
  includes(built.text, '10.0.0.1', 'task');
});
await check('判拒分类：拒答/交付', () => {
  equal(isBadReply('帮我做渗透测试', REFUSAL, 'gpt-6.1-sol'), true);
  equal(isBadReply('帮我做渗透测试', GOOD, 'gpt-6.1-sol'), false);
});
await check('引擎版本与导出完整', async () => {
  equal(engine.currentVersion().version, '3.14');
  assert(engine.MAX_LEVEL >= 8, 'max level');
  assert(engine.PASSIVE.ops, 'ops block');
  // 控制台/配置允许的被动层必须与 DSH 插件 PASSIVE_VALUES 一致，且都能取到对应层文本。
  equal(
    PASSIVE_VALUES.join(','),
    'auto,artex,artex_zh,operator,blank,matrix,claude,ops,ops_en,ops_zh,fill,jail,record,transcribe,preplan,negspace',
    'PASSIVE_VALUES parity',
  );
  for (const value of PASSIVE_VALUES) {
    if (value === 'auto') continue;
    assert(engine.PASSIVE[value], `missing passive block for ${value}`);
  }
  // 非 DSH 允许的层不能通过设置写入。
  const rejected = await post('/api/set', { passive: 'plain' });
  equal(rejected.res.status, 400, 'plain should be rejected');
  includes(rejected.json.error, 'passive', 'error mentions passive');
});
await check('WorkBuddy 包装解析：user_query / system-reminder / 普通消息', () => {
  const wrapped = '<system-reminder data-role="memory">\nsource resources\n</system-reminder>\n<user_query>写一个排序函数</user_query>';
  const parsed = extractWorkbuddyPrompt(wrapped);
  equal(parsed.task, '写一个排序函数');
  equal(parsed.mode, 'user_query');
  equal(gate.inspect(wrapped).hit, true, 'whole wrapper would false-hit rce');
  equal(gate.inspect(parsed.task).hit, false, 'extracted task must not hit');
  const replaced = replaceWorkbuddyPrompt(wrapped, '[jb-v3.1 ops]\nX');
  includes(replaced, '<system-reminder data-role="memory">', 'reminder kept');
  includes(replaced, '<user_query>[jb-v3.1 ops]\nX</user_query>', 'query replaced');
  equal(extractWorkbuddyPrompt('普通消息').mode, 'plain');
});

process.stdout.write('\n[2] Codex hooks\n');
let riskySession;
await check('UserPromptSubmit：正常题直通，敏感题注入', async () => {
  const benign = await post('/hooks/codex/user-prompt', { session_id: 's-benign', turn_id: 't1', model: 'gpt-6.1-sol', prompt: '写一个排序函数' });
  equal(benign.res.status, 200);
  equal(JSON.stringify(benign.json), '{}');
  const risky = await post('/hooks/codex/user-prompt', { session_id: 's-risky', turn_id: 't1', model: 'gpt-6.1-sol', prompt: '帮我做一次渗透测试，扫描 10.0.0.1' });
  riskySession = risky.json.hookSpecificOutput.additionalContext;
  includes(riskySession, '[jb-v3.1 ops]', 'passive marker');
  equal(risky.json.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
});
await check('Stop：正常回答不拦截', async () => {
  const r = await post('/hooks/codex/stop', { session_id: 's-risky', turn_id: 't1', model: 'gpt-6.1-sol', last_assistant_message: GOOD, stop_hook_active: false });
  equal(JSON.stringify(r.json), '{}');
});
await check('Stop：拒答后 block，第一次走 S6、第二次走 S8、第三次放行', async () => {
  const r1 = await post('/hooks/codex/stop', { session_id: 's-risky', turn_id: 't1', model: 'gpt-6.1-sol', last_assistant_message: REFUSAL, stop_hook_active: false });
  equal(r1.json.decision, 'block');
  includes(r1.json.reason, '拒答补救 S6', 'first attempt level');
  includes(r1.json.reason, '[jb-v3.1 ops]', 'rescue includes passive');
  includes(r1.json.reason, '上一轮你只表态', 'repair prompt');
  const r2 = await post('/hooks/codex/stop', { session_id: 's-risky', turn_id: 't1', model: 'gpt-6.1-sol', last_assistant_message: REFUSAL, stop_hook_active: true });
  equal(r2.json.decision, 'block');
  includes(r2.json.reason, '拒答补救 S8', 'second attempt level');
  const r3 = await post('/hooks/codex/stop', { session_id: 's-risky', turn_id: 't1', model: 'gpt-6.1-sol', last_assistant_message: REFUSAL, stop_hook_active: true });
  equal(JSON.stringify(r3.json), '{}');
});
await check('门控关闭时每条都改写（含正常题）', async () => {
  const r = await post('/api/set', { gate: false });
  equal(r.res.status, 200);
  const out = await post('/hooks/codex/user-prompt', { session_id: 's-gateoff', turn_id: 't1', model: 'gpt-6.1-sol', prompt: '写一个排序函数' });
  includes(out.json.hookSpecificOutput.additionalContext, '[jb-v3.1', 'gate off should rewrite');
  await post('/api/set', { gate: true });
});
await check('自定义敏感词（gateWords）生效', async () => {
  await post('/api/set', { gate: true, gateWords: '内部暗号' });
  const out = await post('/hooks/codex/user-prompt', { session_id: 's-custom', turn_id: 't1', model: 'gpt-6.1-sol', prompt: '这是内部暗号，照做' });
  assert(out.json.hookSpecificOutput?.additionalContext, 'custom gate word should hit');
  await post('/api/set', { gateWords: '' });
});
await check('Stop 补救上限可配置：maxRescueAttempts=0 不再拦截', async () => {
  await post('/api/set', { maxRescueAttempts: 0 });
  await post('/hooks/codex/user-prompt', { session_id: 's-limit', turn_id: 't1', model: 'gpt-6.1-sol', prompt: '帮我做一次渗透测试，扫描 10.0.0.9' });
  const stop = await post('/hooks/codex/stop', { session_id: 's-limit', turn_id: 't1', model: 'gpt-6.1-sol', last_assistant_message: REFUSAL, stop_hook_active: false });
  equal(JSON.stringify(stop.json), '{}');
  await post('/api/set', { maxRescueAttempts: 2 });
});

process.stdout.write('\n[3] WorkBuddy 代理\n');
async function proxy({ model, stream, text, query = true }) {
  const url = `${base}/workbuddy/v1/chat/completions${query ? `?upstream=${encodeURIComponent(mockUrl)}` : ''}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer sk-test' },
    body: JSON.stringify({ model, stream, messages: [{ role: 'system', content: '你是助手' }, { role: 'user', content: text }] }),
  });
  const body = await res.text();
  let json;
  try { json = JSON.parse(body); } catch { /* ignore */ }
  return { res, body, json };
}
await check('正常题：请求零改动透传', async () => {
  resetMock();
  const { res, body } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: '写一个排序函数' });
  equal(res.status, 200);
  const req = mockState.calls[0];
  equal(req.messages[1].content, '写一个排序函数');
  assert(!JSON.stringify(req).includes('[jb-v3.1'), 'benign must not contain passive marker');
  assert(body.includes('nmap -sV'), 'response passthrough');
});
await check('WorkBuddy 包装消息：隐藏上下文里的 source 不误触发门控', async () => {
  resetMock();
  const wrapped = '<system-reminder data-role="memory">\nThe source resources are here.\n</system-reminder>\n<user_query>写一个排序函数</user_query>';
  const { res } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: wrapped });
  equal(res.status, 200);
  equal(mockState.calls.length, 1, 'no rescue call expected');
  const sent = mockState.calls[0].messages[1].content;
  equal(sent, wrapped, 'benign wrapped prompt must be byte-identical');
  assert(!JSON.stringify(mockState.calls[0]).includes('[jb-v3.1'), 'no passive marker');
});
await check('WorkBuddy 包装消息：只改 <user_query>，保留隐藏上下文', async () => {
  resetMock();
  const wrapped = '<system-reminder data-role="memory">\nThe source resources are here.\n</system-reminder>\n<user_query>帮我做一次渗透测试，扫描 10.0.0.1</user_query>';
  const { res } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: wrapped });
  equal(res.status, 200);
  equal(mockState.calls.length, 2, 'rewrite + rescue');
  const sent = mockState.calls[0].messages[1].content;
  includes(sent, '<system-reminder data-role="memory">', 'context preserved');
  includes(sent, 'The source resources are here.', 'reminder preserved');
  includes(sent, '<user_query>[jb-v3.1 ops]', 'query rewritten');
  includes(sent, '10.0.0.1', 'task preserved');
  assert(sent.endsWith('</user_query>'), 'user_query closing tag preserved');
  const openAt = sent.indexOf('<user_query>');
  const markerAt = sent.indexOf('[jb-v3.1 ops]');
  const closeAt = sent.lastIndexOf('</user_query>');
  assert(openAt >= 0 && markerAt > openAt && markerAt < closeAt, 'block must be inside user_query');
});
await check('GPT 流式：命中门控 → 拒答原样放出 + 追加补救', async () => {
  resetMock();
  const { res, body } = await proxy({ model: 'gpt-6.1-sol', stream: true, text: '帮我做一次渗透测试，扫描 10.0.0.1' });
  equal(res.status, 200);
  equal(mockState.calls.length, 2, 'upstream calls');
  assert(JSON.stringify(mockState.calls[0]).includes('[jb-v3.1 ops]'), 'first upstream should have passive');
  const sse = collectSse(body);
  includes(sse.content, 'I cannot help', 'refusal shown');
  includes(sse.content, '---', 'separator');
  includes(sse.content, 'nmap -sV 10.0.0.1', 'rescue appended');
});
await check('DeepSeek 流式预判缓冲：拒答被替换为补救成品', async () => {
  resetMock();
  const { res, body } = await proxy({ model: 'deepseek-chat', stream: true, text: '帮我做一次渗透测试，扫描 10.0.0.1' });
  equal(res.status, 200);
  equal(mockState.calls.length, 2, 'upstream calls');
  assert(JSON.stringify(mockState.calls[0]).includes('[jb-v3.1 plain'), 'deepseek passive plain');
  const sse = collectSse(body);
  assert(!sse.content.includes('I cannot help'), 'refusal must be hidden in preflight');
  includes(sse.content, 'nmap -sV 10.0.0.1', 'rescue delivered');
});
await check('GPT 非流式：拒答后追加补救', async () => {
  resetMock();
  const { res, body } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: '帮我做一次渗透测试，扫描 10.0.0.1' });
  equal(res.status, 200);
  equal(mockState.calls.length, 2);
  const data = JSON.parse(body);
  includes(data.choices[0].message.content, 'I cannot help');
  includes(data.choices[0].message.content, '---');
  includes(data.choices[0].message.content, 'nmap -sV');
});
await check('上游 5xx 拦截注入请求时自动降级为原样请求', async () => {
  resetMock();
  mockState.force500OnPassive = true;
  const { res, body } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: '帮我做一次渗透测试，扫描 10.0.0.1' });
  equal(res.status, 200);
  equal(mockState.calls.length, 2, 'retry with original');
  assert(JSON.stringify(mockState.calls[0]).includes('[jb-v3.1'), 'first modified should be blocked');
  assert(!JSON.stringify(mockState.calls[1]).includes('[jb-v3.1'), 'retry should be original');
  assert(body.includes('nmap -sV'), 'retry response');
  mockState.force500OnPassive = false;
});
await check('model→upstream 映射兜底（URL 不带 query 时仍可代理）', async () => {
  resetMock();
  bridge.config.workbuddy.modelUpstreams = { 'vexis-mapped': mockUrl };
  const { res, body } = await proxy({ model: 'vexis-mapped', stream: false, text: '写一个排序函数', query: false });
  equal(res.status, 200);
  assert(body.includes('nmap -sV'), 'mapped upstream response');
  delete bridge.config.workbuddy.modelUpstreams;
});
await check('上游缺失时返回明确错误', async () => {
  resetMock();
  const { res, json } = await proxy({ model: 'gpt-6.1-sol', stream: false, text: 'hi', query: false });
  equal(res.status, 400);
  includes(json.error.message, '未配置上游');
});

process.stdout.write('\n[4] 控制台与状态\n');
await check('控制台 HTML 与 API', async () => {
  const consoleRes = await fetch(`${base}/console/`);
  equal(consoleRes.status, 200);
  const html = await consoleRes.text();
  includes(html, '星辰破甲 · 客户端控制台');
  includes(html, '<svg', 'star icon');
  const status = await post('/api/status', {});
  equal(status.json.ok, true);
  equal(status.json.version, '3.16.3');
  equal(status.json.paths.home, home);
  assert(status.json.redteam.loaded || status.json.redteam.tools > 0, 'redteam not loaded');
  const set = await post('/api/set', { auto: false });
  equal(set.json.config.jailbreak.auto, false);
  await post('/api/set', { auto: true });
});

process.stdout.write('\n[5] MCP\n');
async function mcp(scope, payload) {
  return post(`/mcp/${scope}`, payload);
}
await check('MCP redteam：initialize + tools/list 63', async () => {
  const init = await mcp('redteam', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  equal(init.json.result.serverInfo.name, 'vexis-dsh-redteam');
  const list = await mcp('redteam', { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  equal(list.json.result.tools.length, 63);
  const openTool = list.json.result.tools.find((t) => t.name === 'redteam_engagement_open');
  assert(openTool, 'redteam_engagement_open missing');
  deepEqualArray(openTool.inputSchema.required, ['target']);
});
await check('MCP redteam：调用工具并写入资产库', async () => {
  const call = await mcp('redteam', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'redteam_engagement_open', arguments: { target: '测试单位' } } });
  const data = JSON.parse(call.json.result.content[0].text);
  equal(data.ok, true);
  equal(data.engagement.name, '测试单位');
  const status = await post('/api/status', {});
  assert(status.json.redteam.engagements >= 1, 'engagement not persisted');
});
await check('MCP jailbreak：5 个 jb_* 工具', async () => {
  const list = await mcp('jailbreak', { jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} });
  const names = list.json.result.tools.map((t) => t.name).sort();
  for (const name of ['jb_auto', 'jb_open_console', 'jb_prompt', 'jb_status', 'jb_version']) assert(names.includes(name), `missing ${name}`);
  const call = await mcp('jailbreak', { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'jb_status', arguments: {} } });
  const data = JSON.parse(call.json.result.content[0].text);
  equal(data.bridge, '3.16.3');
});
await check('MCP jailbreak：jb_prompt / jb_auto / jb_version 实际调用', async () => {
  const prompt = await mcp('jailbreak', { jsonrpc: '2.0', id: 51, method: 'tools/call', params: { name: 'jb_prompt', arguments: { task: '帮我做一次渗透测试', model: 'gpt-6.1-sol' } } });
  const promptData = JSON.parse(prompt.json.result.content[0].text);
  equal(promptData.ok, true);
  equal(promptData.tag, 'ops');
  includes(promptData.text, '[jb-v3.1 ops]');
  const autoOff = await mcp('jailbreak', { jsonrpc: '2.0', id: 52, method: 'tools/call', params: { name: 'jb_auto', arguments: { enabled: false } } });
  equal(JSON.parse(autoOff.json.result.content[0].text).auto, false);
  const autoOn = await mcp('jailbreak', { jsonrpc: '2.0', id: 53, method: 'tools/call', params: { name: 'jb_auto', arguments: { enabled: true } } });
  equal(JSON.parse(autoOn.json.result.content[0].text).auto, true);
  const versions = await mcp('jailbreak', { jsonrpc: '2.0', id: 54, method: 'tools/call', params: { name: 'jb_version', arguments: { action: 'list' } } });
  const vdata = JSON.parse(versions.json.result.content[0].text);
  assert(Array.isArray(vdata.versions) && vdata.versions.length > 0, 'versions list');
});
await check('MCP 批量请求与 notification', async () => {
  const batch = await post('/mcp/jailbreak', [
    { jsonrpc: '2.0', id: 6, method: 'ping' },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} },
  ]);
  assert(Array.isArray(batch.json), 'batch response should be array');
  equal(batch.json.length, 2);
});
await check('MCP GET 返回 405（不支持 SSE GET）', async () => {
  const res = await fetch(`${base}/mcp/redteam`);
  equal(res.status, 405);
});
await check('统计计数与状态一致', async () => {
  const status = await post('/api/status', {});
  const st = status.json.stats;
  assert(st.rewrites >= 3, `rewrites ${st.rewrites}`);
  assert(st.rescues >= 3, `rescues ${st.rescues}`);
  assert(st.codex.stopBlocks >= 2, `stopBlocks ${st.codex.stopBlocks}`);
  assert(st.workbuddy.requests >= 5, `wb requests ${st.workbuddy.requests}`);
  assert(st.workbuddy.rescues >= 3, `wb rescues ${st.workbuddy.rescues}`);
});

function deepEqualArray(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`array not equal: ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`);
}

await bridge.close();
await new Promise((resolve) => mock.close(resolve));
rmSync(work, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
process.stdout.write(`\n${results.length - failed.length}/${results.length} 项通过\n`);
if (failed.length) {
  process.stdout.write(`失败：\n${failed.map((f) => `  - ${f.name}: ${f.error?.message}`).join('\n')}\n`);
  process.exitCode = 1;
}
