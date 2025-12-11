#!/bin/bash

# Color output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== ELEVATOR E-COMMERCE PRODUCTION DIAGNOSTICS ===${NC}"
echo ""

# Check 1: Container Status
echo -e "${YELLOW}1. CONTAINER STATUS${NC}"
echo "---"
docker compose ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep -E "elevator-(client|trader|admin|nginx)"
echo ""

# Check 2: Container Image IDs
echo -e "${YELLOW}2. DOCKER IMAGE VERIFICATION${NC}"
echo "---"
echo "elevator-client image:"
docker inspect elevator-client --format='Image: {{.Image}}'
docker images --filter "reference=*" --format "table {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}" 2>/dev/null | grep -i "frontend-client" || echo "No frontend-client image info"
echo ""
echo "elevator-trader image:"
docker inspect elevator-trader --format='Image: {{.Image}}'
docker images --filter "reference=*" --format "table {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}" 2>/dev/null | grep -i "frontend-trader" || echo "No frontend-trader image info"
echo ""
echo "elevator-admin image:"
docker inspect elevator-admin --format='Image: {{.Image}}'
docker images --filter "reference=*" --format "table {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}" 2>/dev/null | grep -i "frontend-admin" || echo "No frontend-admin image info"
echo ""

# Check 3: Container Internal Structure
echo -e "${YELLOW}3. CONTAINER INTERNAL CODE VERIFICATION${NC}"
echo "---"
echo "elevator-client .next/server/app folders:"
docker exec elevator-client ls -la /app/.next/server/app/ 2>/dev/null | grep -E "^d" | awk '{print $NF}' | grep -E "cart|checkout|dashboard" | head -5
echo ""
echo "elevator-trader .next/server/app folders:"
docker exec elevator-trader ls -la /app/.next/server/app/ 2>/dev/null | grep -E "^d" | awk '{print $NF}' | grep -E "dashboard|cart" | head -5
echo ""
echo "elevator-admin .next/server/app folders:"
docker exec elevator-admin ls -la /app/.next/server/app/ 2>/dev/null | grep -E "^d" | awk '{print $NF}' | grep -E "dashboard|cart" | head -5
echo ""

# Check 4: Next.js Configuration
echo -e "${YELLOW}4. NEXT.JS BUILD CONFIGURATION${NC}"
echo "---"
echo "Checking unoptimized flag in containers..."
docker exec elevator-client cat /app/.next/BUILD_ID 2>/dev/null && echo "elevator-client: BUILD_ID found ✓" || echo "elevator-client: No BUILD_ID"
docker exec elevator-trader cat /app/.next/BUILD_ID 2>/dev/null && echo "elevator-trader: BUILD_ID found ✓" || echo "elevator-trader: No BUILD_ID"
docker exec elevator-admin cat /app/.next/BUILD_ID 2>/dev/null && echo "elevator-admin: BUILD_ID found ✓" || echo "elevator-admin: No BUILD_ID"
echo ""

# Check 5: Nginx Upstream Health
echo -e "${YELLOW}5. NGINX UPSTREAM HEALTH${NC}"
echo "---"
echo "Testing Nginx upstreams from inside nginx container:"
docker exec elevator-nginx wget -q -O- http://elevator-client:3000 2>&1 | head -1 | grep -q "<!DOCTYPE" && echo "✓ elevator-client:3000 responding" || echo "✗ elevator-client:3000 NOT responding"
docker exec elevator-nginx wget -q -O- http://elevator-trader:3000 2>&1 | head -1 | grep -q "<!DOCTYPE" && echo "✓ elevator-trader:3000 responding" || echo "✗ elevator-trader:3000 NOT responding"
docker exec elevator-nginx wget -q -O- http://elevator-admin:3000 2>&1 | head -1 | grep -q "<!DOCTYPE" && echo "✓ elevator-admin:3000 responding" || echo "✗ elevator-admin:3000 NOT responding"
echo ""

# Check 6: Nginx Configuration
echo -e "${YELLOW}6. NGINX CONFIGURATION CHECK${NC}"
echo "---"
echo "Upstream definitions in nginx.conf:"
docker exec elevator-nginx grep -A 2 "^upstream" /etc/nginx/conf.d/elevator.conf | grep -E "upstream|server"
echo ""
echo "Server blocks (first 10 lines of each):"
docker exec elevator-nginx grep -c "^server {" /etc/nginx/conf.d/elevator.conf | xargs -I {} sh -c 'echo "Total server blocks: {}"'
echo ""

# Check 7: Direct Port Testing
echo -e "${YELLOW}7. DIRECT PORT TESTING (localhost)${NC}"
echo "---"
echo "Testing localhost:3001 (should be CLIENT):"
timeout 3 curl -s http://localhost:3001 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"
echo ""
echo "Testing localhost:3002 (should be TRADER):"
timeout 3 curl -s http://localhost:3002 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"
echo ""
echo "Testing localhost:3003 (should be ADMIN):"
timeout 3 curl -s http://localhost:3003 2>/dev/null | grep -o "<title>[^<]*</title>" || echo "No response"
echo ""

# Check 8: Volume Mounts
echo -e "${YELLOW}8. VOLUME MOUNT STATUS${NC}"
echo "---"
docker inspect elevator-client --format='{{range .Mounts}}{{.Type}}: {{.Source}} -> {{.Destination}}{{println}}{{end}}'
echo ""

# Check 9: Environment Variables
echo -e "${YELLOW}9. ENVIRONMENT VARIABLES${NC}"
echo "---"
echo "elevator-client NEXT_PUBLIC_API_URL:"
docker exec elevator-client printenv | grep NEXT_PUBLIC_API_URL || echo "Not set"
echo ""
echo "elevator-trader NEXT_PUBLIC_API_URL:"
docker exec elevator-trader printenv | grep NEXT_PUBLIC_API_URL || echo "Not set"
echo ""
echo "elevator-admin NEXT_PUBLIC_API_URL:"
docker exec elevator-admin printenv | grep NEXT_PUBLIC_API_URL || echo "Not set"
echo ""

# Check 10: Package.json Version Check
echo -e "${YELLOW}10. SOURCE CODE VERSION CHECK${NC}"
echo "---"
echo "frontend-client package.json version:"
cat frontend-client/package.json | grep '"version"' | head -1
echo ""
echo "frontend-trader package.json version:"
cat frontend-trader/package.json | grep '"version"' | head -1
echo ""
echo "frontend-admin package.json version:"
cat frontend-admin/package.json | grep '"version"' | head -1
echo ""

# Check 11: Nginx Logs (Last 10 lines of error)
echo -e "${YELLOW}11. NGINX ERROR LOG (Last 5 lines)${NC}"
echo "---"
docker exec elevator-nginx tail -5 /var/log/nginx/error.log 2>/dev/null || echo "No error log available"
echo ""

# Check 12: Frontend Health Checks
echo -e "${YELLOW}12. FRONTEND HEALTH CHECK STATUS${NC}"
echo "---"
docker inspect elevator-client --format='{{.State.Health.Status}}: {{.State.Health.Log | json}}' 2>/dev/null | head -1 || echo "Health check data unavailable"
docker inspect elevator-trader --format='{{.State.Health.Status}}: {{.State.Health.Log | json}}' 2>/dev/null | head -1 || echo "Health check data unavailable"
docker inspect elevator-admin --format='{{.State.Health.Status}}: {{.State.Health.Log | json}}' 2>/dev/null | head -1 || echo "Health check data unavailable"
echo ""

echo -e "${BLUE}=== END DIAGNOSTICS ===${NC}"
echo ""
echo -e "${YELLOW}SUMMARY:${NC}"
echo "If all checks passed above, the containers are configured correctly."
echo "If production domains show wrong interfaces, the issue is likely:"
echo "  1. DNS not updated to point to this server"
echo "  2. CloudFlare or CDN caching old content"
echo "  3. Nginx not reloaded after configuration changes"
echo "  4. Browser cache serving old content"
echo ""
echo "To force a full reset:"
echo "  docker compose down"
echo "  docker compose up -d --build"
