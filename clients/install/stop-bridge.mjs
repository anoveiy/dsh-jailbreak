#!/usr/bin/env node
// dsh-jailbreak v3.16.3 · 停止本地桥接服务 · MIT
import { DEFAULT_PORT, parseArgs, warn, stopBridge, clientHomeFrom } from './lib.mjs';
const args = parseArgs();
const port = Number(args.port || process.env.DSH_CLIENT_PORT || DEFAULT_PORT);
stopBridge({ home: clientHomeFrom(args), port }).catch((error) => { warn(error?.message || String(error)); process.exitCode = 1; });
