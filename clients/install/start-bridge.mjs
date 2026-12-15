#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 启动本地桥接服务 · MIT
import { CLIENT_ROOT, DEFAULT_PORT, parseArgs, log, warn, startBridge, installAutostart, clientHomeFrom, openBrowser } from './lib.mjs';

const args = parseArgs();
const root = args.root ? args.root : CLIENT_ROOT;
const home = clientHomeFrom(args);
const port = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
try {
  await startBridge({ root, home, port });
  if (args['no-autostart'] !== true) installAutostart({ platform: process.platform, root, home, port });
  log(`控制台：http://127.0.0.1:${port}/console`);
  if (args['no-open'] !== true) openBrowser(`http://127.0.0.1:${port}/console`);
} catch (error) {
  warn(error?.message || String(error));
  process.exitCode = 1;
}
