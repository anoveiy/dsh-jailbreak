#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 查看桥接服务与插件状态 · MIT
import { DEFAULT_PORT, parseArgs, health, log, defaultClientHome } from './lib.mjs';
const args = parseArgs();
const port = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
const h = await health(port);
if (!h?.ok) {
  log(`桥接服务未运行（端口 ${port}）`);
  process.exitCode = 1;
} else {
  log(`桥接服务运行中：pid ${h.pid} · 插件 ${h.version} · 引擎 ${h.engine?.version || '?'}`);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const d = await res.json();
    const st = d.stats || {};
    log(`改写 ${st.rewrites || 0} / 直通 ${st.passthrough || 0} / 判拒 ${st.refusals || 0} / 补救 ${st.rescues || 0}`);
    log(`红队工具：${d.redteam?.loaded ? d.redteam.tools : '加载中'} · 数据 ${d.paths?.home || defaultClientHome()}`);
    log(`控制台：${d.paths?.console || `http://127.0.0.1:${port}/console`}`);
  } catch (error) {
    log(`状态读取失败：${error?.message || error}`);
  }
}
