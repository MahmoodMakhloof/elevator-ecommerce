#!/usr/bin/env bash
# Restore the previously-deployed images on this VPS.
#
# The deploy workflow tags the running images as rollback-$TAG right before
# pulling new ones, so rollback is a purely local re-tag + restart — no
# registry access needed, works even when GHCR is unreachable.
#
# Usage (from the compose directory on the VPS):
#   ./scripts/rollback.sh prod    # or: test
#
# NOTE: database migrations are NOT rolled back. Prisma migrations here are
# additive/expand-style; verify the previous app version tolerates the current
# schema before rolling back after a migration-bearing deploy.
set -euo pipefail

TAG="${1:?usage: rollback.sh <prod|test>}"
REGISTRY_PREFIX="ghcr.io/mahmoodmakhloof/elevator"

cd "$(dirname "$0")/.."

restored=0
for svc in backend client trader admin; do
  img="$REGISTRY_PREFIX-$svc"
  if docker image inspect "$img:rollback-$TAG" >/dev/null 2>&1; then
    docker tag "$img:rollback-$TAG" "$img:$TAG"
    restored=$((restored + 1))
    echo "restored $img:$TAG from rollback-$TAG"
  else
    echo "WARNING: no rollback image for $img — keeping current tag" >&2
  fi
done

if [ "$restored" -eq 0 ]; then
  echo "ERROR: no rollback images found for tag $TAG; nothing to restore." >&2
  echo "       (Alternative: TAG=<previous-short-sha> docker compose pull && docker compose up -d)" >&2
  exit 1
fi

export TAG
docker compose up -d
docker compose exec -T nginx nginx -s reload || true

echo "Waiting for backend health..."
for i in $(seq 1 18); do
  if curl -fsS --max-time 5 http://127.0.0.1:4422/api/v1/health >/dev/null 2>&1; then
    echo "✅ Rollback complete — backend healthy."
    exit 0
  fi
  sleep 10
done

echo "❌ Backend still unhealthy after rollback — investigate docker compose logs backend" >&2
exit 1
