#!/bin/bash
# Double-click entry for macOS Terminal: run install.sh and keep the window open.
cd "$(dirname "$0")" || exit 1
/bin/bash ./install.sh "$@"
RC=$?
echo
if [ -t 0 ]; then
  printf '按任意键关闭...'
  read -n 1 -s -r || true
  echo
fi
exit "$RC"
