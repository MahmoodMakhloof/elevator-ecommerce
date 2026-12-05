# shellcheck shell=bash
# Shared helpers for the release scripts (deploy-release.sh, rollback.sh,
# plan.sh). Sourced, never executed.
#
# A *release* is one deployed state of one environment: the exact git SHA
# (compose files, nginx config, scripts) plus the four app images pinned by
# digest. It is recorded on the VPS as a manifest:
#
#   .release/current.env               the release that is (being) served
#   .release/history/<RELEASE_ID>.env  every release ever written (pruned)
#
# Manifest format: KEY=VALUE lines, parsed (never `source`d) with a key
# whitelist. PREVIOUS_RELEASE_ID links each release to the one it replaced,
# which is what rollback steps back to.

IMAGE_PREFIX="${IMAGE_PREFIX:-ghcr.io/mahmoodmakhloof/elevator}"
SERVICES=(backend client trader admin)
RELEASE_DIR="${RELEASE_DIR:-.release}"
MANIFEST_KEYS=(RELEASE_ID RELEASE_ENV RELEASE_SHA RELEASE_BRANCH RELEASE_TIME PREVIOUS_RELEASE_ID
  BACKEND_IMAGE CLIENT_IMAGE TRADER_IMAGE ADMIN_IMAGE)

log() { printf '%s\n' "$*"; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit "${DIE_CODE:-1}"
}

# Normalise and validate the environment name. Accepts the legacy tag names
# (prod/test) too. Sets ENVIRONMENT, COMPOSE_FILE, HAS_NGINX,
# HEALTH_ORIGIN.
env_config() {
  case "${1:-}" in
    production | prod)
      ENVIRONMENT=production
      COMPOSE_FILE=docker-compose.yml
      HAS_NGINX=true
      HEALTH_ORIGIN=https://montralift.com
      ;;
    test | staging)
      ENVIRONMENT="test"
      COMPOSE_FILE=docker-compose.staging.yml
      # Staging has no nginx of its own: production's nginx terminates TLS for
      # test.* and must never be reloaded from the staging stack.
      HAS_NGINX=false
      HEALTH_ORIGIN=https://test.montralift.com
      ;;
    *)
      DIE_CODE=64 die "environment must be 'production' or 'test' (got '${1:-}')"
      ;;
  esac
  export COMPOSE_FILE
}

# Branch -> environment (deploy targets). Prints nothing for other branches.
branch_environment() {
  case "${1:-}" in
    master) echo production ;;
    test | develop) echo test ;;
    *) echo "" ;;
  esac
}

is_sha() { [[ "${1:-}" =~ ^[0-9a-f]{40}$ ]]; }
is_release_id() { [[ "${1:-}" =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}$ ]]; }

# compose service name for a logical service
compose_service() {
  case "$1" in
    backend) echo backend ;;
    client) echo frontend-client ;;
    trader) echo frontend-trader ;;
    admin) echo frontend-admin ;;
  esac
}

image_var() { echo "$(echo "$1" | tr '[:lower:]' '[:upper:]')_IMAGE"; }

# An image reference must be pinned by digest AND be the repository for that
# service, so a release can never mix up services or float on a tag.
is_image_ref_for() { # is_image_ref_for <svc> <ref>
  local svc="$1" ref="${2:-}"
  [[ "$ref" =~ ^${IMAGE_PREFIX//./\\.}-${svc}@sha256:[0-9a-f]{64}$ ]]
}

# manifest_load <file>: sets M_<KEY> for whitelisted keys; fails on anything
# malformed. Does not validate semantics (see manifest_validate).
manifest_load() {
  local file="$1" line key value k known
  [ -f "$file" ] || die "manifest not found: $file"
  for k in "${MANIFEST_KEYS[@]}"; do unset "M_$k"; done
  while IFS= read -r line || [ -n "$line" ]; do
    [ -z "$line" ] && continue
    [[ "$line" == \#* ]] && continue
    [[ "$line" =~ ^([A-Z_]+)=([A-Za-z0-9_.:/@+-]*)$ ]] || die "malformed manifest line in $file: $line"
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    known=false
    for k in "${MANIFEST_KEYS[@]}"; do [ "$k" = "$key" ] && known=true; done
    $known || die "unknown key '$key' in $file"
    printf -v "M_$key" '%s' "$value"
  done <"$file"
}

# manifest_validate <file> <environment>: load + check every field.
manifest_validate() {
  local file="$1" env="$2" svc var
  manifest_load "$file"
  is_release_id "${M_RELEASE_ID:-}" || die "$file: bad RELEASE_ID '${M_RELEASE_ID:-}'"
  [ "${M_RELEASE_ENV:-}" = "$env" ] \
    || die "$file: release is for environment '${M_RELEASE_ENV:-}', not '$env' — wrong directory/stack?"
  is_sha "${M_RELEASE_SHA:-}" || die "$file: bad RELEASE_SHA '${M_RELEASE_SHA:-}'"
  if [ -n "${M_PREVIOUS_RELEASE_ID:-}" ]; then
    is_release_id "$M_PREVIOUS_RELEASE_ID" || die "$file: bad PREVIOUS_RELEASE_ID"
  fi
  for svc in "${SERVICES[@]}"; do
    var="M_$(image_var "$svc")"
    is_image_ref_for "$svc" "${!var:-}" \
      || die "$file: $(image_var "$svc") must be ${IMAGE_PREFIX}-${svc}@sha256:<digest> (got '${!var:-}')"
  done
}

# manifest_write <file>: atomically write the current M_* values.
manifest_write() {
  local file="$1" tmp k var
  tmp="$(mktemp "${file}.XXXXXX")"
  {
    echo "# Written by scripts/deploy — do not edit by hand."
    for k in "${MANIFEST_KEYS[@]}"; do
      var="M_$k"
      printf '%s=%s\n' "$k" "${!var:-}"
    done
  } >"$tmp"
  mv -f "$tmp" "$file"
}

new_release_id() { # new_release_id <sha>
  printf '%s-%s\n' "$(date -u +%Y%m%dT%H%M%SZ)" "${1:0:12}"
}

# Keep the newest N history entries.
prune_history() {
  local keep="${1:-30}" dir="$RELEASE_DIR/history"
  [ -d "$dir" ] || return 0
  # Release ids sort chronologically by name.
  find "$dir" -maxdepth 1 -name '*.env' -printf '%f\n' | sort -r | tail -n +"$((keep + 1))" \
    | while IFS= read -r f; do rm -f "$dir/$f"; done
}

# Free disk after a successful deploy. Each deploy pulls four images by
# digest, so every app image on the VPS is untagged (`<none>`) and only
# reachable through its digest: the live release, its rollback target and
# every superseded release look the same to Docker. Superseded ones piled up
# and filled the 72 GB disk twice (2026-08-19, 2026-12-02), making the next
# pull fail. This removes untagged app images EXCEPT the refs given (the live
# release and its rollback target), by id, one at a time. A blanket
# `docker image prune` is deliberately NOT used anywhere in the release
# scripts: it cannot tell the rollback target from a superseded image and
# may delete it while no container uses it. Docker itself refuses images a
# container uses (no -f), and tagged images (rollback-prod, pre-redesign-*,
# ...) are never touched. Non-fatal.
prune_superseded_images() { # prune_superseded_images <keep-ref>...
  local keep=" " ref id repo tag
  for ref in "$@"; do
    [ -n "$ref" ] || continue
    id="$(docker image inspect --format '{{.Id}}' "$ref" 2>/dev/null)" || continue
    [ -n "$id" ] && keep="$keep$id "
  done
  docker images --no-trunc --format '{{.Repository}} {{.Tag}} {{.ID}}' 2>/dev/null |
    while read -r repo tag id; do
      case "$repo" in "$IMAGE_PREFIX"-*) ;; *) continue ;; esac
      [ "$tag" = "<none>" ] || continue
      case "$keep" in *" $id "*) continue ;; esac
      if docker rmi "$id" >/dev/null 2>&1; then log "pruned superseded image ${id#sha256:}"; fi
    done
  return 0
}

# Compose project name of $COMPOSE_FILE, as `docker compose` derives it:
# COMPOSE_PROJECT_NAME, else the file's top-level `name:`, else the checkout
# directory's name (lower-cased, only [a-z0-9_-]). Scopes cleanup to this
# stack so a deploy never prunes another stack's containers on the same host
# (production and staging share the VPS).
compose_project() {
  local name="${COMPOSE_PROJECT_NAME:-}"
  if [ -z "$name" ] && [ -f "$COMPOSE_FILE" ]; then
    name="$(sed -n 's/^name:[[:space:]]*["'\'']\{0,1\}\([A-Za-z0-9_-]*\).*/\1/p' "$COMPOSE_FILE" | head -1)"
  fi
  if [ -z "$name" ]; then
    name="$(basename "$(pwd)" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')"
  fi
  printf '%s\n' "$name"
}

# More disk after the superseded images are gone (non-fatal, never touches an
# image, a volume or a running container):
#   - build cache older than a week (only exists if something built on the VPS),
#   - THIS stack's containers that exited more than a day ago (one-off
#     `compose run`s), filtered by the compose project label.
# No `docker image prune` here: digest-pulled images are untagged, so a prune
# could take the rollback target with it (see prune_superseded_images, which
# already removes every superseded app image and keeps the rollback refs).
# Then logs the disk usage and warns at DISK_WARN_PCT (default 85).
free_disk() {
  local project pct
  project="$(compose_project)"
  docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true
  if [ -n "$project" ]; then
    docker container prune -f --filter "until=24h" --filter "label=com.docker.compose.project=$project" >/dev/null 2>&1 || true
  fi
  pct="$(df -P / 2>/dev/null | awk 'NR==2 { gsub("%", "", $5); print $5 }')"
  if [ -n "$pct" ]; then
    log "disk usage after cleanup: ${pct}%"
    if [ "$pct" -ge "${DISK_WARN_PCT:-85}" ]; then
      warn "disk is ${pct}% full — check \`docker system df\` and /var/backups (see docs/OPERATIONS.md)"
      if [ -n "${GITHUB_ACTIONS:-}${CI:-}" ]; then echo "::warning::VPS disk is ${pct}% full"; fi
    fi
  fi
  return 0
}

compose() { docker compose -f "$COMPOSE_FILE" "$@"; }

# Export BACKEND_IMAGE etc. from M_* so every `docker compose` call resolves
# the exact pinned images (compose falls back to :$TAG only when unset).
export_release_images() {
  local svc var
  for svc in "${SERVICES[@]}"; do
    var="$(image_var "$svc")"
    local mv="M_$var"
    export "$var=${!mv}"
  done
}

# Serialise every release operation on this checkout (deploy, rollback,
# manual runs). GitHub's concurrency group covers workflow runs; this lock
# also covers an operator running a script by hand at the same time.
take_lock() {
  mkdir -p "$RELEASE_DIR"
  if command -v flock >/dev/null 2>&1; then
    exec 9>"$RELEASE_DIR/lock"
    flock -w "${LOCK_WAIT_SECONDS:-600}" 9 || die "another deploy/rollback holds $RELEASE_DIR/lock"
  fi
}

# Wait until the backend's readiness endpoint answers ok/degraded (HTTP 200).
# Probed from inside the container: staging publishes no host port.
wait_backend_ready() {
  local attempts="${READY_ATTEMPTS:-30}" interval="${READY_INTERVAL:-10}" i body status
  for i in $(seq 1 "$attempts"); do
    if body="$(compose exec -T backend wget -q -T 5 -O - --header="Origin: $HEALTH_ORIGIN" \
      http://127.0.0.1:4422/api/v1/health/readiness 2>/dev/null)"; then
      status="$(printf '%s' "$body" | sed -n 's/.*"status":"\([a-z]*\)".*/\1/p')"
      case "$status" in
        ok)
          log "backend ready (status ok)"
          return 0
          ;;
        degraded)
          warn "backend is up but DEGRADED (an optional dependency or the cabin catalog is missing) — check /api/v1/health/readiness/details as an admin"
          [ -n "${GITHUB_ACTIONS:-}${CI:-}" ] && echo "::warning::backend readiness is degraded"
          return 0
          ;;
      esac
    fi
    log "waiting for backend readiness ($i/$attempts)..."
    sleep "$interval"
  done
  return 1
}

# Each frontend must answer HTTP from inside its container.
check_frontends() {
  local attempts="${READY_ATTEMPTS:-30}" interval="${READY_INTERVAL:-10}" svc path i ok
  for svc in frontend-client frontend-trader frontend-admin; do
    path=/
    [ "$svc" = frontend-admin ] && path=/healthz
    ok=false
    for i in $(seq 1 "$attempts"); do
      if compose exec -T "$svc" wget -q -T 5 --spider "http://127.0.0.1:3000$path" >/dev/null 2>&1; then
        ok=true
        break
      fi
      log "waiting for $svc ($i/$attempts)..."
      sleep "$interval"
    done
    $ok || {
      warn "$svc did not answer on :3000$path"
      return 1
    }
    log "$svc answers HTTP"
  done
}

reload_nginx_if_owned() {
  if [ "$HAS_NGINX" = true ]; then
    # `nginx -t` first: a bad config makes `nginx -s reload` keep the old
    # config and exit 0, so the deploy would look green while new rules
    # silently never applied.
    compose exec -T nginx nginx -t || return 1
    compose exec -T nginx nginx -s reload || return 1
  else
    log "no nginx in the $ENVIRONMENT stack; skipping reload"
  fi
}
