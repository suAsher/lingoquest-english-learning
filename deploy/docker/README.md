# LingoQuest on the Aliyun server (containers)

Review the repository offline by default. Connect to production only within the user's
authorized scope. Read access does not authorize restarts, configuration changes, releases,
backups or restores. Treat the layout below as the intended configuration. Verify live
state separately from [deployment history](../../docs/deployment.md).

[The deployment script](../../scripts/deploy.sh) defaults to `root@123.57.212.113`,
`~/.ssh/id_ed25519` and `https://ashersucloud.xyz` (primary since 2026-12-15).
Check overrides `LINGOQUEST_HOST`, `LINGOQUEST_KEY` and `LINGOQUEST_PUBLIC` before use.
Inside the API, `LINGOQUEST_HOST` means the loopback bind address. The three services
use host networking.

| Container | Image | Listens on | Notes |
| --- | --- | --- | --- |
| `api` | `…/ashersu/lingoquest-api:<tag>` | 127.0.0.1:8787 | Node 22; settings in `/etc/lingoquest/api.env`; data in `/var/lib/lingoquest` (owned by uid 10001) |
| `speech` | `…/ashersu/lingoquest-speech:<tag>` | 127.0.0.1:8790 | faster-whisper + phoneme model; models read-only from `/opt/lingoquest/speech-models` |
| `web` | `…/ashersu/nginx:1.28-alpine` | :80, :443 | serves `/var/www/lingoquest/current` (static release, switched by symlink) and proxies `/api/` |

Files: `/opt/lingoquest/compose/` holds `compose.yml`, `.env` (image tags), `nginx.conf`,
`sites/site.inc`, `sites/domain.conf` for the canonical host, and the four timer scripts.

## Read-only checks on an authorized host

```sh
cd /opt/lingoquest/compose
docker compose ps                     # state and health
docker compose logs --tail 50 api      # redact credentials and personal data before sharing
curl -fsS http://127.0.0.1:8787/api/health
readlink /var/www/lingoquest/current
systemctl list-timers 'lingoquest*'
```

The [timer definitions](systemd.units) schedule health checks every five minutes and
certificate renewal checks twice a day. [Health checks](healthcheck.sh) use loopback
for HTTPS and write `/var/lib/lingoquest/health-status.json`. Public routing and
WeChat device access need separate checks. Running the script can trigger webhooks
configured through `/etc/lingoquest/alert.env`.

## Releasing

Run `sh scripts/deploy.sh` from the repository root only for an authorized site and API
release. Add `--speech` when rebuilding the speech image. GitHub synchronization and
WeChat upload, review and publication are separate operations.

1. Prepare a clean build directory. Inspect `server/`, `speech-worker/` and `deploy/docker/`
   for local secrets, private data and ignored files. The tar step reads the working
   tree with explicit exclusions. Run the [release checks](../../.claude/skills/lingoquest-release/SKILL.md).
   By default the script builds first to refresh `server/runtime/` and mini program
   output, then runs Vitest, API, mini program and PWA tests. Use `npm run check:release`
   to run through local packaging and stop before upload. Run Playwright separately.
2. The script uploads `dist/` to `/var/www/lingoquest/releases/<web-id>/` and the source
   archive to `/opt/lingoquest/deployment/`. The web ID comes from the hash of `dist/sw.js`.
3. It starts `lingoquest-backup.service`, copies shared assets and records the previous
   web path and API tag. Keep an independent record of these values and any speech tag
   or configuration affected by the release.
4. [release.sh](release.sh) builds and pushes images, refreshes Compose, Nginx and
   timer files, updates tags, runs Compose and reloads Nginx. After the local API
   health request succeeds, the outer script replaces `current` via `current.new` and
   `mv -T`. The domain-specific file is installed separately (see TLS).
5. The script compares public `index.html` and `sw.js` hashes against the build and
   prints the public health response. Check `data.status` is `ok` and `data.version`
   matches `server/package.json`. Record the web ID, image tags, verification and rollback
   targets. A failed check can leave a partial release in place. Inspect each component
   before retrying.

## Backups

- [backup.sh](backup.sh) uses the running API to create a SQLite backup in
  `/var/lib/lingoquest/backups/` and keeps the newest 14 files, including manual and
  deployment backups. The daily timer starts at 03:20 host time with up to 15 minutes of jitter.
- [offsite-backup.sh](offsite-backup.sh) runs from 03:50 with up to 10 minutes of jitter.
  With `/etc/lingoquest/backup.env` configured, it encrypts the latest local backup,
  uploads to OSS and prunes objects older than 30 days. Check the actual object and
  `/var/lib/lingoquest/offsite-last-ok`. The script exits successfully when unconfigured.
  Off-host recovery depends on a surviving copy of `/etc/lingoquest/backup.key`.
  The [maintenance record](../../docs/maintenance.md) notes the owner's decision to
  keep the only copy on the server. Losing that key makes the backups unusable.
  Do not copy or change its custody without explicit authorization.

## Rollback

Confirm the authorized scope and intended versions first. Validate the paths and tags
in `/opt/lingoquest/deployment/previous-web.txt` and `previous-api.txt` against the
release record. These files may be missing, empty or replaced by another attempt.

- **Site** — verify the previous release directory and switch via a temporary symlink
  and `mv -T` as in `scripts/deploy.sh`.
- **API** — verify the old image can read the current schema. Restore only `API_TAG`
  in `/opt/lingoquest/compose/.env` and run `docker compose up -d api` there. Speech,
  Nginx, timers and other configuration have separate rollback targets.
- **Database** — obtain explicit restore approval including the recovery point and
  potential data loss. Validate the selected backup in isolation, using the matching
  off-site key for encrypted archives and original `LINGOQUEST_ENCRYPTION_KEY` for app
  data. Stop all writers, preserve the current database and any `-wal` and `-shm`
  files together outside the active path. Install the verified backup at the configured
  `LINGOQUEST_DATABASE` path (owner `10001:10001`, mode `0600`) before restarting the API.

Recheck the expected web files, API health and version, then verify affected features
within the approved scope. Document the outcome and any checks still pending.

## Image registry

The default Aliyun Container Registry namespace is `registry.cn-shanghai.aliyuncs.com/ashersu/`.

| Repository | Tags |
| --- | --- |
| `lingoquest-api` | one per release (`<version>-<source hash>`) |
| `lingoquest-speech` | one per speech change |
| `node`, `python`, `nginx` | base images (`22-bookworm-slim`, `3.11-slim-bookworm`, `1.28-alpine`) |

`release.sh` needs registry pull and push access. Keep Docker credentials private.
For an authorized base image update, verify the source, mirror the selected image to
the registry and update the Dockerfile or Compose reference.

## TLS

- The legacy IP uses a short-lived Let's Encrypt certificate named `lingoquest-ip`.
  [renew-certificates.sh](renew-certificates.sh) calls `/usr/local/bin/certbot`,
  tests the Nginx configuration and reloads it inside the web container.
- The apex host is canonical. The www host redirects to it. Retain the IP server
  for earlier installations and browser storage. Both hosts are checked by
  `healthcheck.sh`. The certificate timer checks both certificates.
- Only for an authorized host rebuild with both DNS records and the ACME webroot
  working, restore the domain host from the unpacked source root. Confirm the
  certificate account and terms with its owner before issuance.
  ```sh
  /usr/local/bin/certbot certonly --webroot -w /var/www/lingoquest-acme -d ashersucloud.xyz -d www.ashersucloud.xyz \
    --cert-name ashersucloud.xyz --key-type ecdsa
  cp deploy/docker/domain.conf /opt/lingoquest/compose/sites/
  cd /opt/lingoquest/compose && docker compose exec -T web nginx -t && docker compose exec -T web nginx -s reload
  ```
  Then set `LINGOQUEST_ORIGIN=https://ashersucloud.xyz` and `LINGOQUEST_EXTRA_ORIGINS=https://123.57.212.113`,
  add `LINGOQUEST_ICP=京ICP备2026088986号-1` in `/etc/lingoquest/api.env` and apply the
  authorized settings as described below. Verify the apex, www redirect and legacy IP.

## Switches in /etc/lingoquest/api.env

| Setting | Meaning |
| --- | --- |
| `LINGOQUEST_LLM_ENABLED` | Global AI switch. Requires provider configuration. [Defaults](../../server/roleplay-config.mjs) allow 30 replies per learner per day and 2,000,000 tokens per month across the site. |
| `LINGOQUEST_LLM_MINIPROGRAM` | Additional opt-in for mini program AI. Check the deployed [channel logic](../../server/roleplay.mjs) and platform approvals before enabling. |
| `LINGOQUEST_WECHAT_APPID` / `LINGOQUEST_WECHAT_SECRET` | Paired settings for WeChat login. |
| `LINGOQUEST_ICP` | Website filing number only. Track mini program filing separately. |
| `LINGOQUEST_CONTACT` | Public project feedback link only. Keep personal addresses private. |

Check settings against [the API configuration](../../server/config.mjs) for the target
version. Never print environment files or expanded Compose configuration. For an
approved change, protect the previous file, validate the replacement and preserve
restricted ownership and permissions. After replacing it atomically, run
`docker compose up -d --no-deps --force-recreate api` from `/opt/lingoquest/compose`.
Verify API health and the affected feature. Coordinate any secret rotation separately.
