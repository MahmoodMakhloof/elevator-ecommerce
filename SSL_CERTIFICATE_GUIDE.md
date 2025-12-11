# SSL Certificate Issue - Solution Guide

## Problem
Your HTTPS connections show "Not Secure" in the browser, even though you have SSL certificates installed.

## Root Cause
You're currently using a **self-signed SSL certificate** (issued by: montralifts.com). Browsers don't trust self-signed certificates - they only trust certificates from recognized Certificate Authorities like Let's Encrypt.

**Current Certificate Status:**
```
Issuer: CN = montralifts.com (SELF-SIGNED ❌)
Expires: Dec 9 19:46:21 2026 GMT
```

## Solution

You have **two options**:

### Option 1: Use Let's Encrypt (Recommended) ✅
Get a **free, trusted SSL certificate** from Let's Encrypt that browsers will recognize.

**Requirements:**
- Your domain (montralifts.com) must be publicly accessible
- Port 80 (HTTP) must be open to the internet
- Email address for certificate notifications

**Steps:**

```bash
# 1. Stop Nginx temporarily
docker compose stop elevator-nginx

# 2. Run Certbot to obtain certificate
docker compose run --rm certbot certbot certonly \
    --standalone \
    --email admin@montralifts.com \
    --agree-tos \
    --no-eff-email \
    -d montralifts.com \
    -d www.montralifts.com \
    -d api.montralifts.com \
    -d trader.montralifts.com \
    -d admin.montralifts.com

# 3. Update Nginx configuration to use Let's Encrypt cert
# Edit nginx/conf.d/elevator.conf and change all SSL certificate lines:
# FROM:
#   ssl_certificate /etc/nginx/ssl/fullchain.pem;
#   ssl_certificate_key /etc/nginx/ssl/privkey.pem;
#
# TO:
#   ssl_certificate /etc/letsencrypt/live/montralifts.com/fullchain.pem;
#   ssl_certificate_key /etc/letsencrypt/live/montralifts.com/privkey.pem;

# 4. Restart Nginx
docker compose up -d elevator-nginx

# 5. Test
curl https://montralifts.com
# Should show ✓ Secure
```

### Option 2: Keep Self-Signed Certificate
If you can't use Let's Encrypt, keep the self-signed cert. Browsers will show "Not Secure" but the connection is still encrypted.

**Note:** For production, **self-signed certificates are NOT recommended**. Users may not trust your site.

---

## Automated Script (Option 1)

I've created an automated script to get the Let's Encrypt certificate:

```bash
chmod +x scripts/get-ssl-cert.sh
./scripts/get-ssl-cert.sh montralifts.com admin@montralifts.com
```

This script will:
1. Stop Nginx
2. Obtain certificate from Let's Encrypt using Certbot
3. Verify certificate
4. Restart Nginx with new certificate
5. Test configuration

---

## Manual Nginx Configuration Update

If you already have Let's Encrypt certificates, update `nginx/conf.d/elevator.conf`:

**Change these 4 server blocks:**

```nginx
# 1. API Server Block (line ~36)
server {
    listen 443 ssl;
    server_name api.montralifts.com;

    # Change FROM:
    ssl_certificate /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;
    
    # Change TO:
    ssl_certificate /etc/letsencrypt/live/montralifts.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/montralifts.com/privkey.pem;
}

# 2. Client Server Block (line ~74)
server {
    listen 443 ssl;
    http2 on;
    server_name montralifts.com www.montralifts.com;

    # Same changes as above
}

# 3. Trader Server Block (line ~106)
server {
    listen 443 ssl;
    http2 on;
    server_name trader.montralifts.com;

    # Same changes as above
}

# 4. Admin Server Block (line ~138)
server {
    listen 443 ssl;
    http2 on;
    server_name admin.montralifts.com;

    # Same changes as above
}
```

Then reload Nginx:
```bash
docker exec elevator-nginx nginx -t
docker exec elevator-nginx nginx -s reload
```

---

## Verify Certificate

After updating, verify the certificate:

```bash
# Check certificate details
openssl x509 -in /etc/letsencrypt/live/montralifts.com/fullchain.pem -noout -dates

# Expected output:
# notBefore=Dec 10 12:00:00 2025 GMT
# notAfter=Mar 10 12:00:00 2026 GMT
# Issuer: C = US, O = Let's Encrypt, CN = R3
```

---

## Automatic Renewal

Certbot automatically renews certificates 30 days before expiration. The container runs:
```bash
certbot renew --quiet
```

Every 12 hours. No action needed from you.

---

## Troubleshooting

### Certificate not found error
```
BIO_new_file() failed (SSL: error:80000002)
```
**Solution:** Run Certbot first to obtain the certificate.

### DNS validation fails
```
Error: Could not find a virtual host matching server_name
```
**Solution:** Make sure your domain DNS records point to this server's IP (158.220.116.112).

### Port 80 already in use
```
Error: Could not bind socket
```
**Solution:** Make sure HTTP traffic on port 80 is not blocked by firewall.

---

## Test HTTPS Connection

After obtaining the certificate:

```bash
# From your local machine
curl -v https://montralifts.com
# Should show:
# * SSL: certificate verify ok

curl -v https://trader.montralifts.com
# Should show:
# * SSL: certificate verify ok

curl -v https://admin.montralifts.com
# Should show:
# * SSL: certificate verify ok
```

**Browser test:**
1. Visit https://montralifts.com
2. Click the lock icon in address bar
3. Should show "Secure" (not "Not Secure")

---

## Current Status

**Self-Signed Certificate (Current):**
- ✓ Encrypts traffic (HTTPS works)
- ✓ No cost
- ✗ Browsers show "Not Secure" warning
- ✗ Users may not trust the site

**Let's Encrypt Certificate (Recommended):**
- ✓ Encrypts traffic
- ✓ Browsers show "Secure" (green lock)
- ✓ Free and automatic renewal
- ✓ Industry standard for production

---

## Next Steps

1. **Option A (Recommended):** Run the automated script
   ```bash
   chmod +x scripts/get-ssl-cert.sh
   ./scripts/get-ssl-cert.sh montralifts.com admin@montralifts.com
   ```

2. **Option B:** Manually follow the Let's Encrypt steps above

3. **Option C:** Keep self-signed cert (for development/testing only)

Choose Option A or B for production deployments.

