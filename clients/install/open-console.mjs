#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 打开控制台（必要时先启动桥接）· MIT
import { CLIENT_ROOT, DEFAULT_PORT, parseArgs, log, warn, startBridge, clientHomeFrom, openBrowser } from './lib.mjs';
const args = parseArgs();
const root = args.root ? args.root : CLIENT_ROOT;
const home = clientHomeFrom(args);
const port = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
try {
  await startBridge({ root, home, port, quiet: true });
  const url = `http://127.0.0.1:${port}/console`;
  log(`控制台：${url}`);
  openBrowser(url);
} catch (error) {
  warn(error?.message || String(error));
  process.exitCode = 1;
}
