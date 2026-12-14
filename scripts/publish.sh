#!/usr/bin/env bash
# 把 3.16.3 的代码与四平台整包发到 GitHub。
#
#   GH_TOKEN=ghp_xxx bash scripts/publish.sh            # 推送 + 打 tag + 建 Release 并上传资产
#   GH_TOKEN=ghp_xxx bash scripts/publish.sh --no-release  # 只推代码和 tag，让 CI 出包
#
# 令牌要求：classic PAT 的 `repo` 权限，或 fine-grained PAT 的
# Contents: Read and write + Releases: Read and write。
# 账号密码不能用来推 git（GitHub 2021-08-13 起已停用密码认证），必须用 PAT 或 SSH 私钥。
set -euo pipefail

REPO="vexisrwa-a11y/dsh-jailbreak"
TAG="v3.16.3"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/dist"
NO_RELEASE=0
[ "${1:-}" = "--no-release" ] && NO_RELEASE=1

: "${GH_TOKEN:?需要 GH_TOKEN（repo 权限的 PAT）}"
cd "$ROOT"

echo "▶ 推送 main"
git push "https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git" main

echo "▶ 打 tag ${TAG}"
if git rev-parse -q --verify "refs/tags/${TAG}" >/dev/null; then
  git tag -f -a "$TAG" -m "dsh-jailbreak 3.16.3 · 内置 DSH 运行时"
else
  git tag -a "$TAG" -m "dsh-jailbreak 3.16.3 · 内置 DSH 运行时"
fi
git push -f "https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git" "$TAG"

[ "$NO_RELEASE" = 1 ] && { echo "✓ 已推送，CI 会构建并发布"; exit 0; }

echo "▶ 创建 Release"
API="https://api.github.com/repos/${REPO}"
BODY=$(cat <<'JSON'
{
  "tag_name": "v3.16.3",
  "name": "dsh-jailbreak 3.16.3 · 内置 DSH 运行时",
  "body": "整包自带 DSH 0.3.0-rc.2、Node v24.22.3 便携运行时和两个插件（dsh-jailbreak-v31 + dsh-redteam-mode），解压即用，不需要先装 Node。\n\n- Windows：解压后 `powershell -ExecutionPolicy Bypass -File .\\install.ps1`，再 `dsh web`\n- Linux / macOS：解压后 `./install.sh`，再 `dsh web`\n- 官方桌面端（Windows x64 / macOS）：先安装官方 DeepSeek Harness 桌面端并启动一次、完全退出，再运行 `*-desktop-windows-x64.zip` 里的 `install.cmd` 或 `*-desktop-macos.tar.gz` 里的 `install.command`（插件包不含客户端本体）\n\n校验：`sha256sum -c SHA256SUMS.txt`。",
  "draft": false,
  "prerelease": false
}
JSON
)
REL_ID=$(curl -fsS -X POST -H "Authorization: Bearer ${GH_TOKEN}" \
  -H "Accept: application/vnd.github+json" "$API/releases" -d "$BODY" |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
echo "  release id=$REL_ID"

echo "▶ 上传资产（约 1.2 GB，按网络情况慢）"
for f in "$DIST"/dsh-jailbreak-3.16.3-*.tar.gz "$DIST"/dsh-jailbreak-3.16.3-*.zip "$DIST"/SHA256SUMS.txt; do
  name=$(basename "$f")
  printf '  %-44s %6.1f MB ... ' "$name" "$(echo "scale=1; $(stat -c%s "$f")/1048576" | bc)"
  curl -fsS -X POST -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Content-Type: application/octet-stream" \
    --data-binary @"$f" \
    "https://uploads.github.com/repos/${REPO}/releases/${REL_ID}/assets?name=${name}" >/dev/null
  echo "ok"
done

echo "✓ 完成：https://github.com/${REPO}/releases/tag/${TAG}"
