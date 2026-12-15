# LingoQuest on the Aliyun server (containers)

Server: `root@123.57.212.113` (Ubuntu 24.04, 2 vCPU, 1.7 GB RAM + 2 GB swap). Domain:
`ashersucloud.xyz` (primary site since 2026-12-15). Everything runs as three containers with the host
network, so the private services keep their old loopback addresses:

| Container | Image | Listens on | Notes |
| --- | --- | --- | --- |
| `api` | `…/ashersu/lingoquest-api:<tag>` | 127.0.0.1:8787 | Node 22; settings in `/etc/lingoquest/api.env`; data in `/var/lib/lingoquest` (owned by uid 10001) |
| `speech` | `…/ashersu/lingoquest-speech:<tag>` | 127.0.0.1:8790 | faster-whisper + phoneme model; models read-only from `/opt/lingoquest/speech-models` |
| `web` | `…/ashersu/nginx:1.28-alpine` | :80, :443 | serves `/var/www/lingoquest/current` (static release, switched by symlink) and proxies `/api/` |

Files: `/opt/lingoquest/compose/` holds `compose.yml`, `.env` (image tags), `nginx.conf`,
`sites/site.inc`, optional `sites/domain.conf`, and the two scripts the timers run.

## Everyday commands

```sh
cd /opt/lingoquest/compose
docker compose ps                     # state and health
docker compose logs -f --tail 50 api  # API log
docker compose restart api            # restart one service
systemctl list-timers 'lingoquest*'   # daily backup 03:20, certificate check twice a day
```

## Releasing

1. Locally: `npm run build`, then pack `dist/` and the sources (`server/`, `speech-worker/`, `deploy/docker/`).
2. On the server: unpack the site into `/var/www/lingoquest/releases/<id>`, `cp -n` its `assets/` into
   `/var/www/lingoquest/shared-assets/`, then `ln -sfn` it to `/var/www/lingoquest/current` (atomic; no restart).
3. Unpack sources into `/opt/lingoquest/build/<version>` and run `sh deploy/docker/release.sh <version>`
   (add `--speech` only when `speech-worker/` changed). It builds, swaps the tag in `.env` and recreates the API.
4. Back up first: `systemctl start lingoquest-backup.service`.

Rollback: put the previous tag back in `.env` and `docker compose up -d`; re-point the `current` symlink.

## Image registry

All images live in the Aliyun Container Registry (personal edition, Shanghai):
`registry.cn-shanghai.aliyuncs.com/ashersu/` — repositories are created on first push.

| Repository | Tags |
| --- | --- |
| `lingoquest-api` | one per release (`<version>-<source hash>`) |
| `lingoquest-speech` | one per speech change |
| `node`, `python`, `nginx` | base images (`22-bookworm-slim`, `3.11-slim-bookworm`, `1.28-alpine`) |

`release.sh` builds from the registry's base images, pushes the new tag, then runs it. The server
is logged in as root (`docker login --username=Ashersu registry.cn-shanghai.aliyuncs.com`; the
credential is in `/root/.docker/config.json`). Rollback = put an older tag in `compose/.env`.
Docker Hub is not reachable from Aliyun mainland, so to update a base image: pull it somewhere that
can (or via a mirror), `docker tag` it as `registry.cn-shanghai.aliyuncs.com/ashersu/<name>:<tag>`,
`docker push`, then bump the `FROM` line.

## TLS

- IP: a short-lived Let's Encrypt IP certificate, cert name `lingoquest-ip`, issued with the
  certbot in `/opt/certbot` (webroot `/var/www/lingoquest-acme`, profile `shortlived`).
- The apex host is canonical. The www host redirects to it. Retain the IP server
  for earlier installations and browser storage. Both hosts are checked by
  `healthcheck.sh`. The certificate timer checks both certificates.
- On a fresh server with both DNS records in place, restore the domain host using
  ```sh
  certbot certonly --webroot -w /var/www/lingoquest-acme -d ashersucloud.xyz -d www.ashersucloud.xyz \
    --cert-name ashersucloud.xyz --key-type ecdsa --non-interactive --agree-tos --register-unsafely-without-email
  cp deploy/docker/domain.conf /opt/lingoquest/compose/sites/
  cd /opt/lingoquest/compose && docker compose exec -T web nginx -t && docker compose exec -T web nginx -s reload
  ```
  Then set `LINGOQUEST_ORIGIN=https://ashersucloud.xyz` and `LINGOQUEST_EXTRA_ORIGINS=https://123.57.212.113`,
  add `LINGOQUEST_ICP=京ICP备2026088986号-1` in `/etc/lingoquest/api.env`, and `docker compose up -d --no-deps --force-recreate api`.

## Switches in /etc/lingoquest/api.env

| Setting | Meaning |
| --- | --- |
| `LINGOQUEST_LLM_*` | DeepSeek (OpenAI-compatible). 30 replies per learner per day, 2,000,000 tokens per month for the whole site; the admin overview shows this month's use. |
| `LINGOQUEST_LLM_MINIPROGRAM` | `true` shows AI conversation in the mini program too. Off by default for the WeChat review. |
| `LINGOQUEST_WECHAT_APPID` / `_SECRET` | Turns on "微信登录" in the mini program. |
| `LINGOQUEST_ICP` | Filing number shown in the website footer. |

After editing: `cd /opt/lingoquest/compose && docker compose up -d api`.
