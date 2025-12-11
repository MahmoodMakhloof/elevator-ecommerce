#!/bin/bash

# Get SSL Certificate from Let's Encrypt using Certbot
# This script obtains a trusted SSL certificate for your domain

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}         OBTAINING SSL CERTIFICATE FROM LET'S ENCRYPT${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""

# Check if domain name is provided
if [ -z "$1" ]; then
    echo -e "${YELLOW}Usage: $0 <domain> [email]${NC}"
    echo ""
    echo "Example:"
    echo "  $0 montralifts.com admin@montralifts.com"
    echo ""
    exit 1
fi

DOMAIN="$1"
EMAIL="${2:-admin@${DOMAIN}}"

echo -e "${YELLOW}Domain: ${NC}$DOMAIN"
echo -e "${YELLOW}Email: ${NC}$EMAIL"
echo ""

# Stop Nginx temporarily
echo -e "${BLUE}[1/5] Stopping Nginx to allow Let's Encrypt validation...${NC}"
docker compose stop nginx

# Wait a bit
sleep 2

# Run Certbot to get certificate
echo -e "${BLUE}[2/5] Running Certbot to obtain certificate...${NC}"
docker compose run --rm certbot certbot certonly \
    --standalone \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    --preferred-challenges http \
    -d "$DOMAIN" \
    -d "www.$DOMAIN" \
    -d "api.$DOMAIN" \
    -d "trader.$DOMAIN" \
    -d "admin.$DOMAIN"

# Verify certificate was created
echo ""
echo -e "${BLUE}[3/5] Verifying certificate...${NC}"
if [ -f "/var/lib/docker/volumes/elevator-ecommerce_certbot-certs/_data/live/$DOMAIN/fullchain.pem" ]; then
    echo -e "${GREEN}✓ Certificate obtained successfully${NC}"
    openssl x509 -in "/var/lib/docker/volumes/elevator-ecommerce_certbot-certs/_data/live/$DOMAIN/fullchain.pem" -noout -dates
else
    echo -e "${RED}✗ Certificate not found${NC}"
    echo "Certbot volume path issue. Trying to start Nginx again..."
    docker compose up -d elevator-nginx
    exit 1
fi

# Restart Nginx
echo ""
echo -e "${BLUE}[4/5] Restarting Nginx with new certificate...${NC}"
docker compose up -d nginx

# Wait for Nginx to start
sleep 3

# Test Nginx configuration
echo -e "${BLUE}[5/5] Testing Nginx configuration...${NC}"
docker exec elevator-nginx nginx -t && echo -e "${GREEN}✓ Nginx configuration OK${NC}" || echo -e "${RED}✗ Nginx configuration error${NC}"

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}                    ✅ SSL CERTIFICATE OBTAINED${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "Your domain is now using a trusted SSL certificate from Let's Encrypt!"
echo ""
echo "Certificate details:"
echo "  Domain: $DOMAIN"
echo "  Issuer: Let's Encrypt"
echo "  Expires: 3 months from now"
echo ""
echo "The certificate will auto-renew 30 days before expiration."
echo ""
echo "Test your HTTPS connection:"
echo "  curl https://$DOMAIN"
echo "  curl https://api.$DOMAIN"
echo "  curl https://trader.$DOMAIN"
echo "  curl https://admin.$DOMAIN"
echo ""
