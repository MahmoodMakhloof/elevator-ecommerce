# Deployment Guide

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

## Overview

This guide covers deploying the Elevator Marketplace platform to production.

## Prerequisites

- Node.js 18+ installed
- MySQL/MariaDB database (managed or self-hosted)
- Cloudinary account (for image uploads)
- Domain name (optional)

## Database Setup

### Option 1: Railway MySQL (Recommended)

1. Create account at [railway.app](https://railway.app)
2. Create new MySQL database
3. Copy connection string
4. Update `DATABASE_URL` in backend `.env`

### Option 2: AWS RDS MySQL

1. Create RDS MySQL instance
2. Configure security groups
3. Get connection string
4. Update `DATABASE_URL`

### Option 3: DigitalOcean Managed Database

1. Create MySQL database on DigitalOcean
2. Configure firewall rules
3. Get connection string
4. Update `DATABASE_URL`

### Option 4: PlanetScale (Serverless MySQL)

1. Create account at [planetscale.com](https://planetscale.com)
2. Create new database
3. Copy connection string
4. Update `DATABASE_URL`

## Backend Deployment

### Railway (Recommended)

1. **Connect Repository:**

   - Go to [railway.app](https://railway.app)
   - New Project > Deploy from GitHub
   - Select repository
   - Select `backend` folder

2. **Environment Variables:**

   ```
   DATABASE_URL=mysql://user:password@host:3306/database
   JWT_SECRET=<generate-strong-secret>
   JWT_EXPIRE=7d
   CLOUDINARY_CLOUD_NAME=
   CLOUDINARY_API_KEY=
   CLOUDINARY_API_SECRET=
   STRIPE_SECRET=<your-stripe-secret> # Optional - set for real payments. If unset, a mock payment flow is used.
   PORT=4422
   NODE_ENV=production
   CLOUDINARY_CLOUD_NAME=<your-cloud-name>
   CLOUDINARY_API_KEY=<your-api-key>
   CLOUDINARY_API_SECRET=<your-api-secret>
   CORS_ORIGIN=<your-frontend-url>
   ```

3. **Build Settings:**

   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start:prod`

4. **Run Migrations:**
   ```bash
   railway run npm run prisma:migrate deploy
   ```

### Render

1. **Create Web Service:**

   - New > Web Service
   - Connect repository
   - Root Directory: `backend`

2. **Build & Start:**

   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start:prod`

3. **Environment Variables:** (Same as Railway)

4. **Database:**
   - Create MySQL database
   - Copy connection string

### AWS (EC2 + RDS)

1. **Launch EC2 Instance:**

   - Ubuntu 22.04 LTS
   - t3.medium or larger
   - Security group: Allow port 4422

2. **Install Dependencies:**

   ```bash
   sudo apt update
   sudo apt install nodejs npm mysql-client
   ```

3. **Clone Repository:**

   ```bash
   git clone <your-repo>
   cd elevator-marketplace/backend
   ```

4. **Install & Build:**

   ```bash
   npm install
   npm run build
   ```

5. **Set Environment Variables:**

   ```bash
   nano .env
   # Add all required variables
   ```

6. **Run Migrations:**

   ```bash
   npm run prisma:migrate deploy
   ```

7. **Start with PM2:**

   ```bash
   npm install -g pm2
   pm2 start dist/main.js --name elevator-api
   pm2 save
   pm2 startup
   ```

8. **Setup Nginx Reverse Proxy:**

   ```nginx
   server {
       listen 80;
       server_name api.yourdomain.com;

       location / {
           proxy_pass http://localhost:4422;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

## Frontend Deployment

### Vercel (Recommended for Next.js)

1. **Connect Repository:**

   - Go to [vercel.com](https://vercel.com)
   - Import Project
   - Select repository
   - Root Directory: `frontend`

2. **Environment Variables:**

   ```
   NEXT_PUBLIC_API_URL=https://your-api-domain.com/api/v1
   ```

3. **Build Settings:**

   - Framework Preset: Next.js
   - Build Command: `npm run build`
   - Output Directory: `.next`

4. **Deploy:**
   - Click Deploy
   - Vercel automatically builds and deploys

### Netlify

1. **Create Site:**

   - New Site from Git
   - Connect repository
   - Base directory: `frontend`

2. **Build Settings:**

   - Build command: `npm run build`
   - Publish directory: `.next`

3. **Environment Variables:**
   ```
   NEXT_PUBLIC_API_URL=https://your-api-domain.com/api/v1
   ```

### AWS Amplify

1. **Create App:**

   - Connect repository
   - Select `frontend` folder

2. **Build Settings:**
   ```yaml
   version: 1
   frontend:
     phases:
       preBuild:
         commands:
           - npm install
       build:
         commands:
           - npm run build
     artifacts:
       baseDirectory: .next
       files:
         - "**/*"
   ```

## Database Migrations

### Production Migrations

```bash
# Connect to production database
export DATABASE_URL="mysql://user:password@host:3306/database"

# Run migrations
cd backend
npm run prisma:migrate deploy

# Generate Prisma Client
npm run prisma:generate
```

## SSL/HTTPS Setup

### Using Cloudflare (Recommended)

1. Add domain to Cloudflare
2. Set DNS records
3. Enable SSL/TLS (Full mode)
4. Cloudflare automatically provides SSL

### Using Let's Encrypt

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx

# Get certificate
sudo certbot --nginx -d yourdomain.com

# Auto-renewal
sudo certbot renew --dry-run
```

## Monitoring

### Application Monitoring

- **Sentry** - Error tracking
- **LogRocket** - Session replay
- **New Relic** - Performance monitoring

### Database Monitoring

- **phpMyAdmin** - MySQL/MariaDB administration
- **MySQL Workbench** - Official MySQL GUI
- **DBeaver** - Universal database tool
- **TablePlus** - Modern database GUI
- **AWS CloudWatch** - For RDS

## Backup Strategy

### Database Backups

1. **Automated Backups:**

   - Railway: Automatic backups
   - AWS RDS: Automated snapshots
   - DigitalOcean: Automatic backups
   - PlanetScale: Automatic backups

2. **Manual Backup:**

   ```bash
   mysqldump -h hostname -u username -p database_name > backup.sql
   ```

3. **Restore:**
   ```bash
   mysql -h hostname -u username -p database_name < backup.sql
   ```

## Performance Optimization

1. **Enable Caching:**

   - Redis for session storage
   - CDN for static assets
   - Database query caching

2. **Database Indexing:**

   - Ensure Prisma indexes are created
   - Monitor slow queries

3. **Image Optimization:**
   - Use Cloudinary transformations
   - Lazy load images in frontend

## Security Checklist

- [ ] Strong JWT secret
- [ ] HTTPS enabled
- [ ] CORS configured correctly
- [ ] Environment variables secured
- [ ] Database credentials secure
- [ ] Rate limiting enabled
- [ ] Input validation on all endpoints
- [ ] SQL injection prevention (Prisma)
- [ ] XSS protection
- [ ] Regular security updates

## Troubleshooting

### Backend Issues

1. **Database Connection:**

   ```bash
   # Test connection
   mysql -h hostname -u username -p database_name
   # Or using connection string
   mysql $DATABASE_URL
   ```

2. **Migration Issues:**

   ```bash
   # Reset database (development only)
   npm run prisma:migrate reset
   ```

3. **Build Errors:**
   ```bash
   # Clear cache
   rm -rf node_modules dist
   npm install
   npm run build
   ```

### Frontend Issues

1. **API Connection:**

   - Check `NEXT_PUBLIC_API_URL`
   - Verify CORS settings
   - Check network tab in browser

2. **Build Errors:**
   ```bash
   # Clear cache
   rm -rf .next node_modules
   npm install
   npm run build
   ```

## Scaling

### Horizontal Scaling

1. **Load Balancer:**

   - Use AWS ALB or Cloudflare Load Balancer
   - Multiple backend instances

2. **Database:**

   - Read replicas for queries
   - Connection pooling

   **Payment provider (Egypt) notes**

   - For Egypt-specific payment providers we recommend Fawry or Paymob.
   - Fawry integration checklist:
     - Set these environment variables in your backend `.env` or the hosting provider:
       - `FAWRY_MERCHANT_CODE`
       - `FAWRY_SECRET_KEY`
       - `FAWRY_WEBHOOK_SECRET` (used to verify webhook HMAC signatures)
     - Configure your production Fawry webhook endpoint to:
       `https://your-api-domain.com/api/v1/payments/webhook`
     - The webhook handler in this project expects an HMAC-SHA256 signature of the JSON payload
       (hex) in the `x-fawry-signature` header. The handler will verify the signature when
       `FAWRY_WEBHOOK_SECRET` is set.
     - For local development you can simulate webhooks with:
       `node backend/scripts/simulate-fawry-webhook.js`

3. **CDN:**
   - Cloudflare or AWS CloudFront
   - Cache static assets

### Vertical Scaling

1. **Increase Resources:**

   - More CPU/RAM for backend
   - Larger database instance

2. **Optimize Queries:**
   - Add database indexes
   - Optimize Prisma queries

## Cost Estimation

### Small Scale (100-1000 users)

- Backend: $10-20/month (Railway/Render)
- Database: $5-10/month (Supabase)
- Frontend: Free (Vercel)
- Storage: $5/month (Cloudinary)
- **Total: ~$20-35/month**

### Medium Scale (1000-10000 users)

- Backend: $50-100/month
- Database: $25-50/month
- Frontend: $20/month (Vercel Pro)
- Storage: $20/month
- **Total: ~$115-190/month**

### Large Scale (10000+ users)

- Backend: $200+/month (AWS)
- Database: $100+/month (RDS)
- Frontend: $50+/month
- Storage: $50+/month
- CDN: $50+/month
- **Total: ~$450+/month**

---

**Ready for Production** 🚀 | **Scalable Architecture** 📈 | **Egypt Market** 🇪🇬

## VPS Deployment (Docker Compose)

This section covers deploying to a Linux VPS using Docker Compose.

### Prerequisites (on VPS)

- Ubuntu 20.04+ (or compatible)
- Docker and Docker Compose installed
- Port 80 and 443 open to the server
- A DNS record pointing your domains to the VPS public IP

### Quick steps

1. **Setup VPS:**
   On the VPS, run the setup script (interactive):
   ```bash
   sudo bash vps-setup.sh
   ```

2. **Clone Repository:**
   Clone repository to the target directory (example uses `/var/www/elevator-ecommerce`):
   ```bash
   cd /var/www
   sudo git clone <your-repo-url> elevator-ecommerce
   sudo chown -R $USER:$USER elevator-ecommerce
   ```

3. **Configure Environment:**
   Copy `.env.production.example` to `.env.production` and fill values:
   ```bash
   cp .env.production.example .env.production
   # edit .env.production -- set DB and secrets
   ```

4. **Nginx Configuration:**
   Ensure `nginx/conf.d/elevator.conf` has your domain names and cert paths.

5. **Start Services:**
   ```bash
   docker compose up -d --build
   ```

6. **Run Migrations:**
   ```bash
   docker compose exec -T backend npm run prisma:migrate:deploy
   ```

7. **Verify Logs:**
   ```bash
   docker compose logs -f backend
   ```

### GitHub Actions setup

Add these secrets to the repository (Settings → Secrets):

- `VPS_HOST` (IP or hostname of VPS)
- `VPS_USER` (ssh username)
- `VPS_SSH_KEY` (private key for SSH login)
- `VPS_SSH_PORT` (optional, default 22)
- `VPS_DIR` (path to repo on VPS, e.g. `/var/www/elevator-ecommerce`)

The workflow `deploy-vps.yml` will:
- Checkout the repo on CI
- SSH into the VPS
- Pull latest changes, then run `docker compose up -d --build`

### Notes & Troubleshooting

- If you use `docker compose` plugin (v2) the command `docker compose up` is used. If not, you may need `docker-compose` instead.
- For Let's Encrypt certs, run certbot on the VPS and ensure `/etc/letsencrypt` is mounted into the nginx container or referenced by your nginx config.
- If frontends are Next.js, the included Dockerfiles produce production builds.

