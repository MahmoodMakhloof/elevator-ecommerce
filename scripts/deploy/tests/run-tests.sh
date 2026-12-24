#!/usr/bin/env bash
# Tests for the release scripts: gate.sh, plan.sh, deploy-release.sh,
# rollback.sh, vps.sh (incl. env-script and storage-script), http-check.sh
# and the check-migrations.sh guard.
#
#   scripts/deploy/tests/run-tests.sh
#
# Hermetic: `docker`, `gh`, `curl` and `sleep` are PATH shims (tests/shims);
# `git` is a logging pass-through to the real git operating on throwaway
# sandbox repositories under a temp dir. Nothing touches a daemon, a
# registry, GitHub or a server.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
REAL_GIT="$(command -v git)"
export REAL_GIT
TMP_ROOT="$(mktemp -d)"
trap 'rm -rf "$TMP_ROOT"' EXIT
export PATH="$HERE/shims:$PATH"
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.invalid GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.invalid
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
unset GITHUB_OUTPUT GITHUB_ACTIONS CI || true
export READY_ATTEMPTS=3 READY_INTERVAL=0 PULL_ATTEMPTS=2 PULL_RETRY_SLEEP=0 LOCK_WAIT_SECONDS=5

PASS=0
FAIL=0
CURRENT=""
fail() {
  echo "    FAIL: $*"
  CASE_OK=false
}
assert_eq() { [ "$1" = "$2" ] || fail "${3:-} expected '$2', got '$1'"; }
assert_has() { grep -qE -- "$2" "$1" || fail "expected /$2/ in $(basename "$1")"; }
assert_lacks() { ! grep -qE -- "$2" "$1" || fail "did not expect /$2/ in $(basename "$1")"; }
assert_before() { # assert_before <file> <re1> <re2>: first re1 line < first re2 line
  local a b
  a="$(grep -nE -- "$2" "$1" | head -1 | cut -d: -f1)"
  b="$(grep -nE -- "$3" "$1" | head -1 | cut -d: -f1)"
  if [ -z "$a" ] || [ -z "$b" ] || [ "$a" -ge "$b" ]; then fail "expected /$2/ (line ${a:-none}) before /$3/ (line ${b:-none})"; fi
}
start() {
  CURRENT="$1"
  CASE_OK=true
  T="$(mktemp -d "$TMP_ROOT/case.XXXX")"
  export SHIM_LOG="$T/calls.log" SHIM_STATE="$T/state"
  mkdir -p "$SHIM_STATE"
  : >"$SHIM_LOG"
  unset SHIM_MYSQL_RUNNING SHIM_MIGRATE_RC SHIM_UP_RC SHIM_READINESS_BODY SHIM_READINESS_RC \
    SHIM_FRONTEND_RC SHIM_NGINX_RC SHIM_UPLOADS_RC SHIM_BRANCH_HEAD SHIM_CI_ROW FORCE_REBUILD \
    SHIM_S3_READY_RC SHIM_S3_ENV_RC SHIM_MIGRATOR_RC SHIM_COPY_RC SHIM_STORAGE_REQUIRED || true
}
finish() {
  if $CASE_OK; then
    PASS=$((PASS + 1))
    echo "ok   - $CURRENT"
  else
    FAIL=$((FAIL + 1))
    echo "FAIL - $CURRENT"
    echo "    --- calls:"
    sed 's/^/    | /' "$SHIM_LOG" | tail -40
    [ -f "$T/out" ] && { echo "    --- output:"; sed 's/^/    | /' "$T/out" | tail -40; }
  fi
}

ref() { # ref <svc> <hexchar>
  printf 'ghcr.io/mahmoodmakhloof/elevator-%s@sha256:%s' "$1" "$(printf "%064d" 0 | tr 0 "$2")"
}

# A sandbox "VPS checkout": origin (bare) + clone, two commits A and B whose
# compose files carry different COMPOSE_MARKs, with the release scripts under
# test committed in both.
make_vps() {
  local origin="$T/origin.git" seed="$T/seed"
  git init -q --bare "$origin"
  git init -q -b master "$seed"
  mkdir -p "$seed/scripts/deploy"
  cp "$REPO/scripts/deploy/lib.sh" "$REPO/scripts/deploy/deploy-release.sh" "$seed/scripts/deploy/"
  cp "$REPO/scripts/rollback.sh" "$seed/scripts/"
  for v in A B; do
    printf '# COMPOSE_MARK=prod-%s\nservices: {}\n' "$v" >"$seed/docker-compose.yml"
    printf '# COMPOSE_MARK=staging-%s\nservices: {}\n' "$v" >"$seed/docker-compose.staging.yml"
    printf '.release/\n' >"$seed/.gitignore"
    git -C "$seed" add -A
    git -C "$seed" commit -q -m "release $v"
    eval "SHA_$v=\$(git -C \"\$seed\" rev-parse HEAD)"
  done
  git -C "$seed" push -q "$origin" master
  git clone -q "$origin" "$T/vps"
  VPS="$T/vps"
  git -C "$VPS" checkout -q --detach "$SHA_A"
  mkdir -p "$VPS/.release/history"
}

write_manifest() { # write_manifest <file> <id> <env> <sha> <prev-id> <hexchar>
  cat >"$1" <<EOF
RELEASE_ID=$2
RELEASE_ENV=$3
RELEASE_SHA=$4
RELEASE_BRANCH=master
RELEASE_TIME=2026-10-01T00:00:00Z
PREVIOUS_RELEASE_ID=$5
BACKEND_IMAGE=$(ref backend "$6")
CLIENT_IMAGE=$(ref client "$6")
TRADER_IMAGE=$(ref trader "$6")
ADMIN_IMAGE=$(ref admin "$6")
EOF
}

ID_A="20261001T000000Z-aaaaaaaaaaaa"
ID_B="20261002T000000Z-bbbbbbbbbbbb"

deploy_b() { # deploy_b <env> <expect> [extra args...]  (checkout already at B)
  local env="$1" expect="$2"
  shift 2
  (cd "$VPS" && ./scripts/deploy/deploy-release.sh --env "$env" --sha "$SHA_B" --branch master \
    --expect-current "$expect" --prev-head "$SHA_A" \
    --backend-image "$(ref backend b)" --client-image "$(ref client b)" \
    --trader-image "$(ref trader b)" --admin-image "$(ref admin b)" "$@") >"$T/out" 2>&1
}

###########################################################################
echo "# deploy-release.sh"

start "production first deploy: pull, migrate with new image, then up; nginx; readiness; manifest"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
for s in backend client trader admin; do ref "$s" b; echo; done >"$SHIM_STATE/missing"
deploy_b production none
assert_eq "$?" 0 "exit"
L="$SHIM_LOG"
assert_has "$L" "docker pull $(ref backend b)"
assert_has "$L" "cmd=\[run --rm -T backend npx prisma migrate deploy\] backend=$(ref backend b)"
assert_before "$L" "docker pull $(ref admin b)" "prisma migrate deploy"
assert_before "$L" "prisma migrate deploy" "cmd=\[up -d\]"
assert_has "$L" "file=docker-compose.yml mark=prod-B cmd=\[up -d\] backend=$(ref backend b) client=$(ref client b)"
assert_has "$L" "exec -T nginx nginx -t"
assert_before "$L" "cmd=\[up -d\]" "docker images --no-trunc"
# Never a blanket image prune: digest-pulled images are untagged, so it
# could delete the rollback target. prune_superseded_images keeps it.
assert_lacks "$L" "docker (image|system) prune"
assert_has "$L" "docker builder prune -f --filter until=168h"
assert_has "$L" "docker container prune -f --filter until=24h --filter label=com.docker.compose.project=vps$"
assert_before "$L" "docker container prune" "docker pull"  # free_disk runs before the pull too (a full disk fails the pull)
assert_has "$L" "cmd=\[run --rm -T --no-deps --entrypoint sh backend -c .*deploy-write-check.*\] backend=$(ref backend b)"
assert_before "$L" "deploy-write-check" "cmd=\[up -d\]"
assert_has "$T/out" "uploads volumes writable"
assert_has "$T/out" "disk usage after cleanup"
assert_before "$L" "nginx -t" "nginx -s reload"
assert_has "$L" "exec -T backend wget .*health/readiness"
assert_has "$L" "exec -T frontend-admin wget .*healthz"
assert_has "$VPS/.release/current.env" "^RELEASE_ENV=production$"
assert_has "$VPS/.release/current.env" "^RELEASE_SHA=$SHA_B$"
assert_has "$VPS/.release/current.env" "^PREVIOUS_RELEASE_ID=$"
assert_has "$VPS/.release/current.env" "^ADMIN_IMAGE=$(ref admin b)$"
assert_eq "$(find "$VPS/.release/history" -name "*.env" | wc -l | tr -d ' ')" 1 "history entries"
finish

start "staging deploy: staging compose file, never touches nginx, links previous release, --no-deps on live DB"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" test "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_MYSQL_RUNNING=1
deploy_b test "$ID_A"
assert_eq "$?" 0 "exit"
assert_has "$SHIM_LOG" "file=docker-compose.staging.yml mark=staging-B cmd=\[up -d\]"
assert_lacks "$SHIM_LOG" "file=docker-compose.yml "
assert_lacks "$SHIM_LOG" "nginx"
assert_has "$SHIM_LOG" "cmd=\[run --rm -T --no-deps backend npx prisma migrate deploy\]"
assert_has "$VPS/.release/current.env" "^PREVIOUS_RELEASE_ID=$ID_A$"
assert_has "$VPS/.release/current.env" "^RELEASE_ENV=test$"
assert_has "$SHIM_LOG" "docker container prune .*--filter label=com.docker.compose.project=vps$"
finish

start "uploads volume not writable: clear warning before the swap, deploy still proceeds"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_UPLOADS_RC=3
deploy_b production none
assert_eq "$?" 0 "exit"
assert_has "$T/out" "UPLOADS NOT WRITABLE by the backend user .*/app/private-uploads"
assert_has "$T/out" "READINESS_STORAGE_REQUIRED"
assert_has "$T/out" "chown -R 1000:1000 /app/uploads /app/private-uploads"
assert_has "$SHIM_LOG" "cmd=\[up -d\]"
finish

start "compose_project: COMPOSE_PROJECT_NAME, then the file's name:, then the directory"
(
  d="$T/My.Stack Dir"
  mkdir -p "$d" && cd "$d" || exit 1
  # shellcheck source=SCRIPTDIR/../lib.sh
  . "$REPO/scripts/deploy/lib.sh"
  COMPOSE_FILE=docker-compose.staging.yml
  printf 'services: {}\n' >"$COMPOSE_FILE"
  echo "dir=$(compose_project)"
  printf '# x\nname: elevator-test\nservices: {}\n' >"$COMPOSE_FILE"
  echo "name=$(compose_project)"
  printf "name: 'quoted_one'\n" >"$COMPOSE_FILE"
  echo "quoted=$(compose_project)"
  export COMPOSE_PROJECT_NAME=override
  echo "env=$(compose_project)"
) >"$T/out" 2>&1
assert_has "$T/out" "^dir=mystackdir$"
assert_has "$T/out" "^name=elevator-test$"
assert_has "$T/out" "^quoted=quoted_one$"
assert_has "$T/out" "^env=override$"
finish

start "migration failure: no container replaced, manifest unchanged, checkout restored"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_MIGRATE_RC=1
deploy_b production "$ID_A"
assert_eq "$?" 1 "exit"
assert_lacks "$SHIM_LOG" "cmd=\[up -d"
assert_lacks "$SHIM_LOG" "nginx"
assert_has "$T/out" "MIGRATION FAILED"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_A$"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_A" "checkout after failure"
finish

start "pull failure: nothing changed, checkout restored"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
ref trader b >"$SHIM_STATE/missing"
echo >>"$SHIM_STATE/missing"
ref trader b >"$SHIM_STATE/pull_fail"
deploy_b production "$ID_A"
assert_eq "$?" 1 "exit"
assert_lacks "$SHIM_LOG" "migrate deploy"
assert_lacks "$SHIM_LOG" "cmd=\[up"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_A" "checkout after failure"
finish

start "deployed release changed since planning (--expect-current mismatch): refuse, restore"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
deploy_b production none
assert_eq "$?" 1 "exit"
assert_has "$T/out" "another deploy/rollback ran in between"
assert_lacks "$SHIM_LOG" "docker pull"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_A" "checkout"
finish

start "checkout is not the release SHA: refuse (no mixing config and images)"
make_vps
deploy_b production none # HEAD is still A
assert_eq "$?" 1 "exit"
assert_has "$T/out" "expected the release SHA"
assert_lacks "$SHIM_LOG" "docker pull"
finish

start "image pinned by tag, or another service's repository: usage error 64"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
(cd "$VPS" && ./scripts/deploy/deploy-release.sh --env production --sha "$SHA_B" --branch master \
  --expect-current none --backend-image ghcr.io/mahmoodmakhloof/elevator-backend:prod \
  --client-image "$(ref client b)" --trader-image "$(ref trader b)" --admin-image "$(ref admin b)") >"$T/out" 2>&1
assert_eq "$?" 64 "exit (tag)"
(cd "$VPS" && ./scripts/deploy/deploy-release.sh --env production --sha "$SHA_B" --branch master \
  --expect-current none --backend-image "$(ref client b)" \
  --client-image "$(ref client b)" --trader-image "$(ref trader b)" --admin-image "$(ref admin b)") >"$T/out" 2>&1
assert_eq "$?" 64 "exit (wrong repo)"
(cd "$VPS" && ./scripts/deploy/deploy-release.sh --env prodution --sha "$SHA_B") >"$T/out" 2>&1
assert_eq "$?" 64 "exit (bad env)"
assert_lacks "$SHIM_LOG" "docker pull"
finish

start "backend never ready (503): fails after the swap, manifest names the new release, rollback hint"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_READINESS_RC=8
deploy_b production "$ID_A"
assert_eq "$?" 1 "exit"
assert_has "$T/out" "rollback.sh production"
assert_has "$VPS/.release/current.env" "^RELEASE_SHA=$SHA_B$"
assert_has "$VPS/.release/current.env" "^PREVIOUS_RELEASE_ID=$ID_A$"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_B" "checkout stays on the serving release"
finish

start "degraded readiness (e.g. cabin catalog missing) passes with a warning"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_READINESS_BODY='{"status":"degraded"}'
deploy_b production none
assert_eq "$?" 0 "exit"
assert_has "$T/out" "DEGRADED"
finish

start "a frontend not answering fails the deploy"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_FRONTEND_RC=1
deploy_b production none
assert_eq "$?" 1 "exit"
assert_has "$T/out" "frontend"
finish

start "nginx -t failure fails a production deploy"
make_vps
git -C "$VPS" checkout -q --detach "$SHA_B"
export SHIM_NGINX_RC=1
deploy_b production none
assert_eq "$?" 1 "exit"
assert_lacks "$SHIM_LOG" "nginx -s reload"
finish

start "staging manifest found in the production directory: refuse"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" test "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
deploy_b production "$ID_A"
assert_eq "$?" 1 "exit"
assert_has "$T/out" "wrong directory"
assert_lacks "$SHIM_LOG" "docker pull"
finish

###########################################################################
echo "# rollback.sh"

setup_rollback() { # setup_rollback <env>: current = B (previous A)
  make_vps
  write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" "$1" "$SHA_A" "" a
  write_manifest "$VPS/.release/history/$ID_B.env" "$ID_B" "$1" "$SHA_B" "$ID_A" b
  cp "$VPS/.release/history/$ID_B.env" "$VPS/.release/current.env"
  git -C "$VPS" checkout -q --detach "$SHA_B"
}
rollback() { (cd "$VPS" && ./scripts/rollback.sh "$@") >"$T/out" 2>&1; }

start "production rollback restores A's compose/config AND A's images, nginx reload, readiness via exec"
setup_rollback production
rollback production
assert_eq "$?" 0 "exit"
L="$SHIM_LOG"
for s in backend client trader admin; do assert_has "$L" "docker image inspect $(ref $s a)"; done
assert_before "$L" "docker image inspect $(ref admin a)" "git checkout --force --detach $SHA_A"
assert_before "$L" "git checkout --force --detach $SHA_A" "cmd=\[up -d\]"
# The compose file used is A's (changed compose config is restored too).
assert_has "$L" "file=docker-compose.yml mark=prod-A cmd=\[up -d\] backend=$(ref backend a) client=$(ref client a) trader=$(ref trader a) admin=$(ref admin a)"
assert_lacks "$L" "mark=prod-B cmd=\[up"
assert_has "$L" "exec -T nginx nginx -t"
assert_has "$L" "exec -T backend wget .*readiness"
assert_lacks "$L" "^curl"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_A$"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_A" "checkout"
assert_has "$VPS/.release/rollback.log" "$ID_B -> $ID_A"
finish

start "staging rollback: staging compose + project file, no nginx, no host port probe"
setup_rollback test
rollback test
assert_eq "$?" 0 "exit"
assert_has "$SHIM_LOG" "file=docker-compose.staging.yml mark=staging-A cmd=\[up -d\] backend=$(ref backend a)"
assert_lacks "$SHIM_LOG" "file=docker-compose.yml "
assert_lacks "$SHIM_LOG" "nginx"
assert_lacks "$SHIM_LOG" "^curl"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_A$"
finish

start "legacy argument 'prod' still means production; unknown env is a usage error"
setup_rollback production
rollback prod
assert_eq "$?" 0 "exit (prod)"
rollback foo
assert_eq "$?" 64 "exit (foo)"
finish

start "missing image that cannot be pulled: refuse the WHOLE rollback, nothing changed"
setup_rollback production
ref trader a >"$SHIM_STATE/missing"
ref trader a >"$SHIM_STATE/pull_fail"
rollback production
assert_eq "$?" 2 "exit"
assert_has "$T/out" "refusing to roll back"
assert_has "$T/out" "trader"
assert_lacks "$SHIM_LOG" "git checkout"
assert_lacks "$SHIM_LOG" "cmd=\[up"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_B$"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_B" "checkout"
finish

start "missing image that CAN be pulled by digest: rollback proceeds"
setup_rollback production
ref client a >"$SHIM_STATE/missing"
rollback production
assert_eq "$?" 0 "exit"
assert_has "$SHIM_LOG" "docker pull $(ref client a)"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_A$"
finish

start "running production rollback in the staging directory: refuse"
setup_rollback test
rollback production
assert_eq "$?" 2 "exit"
assert_has "$T/out" "wrong directory"
assert_lacks "$SHIM_LOG" "cmd=\[up"
finish

start "no manifest (never deployed by the release scripts): refuse"
make_vps
rollback production
assert_eq "$?" 2 "exit"
assert_has "$T/out" "no release manifest"
finish

start "no previous release recorded: refuse"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
rollback production
assert_eq "$?" 2 "exit"
assert_has "$T/out" "no previous release"
finish

start "target commit not available: refuse before changing anything"
setup_rollback production
sed -i "s/^RELEASE_SHA=.*/RELEASE_SHA=$(printf '%040d' 0 | tr 0 c)/" "$VPS/.release/history/$ID_A.env"
rollback production
assert_eq "$?" 2 "exit"
assert_has "$T/out" "not available"
assert_lacks "$SHIM_LOG" "cmd=\[up"
finish

start "tampered manifest (image pinned by tag) is rejected"
setup_rollback production
sed -i "s|^CLIENT_IMAGE=.*|CLIENT_IMAGE=ghcr.io/mahmoodmakhloof/elevator-client:prod|" "$VPS/.release/history/$ID_A.env"
rollback production
assert_eq "$?" 2 "exit"
assert_lacks "$SHIM_LOG" "cmd=\[up"
finish

start "--to picks an explicit release; a second rollback steps further back"
make_vps
ID_C="20261003T000000Z-cccccccccccc"
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
write_manifest "$VPS/.release/history/$ID_B.env" "$ID_B" production "$SHA_B" "$ID_A" b
write_manifest "$VPS/.release/history/$ID_C.env" "$ID_C" production "$SHA_B" "$ID_B" c
cp "$VPS/.release/history/$ID_C.env" "$VPS/.release/current.env"
git -C "$VPS" checkout -q --detach "$SHA_B"
rollback production
assert_eq "$?" 0 "exit (C->B)"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_B$"
rollback production
assert_eq "$?" 0 "exit (B->A)"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_A$"
rollback production --to "$ID_C"
assert_eq "$?" 0 "exit (--to C)"
assert_has "$VPS/.release/current.env" "^RELEASE_ID=$ID_C$"
finish

start "backend not ready after rollback: exit 1"
setup_rollback production
export SHIM_READINESS_RC=8
rollback production
assert_eq "$?" 1 "exit"
finish

###########################################################################
echo "# gate.sh"

S1="$(printf '%040d' 0 | tr 0 1)"
S2="$(printf '%040d' 0 | tr 0 2)"
gate() { (cd "$REPO" && env REPO=o/r "$@" scripts/deploy/gate.sh) >"$T/out" 2>&1; }
wr() { # wr <conclusion> <branch> [event] [head_repo] [branch_head]
  SHIM_BRANCH_HEAD="${5:-$S1}" gate EVENT_NAME=workflow_run WR_CONCLUSION="$1" WR_HEAD_BRANCH="$2" \
    WR_EVENT="${3:-push}" WR_HEAD_REPO="${4:-o/r}" WR_HEAD_SHA="$S1"
}

start "workflow_run: CI success on master head -> deploy production"
wr success master
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^deploy=true$"
assert_has "$T/out" "^environment=production$"
assert_has "$T/out" "^sha=$S1$"
finish

start "workflow_run: test and develop both deploy to the test environment"
wr success test
assert_has "$T/out" "^environment=test$"
wr success develop
assert_has "$T/out" "^environment=test$"
finish

for c in failure cancelled timed_out skipped action_required startup_failure; do
  start "workflow_run: CI $c -> no deploy (exit 0)"
  wr "$c" master
  assert_eq "$?" 0 "exit"
  assert_has "$T/out" "^deploy=false$"
  assert_has "$T/out" "^environment=$"
  finish
done

start "workflow_run: stale SHA (branch moved on) -> no deploy"
wr success master push o/r "$S2"
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^deploy=false$"
assert_has "$T/out" "stale"
finish

start "workflow_run: pull_request CI run, even on a branch named master -> no deploy"
wr success master pull_request
assert_has "$T/out" "^deploy=false$"
finish

start "workflow_run: run from a fork -> no deploy"
wr success master push evil/r
assert_has "$T/out" "^deploy=false$"
finish

start "workflow_run: other branch -> no deploy"
wr success feature/x
assert_has "$T/out" "^deploy=false$"
finish

disp() { # disp <ci-row> <branch> [branch_head]
  SHIM_CI_ROW="$1" SHIM_BRANCH_HEAD="${3:-$S1}" gate EVENT_NAME=workflow_dispatch REF_NAME="$2" SHA="$S1"
}

start "dispatch: CI succeeded for this SHA -> deploy"
disp "completed success" master
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^deploy=true$"
assert_has "$SHIM_LOG" "head_sha=$S1&event=push&branch=master"
finish

start "dispatch: CI failed / cancelled / running / missing -> refuse loudly (exit 1)"
for row in "completed failure" "completed cancelled" "in_progress " "queued " none; do
  disp "$row" master
  assert_eq "$?" 1 "exit for '$row'"
  assert_has "$T/out" "^deploy=false$"
done
finish

start "dispatch: stale SHA -> refuse"
disp "completed success" master "$S2"
assert_eq "$?" 1 "exit"
assert_has "$T/out" "stale"
finish

start "recheck mode (as deploy.yml runs it): superseded -> deploy=false exit 0; API error -> exit 1"
SHIM_BRANCH_HEAD="$S2" gate MODE=recheck EVENT_NAME=workflow_dispatch REF_NAME=master SHA="$S1"
assert_eq "$?" 0 "exit (superseded)"
assert_has "$T/out" "^deploy=false$"
SHIM_BRANCH_HEAD="$S1" gate MODE=recheck EVENT_NAME=workflow_dispatch REF_NAME=master SHA="$S1"
assert_eq "$?" 0 "exit (head)"
assert_has "$T/out" "^deploy=true$"
assert_lacks "$SHIM_LOG" "actions/workflows"
SHIM_BRANCH_HEAD="" gate MODE=recheck EVENT_NAME=workflow_dispatch REF_NAME=master SHA="$S1"
assert_eq "$?" 1 "exit (API error)"
finish

start "GITHUB_OUTPUT receives the decision"
export GITHUB_OUTPUT="$T/gh_out"
wr success master
unset GITHUB_OUTPUT
assert_has "$T/gh_out" "^deploy=true$"
finish

###########################################################################
echo "# plan.sh"

make_plan_repo() {
  P="$T/plan"
  git init -q -b master "$P"
  mkdir -p "$P/backend" "$P/frontend-client" "$P/frontend-trader" "$P/frontend-admin"
  for d in backend frontend-client frontend-trader frontend-admin; do echo 1 >"$P/$d/f"; done
  git -C "$P" add -A && git -C "$P" commit -q -m base
  PBASE="$(git -C "$P" rev-parse HEAD)"
  echo 2 >"$P/frontend-client/f"
  echo doc >"$P/README"
  git -C "$P" add -A && git -C "$P" commit -q -m "client only"
  PHEAD="$(git -C "$P" rev-parse HEAD)"
}
plan() { (cd "$P" && "$REPO/scripts/deploy/plan.sh" "$@") >"$T/out" 2>&1; }

start "plan: no manifest -> build everything, expect none"
make_plan_repo
: >"$T/m"
plan plan production "$PHEAD" "$T/m"
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^expect_current=none$"
for s in backend client trader admin; do assert_has "$T/out" "^build_$s=true$"; done
finish

start "plan: diff against the DEPLOYED sha; unchanged services reuse deployed digests"
make_plan_repo
write_manifest "$T/m" "$ID_A" production "$PBASE" "" a
plan plan production "$PHEAD" "$T/m"
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^expect_current=$ID_A$"
assert_has "$T/out" "^build_client=true$"
assert_has "$T/out" "^build_backend=false$"
assert_has "$T/out" "^current_backend_image=$(ref backend a)$"
assert_has "$T/out" "^current_admin_image=$(ref admin a)$"
assert_has "$T/out" "^current_client_image=$"
finish

start "plan: deployed sha unknown to the repo (force-push) -> build everything"
make_plan_repo
write_manifest "$T/m" "$ID_A" production "$S1" "" a
plan plan production "$PHEAD" "$T/m"
assert_eq "$?" 0 "exit"
for s in backend client trader admin; do assert_has "$T/out" "^build_$s=true$"; done
finish

start "plan: FORCE_REBUILD and .trigger-rebuild rebuild everything"
make_plan_repo
write_manifest "$T/m" "$ID_A" production "$PBASE" "" a
FORCE_REBUILD=true plan plan production "$PHEAD" "$T/m"
assert_has "$T/out" "^build_backend=true$"
touch "$P/.trigger-rebuild"
plan plan production "$PHEAD" "$T/m"
assert_has "$T/out" "^build_admin=true$"
finish

start "plan: manifest of the other environment -> refuse"
make_plan_repo
write_manifest "$T/m" "$ID_A" test "$PBASE" "" a
plan plan production "$PHEAD" "$T/m"
assert_eq "$?" 1 "exit"
finish

start "assemble: built digests + reused refs -> four pinned refs"
make_plan_repo
D="sha256:$(printf '%064d' 0 | tr 0 d)"
BUILT_CLIENT_DIGEST="$D" CURRENT_BACKEND_IMAGE="$(ref backend a)" CURRENT_TRADER_IMAGE="$(ref trader a)" \
  CURRENT_ADMIN_IMAGE="$(ref admin a)" plan assemble production
assert_eq "$?" 0 "exit"
assert_has "$T/out" "^client_image=ghcr.io/mahmoodmakhloof/elevator-client@$D$"
assert_has "$T/out" "^backend_image=$(ref backend a)$"
finish

start "assemble: a service with neither a build nor a deployed ref -> refuse (no partial release)"
make_plan_repo
CURRENT_BACKEND_IMAGE="$(ref backend a)" CURRENT_TRADER_IMAGE="$(ref trader a)" \
  CURRENT_ADMIN_IMAGE="$(ref admin a)" plan assemble production
assert_eq "$?" 1 "exit"
assert_has "$T/out" "partial release"
BUILT_CLIENT_DIGEST="sha256:nothex" CURRENT_BACKEND_IMAGE="$(ref backend a)" CURRENT_TRADER_IMAGE="$(ref trader a)" \
  CURRENT_ADMIN_IMAGE="$(ref admin a)" plan assemble production
assert_eq "$?" 1 "exit (malformed digest)"
finish

###########################################################################
echo "# vps.sh (rendered remote scripts) — end to end against a sandbox checkout"

start "rendered deploy script: fetches, checks out the exact SHA, deploys; token never on a command line"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
# The VPS clone predates commit B? Make origin move ahead after cloning.
env ENVIRONMENT=production SHA="$SHA_B" BRANCH=master VPS_DIR="$VPS" EXPECT_CURRENT="$ID_A" \
  GHCR_USER=bot GHCR_TOKEN="s3cr3t-\$(touch $T/pwned)" \
  BACKEND_IMAGE="$(ref backend b)" CLIENT_IMAGE="$(ref client b)" TRADER_IMAGE="$(ref trader b)" ADMIN_IMAGE="$(ref admin b)" \
  "$REPO/scripts/deploy/vps.sh" deploy-script "$T/remote.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "render exit"
bash "$T/remote.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "remote exit"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_B" "checkout"
assert_before "$SHIM_LOG" "git checkout --force --detach $SHA_B" "prisma migrate deploy"
assert_has "$SHIM_LOG" "docker login"
assert_has "$SHIM_LOG" "docker logout"
assert_lacks "$SHIM_LOG" "s3cr3t"
[ ! -e "$T/pwned" ] || fail "token was evaluated as shell code"
assert_has "$VPS/.release/current.env" "^PREVIOUS_RELEASE_ID=$ID_A$"
finish

start "rendered deploy script: migration failure leaves the old checkout in place"
make_vps
write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" production "$SHA_A" "" a
cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
env ENVIRONMENT=production SHA="$SHA_B" BRANCH=master VPS_DIR="$VPS" EXPECT_CURRENT="$ID_A" GHCR_USER=bot GHCR_TOKEN=t \
  BACKEND_IMAGE="$(ref backend b)" CLIENT_IMAGE="$(ref client b)" TRADER_IMAGE="$(ref trader b)" ADMIN_IMAGE="$(ref admin b)" \
  "$REPO/scripts/deploy/vps.sh" deploy-script "$T/remote.sh" >/dev/null 2>&1
SHIM_MIGRATE_RC=1 bash "$T/remote.sh" >"$T/out" 2>&1
assert_eq "$?" 1 "remote exit"
assert_eq "$(git -C "$VPS" rev-parse HEAD)" "$SHA_A" "checkout"
assert_lacks "$SHIM_LOG" "cmd=\[up"
finish

start "renderer rejects unsafe inputs"
for bad in "BRANCH=master;rm" "VPS_DIR=relative/dir" "SHA=abc" "ENVIRONMENT=prodd" "BACKEND_IMAGE=ghcr.io/mahmoodmakhloof/elevator-backend:prod"; do
  env ENVIRONMENT=production SHA="$S1" BRANCH=master VPS_DIR=/var/www/x EXPECT_CURRENT=none \
    BACKEND_IMAGE="$(ref backend b)" CLIENT_IMAGE="$(ref client b)" TRADER_IMAGE="$(ref trader b)" ADMIN_IMAGE="$(ref admin b)" \
    "$bad" "$REPO/scripts/deploy/vps.sh" deploy-script "$T/remote.sh" >/dev/null 2>&1 && fail "accepted $bad"
done
env ENVIRONMENT=test VPS_DIR=/var/www/x RELEASE_ID='x; rm -rf /' "$REPO/scripts/deploy/vps.sh" rollback-script "$T/rb.sh" >/dev/null 2>&1 \
  && fail "rollback renderer accepted a bad release id"
finish

start "rendered rollback script runs the stack's own rollback.sh for that environment"
setup_rollback test
env ENVIRONMENT=test VPS_DIR="$VPS" GHCR_USER=bot GHCR_TOKEN=t "$REPO/scripts/deploy/vps.sh" rollback-script "$T/rb.sh" >/dev/null 2>&1
assert_eq "$?" 0 "render exit"
bash "$T/rb.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "remote exit"
assert_has "$SHIM_LOG" "file=docker-compose.staging.yml mark=staging-A cmd=\[up -d\]"
assert_lacks "$SHIM_LOG" "nginx"
finish

start "env-script: syncs the S3/R2 settings that are set, never STORAGE_DRIVER; values are data, not code"
mkdir -p "$T/vps"
printf 'KEEP=1\nS3_ENDPOINT=https://old.example\nSTORAGE_DRIVER=local\nLLM_MODEL=old/model\nLLM_SUMMARY_MODEL=keep/this\n' >"$T/vps/.env"
env -u S3_PUBLIC_BUCKET -u LLM_API_KEY -u LLM_SUMMARY_MODEL -u IMAGE_CUTOUT_MODEL LLM_MODEL=google/gemini-3.8-flash IMAGE_MODEL=meta/muse-image-2 S3_ENDPOINT="https://acc.r2.cloudflarestorage.com" S3_ACCESS_KEY_ID=AKID \
  S3_SECRET_ACCESS_KEY="s3cr3t'\$(touch $T/pwned)" S3_PRIVATE_BUCKET=montra-private \
  STORAGE_PUBLIC_URL=https://media.montralift.com STORAGE_DRIVER=s3 \
  "$REPO/scripts/deploy/vps.sh" env-script "$T/vps" "$T/env.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "render exit"
assert_eq "$(stat -c %a "$T/env.sh")" 600 "rendered script mode"
bash "$T/env.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "remote exit"
[ ! -e "$T/pwned" ] || fail "a value was evaluated as shell code"
assert_has "$T/vps/.env" "^KEEP=1$"
assert_has "$T/vps/.env" "^S3_ENDPOINT=https://acc.r2.cloudflarestorage.com$"
assert_lacks "$T/vps/.env" "old.example"
assert_has "$T/vps/.env" "^S3_ACCESS_KEY_ID=AKID$"
assert_has "$T/vps/.env" "^S3_SECRET_ACCESS_KEY=s3cr3t'"
assert_has "$T/vps/.env" "^S3_PRIVATE_BUCKET=montra-private$"
assert_has "$T/vps/.env" "^STORAGE_PUBLIC_URL=https://media.montralift.com$"
assert_lacks "$T/vps/.env" "^S3_PUBLIC_BUCKET="
assert_has "$T/vps/.env" "^STORAGE_DRIVER=local$"
assert_has "$T/vps/.env" "^LLM_MODEL=google/gemini-3.8-flash$"
assert_lacks "$T/vps/.env" "old/model"
assert_has "$T/vps/.env" "^IMAGE_MODEL=meta/muse-image-2$"
assert_lacks "$T/vps/.env" "^IMAGE_CUTOUT_MODEL="
assert_has "$T/vps/.env" "^LLM_SUMMARY_MODEL=keep/this$"
assert_eq "$(grep -c '^S3_ENDPOINT=' "$T/vps/.env")" 1 "one S3_ENDPOINT line"
assert_eq "$(stat -c %a "$T/vps/.env")" 600 ".env mode"
assert_lacks "$T/out" "s3cr3t"
assert_has "$T/out" "updated S3_SECRET_ACCESS_KEY in .env"
env S3_ENDPOINT=$'a\nb' "$REPO/scripts/deploy/vps.sh" env-script "$T/vps" "$T/env2.sh" >/dev/null 2>&1 \
  && fail "accepted a multi-line value"
finish

storage_run() { # storage_run <env> <mode>: render + run the storage script against the sandbox
  env ENVIRONMENT="$1" MODE="$2" VPS_DIR="$VPS" "$REPO/scripts/deploy/vps.sh" storage-script "$T/storage.sh" >"$T/out" 2>&1 \
    || return 99
  bash "$T/storage.sh" >"$T/out" 2>&1
}
setup_storage() { # setup_storage <env>: sandbox at release A, backend running on local storage
  make_vps
  write_manifest "$VPS/.release/history/$ID_A.env" "$ID_A" "$1" "$SHA_A" "" a
  cp "$VPS/.release/history/$ID_A.env" "$VPS/.release/current.env"
  printf 'MYSQL_USER=u\nS3_ENDPOINT=https://acc.r2.cloudflarestorage.com\n' >"$VPS/.env"
  echo local >"$SHIM_STATE/backend_driver"
}

start "storage-script renderer rejects unsafe inputs"
for bad in "MODE=delete" "MODE=" "ENVIRONMENT=prodd" "VPS_DIR=relative/dir" "VPS_DIR=/var/www/x;rm"; do
  env ENVIRONMENT=production MODE=copy VPS_DIR=/var/www/x "$bad" "$REPO/scripts/deploy/vps.sh" storage-script "$T/s.sh" >/dev/null 2>&1 \
    && fail "accepted $bad"
done
env ENVIRONMENT=staging MODE=dry-run VPS_DIR=/var/www/x "$REPO/scripts/deploy/vps.sh" storage-script "$T/s.sh" >/dev/null 2>&1
assert_eq "$?" 0 "staging is accepted (the test stack)"
finish

start "storage dry-run: runs the copy script with --dry-run in the running backend; changes nothing"
setup_storage production
cp "$VPS/.env" "$T/env.before"
storage_run production dry-run
assert_eq "$?" 0 "exit"
assert_has "$SHIM_LOG" "mark=prod-A cmd=\[exec -T backend node dist/scripts/migrate-uploads-to-s3.js --dry-run\] backend=$(ref backend a)"
assert_lacks "$SHIM_LOG" "cmd=\[up"
cmp -s "$VPS/.env" "$T/env.before" || fail ".env changed"
finish

start "storage copy: refuses when the running backend has no S3 settings, or its image predates the fix"
setup_storage production
SHIM_S3_ENV_RC=1 storage_run production copy
assert_eq "$?" 1 "exit (no settings)"
assert_has "$T/out" "lacks S3_ENDPOINT"
assert_lacks "$SHIM_LOG" "migrate-uploads-to-s3"
SHIM_MIGRATOR_RC=1 storage_run production copy
assert_eq "$?" 1 "exit (old image)"
assert_has "$T/out" "deploy master first"
assert_lacks "$SHIM_LOG" "migrate-uploads-to-s3"
storage_run production copy
assert_eq "$?" 0 "exit (ok)"
assert_has "$SHIM_LOG" "cmd=\[exec -T backend node dist/scripts/migrate-uploads-to-s3.js\]"
finish

start "storage switch: refresh, copy, STORAGE_DRIVER=s3, recreate backend only, readiness, copy again"
setup_storage production
storage_run production switch
assert_eq "$?" 0 "exit"
assert_has "$VPS/.env" "^STORAGE_DRIVER=s3$"
assert_has "$VPS/.env" "^MYSQL_USER=u$"
assert_eq "$(grep -c '^STORAGE_DRIVER=' "$VPS/.env")" 1 "one STORAGE_DRIVER line"
assert_eq "$(stat -c %a "$VPS/.env")" 600 ".env mode"
assert_eq "$(cat "$SHIM_STATE/backend_driver")" s3 "backend driver"
assert_before "$SHIM_LOG" "cmd=\[up -d --no-deps backend\]" "migrate-uploads-to-s3.js\]"
assert_before "$SHIM_LOG" "migrate-uploads-to-s3.js\]" "cmd=\[up -d --no-deps --force-recreate backend\] backend=$(ref backend a)"
assert_eq "$(grep -c 'migrate-uploads-to-s3.js\]' "$SHIM_LOG")" 2 "copies (before and after the switch)"
assert_lacks "$SHIM_LOG" "cmd=\[up -d\]"
assert_lacks "$SHIM_LOG" "frontend|nginx|mysql"
assert_has "$T/out" "storage switched to s3"
finish

start "storage switch: readiness fails on s3 -> STORAGE_DRIVER=local again, backend recreated, job fails"
setup_storage production
SHIM_S3_READY_RC=1 storage_run production switch
assert_eq "$?" 1 "exit"
assert_has "$VPS/.env" "^STORAGE_DRIVER=local$"
assert_eq "$(cat "$SHIM_STATE/backend_driver")" local "backend driver"
assert_eq "$(grep -c 'cmd=\[up -d --no-deps --force-recreate backend\]' "$SHIM_LOG")" 2 "recreates (s3, then local)"
assert_eq "$(grep -c 'migrate-uploads-to-s3.js\]' "$SHIM_LOG")" 1 "no copy after the failed switch"
assert_has "$T/out" "switched back to local"
finish

start "storage switch: a failed first copy switches nothing"
setup_storage production
SHIM_COPY_RC=1 storage_run production switch
assert_eq "$?" 1 "exit"
assert_lacks "$VPS/.env" "^STORAGE_DRIVER=s3"
assert_lacks "$SHIM_LOG" "force-recreate"
finish

start "storage switch: refused while READINESS_STORAGE_REQUIRED is off (the check would prove nothing)"
setup_storage production
SHIM_STORAGE_REQUIRED=false storage_run production switch
assert_eq "$?" 1 "exit"
assert_lacks "$VPS/.env" "^STORAGE_DRIVER=s3"
assert_lacks "$SHIM_LOG" "migrate-uploads-to-s3"
finish

start "storage switch when already on s3: only copies stragglers"
setup_storage production
printf 'STORAGE_DRIVER=s3\n' >>"$VPS/.env"
echo s3 >"$SHIM_STATE/backend_driver"
storage_run production switch
assert_eq "$?" 0 "exit"
assert_lacks "$SHIM_LOG" "cmd=\[up"
assert_eq "$(grep -c 'migrate-uploads-to-s3.js\]' "$SHIM_LOG")" 1 "one copy"
finish

start "storage rollback-local (staging): STORAGE_DRIVER=local, recreate the staging backend, no copy"
setup_storage test
printf 'STORAGE_DRIVER=s3\n' >>"$VPS/.env"
echo s3 >"$SHIM_STATE/backend_driver"
storage_run staging rollback-local
assert_eq "$?" 0 "exit"
assert_has "$VPS/.env" "^STORAGE_DRIVER=local$"
assert_has "$SHIM_LOG" "file=docker-compose.staging.yml mark=staging-A cmd=\[up -d --no-deps --force-recreate backend\]"
assert_lacks "$SHIM_LOG" "migrate-uploads-to-s3|nginx"
finish

start "storage script refuses a production run in the staging directory (manifest check)"
setup_storage test
storage_run production copy
assert_eq "$?" 1 "exit"
assert_lacks "$SHIM_LOG" "migrate-uploads-to-s3"
finish

###########################################################################
echo "# http-check.sh"

start "public check: 200/301/401 pass; 502 and connection failure fail"
printf '%s\n' "https://a.example 200" "https://b.example 301" "https://c.example 401" "https://d.example 502" >"$SHIM_STATE/http_codes"
HTTP_CHECK_ATTEMPTS=2 HTTP_CHECK_INTERVAL=0 "$REPO/scripts/deploy/http-check.sh" https://a.example https://b.example https://c.example >"$T/out" 2>&1
assert_eq "$?" 0 "exit (ok)"
HTTP_CHECK_ATTEMPTS=2 HTTP_CHECK_INTERVAL=0 "$REPO/scripts/deploy/http-check.sh" https://a.example https://d.example >"$T/out" 2>&1
assert_eq "$?" 1 "exit (502)"
HTTP_CHECK_ATTEMPTS=2 HTTP_CHECK_INTERVAL=0 "$REPO/scripts/deploy/http-check.sh" https://unknown.example >"$T/out" 2>&1
assert_eq "$?" 1 "exit (000)"
finish

###########################################################################
echo "# check-migrations.sh guard"

start "migration check refuses anything but loopback montra_migcheck_*"
for u in \
  "mysql://root:testroot@127.0.0.1:3307/montra_test_cov" \
  "mysql://root:testroot@127.0.0.1:3307/montra" \
  "mysql://root:testroot@db.example.com:3306/montra_migcheck_x" \
  "mysql://root:testroot@10.0.0.5:3307/montra_migcheck_x" \
  "postgres://root@127.0.0.1/montra_migcheck_x" \
  "mysql://root:testroot@127.0.0.1:3307/montra_migcheck_x;drop" \
  ""; do
  MIGCHECK_GUARD_ONLY=1 MIGCHECK_DATABASE_URL="$u" "$REPO/scripts/ci/check-migrations.sh" >/dev/null 2>&1 \
    && fail "accepted '$u'"
done
MIGCHECK_GUARD_ONLY=1 MIGCHECK_DATABASE_URL="mysql://root:testroot@127.0.0.1:3307/montra_migcheck_ci" \
  "$REPO/scripts/ci/check-migrations.sh" >"$T/out" 2>&1
assert_eq "$?" 0 "accepts montra_migcheck_ci"
finish

echo
echo "passed: $PASS  failed: $FAIL"
[ "$FAIL" -eq 0 ]
