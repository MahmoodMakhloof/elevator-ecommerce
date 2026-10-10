#!/usr/bin/env bash
# Release planning on the GitHub runner (deploy.yml).
#
#   plan.sh plan <environment> <head-sha> <current-manifest-file>
#     Decide which images to build. The base is the release that is actually
#     DEPLOYED (the VPS manifest), not the previous push: a commit whose CI
#     failed was never deployed, so its changes must still be built with the
#     next one. Services with no change since the deployed SHA reuse the
#     deployed image (pinned by digest). Everything is rebuilt when there is
#     no manifest yet, the deployed SHA is unknown here, or FORCE_REBUILD=true
#     / a .trigger-rebuild file is present.
#     Outputs: expect_current, base_sha, build_<svc>, current_<svc>_image
#
#   plan.sh assemble <environment>
#     Combine freshly built digests (BUILT_<SVC>_DIGEST) with the reused refs
#     (CURRENT_<SVC>_IMAGE) into the final pinned refs; refuses if any service
#     ends up without one. Outputs: <svc>_image
#
# Outputs go to stdout as key=value and to $GITHUB_OUTPUT when set.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deploy/lib.sh
. "$SCRIPT_DIR/lib.sh"

out() {
  printf '%s=%s\n' "$1" "$2"
  if [ -n "${GITHUB_OUTPUT:-}" ]; then printf '%s=%s\n' "$1" "$2" >>"$GITHUB_OUTPUT"; fi
}

path_prefix() {
  case "$1" in
    backend) echo backend/ ;;
    client) echo frontend-client/ ;;
    trader) echo frontend-trader/ ;;
    admin) echo frontend-admin/ ;;
  esac
}

cmd_plan() {
  local env="$1" head="$2" manifest="$3" svc var changed="" all=false reason=""
  env_config "$env"
  is_sha "$head" || die "head SHA must be a full SHA"

  if [ ! -s "$manifest" ]; then
    all=true
    reason="no release manifest on the VPS yet"
    out expect_current none
    out base_sha ""
  else
    # A manifest from the wrong stack or a malformed one stops the deploy:
    # guessing what is deployed is how mismatched releases happen.
    manifest_validate "$manifest" "$ENVIRONMENT"
    out expect_current "$M_RELEASE_ID"
    out base_sha "$M_RELEASE_SHA"
    if ! git cat-file -e "${M_RELEASE_SHA}^{commit}" 2>/dev/null; then
      all=true
      reason="deployed SHA $M_RELEASE_SHA is not in this repository's history (force-push?)"
    else
      changed="$(git diff --name-only "$M_RELEASE_SHA" "$head")"
    fi
  fi

  if [ "${FORCE_REBUILD:-false}" = true ]; then
    all=true
    reason="rebuild requested"
  elif [ -f .trigger-rebuild ]; then
    all=true
    reason=".trigger-rebuild present"
  fi
  [ -n "$reason" ] && echo "plan: rebuilding every image: $reason" >&2

  for svc in "${SERVICES[@]}"; do
    var="M_$(image_var "$svc")"
    if $all || printf '%s\n' "$changed" | grep -q "^$(path_prefix "$svc")"; then
      out "build_$svc" true
      out "current_${svc}_image" ""
    else
      out "build_$svc" false
      out "current_${svc}_image" "${!var}"
    fi
  done
}

cmd_assemble() {
  env_config "$1"
  local svc up digest cur ref dv cv
  for svc in "${SERVICES[@]}"; do
    up="$(echo "$svc" | tr '[:lower:]' '[:upper:]')"
    dv="BUILT_${up}_DIGEST"
    cv="CURRENT_${up}_IMAGE"
    digest="${!dv:-}"
    cur="${!cv:-}"
    if [ -n "$digest" ]; then
      [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || die "built digest for $svc is malformed: $digest"
      ref="${IMAGE_PREFIX}-${svc}@${digest}"
    else
      ref="$cur"
    fi
    is_image_ref_for "$svc" "$ref" \
      || die "no pinned image for $svc (built digest '${digest}', deployed '${cur}') — refusing to deploy a partial release"
    out "${svc}_image" "$ref"
  done
}

case "${1:-}" in
  plan)
    [ $# -eq 4 ] || DIE_CODE=64 die "usage: plan.sh plan <environment> <head-sha> <manifest-file>"
    cmd_plan "$2" "$3" "$4"
    ;;
  assemble)
    [ $# -eq 2 ] || DIE_CODE=64 die "usage: plan.sh assemble <environment>"
    cmd_assemble "$2"
    ;;
  *) DIE_CODE=64 die "usage: plan.sh plan|assemble ..." ;;
esac
