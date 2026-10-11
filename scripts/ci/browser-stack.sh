#!/usr/bin/env bash
# Isolated full stack for the Playwright browser suites (e2e/).
#
#   scripts/ci/browser-stack.sh up        # fresh DB, migrate, seed, build, start, wait
#   scripts/ci/browser-stack.sh test ...  # run Playwright against it (args go to `playwright test`)
#   scripts/ci/browser-stack.sh status    # what is running
#   scripts/ci/browser-stack.sh down      # stop everything this script started
#
# What `up` does, in order:
#   1. Guards (before anything destructive): the database must be a MySQL on a
#      loopback host, port 3307, named montra_test<suffix>. The app ports
#      4422/3002/3003/3004 must be free — this never attaches to, or kills,
#      a server it did not start.
#   2. DROP the database, `prisma migrate deploy` (what production runs; it
#      creates the database again), then the dev seed (`dist/prisma/seed.js`, NODE_ENV=test): seeded
#      admin/trader/customer accounts, catalogue, supplier listings, sections.
#   3. Builds and starts the backend (:4422) and the three Next.js apps with
#      `next build` + `next start`: client :3004, admin :3003 (behind the
#      basic-auth gate, like production), trader :3002.
#   4. Waits until every server answers. If `up` fails after starting
#      servers, it stops them again.
#
# `test` refuses to run unless the four servers this script started are
# alive: it enables the write-heavy critical-* Playwright projects, which must
# never run against a dev or staging stack that happens to use the same ports.
#
# Every credential here is a throwaway test value. Nothing secret is read, and
# nothing is echoed: the script never runs under `set -x`.
#
# Environment (all optional):
#   BROWSER_DATABASE_URL     default mysql://root:testroot@127.0.0.1:3307/montra_test_browser
#   BROWSER_STACK_DIR        logs + pid files, default <repo>/e2e/.stack
#   BROWSER_STACK_SKIP_BUILD=1   reuse existing dist/ and .next/ builds (local iteration)
#   BROWSER_STACK_SKIP_INSTALL=1 never run `npm ci` for a missing node_modules
#   ADMIN_BASIC_AUTH_USER / ADMIN_BASIC_AUTH_PASS  the admin gate (dummy defaults)
#   BROWSER_STACK_GUARD_ONLY=1   validate the database URL and exit (used by tests)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STACK_DIR="${BROWSER_STACK_DIR:-$ROOT/e2e/.stack}"
DB_URL="${BROWSER_DATABASE_URL:-mysql://root:testroot@127.0.0.1:3307/montra_test_browser}"

API_PORT=4422
CLIENT_PORT=3004
ADMIN_PORT=3003
TRADER_PORT=3002
API_ORIGIN="http://localhost:${API_PORT}"
API_URL="${API_ORIGIN}/api/v1"

# Dummy, test-only values. The admin gate values must match what Playwright
# sends (the `test` subcommand exports the same ones).
export ADMIN_BASIC_AUTH_USER="${ADMIN_BASIC_AUTH_USER:-montra-e2e}"
export ADMIN_BASIC_AUTH_PASS="${ADMIN_BASIC_AUTH_PASS:-montra-e2e-not-a-secret}"

log() { printf '[browser-stack] %s\n' "$*"; }
die() { printf '[browser-stack] ERROR: %s\n' "$*" >&2; exit 1; }

# ── guard ────────────────────────────────────────────────────────────────────
# mysql://user[:pass]@host[:port]/db[?params]. Never echo the URL: it carries
# the password.
guard_database() {
  local re='^mysql://([^:@/]+)(:[^@/]*)?@([^:/?]+)(:([0-9]+))?/([^/?]+)(\?.*)?$'
  [[ "$DB_URL" =~ $re ]] || die "refusing: BROWSER_DATABASE_URL is not a mysql://user@host:port/db URL"
  DB_HOST="${BASH_REMATCH[3]}"
  DB_PORT="${BASH_REMATCH[5]}"
  DB_NAME="${BASH_REMATCH[6]}"
  case "$DB_HOST" in
    127.0.0.1 | localhost) ;;
    *) die "refusing: database host '$DB_HOST' is not loopback (127.0.0.1/localhost)" ;;
  esac
  [ "$DB_PORT" = "3307" ] || die "refusing: database port must be 3307 (the test MySQL), got '${DB_PORT:-<none>}'"
  [[ "$DB_NAME" =~ ^montra_test[a-z0-9_]*$ ]] || die "refusing: database '$DB_NAME' must be named montra_test<suffix>"
}

port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# ── helpers ──────────────────────────────────────────────────────────────────
ensure_deps() { # ensure_deps <dir> <npm ci args...>
  local dir="$1"
  shift
  if [ -d "$ROOT/$dir/node_modules" ]; then return 0; fi
  [ "${BROWSER_STACK_SKIP_INSTALL:-}" = "1" ] && die "$dir/node_modules is missing (BROWSER_STACK_SKIP_INSTALL=1)"
  log "npm ci in $dir"
  (cd "$ROOT/$dir" && npm ci --no-audit --no-fund "$@" >"$STACK_DIR/install-$dir.log" 2>&1) \
    || { tail -n 40 "$STACK_DIR/install-$dir.log" >&2; die "npm ci failed in $dir"; }
}

# Every value below is a throwaway test value. Throttles and the login lockout
# are opened up: the suites sign in and place orders far faster than a person.
# Redis is not used (THROTTLE_STORAGE=memory).
BACKEND_ENV=(
  NODE_ENV=test
  "DATABASE_URL=$DB_URL"
  "PORT=$API_PORT"
  API_PREFIX=/api/v1
  "BACKEND_URL=$API_ORIGIN"
  "CORS_ORIGINS=http://localhost:${CLIENT_PORT},http://localhost:${ADMIN_PORT},http://localhost:${TRADER_PORT}"
  "FRONTEND_CLIENT_URL=http://localhost:${CLIENT_PORT}"
  "FRONTEND_TRADER_URL=http://localhost:${TRADER_PORT}"
  JWT_SECRET=browser-e2e-dummy-jwt-secret-not-for-production
  JWT_EXPIRE=4h
  THROTTLE_STORAGE=memory
  RATE_LIMIT_TTL_MS=60000
  RATE_LIMIT_LIMIT=1000000
  ORDER_CREATE_RATE_LIMIT=1000000
  AUTH_RATE_LIMIT=1000000
  UPLOAD_RATE_LIMIT=1000000
  LOGIN_LOCKOUT_MAX_FAILURES=0
  OPENAI_API_KEY=dummy-openai-key
  PAYMOB_API_KEY=dummy
  PAYMOB_HMAC_SECRET=dummy
  PAYMOB_IFRAME_ID=0
  PAYMOB_INTEGRATION_ID=0
  FAWRY_MERCHANT_CODE=dummy
  FAWRY_SECRET_KEY=dummy
  FAWRY_WEBHOOK_SECRET=dummy
  WHATSAPP_ENABLED=false
  SMTP_HOST=
  ENABLE_SWAGGER=false
)

FRONTEND_ENV=(
  NEXT_TELEMETRY_DISABLED=1
  "NEXT_PUBLIC_API_URL=$API_URL"
  "API_URL=$API_URL"
  "NEXT_PUBLIC_SITE_URL=http://localhost:${CLIENT_PORT}"
  "ADMIN_BASIC_AUTH_USER=$ADMIN_BASIC_AUTH_USER"
  "ADMIN_BASIC_AUTH_PASS=$ADMIN_BASIC_AUTH_PASS"
)

# start_bg <name> <dir> <command...>: runs in its own session so `down` can stop
# the whole tree (npx → sh → next-server) with one signal to the group. setsid
# may fork, so $! is not the leader: the leader writes its own pid instead.
start_bg() {
  local name="$1" dir="$2"
  shift 2
  rm -f "$STACK_DIR/$name.pid"
  # shellcheck disable=SC2016 # $$ / $0 / $@ expand in the inner shell
  (cd "$ROOT/$dir" \
    && setsid bash -c 'echo $$ >"$0"; exec "$@"' "$STACK_DIR/$name.pid" "$@" >"$STACK_DIR/$name.log" 2>&1 &)
  local _
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    [ -s "$STACK_DIR/$name.pid" ] && return 0
    sleep 0.5
  done
  die "$name did not start (log: $STACK_DIR/$name.log)"
}

wait_http() { # wait_http <name> <url> [curl args...]
  local name="$1" url="$2"
  shift 2
  local deadline=$((SECONDS + ${BROWSER_STACK_WAIT_SECONDS:-180}))
  while [ "$SECONDS" -lt "$deadline" ]; do
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$@" "$url" || true)"
    if [ "$code" = "200" ]; then
      log "$name ready"
      return 0
    fi
    if [ -f "$STACK_DIR/$name.pid" ] && ! kill -0 "$(cat "$STACK_DIR/$name.pid")" 2>/dev/null; then
      tail -n 60 "$STACK_DIR/$name.log" >&2 || true
      die "$name exited before it was ready (log: $STACK_DIR/$name.log)"
    fi
    sleep 2
  done
  tail -n 60 "$STACK_DIR/$name.log" >&2 || true
  die "$name not ready after waiting (last HTTP $code, log: $STACK_DIR/$name.log)"
}

stop_all() {
  local name pid stopped=0
  for name in client admin trader backend; do
    [ -f "$STACK_DIR/$name.pid" ] || continue
    pid="$(cat "$STACK_DIR/$name.pid")"
    if kill -0 "$pid" 2>/dev/null; then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
      stopped=$((stopped + 1))
      for _ in 1 2 3 4 5 6 7 8 9 10; do
        kill -0 "$pid" 2>/dev/null || break
        sleep 1
      done
      kill -KILL -- "-$pid" 2>/dev/null || true
    fi
    rm -f "$STACK_DIR/$name.pid"
  done
  log "stopped $stopped server(s)"
}

stop_on_failure() {
  local rc=$?
  [ "$rc" -eq 0 ] || stop_all
  exit "$rc"
}

# ── subcommands ──────────────────────────────────────────────────────────────
cmd_up() {
  guard_database
  if [ "${BROWSER_STACK_GUARD_ONLY:-}" = "1" ]; then
    log "guard ok: $DB_NAME"
    return 0
  fi
  mkdir -p "$STACK_DIR"

  local p
  for p in "$API_PORT" "$CLIENT_PORT" "$ADMIN_PORT" "$TRADER_PORT"; do
    port_in_use "$p" && die "port $p is already in use — stop that server first (or run '$0 down')"
  done

  ensure_deps backend
  ensure_deps frontend-client --legacy-peer-deps
  ensure_deps frontend-admin --legacy-peer-deps
  ensure_deps frontend-trader --legacy-peer-deps

  local -a prisma=(npx --no-install prisma)
  log "prisma generate"
  (cd "$ROOT/backend" && "${prisma[@]}" generate >"$STACK_DIR/prisma-generate.log" 2>&1) \
    || { tail -n 40 "$STACK_DIR/prisma-generate.log" >&2; die "prisma generate failed"; }

  # Destructive from here on — only ever against the guarded database.
  # Connects to the database itself (Prisma refuses the `mysql` system DB);
  # P1003 = it does not exist yet, which is already fresh. migrate deploy
  # below creates it.
  log "fresh database $DB_NAME"
  # shellcheck disable=SC2016 # backticks are SQL identifier quotes
  if ! printf 'DROP DATABASE IF EXISTS `%s`;\n' "$DB_NAME" \
    | (cd "$ROOT/backend" && "${prisma[@]}" db execute --url "$DB_URL" --stdin >/dev/null 2>"$STACK_DIR/db-reset.log"); then
    grep -q P1003 "$STACK_DIR/db-reset.log" \
      || { tail -n 20 "$STACK_DIR/db-reset.log" >&2; die "could not reset $DB_NAME"; }
    log "($DB_NAME did not exist)"
  fi

  log "prisma migrate deploy"
  (cd "$ROOT/backend" && env "${BACKEND_ENV[@]}" "${prisma[@]}" migrate deploy >"$STACK_DIR/migrate.log" 2>&1) \
    || { tail -n 40 "$STACK_DIR/migrate.log" >&2; die "prisma migrate deploy failed"; }

  if [ "${BROWSER_STACK_SKIP_BUILD:-}" != "1" ] || [ ! -f "$ROOT/backend/dist/src/main.js" ]; then
    log "build backend"
    (cd "$ROOT/backend" && npm run build >"$STACK_DIR/build-backend.log" 2>&1) \
      || { tail -n 40 "$STACK_DIR/build-backend.log" >&2; die "backend build failed"; }
  fi

  # seed-guard: NODE_ENV=test + a loopback DATABASE_URL is what it allows.
  log "seed (dev seed: users, catalogue, listings, sections)"
  (cd "$ROOT/backend" && env "${BACKEND_ENV[@]}" node dist/prisma/seed.js >"$STACK_DIR/seed.log" 2>&1) \
    || { tail -n 40 "$STACK_DIR/seed.log" >&2; die "seed failed"; }

  local app
  for app in frontend-client frontend-admin frontend-trader; do
    if [ "${BROWSER_STACK_SKIP_BUILD:-}" != "1" ] || [ ! -f "$ROOT/$app/.next/BUILD_ID" ]; then
      log "next build $app"
      (cd "$ROOT/$app" && env "${FRONTEND_ENV[@]}" npx --no-install next build >"$STACK_DIR/build-$app.log" 2>&1) \
        || { tail -n 60 "$STACK_DIR/build-$app.log" >&2; die "next build failed in $app"; }
    fi
  done

  log "starting servers"
  # From here a failure must not leave half a stack behind.
  trap stop_on_failure EXIT
  start_bg backend backend env "${BACKEND_ENV[@]}" node dist/src/main.js
  start_bg client frontend-client env "${FRONTEND_ENV[@]}" npx --no-install next start -p "$CLIENT_PORT"
  start_bg admin frontend-admin env "${FRONTEND_ENV[@]}" npx --no-install next start -p "$ADMIN_PORT"
  start_bg trader frontend-trader env "${FRONTEND_ENV[@]}" npx --no-install next start -p "$TRADER_PORT"

  wait_http backend "http://127.0.0.1:${API_PORT}/api/v1/health"
  wait_http client "http://127.0.0.1:${CLIENT_PORT}/login"
  wait_http trader "http://127.0.0.1:${TRADER_PORT}/login"
  # The gate answers 401 without credentials; with them, the login page.
  wait_http admin "http://127.0.0.1:${ADMIN_PORT}/login" -u "${ADMIN_BASIC_AUTH_USER}:${ADMIN_BASIC_AUTH_PASS}"
  local gated
  gated="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${ADMIN_PORT}/login" || true)"
  [ "$gated" = "401" ] || die "admin answered $gated without credentials — the basic-auth gate is not active"

  trap - EXIT
  log "stack up: client :$CLIENT_PORT, admin :$ADMIN_PORT, trader :$TRADER_PORT, api :$API_PORT (db $DB_NAME)"
}

stack_alive() {
  local name
  for name in backend client admin trader; do
    [ -f "$STACK_DIR/$name.pid" ] && kill -0 "$(cat "$STACK_DIR/$name.pid")" 2>/dev/null || return 1
  done
}

cmd_test() {
  stack_alive || die "the isolated stack is not running — run '$0 up' first"
  cd "$ROOT/e2e"
  export CLIENT_URL="http://localhost:${CLIENT_PORT}"
  export ADMIN_URL="http://localhost:${ADMIN_PORT}"
  export TRADER_URL="http://localhost:${TRADER_PORT}"
  export API_URL
  # Enables the write-heavy critical-* projects (e2e/playwright.config.ts).
  export MONTRA_ISOLATED_STACK=1
  exec npx --no-install playwright test "$@"
}

cmd_status() {
  local name pid
  for name in backend client admin trader; do
    if [ -f "$STACK_DIR/$name.pid" ] && kill -0 "$(cat "$STACK_DIR/$name.pid")" 2>/dev/null; then
      pid="$(cat "$STACK_DIR/$name.pid")"
      log "$name running (pid $pid)"
    else
      log "$name not running"
    fi
  done
}

case "${1:-}" in
  up) cmd_up ;;
  test) shift; cmd_test "$@" ;;
  status) cmd_status ;;
  down) stop_all ;;
  *)
    echo "usage: $0 up | test [playwright args] | status | down" >&2
    exit 2
    ;;
esac
