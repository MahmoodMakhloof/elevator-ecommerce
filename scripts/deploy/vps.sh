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
ENV_SCRIPT_VARS=(LLM_API_KEY)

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
      for name in "${ENV_SCRIPT_VARS[@]}"; do
        val="${!name:-}"
        [ -n "$val" ] || continue
        [[ "$val" != *$'\n'* ]] || die "$name must be a single line"
        cat <<EOS
tmp=\$(mktemp); grep -v $(q "^$name=") "\$f" >"\$tmp" || true
printf '%s=%s\\n' $(q "$name") $(q "$val") >>"\$tmp"; cat "\$tmp" >"\$f"; rm -f "\$tmp"
echo $(q "updated $name in .env")
EOS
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

case "${1:-}" in
  setup) cmd_setup ;;
  read-manifest) cmd_read_manifest "$2" "$3" ;;
  deploy-script) cmd_deploy_script "$2" ;;
  rollback-script) cmd_rollback_script "$2" ;;
  run) cmd_run "$2" ;;
  env-script) cmd_env_script "$2" "$3" ;;
  *) DIE_CODE=64 die "usage: vps.sh setup|read-manifest|deploy-script|rollback-script|run" ;;
esac
