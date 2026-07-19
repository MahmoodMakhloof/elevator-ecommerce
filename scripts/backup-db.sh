#!/usr/bin/env bash
# =============================================================================
# Montra — Daily MySQL backup with off-site upload
# =============================================================================
# The commission ledger is the platform's financial source of truth.
# Losing it means losing the business — this script must run daily on the VPS.
#
# What it does:
#   1. mysqldump of the production database from the mysql container
#   2. gzip + timestamp into $BACKUP_DIR
#   3. keep the last $KEEP_DAYS local backups, delete older ones
#   4. (optional) upload to an off-site remote via rclone if configured
#
# Install on the VPS:
#   chmod +x /opt/elevator/scripts/backup-db.sh
#   crontab -e   →   30 2 * * * /opt/elevator/scripts/backup-db.sh >> /var/log/montra-backup.log 2>&1
#
# Off-site setup (strongly recommended — a backup on the same VPS dies with it):
#   apt install rclone && rclone config   (e.g. Backblaze B2, S3, Google Drive)
#   then set RCLONE_REMOTE below or via env, e.g. "b2:montra-backups"
#
# Restore:
#   gunzip -c /var/backups/montra/montra-YYYYMMDD-HHMMSS.sql.gz | \
#     docker exec -i "$MYSQL_CONTAINER" mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$DB_NAME"
# =============================================================================
set -euo pipefail

# ── Config (override via environment) ────────────────────────────────────────
MYSQL_CONTAINER="${MYSQL_CONTAINER:-elevator-mysql}"
DB_NAME="${DB_NAME:-elevator}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/montra}"
KEEP_DAYS="${KEEP_DAYS:-14}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"          # e.g. "b2:montra-backups" — empty disables upload
RCLONE_KEEP_DAYS="${RCLONE_KEEP_DAYS:-60}"  # retention on the remote

timestamp() { date "+%Y-%m-%d %H:%M:%S"; }

# Root password is read from the container env so no secret lives in this file
MYSQL_ROOT_PASSWORD="$(docker exec "$MYSQL_CONTAINER" printenv MYSQL_ROOT_PASSWORD)"
if [ -z "$MYSQL_ROOT_PASSWORD" ]; then
  echo "[$(timestamp)] ERROR: could not read MYSQL_ROOT_PASSWORD from container $MYSQL_CONTAINER" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/montra-$STAMP.sql.gz"

echo "[$(timestamp)] Starting backup of $DB_NAME from $MYSQL_CONTAINER → $FILE"

# --single-transaction: consistent snapshot without locking InnoDB tables
# --routines --triggers: include stored objects
docker exec "$MYSQL_CONTAINER" mysqldump \
  -uroot -p"$MYSQL_ROOT_PASSWORD" \
  --single-transaction --quick --routines --triggers \
  --no-tablespaces \
  "$DB_NAME" | gzip > "$FILE"

# Restrict backup file to owner only — it contains the full database.
chmod 600 "$FILE"

SIZE="$(du -h "$FILE" | cut -f1)"

# Sanity check: a healthy dump is never tiny
if [ "$(stat -c%s "$FILE" 2>/dev/null || stat -f%z "$FILE")" -lt 10240 ]; then
  echo "[$(timestamp)] ERROR: backup file suspiciously small ($SIZE) — investigate immediately" >&2
  exit 1
fi

echo "[$(timestamp)] Local backup OK ($SIZE)"

# ── Local rotation ────────────────────────────────────────────────────────────
find "$BACKUP_DIR" -name "montra-*.sql.gz" -mtime "+$KEEP_DAYS" -delete
echo "[$(timestamp)] Local rotation done (keeping $KEEP_DAYS days)"

# ── Off-site upload (rclone) ──────────────────────────────────────────────────
if [ -n "$RCLONE_REMOTE" ]; then
  if command -v rclone >/dev/null 2>&1; then
    rclone copy "$FILE" "$RCLONE_REMOTE/" --quiet
    rclone delete "$RCLONE_REMOTE/" --min-age "${RCLONE_KEEP_DAYS}d" --quiet || true
    echo "[$(timestamp)] Off-site upload OK → $RCLONE_REMOTE"
  else
    echo "[$(timestamp)] WARNING: RCLONE_REMOTE set but rclone not installed — backup is LOCAL ONLY" >&2
  fi
else
  echo "[$(timestamp)] WARNING: no RCLONE_REMOTE configured — backup is LOCAL ONLY (same-VPS backups die with the VPS)" >&2
fi

echo "[$(timestamp)] Backup complete"
