#!/bin/bash
# Deploys one service on VPS-APP. Called by GitHub Actions over SSH (decisions T30), or by hand.
#   ./deploy.sh api <image-tag>   pull, run migrations (migrator user), update api
#   ./deploy.sh web <image-tag>   pull, update web
# Needs in the environment: SOPS_AGE_KEY (decrypts .env.enc), GHCR_USER, GHCR_READ_TOKEN.
set -euo pipefail
cd "$(dirname "$0")"

service="${1:?usage: deploy.sh api|web <image-tag>}"
tag="${2:?usage: deploy.sh api|web <image-tag>}"
case "$service" in api|web) ;; *) echo "unknown service: $service" >&2; exit 1 ;; esac

cleanup() {
  rm -f .env
  docker logout ghcr.io >/dev/null 2>&1 || true
}
trap cleanup EXIT

: "${SOPS_AGE_KEY:?SOPS_AGE_KEY is required}"
sops --decrypt --input-type dotenv --output-type dotenv .env.enc > .env
chmod 600 .env

# Remember the deployed tags so a later restart keeps the same versions.
touch .tags.env
var="$( [[ "$service" == api ]] && echo API_TAG || echo WEB_TAG )"
grep -v "^${var}=" .tags.env > .tags.env.tmp || true
echo "${var}=${tag}" >> .tags.env.tmp
mv .tags.env.tmp .tags.env

compose=(docker compose --env-file .env --env-file .tags.env)

echo "${GHCR_READ_TOKEN:?}" | docker login ghcr.io -u "${GHCR_USER:?}" --password-stdin >/dev/null
"${compose[@]}" pull "$service"
if [[ "$service" == api ]]; then
  "${compose[@]}" pull migrate
  "${compose[@]}" run --rm migrate
fi
"${compose[@]}" up -d --wait "$service"
"${compose[@]}" up -d --wait caddy redis
docker image prune -f >/dev/null
echo "Deployed ${service} ${tag}"
