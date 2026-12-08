#!/bin/sh
# Run on the server from an unpacked source tree (server/, speech-worker/, deploy/docker/):
#   sh deploy/docker/release.sh <version> [--speech]
# Builds the images, refreshes compose files and timers, and restarts only what changed.
# The site itself is a static release directory switched with a symlink (see README.md).
set -eu
version="$1"; shift || true
here=$(cd "$(dirname "$0")/../.." && pwd)
compose=/opt/lingoquest/compose
cd "$here"
cp deploy/docker/.dockerignore .dockerignore
DOCKER_BUILDKIT=0 docker build -q -f deploy/docker/api.Dockerfile -t "lingoquest-api:$version" .
if [ "${1:-}" = "--speech" ]; then
  DOCKER_BUILDKIT=0 docker build -q -f deploy/docker/speech.Dockerfile -t "lingoquest-speech:$version" .
  sed -i "s/^SPEECH_TAG=.*/SPEECH_TAG=$version/" "$compose/.env"
fi
mkdir -p "$compose/sites"
cp deploy/docker/compose.yml deploy/docker/nginx.conf deploy/docker/backup.sh deploy/docker/renew-certificates.sh "$compose/"
cp deploy/docker/site.inc "$compose/sites/"
awk '/^--- /{f="/etc/systemd/system/"$2; next} f{print > f}' deploy/docker/systemd.units
systemctl daemon-reload
systemctl enable --now lingoquest-backup.timer lingoquest-cert-renew.timer >/dev/null
sed -i "s/^API_TAG=.*/API_TAG=$version/" "$compose/.env"
cd "$compose"
# The speech checker starts only once its models are in place.
if [ -f /opt/lingoquest/speech-models/.complete ]; then docker compose up -d; else docker compose up -d api web; fi
docker compose exec -T web nginx -s reload
sleep 5
curl -fsS http://127.0.0.1:8787/api/health
echo
