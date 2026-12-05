#!/bin/bash
# Run nhadepqua-platform locally.
#
# Foreground (logs in this terminal, Ctrl+C stops):
#   ./scripts/dev.sh               database + API + web
#   ./scripts/dev.sh web           web only (http://localhost:3000)
#   ./scripts/dev.sh api           database + API only (http://localhost:4000/api/v1)
# Background (terminal stays free, logs go to .dev/logs/):
#   ./scripts/dev.sh up [web|api]  start in the background (default: database + API + web)
#   ./scripts/dev.sh status        what is running
#   ./scripts/dev.sh logs [api|web] follow the logs (Ctrl+C only stops watching)
#   ./scripts/dev.sh down          stop the background API and web
# Database and checks:
#   ./scripts/dev.sh db            start PostgreSQL + Redis only
#   ./scripts/dev.sh db-stop       stop PostgreSQL + Redis (data is kept)
#   ./scripts/dev.sh reset-db      delete the local database, recreate it and run migrations
#   ./scripts/dev.sh seed          load demo posts and sample hero slides (backend pnpm seed:dev)
# Scheduled jobs (top-up expiry, package renewal, promo expiry):
#   ./scripts/dev.sh worker        run the job worker in this terminal (needs the API built: up/api)
#   ./scripts/dev.sh job <name>    run one job now, e.g. payments.expire-topups
#   ./scripts/dev.sh check         lint, typecheck and tests for backend and web
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$ROOT/infra/docker-compose.dev.yml"
STATE_DIR="$ROOT/.dev"
LOG_DIR="$STATE_DIR/logs"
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

# --- Background mode --------------------------------------------------------------
pid_file() { echo "$STATE_DIR/$1.pid"; }

is_running() {
  local file
  file="$(pid_file "$1")"
  [[ -f "$file" ]] && kill -0 "$(cat "$file")" 2>/dev/null
}

# Start a service detached, in its own session so `down` can stop all its child processes.
start_bg() {
  local name="$1" dir="$2" port="$3"; shift 3
  if is_running "$name"; then
    info "$name is already running"
    return 0
  fi
  port_free "$port" "$name"
  mkdir -p "$LOG_DIR"
  : > "$LOG_DIR/$name.log"
  local file
  file="$(pid_file "$name")"
  rm -f "$file"
  # New session: the session leader writes its own PID (= session id) and becomes the command.
  # shellcheck disable=SC2016
  (cd "$ROOT/$dir" && setsid --fork bash -c 'echo $$ > "$0"; exec "$@"' "$file" "$@" \
    > "$LOG_DIR/$name.log" 2>&1 < /dev/null)
  for _ in $(seq 1 25); do [[ -s "$file" ]] && return 0; sleep 0.2; done
  fail "$name did not start; see $LOG_DIR/$name.log"
}

stop_bg() {
  local name="$1" file sid
  file="$(pid_file "$name")"
  [[ -f "$file" ]] || return 0
  sid="$(cat "$file")"
  # Stop every process in the service's session (pnpm, nest/next and their workers).
  local pids
  pids="$(ps -eo pid=,sid= | awk -v s="$sid" '$2 == s {print $1}')"
  if [[ -n "$pids" ]]; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    sleep 2
    pids="$(ps -eo pid=,sid= | awk -v s="$sid" '$2 == s {print $1}')"
    # shellcheck disable=SC2086
    [[ -n "$pids" ]] && kill -9 $pids 2>/dev/null || true
    info "Stopped $name"
  fi
  rm -f "$file"
}

up() {
  local target="${1:-all}"
  case "$target" in
    all) prepare_api; prepare_web ;;
    api) prepare_api ;;
    web) prepare_web ;;
    *) fail "Unknown target: $target (all, api, web)" ;;
  esac
  [[ "$target" != web ]] && start_bg api backend 4000 pnpm start:dev
  [[ "$target" != api ]] && start_bg web web 3000 pnpm dev
  [[ "$target" != web ]] && wait_for "$API_URL/health" "API"
  [[ "$target" != api ]] && wait_for "$WEB_URL" "Web"
  echo
  status
  echo
  echo "Logs: ./scripts/dev.sh logs   Stop: ./scripts/dev.sh down"
}

status() {
  local name url
  for name in api web; do
    url="$([[ $name == api ]] && echo "$API_URL/health" || echo "$WEB_URL")"
    local port
    port="$([[ $name == api ]] && echo 4000 || echo 3000)"
    if is_running "$name"; then
      printf '  %-4s \033[32mrunning\033[0m  %s\n' "$name" "$url"
    elif (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
      printf '  %-4s \033[33mrunning\033[0m  %s (started in a terminal, not by "up"; stop it there with Ctrl+C)\n' "$name" "$url"
    else
      printf '  %-4s \033[90mstopped\033[0m\n' "$name"
    fi
  done
  local services=""
  docker info >/dev/null 2>&1 && services="$(docker compose -f "$COMPOSE_FILE" ps --status running --services 2>/dev/null || true)"
  if grep -qx postgres <<<"$services"; then
    printf '  %-4s \033[32mrunning\033[0m  localhost:5432 (PostgreSQL), localhost:6379 (Redis)\n' "db"
  else
    printf '  %-4s \033[90mstopped\033[0m\n' "db"
  fi
}

logs() {
  local target="${1:-all}" files=()
  case "$target" in
    all) files=("$LOG_DIR/api.log" "$LOG_DIR/web.log") ;;
    api|web) files=("$LOG_DIR/$target.log") ;;
    *) fail "Unknown target: $target (api, web)" ;;
  esac
  local existing=()
  for f in "${files[@]}"; do [[ -f "$f" ]] && existing+=("$f"); done
  [[ ${#existing[@]} -gt 0 ]] || fail "No logs yet. Start with: ./scripts/dev.sh up"
  tail -n 50 -F "${existing[@]}"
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
  up)       use_node; up "${2:-all}" ;;
  down)     stop_bg web; stop_bg api; bold "Background API and web stopped (database still running; ./scripts/dev.sh db-stop to stop it)." ;;
  status)   status ;;
  logs)     logs "${2:-all}" ;;
  db)       db_up; bold "PostgreSQL: localhost:5432   Redis: localhost:6379" ;;
  db-stop)  docker_ready; docker compose -f "$COMPOSE_FILE" stop; bold "Database stopped (data kept)." ;;
  stop)     fail "Renamed: use 'down' to stop the background API/web, or 'db-stop' to stop the database." ;;
  reset-db)
    use_node; ensure_env backend .env; ensure_deps backend; docker_ready
    read -r -p "Delete ALL local database data and recreate it? [y/N] " answer
    [[ "$answer" =~ ^[Yy]$ ]] || { echo "Cancelled."; exit 0; }
    docker compose -f "$COMPOSE_FILE" down -v
    db_up; migrate; bold "Local database recreated." ;;
  seed)     use_node; ensure_env backend .env; ensure_deps backend; db_up; migrate
            (cd "$ROOT/backend" && pnpm seed:dev); bold "Demo data loaded." ;;
  check)    use_node; ensure_deps backend; ensure_deps web; db_up; migrate; check ;;
  worker)   use_node; prepare_api; [[ -f "$ROOT/backend/dist/worker.js" ]] || (cd "$ROOT/backend" && pnpm build)
            (cd "$ROOT/backend" && pnpm start:worker) ;;
  job)      use_node; ensure_env backend .env; ensure_deps backend; db_up
            (cd "$ROOT/backend" && pnpm job "${2:-}") ;;
  -h|--help|help) sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//' ;;
  *)        fail "Unknown command: $cmd (see ./scripts/dev.sh help)" ;;
esac
