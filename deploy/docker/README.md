# LingoQuest on the Aliyun server (containers)

Server: `root@123.57.212.113` (Ubuntu 24.04, 2 vCPU, 1.7 GB RAM + 2 GB swap). Domain:
`ashersucloud.xyz` (ICP filing in progress). Everything runs as three containers with the host
network, so the private services keep their old loopback addresses:

| Container | Image | Listens on | Notes |
| --- | --- | --- | --- |
| `api` | `lingoquest-api:<version>` (built here) | 127.0.0.1:8787 | Node 22; settings in `/etc/lingoquest/api.env`; data in `/var/lib/lingoquest` (owned by uid 10001) |
| `speech` | `lingoquest-speech:<version>` (built here) | 127.0.0.1:8790 | faster-whisper + phoneme model; models read-only from `/opt/lingoquest/speech-models` |
| `web` | `nginx:1.28-alpine` | :80, :443 | serves `/var/www/lingoquest/current` (static release, switched by symlink) and proxies `/api/` |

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

## Base images

Docker Hub is not reachable from Aliyun mainland. The three base images (`node:22-bookworm-slim`,
`python:3.11-slim-bookworm`, `nginx:1.28-alpine`) were pulled through Tencent's mirror on the old
server and loaded here with `docker save | docker load`. For later updates configure an image
accelerator (Aliyun console → 容器镜像服务 → 镜像加速器) in `/etc/docker/daemon.json`
(`"registry-mirrors"`), then `systemctl restart docker`.

## TLS

- IP: a short-lived Let's Encrypt IP certificate, cert name `lingoquest-ip`, issued with the
  certbot in `/opt/certbot` (webroot `/var/www/lingoquest-acme`, profile `shortlived`).
- Domain, once DNS points here and the filing is approved:
  ```sh
  certbot certonly --webroot -w /var/www/lingoquest-acme -d ashersucloud.xyz -d www.ashersucloud.xyz \
    --cert-name ashersucloud.xyz --key-type ecdsa --non-interactive --agree-tos --register-unsafely-without-email
  cp deploy/docker/domain.conf /opt/lingoquest/compose/sites/
  cd /opt/lingoquest/compose && docker compose exec web nginx -s reload
  ```
  Then set `LINGOQUEST_ORIGIN=https://ashersucloud.xyz` and `LINGOQUEST_EXTRA_ORIGINS=https://123.57.212.113`,
  add `LINGOQUEST_ICP=<备案号>` in `/etc/lingoquest/api.env`, and `docker compose up -d api`.

## Switches in /etc/lingoquest/api.env

| Setting | Meaning |
| --- | --- |
| `LINGOQUEST_LLM_*` | DeepSeek (OpenAI-compatible). 30 replies per learner per day, 2,000,000 tokens per month for the whole site; the admin overview shows this month's use. |
| `LINGOQUEST_LLM_MINIPROGRAM` | `true` shows AI conversation in the mini program too. Off by default for the WeChat review. |
| `LINGOQUEST_WECHAT_APPID` / `_SECRET` | Turns on "微信登录" in the mini program. |
| `LINGOQUEST_ICP` | Filing number shown in the website footer. |

After editing: `cd /opt/lingoquest/compose && docker compose up -d api`.
