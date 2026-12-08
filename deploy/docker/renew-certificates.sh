#!/bin/sh
# Renews every certificate (the short-lived IP one and, once issued, the domain) via the
# webroot nginx already serves, then reloads nginx inside its container.
set -eu
/usr/local/bin/certbot renew --non-interactive --no-random-sleep-on-renew --quiet
cd /opt/lingoquest/compose && docker compose exec -T web nginx -t -q && docker compose exec -T web nginx -s reload
