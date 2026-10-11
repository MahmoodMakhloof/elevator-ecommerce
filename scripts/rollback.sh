#!/usr/bin/env bash
# Roll this stack back to a previously deployed release.
#
# Usage (from the stack's checkout on the VPS, or via the Rollback workflow):
#   ./scripts/rollback.sh production            # the release before the current one
#   ./scripts/rollback.sh test --to <release-id>
#   ./scripts/rollback.sh production --list     # show recorded releases
#
# (`prod` is accepted for production, as before.)
#
# A release = exact git SHA (compose files, nginx config, scripts) + the four
# app images pinned by digest, recorded by scripts/deploy/deploy-release.sh in
# .release/. Rollback restores BOTH: it never runs an old image against a
# newer compose/config or vice versa.
#
# Safety:
#   - refuses unless the recorded current release belongs to this environment
#     (running the production rollback in the staging directory, or the
#     reverse, stops here);
#   - checks that EVERY image of the target release exists locally — pulling
#     a missing one by digest when the registry is reachable — and refuses the
#     whole rollback otherwise. Nothing changes until all checks pass; there
#     is no partial rollback;
#   - production reloads its nginx after `nginx -t`; staging has none and
#     never touches production's.
#
# NOT rolled back: the database. Migrations are expand-only (see
# DEPLOYMENT.md): the previous release must tolerate the current schema.
# Roll back across a destructive/contract migration only after restoring a
# database backup.
#
# Exit codes: 0 ok, 1 failed after switching (investigate), 2 refused (nothing
# changed), 64 bad usage.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deploy/lib.sh
. "$SCRIPT_DIR/deploy/lib.sh"

# Everything runs inside main(): this script checks out another commit (and
# with it another version of this very file) part-way through.
main() {
  local env="${1:-}" target_id="" list=false
  [ $# -gt 0 ] && shift
  while [ $# -gt 0 ]; do
    case "$1" in
      --to) target_id="${2:-}"; shift 2 ;;
      --list) list=true; shift ;;
      *) DIE_CODE=64 die "unknown argument: $1 (usage: rollback.sh <production|test> [--to <release-id>] [--list])" ;;
    esac
  done
  env_config "$env"
  [ -z "$target_id" ] || is_release_id "$target_id" || DIE_CODE=64 die "--to must be a release id like 20261010T120000Z-0123456789ab"

  cd "$SCRIPT_DIR/.."

  if $list; then
    find "$RELEASE_DIR/history" -maxdepth 1 -name "*.env" -printf "%f\n" 2>/dev/null | sed "s/\.env$//" | sort -r
    [ -f "$RELEASE_DIR/current.env" ] && grep '^RELEASE_ID=' "$RELEASE_DIR/current.env" | sed 's/^/current: /'
    return 0
  fi

  take_lock

  # Refusals below change nothing.
  DIE_CODE=2
  [ -f "$RELEASE_DIR/current.env" ] || die "no release manifest ($RELEASE_DIR/current.env) in $(pwd) — this stack has never been deployed by the release scripts; roll back by hand (see DEPLOYMENT.md)"
  manifest_validate "$RELEASE_DIR/current.env" "$ENVIRONMENT"
  local current_id="$M_RELEASE_ID" current_sha="$M_RELEASE_SHA"

  if [ -z "$target_id" ]; then
    target_id="${M_PREVIOUS_RELEASE_ID:-}"
    [ -n "$target_id" ] || die "current release $current_id records no previous release to roll back to"
  fi
  [ "$target_id" != "$current_id" ] || die "release $target_id is already the current release"
  local target_file="$RELEASE_DIR/history/$target_id.env"
  [ -f "$target_file" ] || die "no manifest for release $target_id ($target_file)"
  manifest_validate "$target_file" "$ENVIRONMENT"
  [ "$M_RELEASE_ID" = "$target_id" ] || die "$target_file records release id $M_RELEASE_ID"

  # Every image must be present before anything changes.
  local svc var ref missing=()
  for svc in "${SERVICES[@]}"; do
    var="M_$(image_var "$svc")"
    ref="${!var}"
    if docker image inspect "$ref" >/dev/null 2>&1; then
      continue
    fi
    log "image for $svc not present locally; trying to pull $ref"
    if [ "${ROLLBACK_PULL:-1}" = 1 ] && timeout "${PULL_TIMEOUT:-300}" docker pull -q "$ref" >/dev/null 2>&1 \
      && docker image inspect "$ref" >/dev/null 2>&1; then
      continue
    fi
    missing+=("$svc ($ref)")
  done
  if [ "${#missing[@]}" -gt 0 ]; then
    printf '  missing: %s\n' "${missing[@]}" >&2
    die "refusing to roll back: not every image of release $target_id is available (a partial rollback would mix releases). Nothing was changed."
  fi

  # The target commit (its compose files and config) must be available too.
  if ! git cat-file -e "${M_RELEASE_SHA}^{commit}" 2>/dev/null; then
    git fetch --no-tags origin "$M_RELEASE_SHA" >/dev/null 2>&1 || true
    git cat-file -e "${M_RELEASE_SHA}^{commit}" 2>/dev/null \
      || die "commit $M_RELEASE_SHA of release $target_id is not available in this checkout. Nothing was changed."
  fi
  DIE_CODE=1

  warn "database migrations are NOT rolled back. Release $target_id must tolerate the current schema (expand-only migrations)."
  log "==> rolling $ENVIRONMENT back: $current_id (${current_sha:0:12}) -> $target_id (${M_RELEASE_SHA:0:12})"

  # Compose files / nginx config of the target release, then its images.
  git checkout --force --detach "$M_RELEASE_SHA"
  export_release_images

  # Record first: from `up` on, the target is what is (being) served.
  cp -f "$target_file" "$RELEASE_DIR/current.env.tmp"
  mv -f "$RELEASE_DIR/current.env.tmp" "$RELEASE_DIR/current.env"
  printf '%s %s -> %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$current_id" "$target_id" >>"$RELEASE_DIR/rollback.log"

  compose up -d || die "docker compose up failed during rollback — investigate: docker compose -f $COMPOSE_FILE ps / logs"
  reload_nginx_if_owned || die "nginx config test/reload failed after rollback"

  if ! wait_backend_ready; then
    compose logs --tail 100 backend >&2 || true
    die "backend not ready after rollback — investigate: docker compose -f $COMPOSE_FILE logs backend"
  fi
  check_frontends || die "a frontend is not answering after rollback"
  log "==> rollback complete: $ENVIRONMENT is serving release $target_id"
}

main "$@"
