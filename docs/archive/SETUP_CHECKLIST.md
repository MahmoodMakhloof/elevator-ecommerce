# 🎯 Quick Setup Checklist

Complete this checklist to deploy your application.

## ✅ GitHub Setup (5 minutes)

### 1. Add Repository Secrets

Go to: `https://github.com/MahmoodMakhloof/elevator-ecommerce/settings/secrets/actions`

Click **"New repository secret"** and add:

```
Secret 1:
Name: VPS_HOST
Value: YOUR_VPS_IP_ADDRESS (e.g., 123.45.67.89)

Secret 2:
Name: VPS_USER
Value: YOUR_SSH_USERNAME (e.g., root or ubuntu)

Secret 3:
Name: VPS_SSH_KEY
Value: YOUR_PRIVATE_SSH_KEY (paste entire content of ~/.ssh/elevator_deploy_key)

Secret 4:
Name: VPS_TEST_DIR
Value: /srv/elevator-test

Secret 5:
Name: VPS_PROD_DIR
Value: /srv/elevator-prod

Secret 6 (optional):
Name: VPS_SSH_PORT
Value: 22
```

### 2. Create Deploy SSH Key

**On your local machine:**

```bash
# Generate SSH key for deployments
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/elevator_deploy_key

# Don't set a passphrase (press Enter twice)

# Display the public key
cat ~/.ssh/elevator_deploy_key.pub
```

Copy the output, you'll need it for VPS setup.

---

## 🖥️ VPS Setup (10 minutes)

### 1. SSH into your VPS

```bash
ssh root@YOUR_VPS_IP
# OR
ssh ubuntu@YOUR_VPS_IP
```

### 2. Install Docker & Dependencies

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose plugin
sudo apt install docker-compose-plugin -y

# Add current user to docker group (if not root)
sudo usermod -aG docker $USER

# Verify installation
docker --version
docker compose version
```

Expected output:

```
Docker version 24.x.x
Docker Compose version v2.x.x
```

### 3. Create Project Directories

```bash
# Create directories
sudo mkdir -p /srv/elevator-test
sudo mkdir -p /srv/elevator-prod

# Set ownership (replace 'root' with your username if needed)
sudo chown -R $USER:$USER /srv/elevator-test /srv/elevator-prod

# Clone repository for TEST
cd /srv/elevator-test
git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git .
git checkout develop

# Clone repository for PROD
cd /srv/elevator-prod
git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git .
git checkout main
```

### 4. Add GitHub Deploy Key to Authorized Keys

```bash
# Open authorized_keys file
nano ~/.ssh/authorized_keys

# Paste the PUBLIC key you generated earlier (from step 2 of GitHub setup)
# It should look like: ssh-ed25519 AAAAC3NzaC1lZDI1... github-actions-deploy

# Save and exit (Ctrl+X, Y, Enter)

# Set correct permissions
chmod 600 ~/.ssh/authorized_keys
chmod 700 ~/.ssh
```

### 5. Create Environment Files

**For TEST environment:**

```bash
cd /srv/elevator-test
nano .env
```

Paste this and replace with your values:

```bash
# Database
MYSQL_ROOT_PASSWORD=your_strong_root_password_here
MYSQL_DATABASE=elevator_test
MYSQL_USER=elevator
MYSQL_PASSWORD=your_strong_password_here

# Backend
JWT_SECRET=your_jwt_secret_minimum_32_characters_long
NODE_ENV=production

# Payment (get from Paymob dashboard)
PAYMOB_API_KEY=your_paymob_api_key
PAYMOB_HMAC_SECRET=your_paymob_hmac_secret
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_INTEGRATION_ID=your_integration_id

# Cloudinary (get from Cloudinary dashboard)
CLOUDINARY_CLOUD_NAME=your_cloudinary_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret

# Docker Registry
DOCKER_REGISTRY=ghcr.io
DOCKER_USERNAME=mahmoodmakhloof
```

Save and exit (Ctrl+X, Y, Enter)

**For PROD environment:**

```bash
cd /srv/elevator-prod
nano .env
```

Paste the same template but with **DIFFERENT, STRONGER passwords** and `MYSQL_DATABASE=elevator_prod`

### 6. Test SSH Connection from GitHub

On your **local machine**, test the SSH key:

```bash
ssh -i ~/.ssh/elevator_deploy_key YOUR_USER@YOUR_VPS_IP "echo 'SSH connection successful!'"
```

You should see: `SSH connection successful!`

---

## 🚀 First Deployment

### Option A: Automatic (via GitHub Actions)

**Deploy to TEST:**

```bash
# On your local machine
git checkout develop
git add .
git commit -m "chore: initial deployment setup"
git push origin develop
```

Then:

1. Go to GitHub → Actions tab
2. Watch the deployment workflow
3. Wait ~10 minutes for build + deploy

**Deploy to PROD:**

```bash
git checkout main
git merge develop
git push origin main
```

### Option B: Manual (directly on VPS)

**Deploy TEST manually:**

```bash
# SSH into VPS
ssh root@YOUR_VPS_IP

# Go to test directory
cd /srv/elevator-test

# Pull latest code
git pull origin develop

# Start services (first time, no images yet, so build locally)
docker compose -f docker-compose.test.yml build
docker compose -f docker-compose.test.yml up -d

# Wait 30 seconds for database
sleep 30

# Run migrations
docker compose -f docker-compose.test.yml exec backend npx prisma migrate deploy

# Check status
docker compose -f docker-compose.test.yml ps
```

**Deploy PROD manually:**

```bash
cd /srv/elevator-prod
git pull origin main
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
sleep 30
docker compose -f docker-compose.prod.yml exec backend npx prisma migrate deploy
docker compose -f docker-compose.prod.yml ps
```

---

## 🔍 Verify Deployment

### Check Services

```bash
# On VPS
docker compose -f docker-compose.test.yml ps
```

All services should show "Up" and "healthy".

### Test API

```bash
# From VPS
curl http://localhost:4422/api/v1/items

# Should return JSON (maybe empty array)
```

### Test Frontend

```bash
curl http://localhost:3000  # Landing
curl http://localhost:3001  # Client
curl http://localhost:3002  # Trader
curl http://localhost:3003  # Admin
```

Each should return HTML.

### Check Logs

```bash
# View all logs
docker compose -f docker-compose.test.yml logs -f

# View specific service
docker compose -f docker-compose.test.yml logs backend -f
```

Press `Ctrl+C` to exit logs.

---

## 🌐 DNS & SSL Setup (Optional but Recommended)

### 1. Point DNS to VPS

In your domain registrar (Namecheap, GoDaddy, etc.):

```
A Record: montralifts.com          → YOUR_VPS_IP
A Record: test.montralifts.com     → YOUR_VPS_IP
A Record: api.montralifts.com      → YOUR_VPS_IP
A Record: test-api.montralifts.com → YOUR_VPS_IP
A Record: admin.montralifts.com    → YOUR_VPS_IP
A Record: trader.montralifts.com   → YOUR_VPS_IP
```

Wait 5-60 minutes for DNS propagation.

### 2. Verify DNS

```bash
# From your local machine
nslookup montralifts.com
# Should show YOUR_VPS_IP
```

### 3. Get SSL Certificates

```bash
# On VPS
cd /srv/elevator-prod

# Install certbot
sudo apt install certbot -y

# Get certificates (replace with your domains)
sudo certbot certonly --standalone -d montralifts.com -d api.montralifts.com -d admin.montralifts.com -d trader.montralifts.com

# Follow prompts, enter email

# Certificates saved to: /etc/letsencrypt/live/montralifts.com/
```

### 4. Update Nginx Config

Edit `nginx/conf.d/elevator.conf` to use SSL (documentation in SSL_CERTIFICATE_GUIDE.md).

---

## ✅ Deployment Complete!

**Test Environment:**

- API: `http://YOUR_VPS_IP:4422/api/v1`
- Landing: `http://YOUR_VPS_IP:3000`
- Client: `http://YOUR_VPS_IP:3001`
- Trader: `http://YOUR_VPS_IP:3002`
- Admin: `http://YOUR_VPS_IP:3003`

**Production Environment:**
Same ports, or access via domain names once DNS is configured.

---

## 🆘 Troubleshooting

### Can't SSH to VPS

```bash
# Check if SSH key is correct
ssh -vvv -i ~/.ssh/elevator_deploy_key YOUR_USER@YOUR_VPS_IP
```

### GitHub Actions fails

1. Check Secrets are set correctly
2. Verify SSH key has no passphrase
3. Check VPS directories exist: `/srv/elevator-test` and `/srv/elevator-prod`

### Backend won't start

```bash
# Check logs
docker compose -f docker-compose.test.yml logs backend --tail=100

# Common fix: restart after 30 seconds (database needs time)
docker compose -f docker-compose.test.yml restart backend
```

### Frontend shows blank page

1. Check `NEXT_PUBLIC_API_URL` in build args
2. Verify backend is running: `curl http://localhost:4422/api/v1/items`
3. Check frontend logs: `docker compose logs frontend-client`

---

## 📞 Need Help?

See full documentation: [DEPLOYMENT.md](./DEPLOYMENT.md)

Common commands reference:

```bash
# View logs
docker compose logs -f

# Restart service
docker compose restart backend

# Rebuild and restart
docker compose up -d --build

# Stop everything
docker compose down

# Clean up space
docker system prune -af
```

---

**Setup Time:** ~15 minutes  
**First Deployment:** ~10 minutes  
**Future Deployments:** ~5 minutes (automatic)
