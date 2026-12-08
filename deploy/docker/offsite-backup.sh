#!/bin/sh
# Daily: encrypts the newest database backup and uploads it to Aliyun OSS, so a lost server
# does not mean lost accounts. Settings in /etc/lingoquest/backup.env (root only):
#   OSS_BUCKET=oss://ashersu-lingoquest-backup/lingoquest   OSS_ENDPOINT=oss-cn-beijing.aliyuncs.com
#   OSS_ECS_ROLE=LingoQuestBackupRole   (preferred: a RAM role attached to this ECS instance; no key on disk)
#   or OSS_ACCESS_KEY_ID=…  OSS_ACCESS_KEY_SECRET=…   (a RAM user that may only use this bucket)
# The encryption key is /etc/lingoquest/backup.key; keep a copy of it OUTSIDE the server
# (password manager), or the off-site copies cannot be opened.
# Restore: ossutil cp oss://…/accounts-X.sqlite.enc . ; openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
#   -pass file:backup.key -in accounts-X.sqlite.enc -out accounts.sqlite
set -eu
[ -f /etc/lingoquest/backup.env ] || { echo "off-site backup not configured"; exit 0; }
. /etc/lingoquest/backup.env
KEY=/etc/lingoquest/backup.key
[ -s "$KEY" ] || { umask 077; openssl rand -hex 32 > "$KEY"; }
if [ -n "${OSS_ECS_ROLE:-}" ]; then
  set -- --mode EcsRamRole --ecs-role-name "$OSS_ECS_ROLE"
else
  set -- -i "$OSS_ACCESS_KEY_ID" -k "$OSS_ACCESS_KEY_SECRET"
fi
newest=$(ls -1t /var/lib/lingoquest/backups/accounts-*.sqlite | head -1)
name=$(basename "$newest").enc
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$KEY" -in "$newest" -out "$tmp"
/usr/local/bin/ossutil cp -f "$tmp" "$OSS_BUCKET/$name" -e "$OSS_ENDPOINT" "$@" >/dev/null
# Keep 30 days off-site. Names carry the UTC time, e.g. accounts-20261208T032000Z.sqlite.enc.
cutoff=$(date -u -d '30 days ago' +%Y%m%d)
/usr/local/bin/ossutil ls "$OSS_BUCKET/" -s -e "$OSS_ENDPOINT" "$@" |
  grep -o 'oss://[^ ]*accounts-[0-9]\{8\}T[0-9]\{6\}Z\.sqlite\.enc' |
  while read -r object; do
    day=$(printf %s "$object" | sed 's/.*accounts-\([0-9]\{8\}\).*/\1/')
    if [ "$day" -lt "$cutoff" ]; then
      /usr/local/bin/ossutil rm "$object" -f -e "$OSS_ENDPOINT" "$@" >/dev/null
    fi
  done
touch /var/lib/lingoquest/offsite-last-ok
echo "uploaded $name"
