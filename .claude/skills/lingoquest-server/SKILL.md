---
name: lingoquest-server
description: Operate the LingoQuest production server (Aliyun, docker compose) — health, logs, restarts, backups and restore, TLS certificates, the domain switch after ICP filing, AI/WeChat switches and budgets, rollback. Use for any 服务器 / 运维 / 证书 / 备份 / 回滚 / AI 额度 question.
---

# LingoQuest server operations

- Host `root@123.57.212.113` (ssh key `~/.ssh/id_ed25519`), Ubuntu 24.04, 2 vCPU, 1.7 GB RAM + 2 GB swap.
- Public: `https://123.57.212.113` now; `https://ashersucloud.xyz` once the ICP filing is approved (Aliyun returns a "Non-compliance ICP Filing" 403 for the domain until then).
- Full layout: `deploy/docker/README.md`. Release flow: `lingoquest-release` skill.

## Look
```sh
ssh -i ~/.ssh/id_ed25519 root@123.57.212.113
cd /opt/lingoquest/compose && docker compose ps          # api, speech, web
docker compose logs --tail 50 api                         # or speech / web
curl -s http://127.0.0.1:8787/api/health
free -h; docker stats --no-stream                         # speech uses ~0.9 GB
systemctl list-timers 'lingoquest*'
```
Nginx logs: `/var/log/lingoquest-nginx/`. Database: `/var/lib/lingoquest/accounts.sqlite` (owned by uid 10001).

## Settings (`/etc/lingoquest/api.env`, 0640 root:lingoquest)
Never print this file. Change one line with `sed -i`, then `docker compose up -d --force-recreate api`.
- AI: `LINGOQUEST_LLM_*` — DeepSeek `https://api.deepseek.com`, model `deepseek-chat`, 30 replies/learner/day, 2,000,000 tokens/month. Owner sees monthly use in the admin overview. `LINGOQUEST_LLM_MINIPROGRAM=true` shows AI in the mini program (off for WeChat review).
- WeChat login: `LINGOQUEST_WECHAT_APPID` (`wxafa7d9f901da445b`) / `LINGOQUEST_WECHAT_SECRET`.
- Origins: `LINGOQUEST_ORIGIN` (primary) and `LINGOQUEST_EXTRA_ORIGINS` (comma list). `LINGOQUEST_ICP` = footer filing number.
- To let the owner paste a secret without it passing through chat:
  `ssh -t ... 'read -rsp "Value: " s; echo; sed -i "/^NAME=/d" /etc/lingoquest/api.env; printf "NAME=%s\n" "$s" >> /etc/lingoquest/api.env; cd /opt/lingoquest/compose && docker compose up -d --force-recreate api'`

## Health and alerts
`lingoquest-health.timer` runs `healthcheck.sh` every 5 minutes → `/var/lib/lingoquest/health-status.json` (admin overview "系统自检"). Alerts go to `LINGOQUEST_ALERT_WEBHOOK` in `/etc/lingoquest/alert.env` (Server酱 / WeCom / DingTalk / Feishu). `journalctl -t lingoquest-health` shows past problems.

## Backups
Off-site: `lingoquest-offsite.timer` (03:50) encrypts the newest backup with `/etc/lingoquest/backup.key` and uploads to `oss://ashersu-lingoquest-backup/lingoquest` (settings in `/etc/lingoquest/backup.env`; credentials come from the instance RAM role `LingoQuestBackupRole`, policy `LingoQuestBackupOSS`, internal endpoint `oss-cn-beijing-internal.aliyuncs.com` — no keys on disk), keeping 30 days. Restore steps are at the top of `offsite-backup.sh`. Without the key copy kept outside the server the off-site files cannot be opened.
Daily 03:20 inside the API container, newest 14 kept in `/var/lib/lingoquest/backups/`. On demand: `systemctl start lingoquest-backup.service`.
Restore: stop api (`docker compose stop api`), copy the backup over `accounts.sqlite` (keep the current file aside first), `chown 10001:10001`, start api. Restoring needs the same `LINGOQUEST_ENCRYPTION_KEY`.

## Certificates
Certbot lives in `/opt/certbot` (host), webroot `/var/www/lingoquest-acme`, renewal timer twice a day reloads nginx in its container.
- IP cert `lingoquest-ip`: Let's Encrypt short-lived (6 days). If renewal fails the site breaks within days — check `certbot certificates` when anything TLS-related looks wrong.
- Domain, after the filing: see `deploy/docker/README.md` → TLS (issue cert, copy `domain.conf` into `/opt/lingoquest/compose/sites/`, set ORIGIN to the domain, add ICP number, recreate api), then add `https://ashersucloud.xyz` as request/downloadFile/uploadFile domain in the mini program console.

## Rollback
Site: `ln -sfn /var/www/lingoquest/releases/<previous> /var/www/lingoquest/current` (previous id in `/opt/lingoquest/deployment/previous-web.txt`).
API: put the previous `API_TAG` (in `previous-api.txt`) into `/opt/lingoquest/compose/.env`, `docker compose up -d api`. Schema changes are additive, so old images read new databases.

## Images
Registry: `registry.cn-shanghai.aliyuncs.com/ashersu/` (Aliyun ACR personal; server logged in as root). Repos: `lingoquest-api`, `lingoquest-speech` (version tags), base images `node`, `python`, `nginx`. Docker Hub is blocked from Aliyun, so every build pulls bases from this registry; `release.sh` pushes each new tag. List tags: `docker image ls 'registry.cn-shanghai.aliyuncs.com/ashersu/*'`.

## Ask the owner before
Deleting data or backups, changing security groups/DNS, rotating secrets, enabling AI in the mini program.
