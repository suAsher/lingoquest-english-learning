#!/bin/sh
# One-command release to the Aliyun server (containers). Run from the repository root:
#   npm run check:release           # local only, stops before upload
#   sh scripts/deploy.sh            # build, test, ship site + API (production)
#   sh scripts/deploy.sh --speech   # also rebuild the speech checker image
# Needs: ssh key ~/.ssh/id_ed25519 for root@123.57.212.113. Secrets stay on the server.
set -eu

HOST="${LINGOQUEST_HOST:-root@123.57.212.113}"
KEY="${LINGOQUEST_KEY:-$HOME/.ssh/id_ed25519}"
PUBLIC="${LINGOQUEST_PUBLIC:-https://ashersucloud.xyz}"
SPEECH=""
TESTS=1
BUILD=1
CHECK_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --check-only) CHECK_ONLY=1 ;;
    --speech) SPEECH="--speech" ;;
    --skip-tests) TESTS=0 ;;
    --skip-build) BUILD=0 ;;
    *) echo "unknown option $arg" >&2; exit 2 ;;
  esac
done
if [ "$CHECK_ONLY" = 1 ] && [ "$BUILD$TESTS" != 11 ]; then
  echo "local release check requires build and tests" >&2
  exit 2
fi
ssh_() { ssh -i "$KEY" -o ConnectTimeout=20 "$HOST" "$@"; }

node scripts/check-project.mjs
version=$(node -p "require('./package.json').version")
echo "== LingoQuest $version"

# API tests import server/runtime and mini program tests use generated lessons.
if [ "$BUILD" = 1 ]; then
  echo "== build"
  npm run build >/dev/null
fi

if [ "$TESTS" = 1 ]; then
  echo "== tests"
  NODE_OPTIONS=--no-experimental-webstorage npm test -- --maxWorkers=3 --reporter=dot >/dev/null
  npm --prefix server test >/dev/null
  node --test tests/miniprogram/*.test.mjs >/dev/null
  npm run test:pwa >/dev/null
fi

work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
export COPYFILE_DISABLE=1
# sw.js lists a version hash of every built file, so it identifies the site build.
web_id=$(shasum -a 256 dist/sw.js | cut -c1-16)
tar --no-xattrs -czf "$work/src.tgz" --exclude node_modules --exclude data --exclude coverage \
  --exclude '.env' --exclude '.env.*' --exclude '*.env' --exclude '*.local' \
  --exclude '*.sqlite*' --exclude __pycache__ server speech-worker deploy/docker
api_tag="$version-$(shasum -a 256 "$work/src.tgz" | cut -c1-8)"
tar -tzf "$work/src.tgz" > "$work/files"
for file in server/runtime/progress-validator.mjs server/runtime/scripts-validator.mjs \
            server/runtime/roleplay-validator.mjs server/runtime/sentence-validator.mjs deploy/docker/release.sh; do
  grep -Fxq "$file" "$work/files" || { echo "Missing $file" >&2; exit 1; }
done
if [ "$CHECK_ONLY" = 1 ]; then
  echo "== local checks passed: site $web_id, API archive $api_tag. No upload."
  exit 0
fi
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
