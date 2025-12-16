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

### Branch Strategy

- **`develop`** → Deploys to **TEST** environment automatically
- **`main`** → Deploys to **PROD** environment automatically

### Pipeline Flow

```
Push to develop/main
    ↓
GitHub Actions triggers
    ↓
Build 5 Docker images (backend + 4 frontends)
    ↓
Push to GitHub Container Registry (ghcr.io)
    ↓
SSH into VPS
    ↓
Pull new images
    ↓
Zero-downtime restart
    ↓
Run health checks
    ↓
Auto-rollback on failure
```

### Image Tags

Each deployment creates two tags:

- `test` or `prod` (latest for that environment)
- `test-abc1234` or `prod-abc1234` (git SHA for rollback)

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

### Automatic Rollback

If deployment fails health checks, GitHub Actions automatically:

1. Reverts to previous git commit
2. Pulls previous Docker images
3. Restarts services

### Manual Rollback

**Option 1: Via Git SHA Tags**

```bash
# List available image tags
docker images | grep elevator-backend

# Roll back to specific SHA
export DOCKER_REGISTRY=ghcr.io
export DOCKER_USERNAME=mahmoodmakhloof

# Pull specific version
docker pull ghcr.io/mahmoodmakhloof/elevator-backend:prod-abc1234

# Tag it as current
docker tag ghcr.io/mahmoodmakhloof/elevator-backend:prod-abc1234 \
           ghcr.io/mahmoodmakhloof/elevator-backend:prod

# Restart services
docker compose -f docker-compose.prod.yml up -d
```

**Option 2: Via Git Commit**

```bash
ssh user@your-vps
cd /srv/elevator-prod

# Find previous working commit
git log --oneline -n 10

# Reset to that commit
git reset --hard abc1234

# Pull images from that version
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

**Option 3: Database Rollback**

```bash
# Restore from backup (created automatically during prod deployment)
ssh user@your-vps
cd /srv/elevator-prod

# List backups
ls -lh /tmp/backup-*.sql

# Restore specific backup
docker compose -f docker-compose.prod.yml exec -T mysql \
  mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" < /tmp/backup-20231216-143000.sql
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
