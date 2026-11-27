#!/bin/sh
set -eu
umask 077
backup_path="/var/lib/lingoquest/backups/accounts-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
/usr/bin/node /opt/lingoquest/api-current/backup.mjs "$backup_path"
/usr/bin/python3 - <<'PY'
from pathlib import Path
files = sorted(Path('/var/lib/lingoquest/backups').glob('accounts-*.sqlite'), key=lambda p: p.name, reverse=True)
for item in files[14:]:
    item.unlink()
PY
