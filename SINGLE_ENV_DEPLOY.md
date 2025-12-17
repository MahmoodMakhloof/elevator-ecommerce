# 🎯 Single Environment Setup Guide

Your system uses **one unified environment** at `/var/www/elevator-ecommerce`

## 📋 GitHub Secrets (Required)

Go to: `https://github.com/MahmoodMakhloof/elevator-ecommerce/settings/secrets/actions`

Add these secrets:

```
VPS_HOST = YOUR_VPS_IP_ADDRESS
VPS_USER = root (or your SSH username)
VPS_SSH_KEY = [Full content of private SSH key]
VPS_SSH_PORT = 22 (optional)
```

**Note:** No need for `VPS_TEST_DIR` or `VPS_PROD_DIR` - using single path.

---

## 🖥️ VPS Setup

### 1. Install Docker (if not already installed)

```bash
ssh root@YOUR_VPS_IP

# Install Docker
curl -fsSL https://get.docker.com | sh
apt install docker-compose-plugin -y

# Verify
docker --version
docker compose version
```

### 2. Setup Project Directory

```bash
# Navigate to existing directory
cd /var/www/elevator-ecommerce

# Or create if it doesn't exist
mkdir -p /var/www/elevator-ecommerce
cd /var/www/elevator-ecommerce

# Clone or pull latest code
git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git .
# OR if already exists
git pull origin master
```

### 3. Create Environment File

```bash
cd /var/www/elevator-ecommerce
nano .env
```

Paste and customize:

```bash
# Database
MYSQL_ROOT_PASSWORD=your_secure_root_password
MYSQL_DATABASE=elevator_prod
MYSQL_USER=elevator
MYSQL_PASSWORD=your_secure_password

# Backend
JWT_SECRET=your_jwt_secret_minimum_32_characters_long
NODE_ENV=production

# Payment Gateway
PAYMOB_API_KEY=your_paymob_api_key
PAYMOB_HMAC_SECRET=your_paymob_hmac_secret
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_INTEGRATION_ID=your_integration_id

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloudinary_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret

# URLs
BACKEND_URL=https://api.montralifts.com
CORS_ORIGINS=https://montralifts.com,https://admin.montralifts.com,https://trader.montralifts.com,https://api.montralifts.com

# Docker Registry (for GitHub Actions)
DOCKER_REGISTRY=ghcr.io
DOCKER_USERNAME=mahmoodmakhloof
```

Save: `Ctrl+X`, `Y`, `Enter`

### 4. Setup SSH Key for GitHub Actions

```bash
# On your LOCAL machine, generate deploy key
ssh-keygen -t ed25519 -C "github-deploy" -f ~/.ssh/elevator_deploy

# Copy PUBLIC key
cat ~/.ssh/elevator_deploy.pub

# Copy PRIVATE key (for GitHub Secret)
cat ~/.ssh/elevator_deploy
```

**On VPS:**

```bash
# Add public key to authorized_keys
mkdir -p ~/.ssh
nano ~/.ssh/authorized_keys
# Paste the PUBLIC key, save and exit

chmod 600 ~/.ssh/authorized_keys
chmod 700 ~/.ssh
```

**On GitHub:**

- Paste PRIVATE key as `VPS_SSH_KEY` secret

---

## 🚀 Deployment Methods

### Method 1: Automatic (GitHub Actions)

Just push to master:

```bash
git add .
git commit -m "feat: your changes"
git push origin master
```

GitHub Actions will:

1. Build Docker images
2. Push to GitHub Container Registry
3. SSH to VPS
4. Pull images at `/var/www/elevator-ecommerce`
5. Restart services
6. Run health checks

Watch progress: `https://github.com/MahmoodMakhloof/elevator-ecommerce/actions`

### Method 2: Manual Deployment on VPS

```bash
# SSH to VPS
ssh root@YOUR_VPS_IP

# Navigate to project
cd /var/www/elevator-ecommerce

# Pull latest code
git pull origin master

# Option A: Pull pre-built images from GitHub
export DOCKER_REGISTRY=ghcr.io
export DOCKER_USERNAME=mahmoodmakhloof
docker compose pull
docker compose up -d

# Option B: Build locally
docker compose build
docker compose up -d

# Run migrations
docker compose exec backend npx prisma migrate deploy

# Check status
docker compose ps
```

### Method 3: Using Deploy Scripts

```bash
# On VPS
cd /var/www/elevator-ecommerce

# Make scripts executable (first time only)
chmod +x scripts/deploy-test-new.sh scripts/deploy-prod-new.sh

# Run deployment
./scripts/deploy-test-new.sh
```

---

## 🔍 Verify Deployment

```bash
# Check running containers
docker compose ps

# Should show all healthy:
# - elevator-backend
# - elevator-mysql
# - elevator-client
# - elevator-trader
# - elevator-admin
# - elevator-landing
# - elevator-nginx

# Test API
curl http://localhost:4422/api/v1/items

# Test frontends
curl http://localhost:3000  # Landing
curl http://localhost:3001  # Client
curl http://localhost:3002  # Trader
curl http://localhost:3003  # Admin

# View logs
docker compose logs -f backend
docker compose logs -f frontend-client
```

---

## 🔄 Common Operations

### View Logs

```bash
cd /var/www/elevator-ecommerce

# All services
docker compose logs -f

# Specific service
docker compose logs -f backend
docker compose logs -f nginx
```

### Restart Services

```bash
# Restart all
docker compose restart

# Restart specific service
docker compose restart backend
docker compose restart nginx
```

### Update and Restart

```bash
cd /var/www/elevator-ecommerce
git pull origin master
docker compose up -d --build
```

### Database Operations

```bash
# Run migrations
docker compose exec backend npx prisma migrate deploy

# Open Prisma Studio (on port 5555)
docker compose exec backend npx prisma studio

# Backup database
docker compose exec mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" elevator_prod > backup_$(date +%Y%m%d).sql

# Restore database
docker compose exec -T mysql mysql -u root -p"$MYSQL_ROOT_PASSWORD" elevator_prod < backup_20231216.sql
```

### Clean Up

```bash
# Remove stopped containers and old images
docker system prune -af

# Free up space (careful - removes volumes too)
docker system prune -af --volumes

# View disk usage
docker system df
```

---

## 🛠️ Troubleshooting

### Backend won't start

```bash
# Check logs
docker compose logs backend --tail=100

# Wait for database to be ready (30s) then restart
sleep 30 && docker compose restart backend

# Check database connection
docker compose exec mysql mysql -u elevator -p -e "SELECT 1"
```

### Frontend blank page

```bash
# Verify backend is running
curl http://localhost:4422/api/v1/items

# Check frontend logs
docker compose logs frontend-client --tail=50

# Rebuild frontend
docker compose up -d --build frontend-client
```

### Can't pull images (403)

```bash
# Login to GitHub Container Registry
echo "YOUR_GITHUB_TOKEN" | docker login ghcr.io -u mahmoodmakhloof --password-stdin

# Or build locally instead
docker compose build
```

### Out of disk space

```bash
# Check usage
df -h
docker system df

# Clean up
docker system prune -af --volumes
docker image prune -af --filter "until=72h"

# Clean old log files
journalctl --vacuum-time=7d
```

### Port conflicts

```bash
# Check what's using the port
lsof -i :4422
lsof -i :80

# Change port in docker-compose.yml if needed
# Example: "8080:4422" instead of "4422:4422"
```

---

## 📊 Project Structure

```
/var/www/elevator-ecommerce/
├── backend/               # NestJS backend
├── frontend-client/       # Customer marketplace
├── frontend-trader/       # Vendor dashboard
├── frontend-admin/        # Admin panel
├── frontend-landing/      # Landing page
├── nginx/                 # Reverse proxy config
├── docker-compose.yml     # Main compose file
├── .env                   # Environment variables
└── scripts/
    ├── deploy-test-new.sh
    └── deploy-prod-new.sh
```

---

## 🌐 DNS Configuration (If using domains)

Point these DNS A records to your VPS IP:

```
montralifts.com          → YOUR_VPS_IP
api.montralifts.com      → YOUR_VPS_IP
admin.montralifts.com    → YOUR_VPS_IP
trader.montralifts.com   → YOUR_VPS_IP
```

Then configure SSL in nginx (see `SSL_CERTIFICATE_GUIDE.md`)

---

## ✅ Quick Command Reference

```bash
# Deploy (automatic via GitHub)
git push origin master

# Deploy (manual on VPS)
cd /var/www/elevator-ecommerce && git pull && docker compose up -d

# View all logs
docker compose logs -f

# Restart everything
docker compose restart

# Stop everything
docker compose down

# Start everything
docker compose up -d

# Rebuild and restart
docker compose up -d --build

# Check status
docker compose ps

# Run migrations
docker compose exec backend npx prisma migrate deploy
```

---

**Deployment Location:** `/var/www/elevator-ecommerce`  
**Branch:** `master`  
**Compose File:** `docker-compose.yml`
