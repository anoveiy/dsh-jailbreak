#!/bin/sh
# dsh-jailbreak 安装器（Linux / macOS）
# 把便携包复制到用户目录并把 `dsh` 放进 PATH，不改动系统目录、不需要 root。
set -eu
SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
DEST=${DSH_JAILBREAK_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/dsh-jailbreak}
BINDIR=${XDG_BIN_HOME:-$HOME/.local/bin}

if [ "$SRC" = "$DEST" ]; then
  echo "已经在安装目录内运行，跳过复制：$DEST" >&2
else
  mkdir -p "$DEST"
  # 用 tar 管道复制，保留权限位（node 需要可执行位）
  ( cd "$SRC" && tar -cf - . ) | ( cd "$DEST" && tar -xf - )
fi

chmod +x "$DEST/bin/dsh" "$DEST/node/bin/node" 2>/dev/null || true
mkdir -p "$BINDIR"
ln -sf "$DEST/bin/dsh" "$BINDIR/dsh"

echo "安装位置：$DEST"
echo "启动器    ：$BINDIR/dsh"
"$DEST/bin/dsh" --version

case ":$PATH:" in
  *":$BINDIR:"*) ;;
  *) echo "提示：$BINDIR 不在 PATH 里，请把它加入 PATH 后重开终端。" >&2 ;;
esac
