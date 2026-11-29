#!/usr/bin/env bash
# Run from a trusted checkout with the SSH alias of the Linux image worker.
set -euo pipefail
host=${1:?Usage: refresh-prepared-images.sh SSH_HOST}
[[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9._@-]*$ ]] || exit 2
cd "$(git rev-parse --show-toplevel)"
remote=$(ssh -o BatchMode=yes "$host" 'umask 077; mktemp -d /tmp/corvus-images.XXXXXXXX')
[[ "$remote" =~ ^/tmp/corvus-images[.][a-zA-Z0-9]{8}$ ]] || exit 1
cleanup() {
  ssh -o BatchMode=yes "$host" "rm -rf -- '$remote'" || true
}
trap cleanup EXIT

# Keep the worker independent of GitHub, Vercel and application credentials.
rsync -aR -e 'ssh -o BatchMode=yes' package.json package-lock.json logo.png \
  sf/larp/photos.json sf/larp/photos/ tools/site/performance.mjs "$host:$remote/"
ssh -o BatchMode=yes "$host" "cd '$remote' && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error && node tools/site/performance.mjs --prepare-assets"
mkdir -p img/performance
rsync -a --checksum -e 'ssh -o BatchMode=yes' "$host:$remote/img/performance/" img/performance/
# Copy the manifest last so an interrupted refresh can safely use the previous one.
rsync -a --checksum -e 'ssh -o BatchMode=yes' "$host:$remote/tools/site/prepared-images.json" tools/site/
