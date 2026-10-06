# Rollback: client redesign (deployed 2026-10-06)

The redesign changed only `frontend-client/` (plus an nginx `/media/` cache block, scripts and docs). It has **no backend, database or migration changes**, so rolling back means swapping the customer-site image. The backend, admin and trader images stay as they are.

## Rollback points

| What | Value |
|---|---|
| Git tag (code before the redesign) | `prod-pre-redesign-2026-10-06` → `0ec382b0` |
| Pinned image on the VPS (survives later deploys and `docker image prune -f`) | `ghcr.io/mahmoodmakhloof/elevator-client:pre-redesign-2026-10-06` (`d2a07f611dfc`) |
| Also pinned | backend / admin / trader `:pre-redesign-2026-10-06` (not needed for this rollback) |

## Option A: instant, about 1 minute, no rebuild

Swaps the running customer site back to the old image. The next push to `master` redeploys whatever `master` contains, so follow up with Option C if the rollback should stick.

```bash
ssh elevator@158.220.116.112
cd /var/www/elevator-ecommerce          # never rename this directory
docker tag ghcr.io/mahmoodmakhloof/elevator-client:pre-redesign-2026-10-06 \
           ghcr.io/mahmoodmakhloof/elevator-client:prod
TAG=prod docker compose up -d frontend-client   # do NOT `source .env` first
docker compose exec -T nginx nginx -s reload
docker compose ps frontend-client               # expect: healthy
curl -sI https://montralift.com | head -1       # expect: 200
```

To go forward to the redesign again: `docker tag ghcr.io/mahmoodmakhloof/elevator-client:<redesign tag or sha> …:prod`, then the same `up -d`. A normal push to `master` also does it.

## Option B: one click, only right after the redesign deploy

GitHub → Actions → **Rollback** → environment `production`. This restores the `rollback-prod` images that the deploy snapshotted. It is valid only until the **next** deploy, which overwrites that snapshot. After any later deploy, use Option A.

## Option C: make the rollback permanent in git

Use this so future pushes don't bring the redesign back.

```bash
git checkout master && git pull
git checkout prod-pre-redesign-2026-10-06 -- frontend-client
git commit -m "revert: restore pre-redesign customer site"
git push origin master    # CI rebuilds the client from the old source and deploys
```

This keeps every non-client change on master. If customer-site bug fixes were made after the redesign, re-apply them on top. The nginx `/media/` block is harmless to the old site and can stay.

## Checks after any rollback

- `https://montralift.com`, a product page, `/cart`, `/checkout` (logged in) and `/orders` all load.
- Backend health: `curl -fsS http://127.0.0.1:4422/api/v1/health` on the VPS.
- Admin and trader portals are unaffected; spot-check one page each.
