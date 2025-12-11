#!/bin/bash

# Quick DNS and connectivity diagnostic for production issues

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}=== PRODUCTION DNS & CONNECTIVITY CHECK ===${NC}"
echo ""
echo -e "${YELLOW}Step 1: Local Server IP${NC}"
echo "This server's IP addresses:"
hostname -I
echo ""

echo -e "${YELLOW}Step 2: DNS Resolution (check from your LOCAL machine, not the server)${NC}"
echo "Run these commands on your LOCAL machine (laptop/desktop):"
echo ""
echo "  On Windows Command Prompt:"
echo "    nslookup montralifts.com"
echo "    nslookup trader.montralifts.com"
echo "    nslookup admin.montralifts.com"
echo ""
echo "  On Linux/Mac Terminal:"
echo "    dig montralifts.com +short"
echo "    dig trader.montralifts.com +short"
echo "    dig admin.montralifts.com +short"
echo ""
echo -e "${YELLOW}All results should show: 158.220.116.112${NC}"
echo ""

echo -e "${YELLOW}Step 3: Identify Which Server is Serving Production (run from LOCAL machine)${NC}"
echo "  curl -I https://montralifts.com"
echo "  curl -I https://trader.montralifts.com"
echo "  curl -I https://admin.montralifts.com"
echo ""
echo "Look for response headers to identify the server"
echo ""

echo -e "${YELLOW}Step 4: Check if Production Shows Correct Interfaces${NC}"
echo "  curl https://montralifts.com 2>/dev/null | grep '<title>'      # Should show 'ElevateX Client'"
echo "  curl https://trader.montralifts.com 2>/dev/null | grep '<title>'  # Should show 'Trader Dashboard'"
echo "  curl https://admin.montralifts.com 2>/dev/null | grep '<title>'   # Should show 'Admin Panel'"
echo ""

echo -e "${YELLOW}Step 5: Check if This Server's Containers are Correct (run ON the server)${NC}"
echo "  curl http://localhost:3001 2>/dev/null | grep '<title>'  # Should show 'ElevateX Client'"
echo "  curl http://localhost:3002 2>/dev/null | grep '<title>'  # Should show 'Trader Dashboard'"
echo "  curl http://localhost:3003 2>/dev/null | grep '<title>'  # Should show 'Admin Panel'"
echo ""

echo -e "${YELLOW}Step 6: If DNS is Wrong${NC}"
echo "If DNS queries in Step 2 don't return 158.220.116.112:"
echo "  1. Check your domain registrar DNS settings"
echo "  2. Check CloudFlare DNS records (if applicable)"
echo "  3. Update A records to point to: 158.220.116.112"
echo "  4. Wait 24-48 hours for DNS propagation"
echo ""

echo -e "${YELLOW}Step 7: If DNS is Correct but Content is Wrong${NC}"
echo "If DNS points here but production shows wrong interfaces:"
echo ""
echo "  a) Check CloudFlare cache:"
echo "     - Go to CloudFlare dashboard"
echo "     - Select montralifts.com"
echo "     - Caching > Purge Cache > Purge Everything"
echo ""
echo "  b) Check browser cache:"
echo "     - Clear all cookies for montralifts.com domain"
echo "     - Hard refresh: Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)"
echo ""
echo "  c) Check if another server is also running:"
echo "     - You might have another instance of this application running elsewhere"
echo "     - The domains might be load balanced between multiple servers"
echo ""

echo -e "${YELLOW}Step 8: Verify This Server's Containers are Running Correctly${NC}"
docker compose ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep -E "elevator-(client|trader|admin|nginx)"
echo ""

echo -e "${YELLOW}Step 9: Test Nginx Routing${NC}"
echo "Testing if Nginx is correctly routing to backend containers:"
docker exec elevator-nginx wget -q -O- http://elevator-client:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ elevator-client:3000 responding" || echo "✗ elevator-client:3000 NOT responding"
docker exec elevator-nginx wget -q -O- http://elevator-trader:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ elevator-trader:3000 responding" || echo "✗ elevator-trader:3000 NOT responding"
docker exec elevator-nginx wget -q -O- http://elevator-admin:3000 2>&1 | grep -q "<!DOCTYPE" && echo "✓ elevator-admin:3000 responding" || echo "✗ elevator-admin:3000 NOT responding"
echo ""

echo -e "${BLUE}=== END DIAGNOSTIC ===${NC}"
echo ""
echo -e "${GREEN}Summary:${NC}"
echo "1. If DNS in Step 2 returns 158.220.116.112 and Step 5 shows correct titles"
echo "   → The problem is browser/CloudFlare cache. Clear it."
echo ""
echo "2. If DNS in Step 2 returns 158.220.116.112 but Step 4 shows wrong content"
echo "   → Another server might be active. Check for other instances."
echo ""
echo "3. If DNS in Step 2 doesn't return 158.220.116.112"
echo "   → Update DNS records to point to this server."
echo ""
echo "4. If DNS points here and Step 5 shows correct content but Step 4 doesn't"
echo "   → CloudFlare or browser cache issue. Clear everything."
echo ""
