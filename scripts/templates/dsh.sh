#!/bin/sh
# dsh-jailbreak 便携启动器（Linux / macOS）
# 自带 Node 运行时与 DSH，无需系统预装。
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
export DSH_HOME="$ROOT/home"
export PATH="$ROOT/node/bin:$PATH"
exec "$ROOT/node/bin/node" "$ROOT/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js" "$@"
