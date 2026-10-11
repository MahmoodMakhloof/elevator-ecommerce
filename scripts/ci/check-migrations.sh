#!/usr/bin/env bash
# Prove the committed migration history builds the current schema from zero.
#
#   MIGCHECK_DATABASE_URL=mysql://root:pw@127.0.0.1:3307/montra_migcheck_ci \
#     scripts/ci/check-migrations.sh
#
# Steps (each must pass):
#   1. DROP the scratch database (and its shadow) so it starts empty.
#   2. `prisma migrate deploy` - exactly what production runs.
#   3. `prisma migrate status` - nothing pending / failed.
#   4. `prisma migrate diff` migrated DB -> schema.prisma: must be empty.
#   5. `prisma migrate diff` migrations dir -> schema.prisma (shadow DB):
#      must be empty, i.e. no model change was made without a migration.
#   6. A second `migrate deploy` is a no-op.
#
# Strict guard: this DROPs databases, so it refuses anything but a loopback
# MySQL and a database named montra_migcheck_<suffix>. It never touches the
# e2e databases (montra_test*) or anything else on the server.
set -euo pipefail

URL="${MIGCHECK_DATABASE_URL:-}"
BACKEND_DIR="${BACKEND_DIR:-$(cd "$(dirname "$0")/../../backend" && pwd)}"
PRISMA="${PRISMA_BIN:-npx --no-install prisma}"

die() { echo "check-migrations: $*" >&2; exit 1; }

[ -n "$URL" ] || die "MIGCHECK_DATABASE_URL is required"

# mysql://user[:pass]@host[:port]/db[?params]
re='^mysql://([^:@/]+)(:[^@/]*)?@([^:/?]+)(:([0-9]+))?/([^/?]+)(\?.*)?$'
[[ "$URL" =~ $re ]] || die "refusing: MIGCHECK_DATABASE_URL is not a mysql://user@host/db URL"
HOST="${BASH_REMATCH[3]}"
DB="${BASH_REMATCH[6]}"
PARAMS="${BASH_REMATCH[7]}"
case "$HOST" in
  127.0.0.1 | localhost) ;;
  *) die "refusing: host '$HOST' is not loopback (127.0.0.1/localhost)" ;;
esac
[[ "$DB" =~ ^montra_migcheck_[A-Za-z0-9_]+$ ]] \
  || die "refusing: database '$DB' must be named montra_migcheck_<suffix>"
[ "${#DB}" -le 50 ] || die "refusing: database name too long (the _shadow suffix must fit in 64 chars)"

if [ "${MIGCHECK_GUARD_ONLY:-}" = "1" ]; then
  echo "guard ok: $DB"
  exit 0
fi

SHADOW_DB="${DB}_shadow"
SERVER="${URL%/*}" # mysql://user:pass@host:port  (everything before /db)
SHADOW_URL="${SERVER}/${SHADOW_DB}${PARAMS}"

cd "$BACKEND_DIR"
export DATABASE_URL="$URL"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

sql() { # sql <url> <statement>
  printf '%s\n' "$2" | $PRISMA db execute --url "$1" --stdin >/dev/null
}

echo "==> [1/6] fresh database $DB (shadow $SHADOW_DB)"
# Fails with P1003 when the database is absent, which already means fresh.
sql "$URL" "DROP DATABASE IF EXISTS \`$SHADOW_DB\`; DROP DATABASE IF EXISTS \`$DB\`;" 2>/dev/null \
  || echo "    ($DB did not exist)"

echo "==> [2/6] prisma migrate deploy on the empty database"
$PRISMA migrate deploy

echo "==> [3/6] prisma migrate status"
$PRISMA migrate status

echo "==> [4/6] drift: migrated database vs schema.prisma"
rc=0
$PRISMA migrate diff --from-url "$URL" --to-schema-datamodel prisma/schema.prisma \
  --exit-code --script >"$WORK/db-drift.sql" || rc=$?
if [ "$rc" -ne 0 ]; then
  cat "$WORK/db-drift.sql" >&2 || true
  die "DRIFT: applying every migration does not produce schema.prisma (exit $rc). Add a migration for the change above."
fi

echo "==> [5/6] drift: migrations directory vs schema.prisma (shadow database)"
sql "$URL" "CREATE DATABASE IF NOT EXISTS \`$SHADOW_DB\`;"
rc=0
$PRISMA migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "$SHADOW_URL" --exit-code --script >"$WORK/dir-drift.sql" || rc=$?
if [ "$rc" -ne 0 ]; then
  cat "$WORK/dir-drift.sql" >&2 || true
  die "DRIFT: prisma/migrations does not match schema.prisma (exit $rc)."
fi

echo "==> [6/6] second migrate deploy is a no-op"
out="$($PRISMA migrate deploy 2>&1)"
echo "$out"
echo "$out" | grep -q "No pending migrations to apply" || die "second migrate deploy was not a no-op"

if [ "${MIGCHECK_KEEP_DB:-}" != "1" ]; then
  sql "$URL" "DROP DATABASE IF EXISTS \`$SHADOW_DB\`; DROP DATABASE IF EXISTS \`$DB\`;" || true
fi
echo "OK: migrations apply cleanly from zero and match schema.prisma"
