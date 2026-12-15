#!/bin/sh
# One-command release to the Aliyun server (containers). Run from the repository root:
#   sh scripts/deploy.sh            # build, test, ship site + API
#   sh scripts/deploy.sh --speech   # also rebuild the speech checker image
#   sh scripts/deploy.sh --skip-tests
# Needs: ssh key ~/.ssh/id_ed25519 for root@123.57.212.113. Secrets stay on the server.
set -eu

HOST="${LINGOQUEST_HOST:-root@123.57.212.113}"
KEY="${LINGOQUEST_KEY:-$HOME/.ssh/id_ed25519}"
PUBLIC="${LINGOQUEST_PUBLIC:-https://ashersucloud.xyz}"
SPEECH=""
TESTS=1
BUILD=1
for arg in "$@"; do
  case "$arg" in
    --speech) SPEECH="--speech" ;;
    --skip-tests) TESTS=0 ;;
    --skip-build) BUILD=0 ;;
    *) echo "unknown option $arg" >&2; exit 2 ;;
  esac
done
ssh_() { ssh -i "$KEY" -o ConnectTimeout=20 "$HOST" "$@"; }

version=$(node -p "require('./package.json').version")
echo "== LingoQuest $version"

if [ "$TESTS" = 1 ]; then
  echo "== tests"
  NODE_OPTIONS=--no-experimental-webstorage npx vitest run --reporter=dot >/dev/null
  npm --prefix server test >/dev/null
  node --test tests/miniprogram/*.test.mjs >/dev/null
fi

if [ "$BUILD" = 1 ]; then
  echo "== build"
  npm run build >/dev/null
fi

work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
export COPYFILE_DISABLE=1
# sw.js lists a version hash of every built file, so it identifies the site build.
web_id=$(shasum -a 256 dist/sw.js | cut -c1-16)
tar --no-xattrs -czf "$work/src.tgz" --exclude node_modules --exclude data --exclude coverage \
  --exclude '*.sqlite*' --exclude __pycache__ server speech-worker deploy/docker
api_tag="$version-$(shasum -a 256 "$work/src.tgz" | cut -c1-8)"
echo "== upload site $web_id (only changed files), API $api_tag"
# Unchanged files are hard-linked from the live release on the server; only changes travel.
rsync -rlptz --partial --timeout=120 --link-dest=/var/www/lingoquest/current/ \
  -e "ssh -i $KEY -o ConnectTimeout=20" dist/ "$HOST:/var/www/lingoquest/releases/$web_id/"
scp -q -i "$KEY" "$work/src.tgz" "$HOST:/opt/lingoquest/deployment/lingoquest-src-$api_tag.tar.gz"

echo "== server"
ssh_ "set -e
systemctl start lingoquest-backup.service
W=/var/www/lingoquest/releases/$web_id
cp -n \$W/assets/* /var/www/lingoquest/shared-assets/ 2>/dev/null || true
chmod -R a+rX \$W /var/www/lingoquest/shared-assets
readlink /var/www/lingoquest/current > /opt/lingoquest/deployment/previous-web.txt || true
grep '^API_TAG=' /opt/lingoquest/compose/.env > /opt/lingoquest/deployment/previous-api.txt || true
B=/opt/lingoquest/build/$api_tag
mkdir -p \$B && tar -xzf /opt/lingoquest/deployment/lingoquest-src-$api_tag.tar.gz -C \$B
sh \$B/deploy/docker/release.sh $api_tag $SPEECH
ln -sfn \$W /var/www/lingoquest/current.new && mv -T /var/www/lingoquest/current.new /var/www/lingoquest/current
"

echo "== verify"
for f in index.html sw.js; do
  remote=$(curl -fsS "$PUBLIC/$f" | shasum -a 256 | cut -c1-16)
  local_=$(shasum -a 256 "dist/$f" | cut -c1-16)
  [ "$remote" = "$local_" ] || { echo "public $f differs from the build" >&2; exit 1; }
done
curl -fsS "$PUBLIC/api/health"; echo
echo "== done: site $web_id, API $api_tag. Rollback: see docs/maintenance.md"
