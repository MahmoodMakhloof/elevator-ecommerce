#!/usr/bin/env bash
# Deploy gate: decides whether this workflow run may deploy, and where.
# Runs on the GitHub runner (deploy.yml, job "gate" and again right before
# the VPS is touched). Talks to GitHub only through `gh api` (shimmed in
# tests: scripts/deploy/tests/).
#
# Inputs (environment):
#   EVENT_NAME     workflow_run | workflow_dispatch
#   REPO           owner/name (github.repository)
#   workflow_run:  WR_CONCLUSION, WR_EVENT, WR_HEAD_BRANCH, WR_HEAD_SHA, WR_HEAD_REPO
#   workflow_dispatch: REF_NAME (branch), SHA
#   CI_WORKFLOW    CI workflow file name (default ci.yml)
#   MODE           decide (default) | recheck  (recheck = only the stale-SHA test)
#
# Output: key=value lines on stdout (and appended to $GITHUB_OUTPUT if set):
#   deploy=true|false  environment=production|test|''  sha=  branch=  reason=
#
# Rules:
#   - only commits that passed the full CI workflow deploy: a CI run for the
#     SAME SHA, triggered by a push to the same branch, concluded "success".
#     failure / cancelled / timed_out / skipped / still running => no deploy;
#   - only pushes from this repository (never pull_request runs, never forks);
#   - only master (production) and test/develop (test/staging);
#   - stale: if the branch head has moved past the SHA, a newer commit
#     supersedes it — skip, so an older run finishing late can never
#     overwrite a newer release.
#   A skipped workflow_run (and a superseded recheck) is a normal outcome
#   (exit 0, deploy=false). API errors exit non-zero. A
#   manual dispatch that may not deploy fails (exit 1) so the operator sees it.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/deploy/lib.sh
. "$SCRIPT_DIR/lib.sh"

CI_WORKFLOW="${CI_WORKFLOW:-ci.yml}"
MODE="${MODE:-decide}"

emit() { # emit <deploy> <environment> <sha> <branch> <reason>
  local out
  out="deploy=$1
environment=$2
sha=$3
branch=$4
reason=$5"
  printf '%s\n' "$out"
  if [ -n "${GITHUB_OUTPUT:-}" ]; then printf '%s\n' "$out" >>"$GITHUB_OUTPUT"; fi
  if [ "$1" = true ]; then
    echo "gate: DEPLOY $3 ($4) -> $2: $5" >&2
  else
    echo "gate: no deploy: $5" >&2
  fi
}

skip() { # skip <reason> <sha> <branch>   (no deploy; fail only for manual runs)
  emit false "" "${2:-}" "${3:-}" "$1"
  # A manual run that may not deploy fails so the operator sees it. In
  # recheck mode "superseded" is a normal outcome (deploy=false, exit 0).
  if [ "${EVENT_NAME:-}" = workflow_dispatch ] && [ "$MODE" = decide ]; then exit 1; fi
  exit 0
}

branch_head() { # current tip of the branch on GitHub
  gh api "repos/$REPO/git/ref/heads/$1" --jq '.object.sha'
}

# Conclusion of the newest CI run for <sha> pushed to <branch>, or "none" /
# "in_progress".
ci_conclusion_for() {
  local sha="$1" branch="$2" row
  row="$(gh api "repos/$REPO/actions/workflows/$CI_WORKFLOW/runs?head_sha=$sha&event=push&branch=$branch&per_page=20" \
    --jq '[.workflow_runs[] | select(.head_sha == "'"$sha"'")] | sort_by(.created_at) | last | if . == null then "none" else "\(.status) \(.conclusion // "")" end')"
  case "$row" in
    none | "") echo none ;;
    "completed "*) echo "${row#completed }" ;;
    *) echo in_progress ;;
  esac
}

main() {
  [ -n "${REPO:-}" ] || die "REPO is required"
  local sha branch conclusion env head

  case "${EVENT_NAME:-}" in
    workflow_run)
      sha="${WR_HEAD_SHA:-}"
      branch="${WR_HEAD_BRANCH:-}"
      if [ "$MODE" = decide ]; then
        [ "${WR_EVENT:-}" = push ] || skip "CI run was triggered by '${WR_EVENT:-}', not a push" "$sha" "$branch"
        [ "${WR_HEAD_REPO:-}" = "$REPO" ] || skip "CI run is for another repository (${WR_HEAD_REPO:-unknown})" "$sha" "$branch"
        conclusion="${WR_CONCLUSION:-}"
      fi
      ;;
    workflow_dispatch)
      sha="${SHA:-}"
      branch="${REF_NAME:-}"
      ;;
    *) die "unsupported EVENT_NAME '${EVENT_NAME:-}'" ;;
  esac

  is_sha "$sha" || skip "invalid SHA '$sha'" "$sha" "$branch"
  env="$(branch_environment "$branch")"
  [ -n "$env" ] || skip "branch '$branch' does not deploy (only master, test, develop)" "$sha" "$branch"

  if [ "$MODE" = decide ]; then
    if [ "$EVENT_NAME" = workflow_dispatch ]; then
      conclusion="$(ci_conclusion_for "$sha" "$branch")"
    fi
    case "$conclusion" in
      success) ;;
      none) skip "no CI run found for $sha on $branch — CI must pass before deploying" "$sha" "$branch" ;;
      in_progress) skip "CI for $sha is still running; deploy runs automatically when it passes" "$sha" "$branch" ;;
      *) skip "CI for $sha concluded '$conclusion'" "$sha" "$branch" ;;
    esac
  fi

  head="$(branch_head "$branch")" || die "could not read the head of $branch"
  if [ "$head" != "$sha" ]; then
    skip "stale: $branch is now at ${head:0:12}; ${sha:0:12} is superseded by a newer commit" "$sha" "$branch"
  fi

  emit true "$env" "$sha" "$branch" "CI passed for $sha and it is the head of $branch"
}

main "$@"
