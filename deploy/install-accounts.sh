#!/bin/sh
# Run on the existing host after the candidate has passed its Node 22 tests.
set -eu
umask 077
release_name=${1:?Provide the prepared API release directory name}
owner_email=${2:?Provide the site owner email}
case "$release_name" in 0.14.0-[a-f0-9]*) ;; *) exit 2 ;; esac
case "$release_name" in *[!0-9a-f.-]*) exit 2 ;; esac
release_dir="/opt/lingoquest/api-releases/$release_name"
test -f "$release_dir/index.mjs"
test -f "$release_dir/node_modules/better-sqlite3/package.json"
if ! id lingoquest >/dev/null 2>&1; then
    useradd --system --home-dir /var/lib/lingoquest --shell /sbin/nologin lingoquest
fi
install -d -m 0700 -o lingoquest -g lingoquest /var/lib/lingoquest /var/lib/lingoquest/backups
install -d -m 0750 -o root -g lingoquest /etc/lingoquest
/usr/bin/python3 - "$owner_email" <<'PY'
import os,re,secrets,sys
email=sys.argv[1].strip().lower()
if not re.fullmatch(r'[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]+',email):
    raise SystemExit('Invalid owner email')
path='/etc/lingoquest/api.env'
if not os.path.exists(path):
    values={
        'NODE_ENV':'production','LINGOQUEST_ORIGIN':'https://111.230.113.212',
        'LINGOQUEST_HOST':'127.0.0.1','PORT':'8787',
        'LINGOQUEST_DATABASE':'/var/lib/lingoquest/accounts.sqlite',
        'LINGOQUEST_OWNER_EMAIL':email,'LINGOQUEST_REGISTRATION_ENABLED':'true',
        'LINGOQUEST_SESSION_SECRET':secrets.token_hex(32),
        'LINGOQUEST_ENCRYPTION_KEY':secrets.token_hex(32),
    }
    with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o640),'w') as out:
        out.write(''.join(k+'='+v+'\n' for k,v in values.items()))
PY
chown root:lingoquest /etc/lingoquest/api.env
chmod 0640 /etc/lingoquest/api.env
set -a
. /etc/lingoquest/api.env
set +a
runuser -u lingoquest -- test -r "$release_dir/index.mjs"
runuser -u lingoquest -- /usr/bin/node "$release_dir/owner.mjs" --output /var/lib/lingoquest/owner-activation-0.14.0.txt
if test -L /opt/lingoquest/api-current; then
    readlink /opt/lingoquest/api-current > /opt/lingoquest/deployment/previous-api-release.txt
fi
ln -s "$release_dir" /opt/lingoquest/api-current.new
mv -Tf /opt/lingoquest/api-current.new /opt/lingoquest/api-current
install -m 0644 /opt/lingoquest/deployment/lingoquest-api.service /etc/systemd/system/lingoquest-api.service
install -m 0644 /opt/lingoquest/deployment/lingoquest-backup.service /etc/systemd/system/lingoquest-backup.service
install -m 0644 /opt/lingoquest/deployment/lingoquest-backup.timer /etc/systemd/system/lingoquest-backup.timer
systemctl daemon-reload
systemctl enable --now lingoquest-api.service
curl --fail --silent --show-error --retry 10 --retry-delay 1 --retry-connrefused --max-time 2 http://127.0.0.1:8787/api/health
systemctl enable --now lingoquest-backup.timer
systemctl start lingoquest-backup.service
systemctl is-active lingoquest-api.service
printf '%s\n' 'Account API installed; owner activation is in a private server file.'
