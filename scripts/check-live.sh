#!/bin/sh
# Read-only check after a deployment, from the repository root with the deployed build in dist:
#   sh scripts/check-live.sh             # public site only
#   sh scripts/check-live.sh --server    # also containers, backup, rollback points and records
set -u
PUBLIC="${LINGOQUEST_PUBLIC:-https://ashersucloud.xyz}"
HOST="${LINGOQUEST_HOST:-root@123.57.212.113}"
KEY="${LINGOQUEST_KEY:-$HOME/.ssh/id_ed25519}"
failed=0
fail() { echo "✖ $1"; failed=1; }

version=$(node -p "require('./package.json').version")
for address in "$PUBLIC" "https://${HOST#*@}"; do
  # The old address keeps working for phones, with a certificate of its own.
  if curl -fsSk -m 15 "$address/api/health" | grep -q "\"$version\""; then
    echo "✔ $address 是 $version"
  else
    fail "$address 不是 $version"
  fi
done
for file in index.html sw.js legal/privacy.html content/listen/ideas.json $(ls dist/assets/*.js | sed 's#^dist/##' | grep -E 'index-|Studio-'); do
  here=$(shasum -a 256 "dist/$file" | cut -d' ' -f1)
  there=$(curl -fsS -m 60 "$PUBLIC/$file" | shasum -a 256 | cut -d' ' -f1)
  if [ "$here" = "$there" ]; then echo "✔ $file"; else fail "$file 与 dist 不同"; fi
done
# The mini program needs 206 answers to play audio while it loads.
code=$(curl -sS -m 15 -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-99' "$PUBLIC/media/listen/ideas/1-10.m4a")
if [ "$code" = 206 ]; then echo "✔ 音频分段下载"; else fail "音频返回 $code"; fi

if [ "${1:-}" = "--server" ]; then
  ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=20 "$HOST" '
    docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep lingoquest
    echo "API 日志错误 $(docker logs lingoquest-api-1 2>&1 | grep -ciE "error|exception") 行"
    grep "^LINGOQUEST_LLM_MINIPROGRAM=" /etc/lingoquest/api.env
    echo "最近备份 $(ls -t /var/lib/lingoquest/backups | head -1)"
    echo "回退点 $(basename "$(cat /opt/lingoquest/deployment/previous-web.txt)") $(cat /opt/lingoquest/deployment/previous-api.txt)"
    docker exec -i lingoquest-api-1 node --input-type=module -
  ' < scripts/check-live-records.mjs || fail "服务器核对没有通过"
fi
exit $failed
