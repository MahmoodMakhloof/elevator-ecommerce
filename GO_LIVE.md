# 🚀 Go-Live Runbook — montralift.com

Everything in the codebase is ready. This guide covers the **infrastructure steps only you can do**
(they need accounts, money, and DNS). Follow top to bottom — first launch takes ~30–45 min.

**Architecture**

| URL | App | Container |
|-----|-----|-----------|
| `https://montralift.com` / `www` | Marketplace | frontend-client |
| `https://api.montralift.com` | Backend API (NestJS) | backend (:4422) |
| `https://trader.montralift.com` | Trader/supplier portal | frontend-trader |
| `https://admin.montralift.com` | Admin dashboard | frontend-admin |
| (internal) | Database | MySQL 8 |

Deploys are automatic: **push to `master`** → CI must pass for that exact commit → GitHub Actions
builds images → pushes to GHCR → SSHes into the VPS → checks out that commit → pulls images by digest →
runs DB migrations with the new backend image → `docker compose up` → waits for readiness.
Details and rollback: `DEPLOYMENT.md` (CI/CD Pipeline, Rollback Strategy).

---

## 1. Get accounts (free tiers are fine to start)

- [ ] **Cloudinary** — https://cloudinary.com → Dashboard gives `Cloud name`, `API Key`, `API Secret`
- [ ] **Paymob** — https://paymob.com (Egypt/MENA card payments) → get `API Key`, `HMAC Secret`,
      `Iframe ID`, `Integration ID`. *(Can be filled later — payments just won't work until then.)*

## 2. Provision a VPS

- [ ] Create an **Ubuntu 22.04** server, **4 GB RAM / 2 vCPU** minimum.
      Best value: **Hetzner CX22** (~€4.5/mo). Alternatives: DigitalOcean, Vultr.
- [ ] Note its **public IP** (e.g. `203.0.113.10`).
- [ ] SSH in and install Docker:

```bash
ssh root@YOUR_VPS_IP
curl -fsSL https://get.docker.com | sh
mkdir -p /var/www
git clone https://github.com/mahmoodmakhloof/elevator-ecommerce.git /var/www/elevator-ecommerce
```

## 3. Point DNS at the VPS

At your domain registrar (where you bought montralift.com), add **A records** → your VPS IP:

| Type | Name | Value |
|------|------|-------|
| A | `@` (montralift.com) | YOUR_VPS_IP |
| A | `www` | YOUR_VPS_IP |
| A | `api` | YOUR_VPS_IP |
| A | `trader` | YOUR_VPS_IP |
| A | `admin` | YOUR_VPS_IP |

Wait until `dig +short montralift.com` returns your IP (can take 5–60 min) **before** the SSL step.

## 4. Put the production secrets on the VPS

The file `.env.production` in this repo already has strong DB + JWT secrets generated.
Fill in the `__FILL_ME__` Cloudinary/Paymob values, then copy it to the VPS **as `.env`**:

```bash
# from your local machine, in the repo root:
scp .env.production root@YOUR_VPS_IP:/var/www/elevator-ecommerce/.env
```

> `.env` is gitignored and survives `git reset --hard`, so deploys won't overwrite it.

## 5. Set GitHub repo secrets (enables auto-deploy)

Create an SSH key for CI and register it:

```bash
ssh-keygen -t ed25519 -f montra_deploy -N ""        # creates montra_deploy + montra_deploy.pub
ssh-copy-id -i montra_deploy.pub root@YOUR_VPS_IP    # add public key to VPS
```

Then in **GitHub → repo → Settings → Secrets and variables → Actions**, add:

| Secret | Value |
|--------|-------|
| `VPS_HOST` | YOUR_VPS_IP |
| `VPS_USER` | `root` |
| `VPS_SSH_KEY` | contents of the **private** `montra_deploy` file |

## 6. First deploy

The CI builds images on push, but for the very first boot do it once manually on the VPS:

```bash
ssh root@YOUR_VPS_IP
cd /var/www/elevator-ecommerce

# log in to GHCR (use a GitHub Personal Access Token with read:packages)
echo YOUR_GH_TOKEN | docker login ghcr.io -u mahmoodmakhloof --password-stdin

export TAG=prod
docker compose pull          # pulls the 5 app images (built by CI — push to master first if empty)
docker compose up -d         # starts mysql, backend, frontends (nginx will retry until SSL exists)
```

## 7. Get SSL certificates (all 5 subdomains at once)

```bash
cd /var/www/elevator-ecommerce
chmod +x scripts/*.sh
./scripts/get-ssl-cert.sh montralift.com admin@montralift.com
```

This obtains a Let's Encrypt cert for the apex + www + api + trader + admin, then starts nginx.
Auto-renewal is already wired via the `certbot` container.

## 8. Initialize the database

```bash
docker compose exec -T backend npx prisma migrate deploy   # create tables
docker compose exec -T backend npm run prisma:seed         # seed categories/admin (optional)
```

## 9. Verify

```bash
curl -I https://montralift.com
curl -I https://api.montralift.com/api/v1/health
curl -I https://admin.montralift.com
curl -I https://trader.montralift.com
```

All should return `200`/`301→200` over HTTPS. 🎉

---

## After go-live: how to ship changes

Just push to `master`. Once CI passes for that commit, the deploy rebuilds only the apps that changed
since the deployed release, pushes images, and redeploys automatically (see
`.github/workflows/deploy.yml`). To undo a bad release: Actions → *Rollback* (or
`./scripts/rollback.sh production` on the VPS). Migrations must be expand-only — rollback does not
undo them.

## Daily database backups (MANDATORY before real users)

The commission ledger is the financial source of truth — it must survive a total VPS loss.

```bash
# 1. Copy the script (already in the repo) and make it executable
chmod +x /opt/elevator/scripts/backup-db.sh

# 2. Test it once manually
MYSQL_CONTAINER=elevator-mysql DB_NAME=elevator /opt/elevator/scripts/backup-db.sh

# 3. Schedule daily at 02:30 Cairo time
crontab -e
# add:
30 2 * * * MYSQL_CONTAINER=elevator-mysql DB_NAME=elevator RCLONE_REMOTE=b2:montra-backups /opt/elevator/scripts/backup-db.sh >> /var/log/montra-backup.log 2>&1

# 4. OFF-SITE is not optional: a backup on the same VPS dies with the VPS.
apt install rclone && rclone config        # Backblaze B2 free tier (10GB) is fine
# name the remote and pass it via RCLONE_REMOTE as above

# 5. Restore drill (run once now so you know it works):
gunzip -c /var/backups/montra/montra-<stamp>.sql.gz | \
  docker exec -i elevator-mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" elevator
```

Retention: 14 days local, 60 days off-site (configurable via `KEEP_DAYS` / `RCLONE_KEEP_DAYS`).

## Troubleshooting

- **nginx restarting** → SSL certs not obtained yet → run step 7.
- **502 on a subdomain** → that app container isn't healthy: `docker compose ps`, `docker compose logs <service>`.
- **CORS errors** → confirm `CORS_ORIGINS` in `.env` matches the domains exactly (https, no trailing slash).
- **Images not uploading** → Cloudinary keys missing/wrong in `.env`.
- **DB connection refused** → MySQL still starting; backend retries. Check `docker compose logs mysql`.
