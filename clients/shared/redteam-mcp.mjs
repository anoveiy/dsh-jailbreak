// dsh-jailbreak v3.16.3 · 客户端桥接 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 红队引擎适配层：把 DSH 插件里的 63 个 redteam_* 工具原样加载成 MCP 工具。
 *
 * 复用的是 packages/dsh-redteam-mode/lib/tools.js 和 store-core.js 本体，
 * 没有重写任何工具。唯一适配是：
 *   · 用本地 shim 顶替 @deepseek-ai/dsh-tools 的 defineTool；
 *   · 用一个最小 ctx 接住 ctx.tools.register / ctx.redteam / ctx.on；
 *   · 每次工具调用补一个会话上下文（exec.agent.session），供资产库做靶标绑定。
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CLIENT_ROOT = process.env.DSH_CLIENT_ROOT || resolve(HERE, '../..');
const SHIM_URL = pathToFileURL(resolve(HERE, 'dsh-tools-shim.mjs')).href;

let hooksInstalled = false;
function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  if (typeof registerHooks === 'function') {
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (specifier === '@deepseek-ai/dsh-tools') {
          return { url: SHIM_URL, shortCircuit: true };
        }
        return nextResolve(specifier, context);
      },
    });
  }
}

export function redteamSourcePaths(root = CLIENT_ROOT) {
  return {
    store: resolve(root, 'packages/dsh-redteam-mode/lib/store-core.js'),
    tools: resolve(root, 'packages/dsh-redteam-mode/lib/tools.js'),
  };
}

/**
 * 加载红队资产库与工具集。
 * @param {string} dataRoot - SQLite 资产库目录。
 * @param {object} [opts] - { profile }.
 * @returns {Promise<{store: object, tools: Map<string, object>, profile: string, close: Function}>}
 */
export async function loadRedteam(dataRoot, opts = {}) {
  installHooks();
  const paths = redteamSourcePaths();
  for (const [name, path] of Object.entries(paths)) {
    if (!existsSync(path)) {
      throw new Error(`redteam ${name} module not found: ${path}`);
    }
  }
  const { RedteamStore } = await import(pathToFileURL(paths.store).href);
  const toolsMod = await import(pathToFileURL(paths.tools).href);
  const store = new RedteamStore(dataRoot);
  const tools = new Map();
  const ctx = {
    redteam: store,
    tools: {
      register(tool) {
        if (!tool || typeof tool.name !== 'string') return;
        tools.set(tool.name, tool);
      },
    },
    get() {
      return undefined;
    },
    on() {
      return () => {};
    },
    effect() {
      return () => {};
    },
    provide() {},
    logger: {
      info() {},
      warn() {},
      error() {},
      debug() {},
    },
  };
  try {
    toolsMod.apply(ctx, { profile: opts.profile || 'all' });
  } catch (error) {
    store.close?.();
    throw error;
  }
  return {
    store,
    tools,
    profile: opts.profile || 'all',
    close() {
      store.close?.();
    },
  };
}

/** 构造红队工具执行上下文；redteam 的会话隔离逻辑依赖 agent.session.id。 */
export function sessionExec(sessionId = 'dsh-client-bridge') {
  const id = String(sessionId || 'dsh-client-bridge');
  return {
    agent: {
      session: {
        id,
        header: {},
        store: undefined,
      },
    },
    signal: undefined,
  };
}
