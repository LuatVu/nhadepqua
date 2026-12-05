#!/bin/bash
# Run nhadepqua-platform locally.
#
#   ./scripts/dev.sh            database + API + web (Ctrl+C stops API and web; the database keeps running)
#   ./scripts/dev.sh web        web only (http://localhost:3000)
#   ./scripts/dev.sh api        database + API only (http://localhost:4000/api/v1)
#   ./scripts/dev.sh db         start PostgreSQL + Redis only
#   ./scripts/dev.sh stop       stop PostgreSQL + Redis (data is kept)
#   ./scripts/dev.sh reset-db   delete the local database, recreate it and run migrations
#   ./scripts/dev.sh check      lint, typecheck and tests for backend and web
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$ROOT/infra/docker-compose.dev.yml"
API_URL="http://localhost:4000/api/v1"
WEB_URL="http://localhost:3000"

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
info() { printf '\033[36m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

# --- Node 24 through nvm (.nvmrc) --------------------------------------------
use_node() {
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    # shellcheck disable=SC1091
    source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    (cd "$ROOT" && nvm use >/dev/null 2>&1) || (cd "$ROOT" && nvm install >/dev/null)
    cd "$ROOT" && nvm use >/dev/null
  fi
  local major
  major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  [[ "$major" -ge 24 ]] || fail "Node.js 24 is required (found $(node -v 2>/dev/null || echo none)). Install nvm, then run: nvm install 24"
  command -v pnpm >/dev/null || npm install -g pnpm@10.34.9 >/dev/null
}

# --- Docker -------------------------------------------------------------------
docker_ready() {
  command -v docker >/dev/null || fail "Docker is not installed."
  docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker Desktop (or the Docker service) and try again."
  # WSL: ~/.docker/config.json may name a Windows credential helper that is not on PATH,
  # which breaks pulling public images. Use an empty config in that case.
  local helper
  helper="$(sed -n 's/.*"credsStore"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$HOME/.docker/config.json" 2>/dev/null || true)"
  if [[ -n "$helper" ]] && ! command -v "docker-credential-$helper" >/dev/null; then
    DOCKER_CONFIG="$(mktemp -d)"
    echo '{}' > "$DOCKER_CONFIG/config.json"
    export DOCKER_CONFIG
  fi
}

db_up() {
  docker_ready
  info "Starting PostgreSQL + Redis"
  if ! docker compose -f "$COMPOSE_FILE" up -d --wait >/dev/null 2>&1; then
    docker compose -f "$COMPOSE_FILE" up -d --wait   # run again to show the error
  fi
}

# --- Project setup --------------------------------------------------------------
ensure_env() {
  local dir="$1" target="$2"
  if [[ ! -f "$ROOT/$dir/$target" ]]; then
    cp "$ROOT/$dir/.env.example" "$ROOT/$dir/$target"
    info "Created $dir/$target from .env.example"
  fi
}

ensure_deps() {
  local dir="$1"
  if [[ ! -d "$ROOT/$dir/node_modules" || "$ROOT/$dir/pnpm-lock.yaml" -nt "$ROOT/$dir/node_modules/.modules.yaml" ]]; then
    info "Installing $dir dependencies"
    (cd "$ROOT/$dir" && pnpm install --frozen-lockfile)
  fi
}

port_free() {
  local port="$1" name="$2"
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    fail "Port $port is already in use ($name). Stop the other process first."
  fi
}

migrate() {
  info "Running database migrations"
  (cd "$ROOT/backend" && pnpm migration:run 2>&1 | grep -E "executed successfully|No migrations|rror" | grep -vE "last_error|^\s+error\s" || true)
}

prepare_api() { ensure_env backend .env; ensure_deps backend; db_up; migrate; }
prepare_web() { ensure_env web .env.local; ensure_deps web; }

# --- Running ----------------------------------------------------------------------
PIDS=()
stop_children() {
  trap - INT TERM EXIT
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] && kill -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}

# Start a command in its own process group, with a coloured prefix on every log line.
start() {
  local name="$1" color="$2" dir="$3"; shift 3
  set -m
  ( cd "$ROOT/$dir" && "$@" 2>&1 | sed -u "s/^/$(printf '\033[%sm[%s]\033[0m ' "$color" "$name")/" ) &
  PIDS+=("$!")
  set +m
}

wait_for() {
  local url="$1" name="$2"
  for _ in $(seq 1 90); do
    curl -fsS -o /dev/null "$url" 2>/dev/null && return 0
    sleep 1
  done
  printf '\033[33mWarning:\033[0m %s did not answer at %s yet; check its log above.\n' "$name" "$url"
}

run() {
  local with_api="$1" with_web="$2"
  trap stop_children INT TERM EXIT
  if [[ "$with_api" == yes ]]; then
    port_free 4000 "API"
    start api 35 backend pnpm start:dev
  fi
  if [[ "$with_web" == yes ]]; then
    port_free 3000 "web"
    start web 32 web pnpm dev
  fi
  [[ "$with_api" == yes ]] && wait_for "$API_URL/health" "API"
  [[ "$with_web" == yes ]] && wait_for "$WEB_URL" "Web"
  echo
  bold "Running. Press Ctrl+C to stop."
  [[ "$with_web" == yes ]] && echo "  Web:     $WEB_URL"
  [[ "$with_api" == yes ]] && echo "  API:     $API_URL/health"
  [[ "$with_api" == yes ]] && echo "  Swagger: http://localhost:4000/api/docs"
  echo
  wait
}

check() {
  info "backend: lint, typecheck, tests"
  (cd "$ROOT/backend" && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e)
  info "web: lint, typecheck, tests"
  (cd "$ROOT/web" && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e)
  bold "All checks passed."
}

cmd="${1:-all}"
case "$cmd" in
  all)      use_node; prepare_api; prepare_web; run yes yes ;;
  web)      use_node; prepare_web; run no yes ;;
  api)      use_node; prepare_api; run yes no ;;
  db)       db_up; bold "PostgreSQL: localhost:5432   Redis: localhost:6379" ;;
  stop)     docker_ready; docker compose -f "$COMPOSE_FILE" stop; bold "Database stopped (data kept)." ;;
  reset-db)
    use_node; ensure_env backend .env; ensure_deps backend; docker_ready
    read -r -p "Delete ALL local database data and recreate it? [y/N] " answer
    [[ "$answer" =~ ^[Yy]$ ]] || { echo "Cancelled."; exit 0; }
    docker compose -f "$COMPOSE_FILE" down -v
    db_up; migrate; bold "Local database recreated." ;;
  check)    use_node; ensure_deps backend; ensure_deps web; db_up; migrate; check ;;
  -h|--help|help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' ;;
  *)        fail "Unknown command: $cmd (see ./scripts/dev.sh help)" ;;
esac
