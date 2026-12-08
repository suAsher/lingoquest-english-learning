#!/bin/sh
# Daily SQLite backup taken inside the running API container; keeps the newest 14.
set -eu
cd /opt/lingoquest/compose
name="accounts-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
docker compose exec -T api node backup.mjs "/var/lib/lingoquest/backups/$name"
ls -1t /var/lib/lingoquest/backups/accounts-*.sqlite | tail -n +15 | xargs -r rm -f
