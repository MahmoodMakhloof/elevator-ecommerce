#!/usr/bin/env bash
#
# run-local.sh — bring up the Montra marketplace stack for local development.
#
# Strategy (see DEV notes): the full docker-compose dev stack OOMs an 8GB Mac,
# so we run MySQL in Docker and every app NATIVELY via `npm`.
#
# Usage:
#   ./run-local.sh [start]     Start MySQL + backend + all frontends (idempotent)
#   ./run-local.sh stop        Stop backend + frontends (MySQL stays up)
#   ./run-local.sh stop --db   Also stop the MySQL container
#   ./run-local.sh restart     stop + start
#   ./run-local.sh status      Show what's up
#   ./run-local.sh logs [name] Tail a service log (backend|trader|admin|client)
#   ./run-local.sh seed         Run the Prisma seed (+ cabin seed)
#
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="/tmp/elev-logs"
COMPOSE_FILE="$ROOT/docker-compose.dev.yml"
MYSQL_CONTAINER="elevator-mysql-dev"

# name | directory | port   (landing was removed; marketplace = client at root)
APPS=(
  "backend|backend|4422"
  "trader|frontend-trader|3002"
  "admin|frontend-admin|3003"
  "client|frontend-client|3004"
)

# ---- pretty output -------------------------------------------------------
if [ -t 1 ]; then G="\033[0;32m"; B="\033[0;34m"; Y="\033[1;33m"; R="\033[0;31m"; N="\033[0m"; else G= B= Y= R= N=; fi
say()  { printf "${B}▶${N} %s\n" "$1"; }
ok()   { printf "${G}✓${N} %s\n" "$1"; }
warn() { printf "${Y}!${N} %s\n" "$1"; }
err()  { printf "${R}✗${N} %s\n" "$1"; }

port_up() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1; }

# ---- docker + mysql ------------------------------------------------------
ensure_docker() {
  if docker info >/dev/null 2>&1; then ok "Docker is running"; return; fi
  if command -v colima >/dev/null 2>&1; then
    say "Docker not responding — starting colima…"
    colima start || { err "colima start failed"; exit 1; }
  else
    err "Docker is not running and colima is not installed. Start Docker first."; exit 1
  fi
}

ensure_mysql() {
  say "Starting MySQL ($MYSQL_CONTAINER)…"
  docker compose -f "$COMPOSE_FILE" up -d mysql >/dev/null 2>&1 || { err "failed to start mysql"; exit 1; }
  printf "  waiting for healthy"
  for _ in $(seq 1 40); do
    if [ "$(docker inspect -f '{{.State.Health.Status}}' "$MYSQL_CONTAINER" 2>/dev/null)" = "healthy" ]; then
      printf "\n"; ok "MySQL healthy on localhost:3306"; return
    fi
    printf "."; sleep 2
  done
  printf "\n"; err "MySQL did not become healthy in time"; exit 1
}

# ---- per-app helpers -----------------------------------------------------
ensure_deps() {  # $1 = app dir
  local dir="$ROOT/$1"
  if [ ! -d "$dir/node_modules" ] || [ -z "$(ls -A "$dir/node_modules" 2>/dev/null)" ]; then
    say "Installing dependencies in $1 (first run)…"
    ( cd "$dir" && npm install ) || { err "npm install failed in $1"; exit 1; }
  fi
}

start_app() {  # name dir port
  local name="$1" dir="$2" port="$3"
  if port_up "$port"; then ok "$name already up (port $port)"; return; fi

  ensure_deps "$dir"

  if [ "$name" = "backend" ]; then
    # Prisma client can be stale/missing on a fresh checkout → generate it.
    if [ ! -d "$ROOT/backend/node_modules/.prisma/client" ]; then
      say "Generating Prisma client…"
      ( cd "$ROOT/backend" && npx prisma generate ) >/dev/null 2>&1 || warn "prisma generate failed (continuing)"
    fi
  fi

  local script="dev"; [ "$name" = "backend" ] && script="start:dev"
  say "Starting ${name} → port ${port}..."
  ( cd "$ROOT/$dir" && exec npm run "$script" ) > "$LOG_DIR/$name.log" 2>&1 &
  echo $! > "$LOG_DIR/$name.pid"

  # wait until it binds or its log shows a hard error
  for _ in $(seq 1 60); do
    port_up "$port" && { ok "$name ready on http://localhost:$port"; return; }
    grep -qiE "error:|cannot find|EADDRINUSE|missing script" "$LOG_DIR/$name.log" 2>/dev/null && break
    sleep 2
  done
  port_up "$port" && ok "$name ready on http://localhost:$port" \
    || { err "$name failed to start — see $LOG_DIR/$name.log"; tail -n 8 "$LOG_DIR/$name.log"; }
}

stop_app() {  # name port  — kill the listener on the port (targets only OUR ports)
  local name="$1" port="$2"
  local pids; pids="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null)"
  if [ -z "$pids" ]; then ok "$name not running"; return; fi
  for pid in $pids; do
    pkill -P "$pid" 2>/dev/null   # children first
    kill "$pid" 2>/dev/null
  done
  rm -f "$LOG_DIR/$name.pid"
  ok "$name stopped (port $port)"
}

# ---- commands ------------------------------------------------------------
cmd_start() {
  mkdir -p "$LOG_DIR"
  ensure_docker
  ensure_mysql
  for entry in "${APPS[@]}"; do IFS='|' read -r name dir port <<<"$entry"; start_app "$name" "$dir" "$port"; done
  echo; cmd_status
  echo; printf "${Y}Logs:${N} tail -f $LOG_DIR/<name>.log   ${Y}Stop:${N} ./run-local.sh stop\n"
}

cmd_stop() {
  for entry in "${APPS[@]}"; do IFS='|' read -r name dir port <<<"$entry"; stop_app "$name" "$port"; done
  if [ "${1:-}" = "--db" ]; then
    say "Stopping MySQL…"; docker compose -f "$COMPOSE_FILE" stop mysql >/dev/null 2>&1 && ok "MySQL stopped"
  else
    warn "MySQL left running (use './run-local.sh stop --db' to stop it too)"
  fi
}

cmd_status() {
  printf "%-9s %-26s %s\n" SERVICE URL STATUS
  if [ "$(docker inspect -f '{{.State.Health.Status}}' "$MYSQL_CONTAINER" 2>/dev/null)" = "healthy" ]; then
    printf "%-9s %-26s ${G}%s${N}\n" mysql "localhost:3306" "up (healthy)"
  else
    printf "%-9s %-26s ${R}%s${N}\n" mysql "localhost:3306" "down"
  fi
  for entry in "${APPS[@]}"; do
    IFS='|' read -r name dir port <<<"$entry"
    local url="http://localhost:$port"; [ "$name" = "backend" ] && url="$url/api-docs"
    if port_up "$port"; then printf "%-9s %-26s ${G}%s${N}\n" "$name" "$url" "up"
    else printf "%-9s %-26s ${R}%s${N}\n" "$name" "$url" "down"; fi
  done
}

cmd_logs()  { local n="${1:-backend}"; tail -n 60 -f "$LOG_DIR/$n.log"; }
cmd_seed()  {
  say "Seeding database…"
  ( cd "$ROOT/backend" && npm run prisma:seed ) && ok "base seed done"
  ( cd "$ROOT/backend" && npm run prisma:seed:cabin ) 2>/dev/null && ok "cabin seed done" || warn "cabin seed skipped/failed"
}

case "${1:-start}" in
  start)   cmd_start ;;
  stop)    cmd_stop "${2:-}" ;;
  restart) cmd_stop "${2:-}"; echo; cmd_start ;;
  status)  cmd_status ;;
  logs)    cmd_logs "${2:-}" ;;
  seed)    cmd_seed ;;
  *) echo "Usage: $0 {start|stop [--db]|restart|status|logs [name]|seed}"; exit 1 ;;
esac
