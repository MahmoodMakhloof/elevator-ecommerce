# Secret rotation & git-history purge runbook

**Why this exists:** `.env.backup` was tracked in git until 2026-06-12 and
contained live secrets. The file is deleted from the working tree, but the
values are **still recoverable from git history** (commit `63d381a`) by anyone
with repo read access, so every one of them must be treated as compromised
until rotated AND the history is purged.

Compromised values (the literal values are intentionally NOT repeated here —
see the historical `.env.backup` blob if you need to confirm a match):

| Secret | Exposure | Rotate where |
|---|---|---|
| `JWT_SECRET` | Forge any user/admin token | VPS `.env.production` |
| `PAYMOB_API_KEY` | Act as the merchant against Paymob | Paymob dashboard |
| `PAYMOB_HMAC_SECRET` | Forge payment callbacks | Paymob dashboard |
| `MYSQL_ROOT_PASSWORD` / `MYSQL_PASSWORD` | Full DB access if 3306 ever reachable | VPS MySQL + `.env.production` |

A full pre-purge backup exists at `~/elevator-ecommerce-backup-20260612.bundle`.

---

## 1. Rotate JWT secret (VPS)

```bash
ssh <vps>
cd /path/to/deploy
# generate a strong secret
NEW_JWT=$(openssl rand -base64 48)
# update .env.production: JWT_SECRET=$NEW_JWT
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$NEW_JWT|" .env.production
docker compose up -d backend   # restart picks up the new secret
```

Effect: every existing session token is invalidated — all users (including
admins) must log in again. This is the point.

## 2. Revoke Paymob credentials

Montra no longer has a payment gateway; the Paymob code was removed. The
leaked key and HMAC secret still work against the Paymob merchant account
itself, and the repo was made public on 2026-12-11.

1. Log in to the Paymob merchant dashboard.
2. Close the account if it is no longer needed; otherwise regenerate the
   **API key** and the **HMAC secret** so the leaked ones stop working.
3. Nothing to change in `.env.production` or the backend.

## 3. Rotate MySQL passwords (VPS)

```bash
ssh <vps>
cd /path/to/deploy
NEW_ROOT=$(openssl rand -base64 24); NEW_APP=$(openssl rand -base64 24)
docker compose exec mysql mysql -uroot -p"$OLD_ROOT" -e "
  ALTER USER 'root'@'%' IDENTIFIED BY '$NEW_ROOT';
  ALTER USER 'elevator'@'%' IDENTIFIED BY '$NEW_APP';
  FLUSH PRIVILEGES;"
# update .env.production: MYSQL_ROOT_PASSWORD, MYSQL_PASSWORD, DATABASE_URL
docker compose up -d backend
```

## 4. Purge `.env.backup` from git history

> Do this AFTER rotation (rotation makes the leaked values worthless even if a
> stale clone resurfaces). History rewrite changes every commit hash from
> `63d381a` forward and requires a force-push; anyone with a clone must re-clone
> or hard-reset.

```bash
# one-time, outside the working repo
brew install git-filter-repo            # or: pipx install git-filter-repo
git clone --mirror git@github.com:MahmoodMakhloof/elevator-ecommerce.git /tmp/ee-mirror.git
cd /tmp/ee-mirror.git
git filter-repo --invert-paths --path .env.backup
git push --force --mirror origin
```

Then in each local clone/worktree:

```bash
git fetch origin
git stash -u                            # if you have WIP
git reset --hard origin/<your-branch>   # per branch
git stash pop
```

Finally:
- GitHub may keep the old commits reachable via cached PRs/forks — open a
  ticket with GitHub Support and ask them to run garbage collection on the
  repository, and delete any forks you control.
- Delete the backup bundle once you've confirmed the rewrite
  (`rm ~/elevator-ecommerce-backup-20260612.bundle`) — it intentionally still
  contains the secret history.

## 5. Verify

```bash
# no hit in the rewritten history:
git log --all --oneline -- .env.backup                          # expect empty
git grep "<the old JWT secret>" $(git rev-list --all)           # expect empty
# old JWT can no longer authenticate:
curl -s -H "Authorization: Bearer <old token>" https://api.montralift.com/api/v1/users/me  # expect 401
```
