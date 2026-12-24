#!/usr/bin/env bash
# Runner-side SSH helpers for deploy.yml / rollback.yml.
#
#   vps.sh setup                      write the SSH key / known_hosts
#   vps.sh read-manifest <dir> <out>  copy <dir>/.release/current.env (or nothing)
#   vps.sh deploy-script <out>        render the remote deploy script
#   vps.sh rollback-script <out>      render the remote rollback script
#   vps.sh run <script>               run a rendered script on the VPS (stdin)
#   vps.sh env-script <dir> <out>     render a script that upserts optional app
#                                     secrets (ENV_SCRIPT_VARS) into <dir>/.env
#   vps.sh storage-script <out>       render the remote file-storage step
#                                     (storage-migrate.yml; MODE below)
#
# Environment: VPS_HOST, VPS_USER, VPS_SSH_KEY, optional VPS_KNOWN_HOSTS
# (recommended: `ssh-keyscan <host>` output stored as a secret) and VPS_PORT.
# Without VPS_KNOWN_HOSTS the host key is trusted on first use, which is what
# the previous appleboy/ssh-action setup did (it verified nothing).
#
# Secrets (the registry token) are written into the rendered script, which is
# fed to the remote bash on stdin — never put on a command line, where any
# user on the VPS could read it from the process list.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deploy/lib.sh
. "$SCRIPT_DIR/lib.sh"

SSH_DIR="${VPS_SSH_DIR:-${RUNNER_TEMP:-/tmp}/vps-ssh}"

ssh_cmd() {
  local opts=(-i "$SSH_DIR/key" -o BatchMode=yes -o ConnectTimeout=30 -o ServerAliveInterval=30
    -o ServerAliveCountMax=6 -o UserKnownHostsFile="$SSH_DIR/known_hosts" -p "${VPS_PORT:-22}")
  if [ -s "$SSH_DIR/known_hosts.pinned" ]; then
    opts+=(-o StrictHostKeyChecking=yes)
  else
    opts+=(-o StrictHostKeyChecking=accept-new)
  fi
  # shellcheck disable=SC2029 # the remote command is built and quoted by the caller
  ssh "${opts[@]}" "$VPS_USER@$VPS_HOST" "$@"
}

q() { printf '%q' "$1"; }

cmd_setup() {
  : "${VPS_SSH_KEY:?VPS_SSH_KEY is required}" "${VPS_HOST:?}" "${VPS_USER:?}"
  install -d -m 700 "$SSH_DIR"
  (umask 077 && printf '%s\n' "$VPS_SSH_KEY" >"$SSH_DIR/key")
  : >"$SSH_DIR/known_hosts"
  if [ -n "${VPS_KNOWN_HOSTS:-}" ]; then
    printf '%s\n' "$VPS_KNOWN_HOSTS" >"$SSH_DIR/known_hosts"
    cp "$SSH_DIR/known_hosts" "$SSH_DIR/known_hosts.pinned"
  else
    echo "::notice::VPS_KNOWN_HOSTS secret not set; trusting the VPS host key on first use. Set it to the output of ssh-keyscan to pin it."
  fi
}

cmd_read_manifest() {
  local dir="$1" outfile="$2"
  ssh_cmd "cat $(q "$dir/.release/current.env") 2>/dev/null || true" >"$outfile"
}

# Optional app secrets that env-script syncs from the runner env into the VPS
# .env. Add a name here (and pass it in deploy.yml) to sync another one.
# STORAGE_DRIVER is deliberately NOT here: switching to S3/R2 is its own step
# (storage-migrate.yml, mode=switch), after the files have been copied.
ENV_SCRIPT_VARS=(LLM_API_KEY LLM_MODEL LLM_VISION_MODEL LLM_SUMMARY_MODEL IMAGE_MODEL IMAGE_CUTOUT_MODEL S3_ENDPOINT S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY S3_PUBLIC_BUCKET S3_PRIVATE_BUCKET
  STORAGE_PUBLIC_URL META_PIXEL_ID META_CAPI_TOKEN GSC_SERVICE_ACCOUNT_JSON GSC_SITE_URL
  GOOGLE_OAUTH_CLIENT_ID GOOGLE_OAUTH_CLIENT_SECRET GOOGLE_OAUTH_REFRESH_TOKEN GA4_PROPERTY_ID
  TELEGRAM_BOT_TOKEN TELEGRAM_OWNER_CHAT_ID)

# Remote helper shared by env-script and storage-script: replace the NAME=
# line of a .env (mode 600). printf is a builtin, so the value never reaches a
# command line on the VPS.
render_upsert_env_fn() {
  cat <<'EOS'
upsert_env() { # upsert_env <file> <name> <value>
  local f="$1" tmp
  touch "$f"; chmod 600 "$f"
  tmp=$(mktemp); grep -v "^$2=" "$f" >"$tmp" || true
  printf '%s=%s\n' "$2" "$3" >>"$tmp"; cat "$tmp" >"$f"; rm -f "$tmp"
}
EOS
}

# Upserts optional app secrets from the runner env into the VPS .env (mode 600).
# Only variables that are set are written; values travel inside the rendered
# script on stdin, never on a command line.
cmd_env_script() {
  local dir="$1" out="$2" name val
  (
    umask 077
    {
      printf 'set -euo pipefail\nf=%s\n' "$(q "$dir/.env")"
      cat <<'EOS'
touch "$f"; chmod 600 "$f"
EOS
      render_upsert_env_fn
      for name in "${ENV_SCRIPT_VARS[@]}"; do
        val="${!name:-}"
        [ -n "$val" ] || continue
        [[ "$val" != *$'\n'* ]] || die "$name must be a single line"
        # shellcheck disable=SC2016 # "$f" is expanded by the remote bash
        printf 'upsert_env "$f" %s %s\n' "$(q "$name")" "$(q "$val")"
        printf 'echo %s\n' "$(q "updated $name in .env")"
      done
    } >"$out"
  )
  chmod 600 "$out"
}

cmd_run() {
  ssh_cmd 'bash -s' <"$1"
}

# Rendered script: fetch + check out the exact release SHA, log in to GHCR
# for this run only, then hand over to the release's own deploy script.
cmd_deploy_script() {
  local outfile="$1" svc var
  env_config "${ENVIRONMENT:-}"
  is_sha "${SHA:-}" || die "SHA must be a full SHA"
  [[ "${BRANCH:-}" =~ ^[A-Za-z0-9._/-]+$ ]] || die "BRANCH is invalid"
  [[ "${VPS_DIR:-}" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "VPS_DIR must be an absolute path"
  [ "${EXPECT_CURRENT:-}" = none ] || is_release_id "${EXPECT_CURRENT:-}" || die "EXPECT_CURRENT is invalid"
  for svc in "${SERVICES[@]}"; do
    var="$(image_var "$svc")"
    is_image_ref_for "$svc" "${!var:-}" || die "$var is not a pinned ref for $svc"
  done
  (
    umask 077
    cat >"$outfile" <<EOF
set -euo pipefail
cd $(q "$VPS_DIR")
prev_head="\$(git rev-parse HEAD)"
git fetch --no-tags --prune origin
git cat-file -e $(q "$SHA^{commit}") 2>/dev/null || git fetch --no-tags origin $(q "$SHA")
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
printf '%s' $(q "${GHCR_TOKEN:-}") | docker login ghcr.io -u $(q "${GHCR_USER:-}") --password-stdin >/dev/null
git checkout --force --detach $(q "$SHA")
rc=0
./scripts/deploy/deploy-release.sh --env $(q "$ENVIRONMENT") --sha $(q "$SHA") --branch $(q "$BRANCH") \\
  --expect-current $(q "$EXPECT_CURRENT") --prev-head "\$prev_head" \\
  --backend-image $(q "$BACKEND_IMAGE") --client-image $(q "$CLIENT_IMAGE") \\
  --trader-image $(q "$TRADER_IMAGE") --admin-image $(q "$ADMIN_IMAGE") || rc=\$?
# 64 = refused its arguments before doing anything: put the old checkout back.
if [ "\$rc" -eq 64 ]; then git checkout --force --detach "\$prev_head"; fi
exit "\$rc"
EOF
  )
}

cmd_rollback_script() {
  local outfile="$1"
  env_config "${ENVIRONMENT:-}"
  [[ "${VPS_DIR:-}" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "VPS_DIR must be an absolute path"
  local to_args=""
  if [ -n "${RELEASE_ID:-}" ]; then
    is_release_id "$RELEASE_ID" || die "release id '$RELEASE_ID' is not of the form 20261010T120000Z-0123456789ab"
    to_args="--to $(q "$RELEASE_ID")"
  fi
  (
    umask 077
    cat >"$outfile" <<EOF
set -euo pipefail
cd $(q "$VPS_DIR")
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
# Only needed when an image of the target release was pruned locally.
printf '%s' $(q "${GHCR_TOKEN:-}") | docker login ghcr.io -u $(q "${GHCR_USER:-}") --password-stdin >/dev/null || true
./scripts/rollback.sh $(q "$ENVIRONMENT") $to_args
EOF
  )
}

# Rendered script for storage-migrate.yml: copy uploads to S3/R2 and switch
# STORAGE_DRIVER, on the VPS checkout of $ENVIRONMENT. MODE:
#   dry-run         list what would be copied (and prove the keys work)
#   copy            copy local files to the buckets (idempotent)
#   switch          copy -> STORAGE_DRIVER=s3 in .env -> recreate backend ->
#                   readiness (storage is a required check) -> copy stragglers;
#                   on a failed readiness: STORAGE_DRIVER=local again, recreate, fail
#   rollback-local  STORAGE_DRIVER=local in .env, recreate backend
# Uses the deployed checkout's lib.sh (pinned images from .release/current.env,
# the release lock, readiness). Local files are never deleted, and no setting
# value is ever printed (S3 settings are checked by name inside the container).
cmd_storage_script() {
  local outfile="$1"
  env_config "${ENVIRONMENT:-}"
  [[ "${VPS_DIR:-}" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "VPS_DIR must be an absolute path"
  case "${MODE:-}" in
    dry-run | copy | switch | rollback-local) ;;
    *) DIE_CODE=64 die "MODE must be dry-run, copy, switch or rollback-local (got '${MODE:-}')" ;;
  esac
  (
    umask 077
    {
      cat <<EOF
set -euo pipefail
cd $(q "$VPS_DIR")
STORAGE_ENV=$(q "$ENVIRONMENT")
MODE=$(q "$MODE")
EOF
      render_upsert_env_fn
      cat <<'EOS'
# shellcheck source=/dev/null
. ./scripts/deploy/lib.sh
env_config "$STORAGE_ENV"
# .env decides the driver; a value exported in this shell would override it.
unset STORAGE_DRIVER
take_lock
manifest_validate "$RELEASE_DIR/current.env" "$ENVIRONMENT"
export_release_images

MIGRATE=dist/scripts/migrate-uploads-to-s3.js
in_backend() { compose exec -T backend "$@"; }
driver_in_backend() { in_backend printenv STORAGE_DRIVER 2>/dev/null || true; }
recreate_backend() { compose up -d --no-deps --force-recreate backend; }
set_driver() {
  upsert_env .env STORAGE_DRIVER "$1"
  log "STORAGE_DRIVER=$1 written to .env"
}
copy_files() {
  log "== node $MIGRATE $*"
  in_backend node "$MIGRATE" "$@"
}
require_migrator() {
  in_backend test -f dist/src/storage/storage-migration.js \
    || die "the running backend image predates the full storage migration (tenders/, market-files/); deploy master first"
}
require_s3_settings() {
  # By name, inside the container: values are never printed.
  # shellcheck disable=SC2016 # expanded by the container's sh
  in_backend sh -c '[ -n "$S3_ENDPOINT" ] && [ -n "$S3_ACCESS_KEY_ID" ] && [ -n "$S3_SECRET_ACCESS_KEY" ] && [ -n "$S3_PUBLIC_BUCKET" ] && [ -n "$S3_PRIVATE_BUCKET" ] && [ -n "$STORAGE_PUBLIC_URL" ]' \
    || die "the running backend lacks S3_ENDPOINT / S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY / S3_PUBLIC_BUCKET / S3_PRIVATE_BUCKET / STORAGE_PUBLIC_URL. Set them in GitHub (this workflow writes them to .env); mode=switch recreates the backend with them, or run a deploy first"
}
back_to_local() {
  warn "going back to STORAGE_DRIVER=local"
  set_driver local
  recreate_backend || true
  if wait_backend_ready; then
    log "backend is serving from local storage again"
  else
    warn "backend is not ready on local storage either: investigate on the VPS now"
  fi
}

case "$MODE" in
  dry-run)
    require_migrator
    require_s3_settings
    copy_files --dry-run
    ;;
  copy)
    require_migrator
    require_s3_settings
    copy_files
    ;;
  switch)
    if [ "$(driver_in_backend)" = s3 ]; then
      log "backend already runs STORAGE_DRIVER=s3: copying stragglers only"
      require_migrator
      copy_files
      exit 0
    fi
    log "== 1/5 backend with the current .env (still local storage)"
    compose up -d --no-deps backend
    wait_backend_ready || die "backend not ready before the switch; nothing was switched"
    require_migrator
    require_s3_settings
    case "$(in_backend printenv READINESS_STORAGE_REQUIRED 2>/dev/null || true)" in
      0 | false | FALSE | False | no | NO | No)
        die "READINESS_STORAGE_REQUIRED is off, so a broken bucket would not fail readiness and the switch could not be checked. Remove it from .env first"
        ;;
    esac
    log "== 2/5 copy files to the buckets"
    copy_files || die "copy failed; still on local storage, nothing was switched (re-run: copying is idempotent)"
    log "== 3/5 STORAGE_DRIVER=s3"
    set_driver s3
    if ! recreate_backend; then
      back_to_local
      die "could not recreate the backend on s3; switched back to local"
    fi
    log "== 4/5 readiness on s3 (storage is a required check)"
    if ! wait_backend_ready; then
      back_to_local
      die "backend not ready on s3 (bucket unreachable, keys refused or settings missing); switched back to local"
    fi
    if [ "$(driver_in_backend)" != s3 ]; then
      back_to_local
      die "the backend did not pick up STORAGE_DRIVER=s3 (does the compose file pass it?); switched back to local"
    fi
    log "== 5/5 copy files uploaded during the switch"
    copy_files || die "switched to s3, but the final copy failed: run mode=copy again (local files are kept)"
    log "storage switched to s3 (local files kept)"
    ;;
  rollback-local)
    set_driver local
    recreate_backend
    wait_backend_ready || die "backend not ready after going back to local storage: investigate on the VPS"
    log "storage back on local disk. Files uploaded while on s3 stay in the buckets: public ones keep loading from STORAGE_PUBLIC_URL, private ones (receipts, documents) are readable again after mode=switch"
    ;;
esac
EOS
    } >"$outfile"
  )
}

case "${1:-}" in
  setup) cmd_setup ;;
  read-manifest) cmd_read_manifest "$2" "$3" ;;
  deploy-script) cmd_deploy_script "$2" ;;
  rollback-script) cmd_rollback_script "$2" ;;
  run) cmd_run "$2" ;;
  env-script) cmd_env_script "$2" "$3" ;;
  storage-script) cmd_storage_script "$2" ;;
  *) DIE_CODE=64 die "usage: vps.sh setup|read-manifest|deploy-script|rollback-script|run|env-script|storage-script" ;;
esac
