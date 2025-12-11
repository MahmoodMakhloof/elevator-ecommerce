# 🔐 Fix SSL Certificate - Quick Steps

## Problem
❌ Your site shows "Not Secure" in browser  
❌ Self-signed certificate (not trusted)

## Solution (3 Steps)

### Step 1: Stop Nginx
```bash
docker compose stop elevator-nginx
```

### Step 2: Get Free Certificate from Let's Encrypt
```bash
docker compose run --rm certbot certbot certonly \
    --standalone \
    --email admin@montralifts.com \
    --agree-tos \
    --non-interactive \
    -d montralifts.com \
    -d www.montralifts.com \
    -d api.montralifts.com \
    -d trader.montralifts.com \
    -d admin.montralifts.com
```

Replace `admin@montralifts.com` with your email.

### Step 3: Update Nginx Config & Restart

Edit `nginx/conf.d/elevator.conf` and replace in ALL 4 server blocks:

**OLD:**
```nginx
ssl_certificate /etc/nginx/ssl/fullchain.pem;
ssl_certificate_key /etc/nginx/ssl/privkey.pem;
```

**NEW:**
```nginx
ssl_certificate /etc/letsencrypt/live/montralifts.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/montralifts.com/privkey.pem;
```

Then restart:
```bash
docker compose up -d elevator-nginx
```

## Verify
```bash
curl https://montralifts.com
# Should work without certificate errors
```

## Done ✅
Your site is now secure with a trusted certificate!

---

**If something goes wrong:** Keep the self-signed cert settings in nginx/conf.d/elevator.conf  
It still encrypts traffic, just shows "Not Secure" (not recommended for production)
