#!/bin/sh
# Every 5 minutes: checks the site and writes /var/lib/lingoquest/health-status.json (shown in the
# admin overview). If /etc/lingoquest/alert.env sets LINGOQUEST_ALERT_WEBHOOK, a message goes out
# when a problem starts, every 6 hours while it lasts, and when it is fixed.
# Supported webhooks: Server酱 (sctapi.ftqq.com → WeChat), WeCom / DingTalk / Feishu group bots.
set -u
STATE=/var/lib/lingoquest/health-status.json
LAST=/var/lib/lingoquest/health-alerted.txt
PUBLIC_HOST="${PUBLIC_HOST:-ashersucloud.xyz}"
LEGACY_HOST="${LEGACY_HOST-123.57.212.113}"
[ -f /etc/lingoquest/alert.env ] && . /etc/lingoquest/alert.env
cd /opt/lingoquest/compose || exit 1

problems=""
add() { problems="${problems}${problems:+；}$1"; }

# Containers
for service in api speech web; do
  status=$(docker compose ps --format '{{.Service}} {{.State}} {{.Health}}' 2>/dev/null | awk -v s="$service" '$1==s {print $2" "$3}')
  case "$status" in
    "running healthy"|"running ") ;;
    "running starting") ;;
    *) add "容器 $service 状态异常（${status:-未运行}）" ;;
  esac
done
# Monitor both the canonical domain and the old IP clients during migration.
check_https() {
  if ! curl -fsS -m 10 --resolve "$1:443:127.0.0.1" "https://$1/api/health" 2>/dev/null | grep -q '"status":"ok"'; then
    add "网站 https://$1 无法访问"
  fi
}
check_https "$PUBLIC_HOST"
if [ -n "$LEGACY_HOST" ] && [ "$LEGACY_HOST" != "$PUBLIC_HOST" ]; then
  check_https "$LEGACY_HOST"
fi
# Certificates: warn two days before expiry.
for cert in /etc/letsencrypt/live/*/fullchain.pem; do
  [ -f "$cert" ] || continue
  openssl x509 -checkend 172800 -noout -in "$cert" >/dev/null 2>&1 || add "证书 $(basename "$(dirname "$cert")") 两天内过期"
done
# Disk and memory
disk=$(df --output=pcent / | tail -1 | tr -dc 0-9)
[ "$disk" -lt 85 ] || add "磁盘已用 ${disk}%"
avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
[ "$avail" -gt 120 ] || add "可用内存只剩 ${avail}MB"
# Backups: local daily, and off-site once it is set up.
newest=$(ls -1t /var/lib/lingoquest/backups/accounts-*.sqlite 2>/dev/null | head -1)
if [ -z "$newest" ] || [ $(( $(date +%s) - $(stat -c %Y "$newest") )) -gt 93600 ]; then add "本地备份超过 26 小时未更新"; fi
if [ -f /etc/lingoquest/backup.env ]; then
  stamp=/var/lib/lingoquest/offsite-last-ok
  if [ ! -f "$stamp" ] || [ $(( $(date +%s) - $(stat -c %Y "$stamp") )) -gt 93600 ]; then add "异地备份超过 26 小时未成功"; fi
fi
# AI budget: 80% of the monthly tokens.
budget=$(grep -h '^LINGOQUEST_LLM_MONTHLY_TOKENS=' /etc/lingoquest/api.env 2>/dev/null | cut -d= -f2)
used=$(sqlite3 /var/lib/lingoquest/accounts.sqlite "select tokens from roleplay_totals where month='$(date -u +%Y-%m)'" 2>/dev/null)
if [ -n "${budget:-}" ] && [ -n "${used:-}" ] && [ "$used" -ge $(( budget * 8 / 10 )) ]; then
  add "本月 AI 用量已到上限的 $(( used * 100 / budget ))%"
fi

now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
ok=true; [ -n "$problems" ] && ok=false
printf '{"checkedAt":"%s","ok":%s,"problems":"%s"}\n' "$now" "$ok" "$(printf %s "$problems" | sed 's/"/\\"/g')" > "$STATE.tmp"
mv "$STATE.tmp" "$STATE" && chown 10001:10001 "$STATE" && chmod 600 "$STATE"

send() {
  [ -n "${LINGOQUEST_ALERT_WEBHOOK:-}" ] || return 0
  text="LingoQuest：$1"
  esc=$(printf %s "$text" | sed 's/\\/\\\\/g; s/"/\\"/g')
  case "$LINGOQUEST_ALERT_WEBHOOK" in
    *sctapi.ftqq.com*) curl -fsS -m 10 --data-urlencode "title=LingoQuest 告警" --data-urlencode "desp=$text" "$LINGOQUEST_ALERT_WEBHOOK" >/dev/null ;;
    *feishu.cn*|*larksuite.com*) curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\"msg_type\":\"text\",\"content\":{\"text\":\"$esc\"}}" "$LINGOQUEST_ALERT_WEBHOOK" >/dev/null ;;
    *) curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\"msgtype\":\"text\",\"text\":{\"content\":\"$esc\"}}" "$LINGOQUEST_ALERT_WEBHOOK" >/dev/null ;;
  esac
}
previous=$(cat "$LAST" 2>/dev/null || true)
if [ -n "$problems" ]; then
  logger -t lingoquest-health "problem: $problems"
  last_time=$(stat -c %Y "$LAST" 2>/dev/null || echo 0)
  if [ "$problems" != "$previous" ] || [ $(( $(date +%s) - last_time )) -gt 21600 ]; then
    send "发现问题 — $problems" && printf %s "$problems" > "$LAST"
  fi
elif [ -n "$previous" ]; then
  send "已恢复正常（之前：$previous）" && rm -f "$LAST"
fi
exit 0
