#!/usr/bin/env bash
# =============================================================================
# Montra — Daily MySQL backup with off-site upload
# =============================================================================
# The commission ledger is the platform's financial source of truth.
# Losing it means losing the business — this script must run daily on the VPS.
#
# What it does:
#   1. mysqldump of the production database from the mysql container
#   2. gzip, then encrypt (age or openssl, see below), into $BACKUP_DIR
#   3. keep the last $KEEP_DAYS local backups, delete older ones
#   4. (optional) upload to an off-site remote via rclone if configured
#
# Secrets handling (security audit 2026-09-25):
#   - The MySQL root password never appears on a command line (neither the
#     host's `ps` nor the container's). mysqldump reads it from a temporary
#     --defaults-extra-file created INSIDE the container with umask 077 and
#     removed by a trap on exit. The password itself is taken from the
#     container's own environment, so it never passes through this host shell.
#   - Backup files are created with umask 077 (owner-only) and written under a
#     .partial name, so a failed run never leaves a truncated "good" backup.
#
# Encryption at rest (pick one; age wins if both are set):
#   BACKUP_AGE_RECIPIENT="age1..."       public key; `age -r`   → *.sql.gz.age
#       Restore needs the matching identity (private key), which should NOT
#       live on the VPS — that is the point: a stolen VPS/remote can't read it.
#   BACKUP_ENCRYPTION_PASSPHRASE="..."   openssl AES-256-CBC + PBKDF2 → *.sql.gz.enc
#       Passed via `-pass env:`, never argv.
#   Neither set → plaintext *.sql.gz with a loud WARNING on every run.
#
# Install on the VPS:
#   chmod +x /opt/elevator/scripts/backup-db.sh
#   crontab -e   →   30 2 * * * /opt/elevator/scripts/backup-db.sh >> /var/log/montra-backup.log 2>&1
#   Put the encryption / rclone variables in a root-only env file and source it
#   from the cron line rather than writing them into the crontab itself.
#
# Off-site setup (strongly recommended — a backup on the same VPS dies with it):
#   apt install rclone && rclone config   (e.g. Backblaze B2, S3, Google Drive)
#   then set RCLONE_REMOTE below or via env, e.g. "b2:montra-backups"
#
# Restore (prompts for the root password; nothing lands in shell history):
#   age:      age -d -i key.txt montra-YYYYMMDD-HHMMSS.sql.gz.age | gunzip | \
#               docker exec -i "$MYSQL_CONTAINER" mysql -uroot -p "$DB_NAME"
#   openssl:  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
#               -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in montra-...sql.gz.enc | gunzip | ...
#   plain:    gunzip -c montra-...sql.gz | ...
#   (`mysql -p` with no value reads the password from the terminal. When piping
#    the dump on stdin, use a --defaults-extra-file the same way this script
#    does instead.)
# =============================================================================
set -euo pipefail

# Everything this script creates (backup files, temp files) is owner-only.
umask 077

# ── Config (override via environment) ────────────────────────────────────────
MYSQL_CONTAINER="${MYSQL_CONTAINER:-elevator-mysql}"
DB_NAME="${DB_NAME:-elevator}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/montra}"
KEEP_DAYS="${KEEP_DAYS:-14}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"          # e.g. "b2:montra-backups" — empty disables upload
RCLONE_KEEP_DAYS="${RCLONE_KEEP_DAYS:-60}"  # retention on the remote
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"
BACKUP_ENCRYPTION_PASSPHRASE="${BACKUP_ENCRYPTION_PASSPHRASE:-}"
OPENSSL_PBKDF2_ITER="${OPENSSL_PBKDF2_ITER:-200000}"

timestamp() { date "+%Y-%m-%d %H:%M:%S"; }

# ── Choose encryption ────────────────────────────────────────────────────────
if [ -n "$BACKUP_AGE_RECIPIENT" ]; then
  command -v age >/dev/null 2>&1 || {
    echo "[$(timestamp)] ERROR: BACKUP_AGE_RECIPIENT is set but age is not installed (apt install age)" >&2
    exit 1
  }
  ENC_MODE=age
  EXT="sql.gz.age"
elif [ -n "$BACKUP_ENCRYPTION_PASSPHRASE" ]; then
  command -v openssl >/dev/null 2>&1 || {
    echo "[$(timestamp)] ERROR: BACKUP_ENCRYPTION_PASSPHRASE is set but openssl is not installed" >&2
    exit 1
  }
  ENC_MODE=openssl
  EXT="sql.gz.enc"
  # Only the openssl child needs it, and it reads it via -pass env:.
  export BACKUP_ENCRYPTION_PASSPHRASE
else
  ENC_MODE=none
  EXT="sql.gz"
  echo "[$(timestamp)] WARNING: ************************************************************" >&2
  echo "[$(timestamp)] WARNING: BACKUP UNENCRYPTED — set BACKUP_AGE_RECIPIENT or" >&2
  echo "[$(timestamp)] WARNING: BACKUP_ENCRYPTION_PASSPHRASE. This file is the whole database" >&2
  echo "[$(timestamp)] WARNING: (customers, orders, password hashes) in the clear." >&2
  echo "[$(timestamp)] WARNING: ************************************************************" >&2
fi

encrypt() {
  case "$ENC_MODE" in
    age)     age -r "$BACKUP_AGE_RECIPIENT" ;;
    openssl) openssl enc -aes-256-cbc -pbkdf2 -iter "$OPENSSL_PBKDF2_ITER" -salt \
               -pass env:BACKUP_ENCRYPTION_PASSPHRASE ;;
    *)       cat ;;
  esac
}

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/montra-$STAMP.$EXT"
PARTIAL="$FILE.partial"

# A failed or interrupted run must not leave a half-written file behind.
cleanup() { rm -f "$PARTIAL"; }
trap cleanup EXIT

echo "[$(timestamp)] Starting backup of $DB_NAME from $MYSQL_CONTAINER → $FILE (encryption: $ENC_MODE)"

# Runs inside the mysql container. The credentials file is created there with
# umask 077 and removed on exit; the password comes from the container's own
# MYSQL_ROOT_PASSWORD and is written with the shell's printf builtin, so it is
# never an argument of any process. Values are double-quoted with \ and "
# escaped, as MySQL option files require for arbitrary characters.
# (Single-quoted on purpose: $vars expand in the container shell, not here.)
# shellcheck disable=SC2016
DUMP_SCRIPT='
set -eu
umask 077
if [ -z "${MYSQL_ROOT_PASSWORD:-}" ]; then
  echo "MYSQL_ROOT_PASSWORD is not set in the container" >&2
  exit 1
fi
cnf="$(mktemp)"
trap "rm -f \"$cnf\"" EXIT
esc="$(printf "%s" "$MYSQL_ROOT_PASSWORD" | sed -e "s/\\\\/\\\\\\\\/g" -e "s/\"/\\\\\"/g")"
printf "[client]\nuser=root\npassword=\"%s\"\n" "$esc" > "$cnf"
# --single-transaction: consistent snapshot without locking InnoDB tables
# --routines --triggers: include stored objects
mysqldump --defaults-extra-file="$cnf" \
  --single-transaction --quick --routines --triggers \
  --no-tablespaces \
  "$1"
'

docker exec "$MYSQL_CONTAINER" sh -c "$DUMP_SCRIPT" montra-backup "$DB_NAME" \
  | gzip \
  | encrypt > "$PARTIAL"

# Sanity check: a healthy dump is never tiny
SIZE_BYTES="$(stat -c%s "$PARTIAL" 2>/dev/null || stat -f%z "$PARTIAL")"
if [ "$SIZE_BYTES" -lt 10240 ]; then
  echo "[$(timestamp)] ERROR: backup file suspiciously small (${SIZE_BYTES} bytes) — investigate immediately" >&2
  exit 1
fi

mv "$PARTIAL" "$FILE"
chmod 600 "$FILE"
SIZE="$(du -h "$FILE" | cut -f1)"
echo "[$(timestamp)] Local backup OK ($SIZE)"

# ── Local rotation ────────────────────────────────────────────────────────────
# Matches every format (.sql.gz, .sql.gz.enc, .sql.gz.age) so switching
# encryption on doesn't leave the old plaintext backups around forever.
find "$BACKUP_DIR" -maxdepth 1 -type f -name "montra-*.sql.gz*" -mtime "+$KEEP_DAYS" -delete
echo "[$(timestamp)] Local rotation done (keeping $KEEP_DAYS days)"

# ── Off-site upload (rclone) ──────────────────────────────────────────────────
if [ -n "$RCLONE_REMOTE" ]; then
  if command -v rclone >/dev/null 2>&1; then
    if [ "$ENC_MODE" = none ]; then
      echo "[$(timestamp)] WARNING: uploading an UNENCRYPTED database dump to $RCLONE_REMOTE" >&2
    fi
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
