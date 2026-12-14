#!/bin/bash
# Install the two DSH plugins into the official DeepSeek Harness Desktop
# (macOS) "desktop" profile through the Desktop-bundled dsh command.
set -euo pipefail

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PLUGIN_ROOT="$SCRIPT_DIR/plugins"
PLUGINS=(dsh-jailbreak-v31 dsh-redteam-mode)

# Harness home, matching the Desktop app's resolution (DSH_HOME or ~/.dsh).
if [ -n "${DSH_HOME:-}" ]; then
  DSH_HOME_VALUE="$DSH_HOME"
  case "$DSH_HOME_VALUE" in
    '~') DSH_HOME_VALUE="$HOME" ;;
    '~/'*) DSH_HOME_VALUE="$HOME/${DSH_HOME_VALUE#\~/}" ;;
  esac
else
  DSH_HOME_VALUE="$HOME/.dsh"
fi
PROFILE_DIR="$DSH_HOME_VALUE/profiles/desktop"

if [ ! -f "$PROFILE_DIR/package.json" ]; then
  echo "未找到官方客户端的 desktop profile：$PROFILE_DIR/package.json" >&2
  echo "请先启动一次官方 DeepSeek Harness 桌面端（macOS 版），让它完成初始化，" >&2
  echo "然后从菜单栏完全退出客户端，再重新运行本脚本。" >&2
  exit 1
fi

# Locate the official Desktop app and its bundled CLI.
APP="${DSH_DESKTOP_APP:-}"
CLI="${DSH_DESKTOP_CLI:-}"

if [ -z "$CLI" ] && [ -n "$APP" ] && [ -x "$APP/Contents/Resources/runtime/cli/bin/dsh" ]; then
  CLI="$APP/Contents/Resources/runtime/cli/bin/dsh"
fi

if [ -z "$CLI" ]; then
  for CAND in "/Applications/DeepSeek Harness.app" "$HOME/Applications/DeepSeek Harness.app"; do
    if [ -x "$CAND/Contents/Resources/runtime/cli/bin/dsh" ]; then
      APP="$CAND"
      CLI="$CAND/Contents/Resources/runtime/cli/bin/dsh"
      break
    fi
  done
fi

if [ -z "$CLI" ] && command -v mdfind >/dev/null 2>&1; then
  while IFS= read -r FOUND; do
    [ -n "$FOUND" ] || continue
    if [ -x "$FOUND/Contents/Resources/runtime/cli/bin/dsh" ]; then
      APP="$FOUND"
      CLI="$FOUND/Contents/Resources/runtime/cli/bin/dsh"
      break
    fi
  done < <(mdfind "kMDItemCFBundleIdentifier == 'com.deepseek.dsh'" 2>/dev/null || true)
fi

if [ -z "$CLI" ]; then
  # Any app bundle under the standard locations that carries the bundled CLI.
  for CAND in /Applications/*.app "$HOME"/Applications/*.app; do
    [ -d "$CAND" ] || continue
    if [ -x "$CAND/Contents/Resources/runtime/cli/bin/dsh" ]; then
      APP="$CAND"
      CLI="$CAND/Contents/Resources/runtime/cli/bin/dsh"
      break
    fi
  done
fi

if [ -z "$CLI" ]; then
  echo "未找到官方 DeepSeek Harness 桌面端（macOS 版）。" >&2
  echo "请先从 https://www.deepseek.com/download/ 安装最新版官方客户端。" >&2
  exit 1
fi
if [ ! -x "$CLI" ]; then
  echo "官方客户端自带的 dsh 不存在或不可执行：$CLI" >&2
  exit 1
fi

if [ -z "$APP" ]; then
  case "$CLI" in
    */Contents/Resources/runtime/cli/bin/dsh) APP="${CLI%/Contents/Resources/runtime/cli/bin/dsh}" ;;
  esac
fi

if [ -n "$APP" ] && [ -d "$APP" ]; then
  if pgrep -f "$APP/Contents/MacOS/" >/dev/null 2>&1; then
    echo "官方 DeepSeek Harness 桌面端正在运行。" >&2
    echo "请从菜单栏完全退出客户端后，再重新运行本脚本。" >&2
    exit 1
  fi
fi

# Copy both plugin packages to a stable location.
mkdir -p "$DSH_HOME_VALUE/plugins"
for NAME in "${PLUGINS[@]}"; do
  SRC="$PLUGIN_ROOT/$NAME"
  if [ ! -f "$SRC/package.json" ]; then
    echo "安装包里缺少插件：$SRC" >&2
    exit 1
  fi
  DST="$DSH_HOME_VALUE/plugins/$NAME"
  case "$DST" in
    "$DSH_HOME_VALUE"/plugins/*) ;;
    *) echo "拒绝写入未知路径：$DST" >&2; exit 1 ;;
  esac
  rm -rf -- "$DST"
  cp -R "$SRC" "$DST"
done

# Install and enable both bundles in the Desktop profile.
export DSH_HOME="$DSH_HOME_VALUE"
for NAME in "${PLUGINS[@]}"; do
  echo "安装插件：$NAME"
  if ! "$CLI" plugin --profile desktop add "$DSH_HOME_VALUE/plugins/$NAME"; then
    echo "插件 $NAME 安装失败。" >&2
    echo "请确认官方客户端已完全退出后重试；若仍失败，请在官方客户端的插件页手动添加" >&2
    echo "$DSH_HOME_VALUE/plugins/$NAME。" >&2
    exit 1
  fi
done

echo
echo "安装完成。请重新打开官方 DeepSeek Harness 桌面端。"
echo "插件页应能看到 dsh-jailbreak-v31 与 dsh-redteam-mode；"
echo "在会话里可用 jb_status 确认，或打开「星辰破甲」控制台。"
