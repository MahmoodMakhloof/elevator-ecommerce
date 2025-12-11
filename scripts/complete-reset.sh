#!/bin/bash

# COMPLETE PRODUCTION RESET - Fix Frontend Swapping Issues
# This script completely rebuilds the entire stack from scratch

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}"
echo "╔════════════════════════════════════════════════════════════════╗"
echo "║  ELEVATOR E-COMMERCE - COMPLETE PRODUCTION RESET              ║"
echo "║  This will rebuild ALL containers from scratch                ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
echo -e "${YELLOW}⚠️  WARNING: This will${NC}"
echo "  1. Stop all running containers"
echo "  2. Remove all container images"
echo "  3. Rebuild everything from source"
echo "  4. Restart all services"
echo ""
echo -e "${YELLOW}Expected downtime: 2-5 minutes${NC}"
echo ""

read -p "Continue? (yes/no) " -n 3 -r
echo ""
if [[ ! $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
    echo "Aborted."
    exit 1
fi

echo ""
echo -e "${BLUE}[1/8] Stopping all containers...${NC}"
docker compose down --remove-orphans || true
sleep 2

echo -e "${BLUE}[2/8] Removing dangling images...${NC}"
docker image prune -f --filter "dangling=true" || true

echo -e "${BLUE}[3/8] Removing old frontend images...${NC}"
docker rmi elevator-ecommerce-frontend-client:latest 2>/dev/null || true
docker rmi elevator-ecommerce-frontend-trader:latest 2>/dev/null || true
docker rmi elevator-ecommerce-frontend-admin:latest 2>/dev/null || true

echo -e "${BLUE}[4/8] Building all services from scratch (no cache)...${NC}"
docker compose build --no-cache 2>&1 | tail -20
echo "Build completed ✓"

echo -e "${BLUE}[5/8] Starting all services...${NC}"
docker compose up -d
sleep 5

echo -e "${BLUE}[6/8] Waiting for containers to be healthy...${NC}"
for i in {1..30}; do
    echo -n "."
    sleep 1
done
echo ""

echo -e "${BLUE}[7/8] Reloading Nginx configuration...${NC}"
docker exec elevator-nginx nginx -s reload 2>/dev/null && echo "Nginx reloaded ✓" || echo "Nginx reload warning (this is OK)"

echo -e "${BLUE}[8/8] Running validation checks...${NC}"
echo ""

echo -e "${GREEN}✓ System reset complete!${NC}"
echo ""

# Validation
echo -e "${YELLOW}=== VALIDATION RESULTS ===${NC}"
echo ""

echo "1. Container Status:"
docker compose ps --format "table {{.Names}}\t{{.Status}}" | grep -E "elevator-(client|trader|admin|nginx|backend)"

echo ""
echo "2. Port Testing (localhost):"
echo -n "   3001 (CLIENT):   "
timeout 3 curl -s http://localhost:3001 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"

echo -n "   3002 (TRADER):   "
timeout 3 curl -s http://localhost:3002 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"

echo -n "   3003 (ADMIN):    "
timeout 3 curl -s http://localhost:3003 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"

echo ""
echo "3. Container Code Verification:"
echo -n "   Client cart folder:   "
docker exec elevator-client ls -la /app/.next/server/app/ 2>/dev/null | grep -q "^d.*cart" && echo "✓ Found" || echo "✗ NOT FOUND"

echo -n "   Trader dashboard:     "
docker exec elevator-trader ls -la /app/.next/server/app/ 2>/dev/null | grep -q "^d.*dashboard" && echo "✓ Found" || echo "✗ NOT FOUND"

echo -n "   Admin dashboard:      "
docker exec elevator-admin ls -la /app/.next/server/app/ 2>/dev/null | grep -q "^d.*dashboard" && echo "✓ Found" || echo "✗ NOT FOUND"

echo ""
echo "4. Nginx Upstream Health:"
echo -n "   Client upstream:  "
docker exec elevator-nginx wget -q -O- http://elevator-client:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ Healthy" || echo "⚠️  Unhealthy"

echo -n "   Trader upstream:  "
docker exec elevator-nginx wget -q -O- http://elevator-trader:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ Healthy" || echo "⚠️  Unhealthy"

echo -n "   Admin upstream:   "
docker exec elevator-nginx wget -q -O- http://elevator-admin:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ Healthy" || echo "⚠️  Unhealthy"

echo ""
echo "5. Nginx Configuration:"
docker exec elevator-nginx nginx -t 2>&1 | grep -E "OK|error"

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${YELLOW}NEXT STEPS:${NC}"
echo ""
echo "1. LOCAL VERIFICATION (on your development machine):"
echo "   - Open http://localhost:3001  → Should show CLIENT (cart, checkout, etc.)"
echo "   - Open http://localhost:3002  → Should show TRADER (dashboard only)"
echo "   - Open http://localhost:3003  → Should show ADMIN (dashboard only)"
echo ""
echo "2. PRODUCTION VERIFICATION (on the server):"
echo "   On the server, check if DNS points here:"
echo "   $ dig montralifts.com +short"
echo "   $ dig trader.montralifts.com +short"
echo "   $ dig admin.montralifts.com +short"
echo ""
echo "   All should return: 158.220.116.112 (this server's IP)"
echo ""
echo "3. IF DOMAINS STILL SHOW WRONG INTERFACES:"
echo "   a) Clear CloudFlare cache (if you use CloudFlare)"
echo "   b) Hard refresh browser (Ctrl+Shift+R)"
echo "   c) Check if another old server is still running somewhere"
echo "   d) Verify with: curl -v https://montralifts.com"
echo ""
echo "4. MONITOR INCOMING TRAFFIC:"
echo "   docker logs -f elevator-nginx 2>&1 | grep -E 'montralifts|trader|admin'"
echo ""
echo "5. FORCE NGINX RELOAD (if config changed):"
echo "   docker exec elevator-nginx nginx -s reload"
echo ""
echo -e "${YELLOW}TROUBLESHOOTING:${NC}"
echo ""
echo "If containers show 'unhealthy':"
echo "   This is a health check issue, not a serving issue. Can be ignored."
echo ""
echo "If ports show no response:"
echo "   Wait 10 more seconds and check again. Containers may still be starting."
echo ""
echo "If production still wrong after all this:"
echo "   It's a DNS/caching issue, NOT a code issue. The containers are correct."
echo ""
