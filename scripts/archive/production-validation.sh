#!/bin/bash

# Color output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== PRODUCTION VALIDATION CHECKLIST ===${NC}"
echo ""

echo -e "${YELLOW}STEP 1: Verify this is the correct server${NC}"
echo "---"
echo "Your server's IP address(es):"
hostname -I
echo ""
echo "Check this in your domain DNS settings:"
echo "  montralifts.com A record should point to the IP above"
echo "  trader.montralifts.com CNAME or A record should point to the IP above"
echo "  admin.montralifts.com CNAME or A record should point to the IP above"
echo ""

echo -e "${YELLOW}STEP 2: Force Nginx reload${NC}"
echo "---"
echo "Reloading Nginx configuration..."
docker exec elevator-nginx nginx -s reload && echo "✓ Nginx reloaded successfully" || echo "✗ Nginx reload failed"
echo ""

echo -e "${YELLOW}STEP 3: Verify Nginx is listening on HTTPS${NC}"
echo "---"
docker exec elevator-nginx netstat -tulpn 2>/dev/null | grep -E ":(80|443)" || echo "Using ss instead:" && docker exec elevator-nginx ss -tulpn | grep -E ":(80|443)"
echo ""

echo -e "${YELLOW}STEP 4: Test HTTPS endpoints (requires curl with SSL)${NC}"
echo "---"
echo "Testing localhost redirects (HTTP should redirect to HTTPS):"
curl -s -I http://localhost/api/v1/items 2>&1 | head -2
echo ""

echo -e "${YELLOW}STEP 5: Verify certificate is valid${NC}"
echo "---"
if [ -f /etc/letsencrypt/live/montralifts.com/fullchain.pem ]; then
    echo "SSL Certificate found:"
    openssl x509 -in /etc/letsencrypt/live/montralifts.com/fullchain.pem -noout -dates
else
    echo "⚠️  SSL Certificate not found at expected location"
fi
echo ""

echo -e "${YELLOW}STEP 6: Check if domain DNS resolves correctly${NC}"
echo "---"
echo "Try this from your local machine (not on the server):"
echo "  nslookup montralifts.com"
echo "  nslookup trader.montralifts.com"
echo "  nslookup admin.montralifts.com"
echo ""
echo "Or use dig:"
echo "  dig montralifts.com +short"
echo "  dig trader.montralifts.com +short"
echo "  dig admin.montralifts.com +short"
echo ""

echo -e "${YELLOW}STEP 7: Clear CloudFlare cache (if applicable)${NC}"
echo "---"
echo "If you're using CloudFlare:"
echo "  1. Go to CloudFlare dashboard"
echo "  2. Select your domain"
echo "  3. Caching > Purge Cache > Purge Everything"
echo "  4. Wait 30 seconds for cache to clear"
echo ""

echo -e "${YELLOW}STEP 8: Force browser cache clear${NC}"
echo "---"
echo "From your browser:"
echo "  - Clear all cookies and site data for montralifts.com, trader.montralifts.com, admin.montralifts.com"
echo "  - Hard refresh: Ctrl+Shift+R (Windows/Linux) or Cmd+Shift+R (Mac)"
echo ""

echo -e "${YELLOW}STEP 9: Verify each container is serving correct content${NC}"
echo "---"
echo "Testing from inside containers:"
echo ""
echo "elevator-client (http://localhost:3001):"
docker exec elevator-client wget -q -O- http://localhost:3000 2>/dev/null | grep -o "<title>[^<]*</title>"
echo ""
echo "elevator-trader (http://localhost:3002):"
docker exec elevator-trader wget -q -O- http://localhost:3000 2>/dev/null | grep -o "<title>[^<]*</title>"
echo ""
echo "elevator-admin (http://localhost:3003):"
docker exec elevator-admin wget -q -O- http://localhost:3000 2>/dev/null | grep -o "<title>[^<]*</title>"
echo ""

echo -e "${YELLOW}STEP 10: View actual Nginx upstreams being used${NC}"
echo "---"
echo "Current Nginx config upstreams:"
docker exec elevator-nginx cat /etc/nginx/conf.d/elevator.conf | grep -A 2 "upstream (client|trader|admin)"
echo ""

echo -e "${YELLOW}STEP 11: Monitor Nginx access logs in real-time${NC}"
echo "---"
echo "To watch incoming requests run:"
echo "  docker logs -f elevator-nginx | grep -E 'montralifts.com|trader|admin'"
echo ""
echo "Or access logs:"
echo "  docker exec elevator-nginx tail -f /var/log/nginx/access.log"
echo ""

echo -e "${YELLOW}STEP 12: Final diagnostic - Restart everything fresh${NC}"
echo "---"
echo "If the above steps don't work, perform a complete restart:"
echo "  docker compose down"
echo "  docker volume prune -f"
echo "  docker compose up -d --build"
echo "  # Wait 30 seconds for containers to stabilize"
echo "  docker compose ps"
echo ""

echo -e "${BLUE}=== RECOMMENDED NEXT STEPS ===${NC}"
echo ""
echo "1. Run the checks above STEP 9 to confirm each container is working"
echo "2. If containers are correct, the issue is external (DNS/caching/proxy)"
echo "3. Use 'dig' or 'nslookup' from your LOCAL machine to verify DNS"
echo "4. If DNS points here, clear CloudFlare cache"
echo "5. If domains still wrong, check if another old server is still running"
echo ""
echo "To identify which server is actually serving production:"
echo "  curl -v https://montralifts.com 2>&1 | grep -E '(Server:|X-Powered-By:|<title>)'"
echo ""
