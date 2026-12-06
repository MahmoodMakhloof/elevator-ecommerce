#!/usr/bin/env bash
# Deploy one release on the VPS. Invoked by .github/workflows/deploy.yml after
# it has checked out the exact release SHA in this directory:
#
#   git checkout --force --detach <sha>
#   ./scripts/deploy/deploy-release.sh --env production --sha <sha> \
#       --branch master --expect-current <release-id|none> --prev-head <sha> \
#       --backend-image ghcr.io/...-backend@sha256:... --client-image ... \
#       --trader-image ... --admin-image ...
#
# Order matters (and is the point of this script):
#   1. validate everything; refuse if the deployed release changed since the
#      workflow planned this one (--expect-current)
#   2. pull ALL images by digest            -- old containers keep serving
#   3. `prisma migrate deploy` in a one-off container of the NEW backend image
#                                            -- old containers keep serving
#      On failure: stop, restore the previous checkout, exit 1. The schema is
#      NOT rolled back automatically (see DEPLOYMENT.md "Migrations").
#   4. record the release manifest (rollback target = the release it replaces)
#   5. `docker compose up -d`                -- containers are replaced here
#   6. idempotent post-deploy data tasks (non-fatal), nginx test+reload
#      (production only)
#   7. wait for backend readiness (DB mandatory) and every frontend
#
# Exit codes: 0 ok, 1 failed (see message), 64 bad usage.
# M_* manifest fields are assigned in main() and read by manifest_write
# (lib.sh) through indirect expansion, which shellcheck cannot follow.
# shellcheck disable=SC2034
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=scripts/deploy/lib.sh
. "$SCRIPT_DIR/lib.sh"

usage() {
  sed -n '2,12p' "$0" >&2
  exit 64
}

# Everything runs inside main(): bash reads a script lazily, and this script
# may `git checkout` a different version of itself on failure.
main() {
  local env="" sha="" branch="" expect="" prev_head=""
  local -A img=()
  while [ $# -gt 0 ]; do
    case "$1" in
      --env) env="${2:-}"; shift 2 ;;
      --sha) sha="${2:-}"; shift 2 ;;
      --branch) branch="${2:-}"; shift 2 ;;
      --expect-current) expect="${2:-}"; shift 2 ;;
      --prev-head) prev_head="${2:-}"; shift 2 ;;
      --backend-image) img[backend]="${2:-}"; shift 2 ;;
      --client-image) img[client]="${2:-}"; shift 2 ;;
      --trader-image) img[trader]="${2:-}"; shift 2 ;;
      --admin-image) img[admin]="${2:-}"; shift 2 ;;
      -h | --help) usage ;;
      *) DIE_CODE=64 die "unknown argument: $1" ;;
    esac
  done

  # Until containers are replaced, any failure (including bad arguments) puts
  # the previous checkout back so the running containers keep matching the
  # config on disk. Refined below once the deployed manifest is read.
  RESTORE_SHA=""
  if is_sha "$prev_head"; then RESTORE_SHA="$prev_head"; fi
  trap restore_checkout_on_error EXIT

  env_config "$env"
  is_sha "$sha" || DIE_CODE=64 die "--sha must be a full 40-char commit SHA"
  [[ "$branch" =~ ^[A-Za-z0-9._/-]+$ ]] || DIE_CODE=64 die "--branch is required"
  [ "$expect" = none ] || is_release_id "$expect" || DIE_CODE=64 die "--expect-current must be a release id or 'none'"
  [ -z "$prev_head" ] || is_sha "$prev_head" || DIE_CODE=64 die "--prev-head must be a full SHA"
  local svc
  for svc in "${SERVICES[@]}"; do
    is_image_ref_for "$svc" "${img[$svc]:-}" \
      || DIE_CODE=64 die "--$svc-image must be ${IMAGE_PREFIX}-${svc}@sha256:<digest> (got '${img[$svc]:-}')"
  done

  cd "$REPO_ROOT"
  [ -f "$COMPOSE_FILE" ] || die "$COMPOSE_FILE not found in $(pwd)"

  local head
  head="$(git rev-parse HEAD)"
  [ "$head" = "$sha" ] || die "checkout is at $head, expected the release SHA $sha (images and config must come from the same commit)"

  take_lock
  mkdir -p "$RELEASE_DIR/history"

  # --- 1. what is deployed now? -------------------------------------------
  local current_id="none"
  local prev_images=()
  if [ -f "$RELEASE_DIR/current.env" ]; then
    manifest_validate "$RELEASE_DIR/current.env" "$ENVIRONMENT"
    current_id="$M_RELEASE_ID"
    RESTORE_SHA="$M_RELEASE_SHA"
    prev_images=("$M_BACKEND_IMAGE" "$M_CLIENT_IMAGE" "$M_TRADER_IMAGE" "$M_ADMIN_IMAGE")
  fi

  if [ "$current_id" != "$expect" ]; then
    die "deployed release is '$current_id' but this deploy was planned against '$expect' — another deploy/rollback ran in between; re-run the workflow"
  fi

  log "==> deploying $ENVIRONMENT release ${sha:0:12} (branch $branch); replacing release '$current_id'"

  # --- 2. pull every image by digest (old containers keep serving) --------
  # Make room first: a full disk fails the pull. Keep the live release's
  # images (they are the rollback target once this one swaps in); images in
  # use by any container cannot be removed (no -f), so nothing running breaks.
  if [ "${#prev_images[@]}" -gt 0 ]; then
    prune_superseded_images "${prev_images[@]}"
  fi
  free_disk
  log "disk before pull: $(df -h / 2>/dev/null | awk 'NR==2{print $4" free ("$5" used)"}')"
  for svc in "${SERVICES[@]}"; do
    pull_with_retry "${img[$svc]}"
  done

  for svc in "${SERVICES[@]}"; do
    export "$(image_var "$svc")=${img[$svc]}"
  done

  # --- 3. migrations with the NEW backend image, before any swap ----------
  log "==> applying database migrations with the new backend image"
  local deps=()
  # Do not let `run` recreate the live database just to migrate it: when it
  # is already running, migrate against it as-is (`up` below applies any
  # mysql/redis config change). On a first install, let compose start it.
  if [ -n "$(compose ps --status running -q mysql 2>/dev/null)" ]; then deps=(--no-deps); fi
  if ! compose run --rm -T "${deps[@]}" backend npx prisma migrate deploy; then
    cat >&2 <<EOF

======================================================================
 MIGRATION FAILED — the deploy stopped BEFORE replacing any container.
 The previous release ($current_id) is still serving.
 The schema is NOT rolled back automatically. A partially applied
 migration must be fixed by hand, then marked with
   docker compose -f $COMPOSE_FILE run --rm backend npx prisma migrate resolve --rolled-back <name>
 (or --applied <name>) before re-running the deploy. See DEPLOYMENT.md.
======================================================================
EOF
    exit 1
  fi

  # --- 3b. uploads volumes writable by the NEW image's user (warn only) -----
  # Readiness fails (503) when local storage is not writable and
  # READINESS_STORAGE_REQUIRED is true (the default), which would fail the
  # deploy AFTER the swap. Check the same volumes, with the new image, now —
  # while the old release still serves — so the cause is named up front.
  check_uploads_writable

  # --- 4. record the release, then swap ------------------------------------
  M_RELEASE_ID="$(new_release_id "$sha")"
  M_RELEASE_ENV="$ENVIRONMENT"
  M_RELEASE_SHA="$sha"
  M_RELEASE_BRANCH="$branch"
  M_RELEASE_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  M_PREVIOUS_RELEASE_ID="$([ "$current_id" = none ] && echo "" || echo "$current_id")"
  M_BACKEND_IMAGE="${img[backend]}"
  M_CLIENT_IMAGE="${img[client]}"
  M_TRADER_IMAGE="${img[trader]}"
  M_ADMIN_IMAGE="${img[admin]}"
  manifest_write "$RELEASE_DIR/history/$M_RELEASE_ID.env"
  cp -f "$RELEASE_DIR/history/$M_RELEASE_ID.env" "$RELEASE_DIR/current.env.tmp"
  mv -f "$RELEASE_DIR/current.env.tmp" "$RELEASE_DIR/current.env"
  prune_history 30
  # From here on the checkout IS the release being served: never restore it.
  trap - EXIT

  log "==> starting release $M_RELEASE_ID"
  compose up -d \
    || die "docker compose up failed part-way. Restore the previous release with: ./scripts/rollback.sh $ENVIRONMENT"

  # --- 6. idempotent data tasks (non-fatal) ---------------------------------
  # Slug backfill and blog seed only touch rows they own; a no-op once current.
  compose exec -T backend node dist/src/scripts/backfill-item-slugs.js \
    || warn "slug backfill skipped/failed (non-fatal)"
  compose exec -T backend node dist/src/scripts/seed-seo-blog.js \
    || warn "blog seed skipped/failed (non-fatal)"
  # Old-site projects + client logos: only creates rows that don't exist yet
  # (admin edits are kept) and copies their images into the uploads volume once.
  compose exec -T backend node dist/prisma/seed-portfolio.js \
    || warn "portfolio seed skipped/failed (non-fatal)"
  # Without the standard cabin catalog no cabin can be quoted or ordered. It
  # stays non-fatal (migrations already ran; failing here would not undo
  # anything) but readiness reports it as "degraded" so it is visible.
  if ! compose exec -T backend node dist/prisma/seed-cabin-standard-catalog.js; then
    warn "CABIN CATALOG SEED FAILED — cabin ordering may be DOWN until it is re-run"
    if [ -n "${GITHUB_ACTIONS:-}${CI:-}" ]; then echo "::warning::cabin catalog seed failed"; fi
  fi

  reload_nginx_if_owned || die "nginx config test/reload failed — the new release is running but nginx kept its old config"

  compose ps || true

  # --- 7. readiness gate ----------------------------------------------------
  if ! wait_backend_ready; then
    compose logs --tail 100 backend >&2 || true
    die "backend never became ready (database unreachable or app not starting). Restore the previous release with: ./scripts/rollback.sh $ENVIRONMENT"
  fi
  check_frontends || die "a frontend is not answering. Restore the previous release with: ./scripts/rollback.sh $ENVIRONMENT"

  log "==> release $M_RELEASE_ID is live"

  # --- 8. free disk: drop superseded images, keep this release + rollback --
  prune_superseded_images "${img[@]}" "${prev_images[@]}"
  free_disk
}

# Each local upload directory (and its sub-folders: uploads/voice, receipts,
# verification, tenders, market-files) must be writable by the backend image's user
# (`node`, uid 1000). A volume created by an older image as root is the
# classic cause (EPERM on every upload). Non-fatal: STORAGE_DRIVER=s3 does
# not use these directories, and the readiness gate makes the final call.
check_uploads_writable() {
  local out
  # shellcheck disable=SC2016 # expanded by the container's shell
  if out="$(compose run --rm -T --no-deps --entrypoint sh backend -c \
    'bad=""; for d in /app/uploads /app/private-uploads $(find /app/uploads /app/private-uploads -mindepth 1 -maxdepth 2 -type d 2>/dev/null); do f="$d/.deploy-write-check.$$"; if ( : >"$f" ) 2>/dev/null; then rm -f "$f"; else bad="$bad $d"; fi; done; [ -z "$bad" ] || { echo "$bad"; exit 3; }' 2>&1)"; then
    log "uploads volumes writable: /app/uploads /app/private-uploads"
    return 0
  fi
  out="$(printf '%s' "$out" | tail -n 3 | tr '\n' ' ')"
  warn "UPLOADS NOT WRITABLE by the backend user (node, uid 1000):${out:+ $out}"
  warn "  with STORAGE_DRIVER=local every upload fails and readiness reports storage failed"
  warn "  (503 when READINESS_STORAGE_REQUIRED=true, the default). Fix, then re-run:"
  warn "    docker compose -f $COMPOSE_FILE run --rm -T --no-deps --user root --entrypoint sh backend -c 'chown -R 1000:1000 /app/uploads /app/private-uploads'"
  warn "  (see docs/OPERATIONS.md, «Storage readiness»)"
  if [ -n "${GITHUB_ACTIONS:-}${CI:-}" ]; then echo "::warning::uploads volumes are not writable by the backend user"; fi
  return 0
}

pull_with_retry() {
  local ref="$1" attempt
  if docker image inspect "$ref" >/dev/null 2>&1; then
    log "have $ref"
    return 0
  fi
  # The GHCR link from the VPS is slow and intermittently stalls. Cap each
  # attempt so a stall becomes a retry; finished layers are kept, so retries
  # resume rather than restart.
  for attempt in $(seq 1 "${PULL_ATTEMPTS:-8}"); do
    log "pull $ref (attempt $attempt)"
    if timeout "${PULL_TIMEOUT:-300}" docker pull -q "$ref"; then
      return 0
    fi
    sleep "${PULL_RETRY_SLEEP:-10}"
  done
  die "could not pull $ref — nothing was changed; the previous release is still serving"
}

restore_checkout_on_error() {
  local rc=$?
  [ "$rc" -eq 0 ] && return 0
  if [ -n "${RESTORE_SHA:-}" ]; then
    echo "restoring checkout to the serving release ${RESTORE_SHA:0:12}" >&2
    git -C "$REPO_ROOT" checkout --force --detach "$RESTORE_SHA" >&2 || echo "WARNING: could not restore checkout to $RESTORE_SHA" >&2
  fi
  exit "$rc"
}

main "$@"
