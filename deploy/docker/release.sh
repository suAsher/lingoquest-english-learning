#!/bin/sh
# Run on the server from an unpacked source tree (server/, speech-worker/, deploy/docker/):
#   sh deploy/docker/release.sh <tag> [--speech]
# Builds the images, pushes them to the Aliyun registry (registry.cn-shanghai.aliyuncs.com/ashersu,
# `docker login` done once as root), refreshes compose files and timers, and restarts what changed.
# The site itself is a static release directory switched with a symlink (see README.md).
set -eu
tag="$1"; shift || true
REGISTRY="${REGISTRY:-registry.cn-shanghai.aliyuncs.com/ashersu}"
here=$(cd "$(dirname "$0")/../.." && pwd)
compose=/opt/lingoquest/compose
cd "$here"
cp deploy/docker/.dockerignore .dockerignore
build() { # name dockerfile
  DOCKER_BUILDKIT=0 docker build -q --build-arg "REGISTRY=$REGISTRY" -f "$2" -t "$REGISTRY/$1:$tag" .
  docker push -q "$REGISTRY/$1:$tag" >/dev/null
}
build lingoquest-api deploy/docker/api.Dockerfile
if [ "${1:-}" = "--speech" ]; then
  build lingoquest-speech deploy/docker/speech.Dockerfile
  sed -i "s/^SPEECH_TAG=.*/SPEECH_TAG=$tag/" "$compose/.env"
fi
mkdir -p "$compose/sites"
cp deploy/docker/compose.yml deploy/docker/nginx.conf deploy/docker/backup.sh deploy/docker/renew-certificates.sh deploy/docker/healthcheck.sh deploy/docker/offsite-backup.sh "$compose/"
cp deploy/docker/site.inc "$compose/sites/"
awk '/^--- /{f="/etc/systemd/system/"$2; next} f{print > f}' deploy/docker/systemd.units
systemctl daemon-reload
systemctl enable --now lingoquest-backup.timer lingoquest-cert-renew.timer lingoquest-health.timer lingoquest-offsite.timer >/dev/null
grep -q '^REGISTRY=' "$compose/.env" || echo "REGISTRY=$REGISTRY" >> "$compose/.env"
sed -i "s/^API_TAG=.*/API_TAG=$tag/" "$compose/.env"
cd "$compose"
# The speech checker starts only once its models are in place.
if [ -f /opt/lingoquest/speech-models/.complete ]; then docker compose up -d; else docker compose up -d api web; fi
docker compose exec -T web nginx -s reload
sleep 5
curl -fsS http://127.0.0.1:8787/api/health
echo
