# 🚀 Deployment Guide

Complete guide for deploying the Elevator Marketplace platform to test and production environments.

## 📋 Table of Contents

- [Local Development](#local-development)
- [CI/CD Pipeline](#cicd-pipeline)
- [VPS Setup](#vps-setup)
- [GitHub Setup](#github-setup)
- [Deployment Process](#deployment-process)
- [Rollback Strategy](#rollback-strategy)
- [Troubleshooting](#troubleshooting)

---

## 🏠 Local Development

### Quick Start (Docker)

```bash
# Copy environment file
cp backend/.env.example backend/.env

# Edit .env with your local credentials
# DATABASE_URL, JWT_SECRET, etc.

# Start all services with hot reload
docker compose -f docker-compose.dev.yml up -d

# View logs
docker compose -f docker-compose.dev.yml logs -f

# Stop services
docker compose -f docker-compose.dev.yml down
```

**Services will be available at:**

- Backend API: `http://localhost:4422/api/v1`
- Landing Page: `http://localhost:3000`
- Client App: `http://localhost:3001`
- Trader Dashboard: `http://localhost:3002`
- Admin Panel: `http://localhost:3003`
- MySQL: `localhost:3306`

### Manual Development (No Docker)

```bash
# Backend
cd backend
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run start:dev

# Frontend (in separate terminals)
cd frontend-landing && npm install && npm run dev
cd frontend-client && npm install && npm run dev
cd frontend-trader && npm install && npm run dev
cd frontend-admin && npm install && npm run dev
```

---

## 🔄 CI/CD Pipeline

> This section describes `.github/workflows/{ci,deploy,rollback}.yml` and
> `scripts/deploy/` as they are now. Older text further down (`/srv/...`
> paths, `docker-compose.prod.yml`) predates them.

### Branch Strategy

| Branch    | GitHub Environment | VPS checkout                       | Compose file                 |
| --------- | ------------------ | ---------------------------------- | ---------------------------- |
| `master`  | `production`       | `/var/www/elevator-ecommerce`      | `docker-compose.yml`         |
| `test`    | `test`             | `/var/www/elevator-ecommerce-test` | `docker-compose.staging.yml` |
| `develop` | `test`             | `/var/www/elevator-ecommerce-test` | `docker-compose.staging.yml` |

Never rename the VPS directories: the production compose project name (and
with it the `mysql_data` volume) derives from the directory name.

### Pipeline Flow

```
push to master/test/develop
    ↓
CI (ci.yml): backend build + unit + e2e, migrations-from-zero + drift check,
             deploy-script tests, frontend builds + tests
    ↓  completes
Build and Deploy (deploy.yml), job "gate"  (scripts/deploy/gate.sh)
    - CI conclusion must be "success" for this exact SHA
      (failure / cancelled / timed out / still running => no deploy)
    - must be a push from this repo (never a PR or fork run)
    - the SHA must still be the head of its branch (else superseded => skip)
    ↓
job "deploy"  (concurrency group deploy-<environment>, never cancelled mid-way)
    - check out exactly that SHA
    - read the deployed release manifest from the VPS; build only the images
      whose directory changed since the DEPLOYED sha (not since the previous
      push); reuse the deployed digests for the rest
    - push <prod|test>-<full sha> tags (+ :prod/:test aliases for manual use)
    - re-check the SHA is still the branch head
    - on the VPS (scripts/deploy/deploy-release.sh):
        git checkout --detach <sha>
        pull all four images BY DIGEST          (old containers still serving)
        prisma migrate deploy in a one-off container of the NEW backend image
                                                (old containers still serving)
        write .release/ manifest, docker compose up -d
        idempotent data tasks, nginx -t + reload (production only)
        wait for /api/v1/health/readiness (DB mandatory) + every frontend
    - public HTTP check of client / trader / admin / API
```

Manual **Run workflow** on *Build and Deploy* redeploys the head of the
selected branch, and only after the API confirms CI succeeded for that SHA
(`rebuild_all` forces fresh images). Note that a `workflow_run`-triggered
workflow always runs the **default branch's** copy of `deploy.yml`; changes
to it reach test/develop deploys only once merged to `master`.

A newer commit supersedes an older one: if `master` moves on while an older
commit's CI is still running, that older commit is never deployed — even if
the newer commit's CI then fails. Fix forward (or re-run CI) in that case.

### Images and releases

- Every image is deployed **by digest** (`ghcr.io/mahmoodmakhloof/elevator-backend@sha256:…`)
  via `BACKEND_IMAGE` / `CLIENT_IMAGE` / `TRADER_IMAGE` / `ADMIN_IMAGE`; the
  compose files fall back to `:$TAG` only for manual use.
- A **release** = git SHA + the four digests. The VPS keeps
  `.release/current.env` and `.release/history/<release-id>.env` (last 30).
  Each manifest records `PREVIOUS_RELEASE_ID`, which rollback steps back to.
  `.release/` is git-ignored and survives checkouts.
- Unchanged services resolve to the digest in the current manifest, so a
  release never mixes an image from one commit with config from another.

### Health endpoints

| Path                                    | Meaning                                                                                             | Who                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `GET /api/v1/health`                    | liveness only (process up), no I/O; used by the container healthcheck                              | public                                |
| `GET /api/v1/health/readiness`          | `ok` / `degraded` (200) or `unavailable` (**503**); body is the status word only                    | internal (nginx allows private IPs)  |
| `GET /api/v1/health/readiness/details`  | per-check state: database (`SELECT 1`, 2 s bound, mandatory), redis (ping, optional unless `READINESS_REDIS_REQUIRED=true`), email (SMTP configured), cabinCatalog (active standard option groups) | admin JWT |

Results are cached for 5 s. The deploy waits for `ok` or `degraded`; a
degraded result (e.g. the cabin catalog seed failed) is surfaced as a
workflow warning.

### Migrations (expand / contract)

Migrations run **before** any container is replaced, with the new backend
image, while the previous release keeps serving. Therefore every migration
must be compatible with the release that is still running (and with the one
rollback would restore):

1. **Expand** (this deploy): add tables/columns as nullable or with
   defaults, add indexes, backfill. Never drop, rename or narrow a column the
   running code uses.
2. Ship the code that uses the new shape.
3. **Contract** (a later deploy, once no deployed or rollback-target release
   needs the old shape): drop the old columns/tables.

If `prisma migrate deploy` fails the deploy stops with
`MIGRATION FAILED`, the old containers keep serving, and the checkout is put
back. There is **no automatic schema rollback**. MySQL DDL is not
transactional, so a half-applied migration must be repaired by hand, then:

```bash
cd /var/www/elevator-ecommerce          # or ...-test with -f docker-compose.staging.yml
docker compose run --rm backend npx prisma migrate status
# after fixing the schema by hand:
docker compose run --rm backend npx prisma migrate resolve --rolled-back <migration_name>
#   (or --applied <migration_name> if you completed it by hand)
```

then re-run the deploy. CI's *Migrations* job proves on every push that the
history applies from an empty database and matches `schema.prisma` (no drift).

### Required secrets (per GitHub Environment)

`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`; optional `VPS_SSH_PORT` (default 22)
and `VPS_KNOWN_HOSTS` (output of `ssh-keyscan -t ed25519 <host>`; without it
the host key is trusted on first use, as the previous setup did).

---

## 🖥️ VPS Setup

### Prerequisites

Your VPS needs:

- Ubuntu 20.04+ or Debian 11+
- Docker Engine 24+
- Docker Compose V2
- Git
- 4GB+ RAM recommended
- 40GB+ disk space

### Initial VPS Configuration

SSH into your server and run:

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose V2
sudo apt install docker-compose-plugin

# Verify installation
docker --version
docker compose version

# Create project directories
sudo mkdir -p /srv/elevator-test
sudo mkdir -p /srv/elevator-prod
sudo chown -R $USER:$USER /srv/elevator-test /srv/elevator-prod

# Clone repository (for test)
cd /srv/elevator-test
git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git .
git checkout develop

# Clone repository (for prod)
cd /srv/elevator-prod
git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git .
git checkout main
```

### Environment Files on VPS

Create `.env` files for each environment:

**Test Environment** (`/srv/elevator-test/.env`):

```bash
# Database
MYSQL_ROOT_PASSWORD=your_secure_root_password
MYSQL_DATABASE=elevator_test
MYSQL_USER=elevator
MYSQL_PASSWORD=your_secure_password

# Backend
JWT_SECRET=your_jwt_secret_min_32_chars
NODE_ENV=production

# Payment Gateway
PAYMOB_API_KEY=your_paymob_key
PAYMOB_HMAC_SECRET=your_hmac_secret
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_INTEGRATION_ID=your_integration_id

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Docker Registry
DOCKER_REGISTRY=ghcr.io
DOCKER_USERNAME=mahmoodmakhloof
```

**Production Environment** (`/srv/elevator-prod/.env`):

```bash
# Same structure as test, but with production credentials
# Use STRONG passwords and different secrets from test
```

### SSH Key for GitHub Actions

Generate an SSH key that GitHub Actions will use:

```bash
# Generate key (on your local machine or VPS)
ssh-keygen -t ed25519 -C "github-actions@elevator" -f ~/.ssh/elevator_deploy_key

# Add public key to VPS authorized_keys
cat ~/.ssh/elevator_deploy_key.pub | ssh user@your-vps 'cat >> ~/.ssh/authorized_keys'

# Test connection
ssh -i ~/.ssh/elevator_deploy_key user@your-vps

# Copy private key content for GitHub Secrets (next section)
cat ~/.ssh/elevator_deploy_key
```

---

## 🔐 GitHub Setup

### Required Repository Secrets

Go to: **GitHub Repository** → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

Add these secrets:

| Secret Name    | Description              | Example Value                           |
| -------------- | ------------------------ | --------------------------------------- |
| `VPS_HOST`     | VPS IP address or domain | `123.45.67.89`                          |
| `VPS_USER`     | SSH username             | `root` or `ubuntu`                      |
| `VPS_SSH_KEY`  | Private SSH key content  | Paste entire `elevator_deploy_key` file |
| `VPS_SSH_PORT` | SSH port (optional)      | `22`                                    |
| `VPS_TEST_DIR` | Test environment path    | `/srv/elevator-test`                    |
| `VPS_PROD_DIR` | Prod environment path    | `/srv/elevator-prod`                    |

### Enable GitHub Container Registry

The workflow automatically uses `ghcr.io` with the `GITHUB_TOKEN` (no extra setup needed).

Your images will be at:

- `ghcr.io/mahmoodmakhloof/elevator-backend:test`
- `ghcr.io/mahmoodmakhloof/elevator-backend:prod`
- (same pattern for frontend-client, trader, admin, landing)

### Branch Protection (Recommended)

**Settings** → **Branches** → **Add rule**

For `main` branch:

- ✅ Require pull request reviews
- ✅ Require status checks to pass
- ✅ Require branches to be up to date

---

## 🚀 Deployment Process

### Deploy to Test

```bash
# Commit your changes
git add .
git commit -m "feat: new feature"

# Push to develop branch
git push origin develop
```

**What happens:**

1. GitHub Actions builds images
2. Pushes to `ghcr.io/mahmoodmakhloof/elevator-*:test`
3. SSHs to VPS
4. Pulls images to `/srv/elevator-test`
5. Restarts services
6. Runs health checks
7. Sends notification

**Monitor deployment:**

- GitHub: **Actions** tab → View workflow run
- VPS: `ssh user@vps` → `cd /srv/elevator-test && docker compose -f docker-compose.test.yml logs -f`

### Deploy to Production

```bash
# Merge develop into main
git checkout main
git merge develop

# Push to main branch
git push origin main
```

**What happens:**
Same as test, but:

- Uses `prod` tag
- Deploys to `/srv/elevator-prod`
- Creates database backup before deployment
- Has confirmation steps

### Manual Deployment (VPS)

If you need to deploy manually without GitHub Actions:

**Test:**

```bash
ssh user@your-vps
cd /srv/elevator-test
./scripts/deploy-test-new.sh
```

**Production:**

```bash
ssh user@your-vps
cd /srv/elevator-prod
./scripts/deploy-prod-new.sh
# Answer "yes" to confirmation prompt
```

---

## 🔄 Rollback Strategy

There is **no automatic rollback**: a deploy that fails after containers were
replaced stops red and says so. Roll back deliberately:

**GitHub:** Actions → *Rollback* → Run workflow → environment
(`production` / `test`), optionally a `release_id`. It joins the same
`deploy-<environment>` concurrency group as deploys, so it never overlaps one.

**On the VPS:**

```bash
cd /var/www/elevator-ecommerce            # production
./scripts/rollback.sh production --list   # recorded releases, newest first
./scripts/rollback.sh production          # back to the previous release
./scripts/rollback.sh production --to 20261010T120000Z-0123456789ab

cd /var/www/elevator-ecommerce-test       # staging
./scripts/rollback.sh test
```

What `scripts/rollback.sh` does:

1. Refuses unless `.release/current.env` belongs to the given environment
   (so the production rollback cannot run against the staging stack, or vice
   versa).
2. Validates the target manifest and checks that **all four** images exist
   locally, re-pulling a pruned one by digest if the registry is reachable.
   If any is still missing it refuses (exit 2) and **nothing is changed** —
   there is no partial rollback.
3. Checks out the target release's SHA (its compose files and nginx config),
   then `docker compose -f <that env's file> up -d` with the target digests.
   Volumes and the compose project name are untouched.
4. Production only: `nginx -t` then reload. Staging has no nginx and never
   touches production's.
5. Waits for backend readiness and every frontend from inside the containers
   (staging publishes no host ports).

**Limitations**

- The database is **not** rolled back. The target release must tolerate the
  current schema — which holds when migrations follow expand/contract (see
  above). Rolling back across a contract (destructive) migration requires
  restoring a database backup first.
- `.env` on the VPS is not versioned and is not restored.
- Releases deployed before this mechanism existed have no manifest; to go
  back to one of those, check out its commit and run
  `TAG=<tag> docker compose pull && docker compose up -d` by hand.
- Images are never pruned automatically; if a target image was pruned *and*
  GHCR is unreachable, the rollback refuses.

### Database restore (last resort)

```bash
cd /var/www/elevator-ecommerce
docker compose exec -T mysql \
  mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" < /path/to/backup.sql
```

---

## 🛠️ Troubleshooting

### Check Service Status

```bash
# View running containers
docker compose -f docker-compose.test.yml ps

# Check specific service logs
docker compose -f docker-compose.test.yml logs backend -f
docker compose -f docker-compose.test.yml logs frontend-client -f

# Check health status
docker inspect elevator-backend-test | grep -A 10 Health
```

### Common Issues

#### Backend won't start

```bash
# Check logs
docker compose -f docker-compose.test.yml logs backend --tail=100

# Common fixes:
# 1. Database not ready - wait 30s and restart
docker compose -f docker-compose.test.yml restart backend

# 2. Migration failed - run manually
docker compose -f docker-compose.test.yml exec backend npx prisma migrate deploy

# 3. Enum validation errors - verify DTOs use local enums (not Prisma enums)
```

#### Images won't pull (403 Forbidden)

```bash
# Login to GitHub Container Registry
echo "$GITHUB_TOKEN" | docker login ghcr.io -u mahmoodmakhloof --password-stdin

# Or use GitHub Personal Access Token with packages:read scope
```

#### Out of disk space

```bash
# Clean up old images and volumes
docker system prune -af --volumes
docker image prune -af --filter "until=72h"

# Check disk usage
df -h
docker system df
```

#### Port conflicts

```bash
# Check what's using the port
sudo lsof -i :4422
sudo lsof -i :3000

# Kill the process or change port in docker-compose.*.yml
```

### Health Check Commands

```bash
# Backend API
curl http://localhost:4422/api/v1/items

# Frontend apps
curl http://localhost:3000  # Landing
curl http://localhost:3001  # Client
curl http://localhost:3002  # Trader
curl http://localhost:3003  # Admin

# Database
docker compose exec mysql mysql -u elevator -p -e "SELECT 1"
```

### Performance Monitoring

```bash
# Container resource usage
docker stats

# View specific container
docker stats elevator-backend-prod

# Check logs for errors
docker compose logs --tail=100 | grep -i error
```

---

## 📊 Quick Reference

### Common Commands

```bash
# Local development
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml logs -f
docker compose -f docker-compose.dev.yml down

# Test environment (on VPS)
cd /srv/elevator-test
docker compose -f docker-compose.test.yml pull
docker compose -f docker-compose.test.yml up -d
docker compose -f docker-compose.test.yml ps
docker compose -f docker-compose.test.yml logs -f backend

# Production environment (on VPS)
cd /srv/elevator-prod
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps

# Database migrations
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npx prisma studio  # GUI on port 5555

# Backup database
docker compose exec mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" elevator_prod > backup.sql

# Restore database
docker compose exec -T mysql mysql -u root -p"$MYSQL_ROOT_PASSWORD" elevator_prod < backup.sql
```

### File Structure

```
elevator-ecommerce/
├── .github/workflows/
│   └── deploy.yml              # CI/CD pipeline
├── backend/
│   ├── Dockerfile              # Production build
│   └── Dockerfile.dev          # Development build
├── frontend-*/
│   └── Dockerfile              # Production build
├── docker-compose.dev.yml      # Local development
├── docker-compose.test.yml     # Test environment
├── docker-compose.prod.yml     # Production environment
└── scripts/
    ├── deploy-test-new.sh      # Manual test deployment
    └── deploy-prod-new.sh      # Manual prod deployment
```

---

## 🎯 Next Steps

1. ✅ Set up GitHub Secrets (VPS credentials)
2. ✅ Configure VPS (Docker, directories, .env files)
3. ✅ Test deployment to test environment (`git push origin develop`)
4. ✅ Verify test environment is working
5. ✅ Deploy to production (`git push origin main`)
6. ✅ Set up monitoring (optional: Prometheus, Grafana)
7. ✅ Configure SSL certificates (Let's Encrypt)
8. ✅ Set up DNS records for domains

---

## 📞 Support

For issues:

1. Check logs: `docker compose logs -f`
2. Review troubleshooting section above
3. Check GitHub Actions workflow run details
4. Verify environment variables are set correctly

---

**Last Updated:** December 16, 2025
