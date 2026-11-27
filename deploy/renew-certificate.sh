#!/usr/bin/env bash
set -euo pipefail

CERTBOT_IMAGE='certbot/certbot@sha256:c23159d30afdd9c97960578aa4654f5901de6cae394958f894074dedd55e599d'

# The ACME client has access only to its certificate, challenge and log folders.
# It does not receive the Docker socket or other application data.
docker run --rm --pull=missing \
  --name lingoquest-certbot \
  --cap-drop=ALL \
  --security-opt=no-new-privileges:true \
  --pids-limit=128 --memory=256m \
  -v /etc/letsencrypt:/etc/letsencrypt \
  -v /var/lib/letsencrypt:/var/lib/letsencrypt \
  -v /var/log/letsencrypt:/var/log/letsencrypt \
  -v /var/www/lingoquest-acme:/var/www/lingoquest-acme \
  "$CERTBOT_IMAGE" renew --cert-name lingoquest-ip --non-interactive \
  --no-random-sleep-on-renew "$@"

# Reload only after the renewal command succeeds; nginx -t protects live config.
/usr/sbin/nginx -t
/usr/bin/systemctl reload nginx
