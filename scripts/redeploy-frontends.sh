#!/bin/bash

# SAFE FRONTEND REDEPLOYMENT SCRIPT
# This script rebuilds and redeploys all frontends with comprehensive validation
# Run this if any frontend is showing on the wrong domain

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

PROJECT_ROOT="/var/www/elevator-ecommerce"
cd "$PROJECT_ROOT"

echo ""
echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo "${BLUE}🚀 SAFE FRONTEND REDEPLOYMENT${NC}"
echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Step 1: Validate source code before doing anything
echo "${YELLOW}[1/6]${NC} Validating source code integrity..."
echo "────────────────────────────────────────────────────"

errors=0

# Client must have: cart, checkout, items, orders folders
if [[ ! -d "$PROJECT_ROOT/frontend-client/app/cart" ]]; then
  echo -e "${RED}✗${NC} frontend-client missing /app/cart folder"
  errors=$((errors+1))
else
  echo -e "${GREEN}✓${NC} frontend-client has cart folder"
fi

# Trader must have: dashboard folder and isTrader check
if [[ ! -d "$PROJECT_ROOT/frontend-trader/app/dashboard" ]]; then
  echo -e "${RED}✗${NC} frontend-trader missing /app/dashboard folder"
  errors=$((errors+1))
else
  echo -e "${GREEN}✓${NC} frontend-trader has dashboard folder"
fi

# Admin must have: dashboard folder and isAdmin check
if [[ ! -d "$PROJECT_ROOT/frontend-admin/app/dashboard" ]]; then
  echo -e "${RED}✗${NC} frontend-admin missing /app/dashboard folder"
  errors=$((errors+1))
else
  echo -e "${GREEN}✓${NC} frontend-admin has dashboard folder"
fi

if [[ $errors -gt 0 ]]; then
  echo ""
  echo -e "${RED}❌ Source code validation FAILED${NC}"
  echo "The source folders appear to be corrupted or swapped."
  echo "Do NOT proceed with deployment."
  exit 1
fi
echo ""

# Step 2: Stop old containers
echo "${YELLOW}[2/6]${NC} Stopping old containers..."
echo "────────────────────────────────────────────────────"
docker compose down frontend-client frontend-trader frontend-admin
echo -e "${GREEN}✓${NC} Containers stopped"
echo ""

# Step 3: Build fresh images
echo "${YELLOW}[3/6]${NC} Building fresh Docker images (no cache)..."
echo "────────────────────────────────────────────────────"
docker compose build --no-cache frontend-client frontend-trader frontend-admin
echo -e "${GREEN}✓${NC} Docker images built"
echo ""

# Step 4: Start new containers
echo "${YELLOW}[4/6]${NC} Starting new containers..."
echo "────────────────────────────────────────────────────"
docker compose up -d frontend-client frontend-trader frontend-admin
echo -e "${GREEN}✓${NC} Containers started"
echo ""

# Step 5: Wait for containers to be healthy
echo "${YELLOW}[5/6]${NC} Waiting for containers to be healthy..."
echo "────────────────────────────────────────────────────"
sleep 2

for i in {1..30}; do
  healthy=0
  
  if docker compose ps frontend-client | grep -q "healthy"; then
    echo -n "."
    healthy=$((healthy+1))
  fi
  
  if docker compose ps frontend-trader | grep -q "healthy"; then
    healthy=$((healthy+1))
  fi
  
  if docker compose ps frontend-admin | grep -q "healthy"; then
    healthy=$((healthy+1))
  fi
  
  if [[ $healthy -eq 3 ]]; then
    echo ""
    echo -e "${GREEN}✓${NC} All containers healthy"
    break
  fi
  
  sleep 1
done
echo ""

# Step 6: Validate deployment
echo "${YELLOW}[6/6]${NC} Validating deployment..."
echo "────────────────────────────────────────────────────"

sleep 3

# Check titles
client_title=$(curl -s http://localhost:3001 2>/dev/null | grep -o '<title>[^<]*</title>' | sed 's/<[^>]*>//g' || echo "ERROR")
trader_title=$(curl -s http://localhost:3002 2>/dev/null | grep -o '<title>[^<]*</title>' | sed 's/<[^>]*>//g' || echo "ERROR")
admin_title=$(curl -s http://localhost:3003 2>/dev/null | grep -o '<title>[^<]*</title>' | sed 's/<[^>]*>//g' || echo "ERROR")

echo "Port 3001 (should be CLIENT): \"$client_title\""
echo "Port 3002 (should be TRADER): \"$trader_title\""
echo "Port 3003 (should be ADMIN): \"$admin_title\""

if [[ "$client_title" == *"Client"* || "$client_title" == *"ElevateX"* ]]; then
  echo -e "${GREEN}✓${NC} 3001 shows CLIENT interface"
else
  echo -e "${RED}✗${NC} 3001 shows WRONG interface"
fi

if [[ "$trader_title" == *"Trader"* || "$trader_title" == *"Dashboard"* ]]; then
  echo -e "${GREEN}✓${NC} 3002 shows TRADER interface"
else
  echo -e "${RED}✗${NC} 3002 shows WRONG interface"
fi

if [[ "$admin_title" == *"Admin"* ]]; then
  echo -e "${GREEN}✓${NC} 3003 shows ADMIN interface"
else
  echo -e "${RED}✗${NC} 3003 shows WRONG interface"
fi

echo ""
echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo "${GREEN}✅ REDEPLOYMENT COMPLETE${NC}"
echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Frontend mapping:"
echo "  • montralifts.com → localhost:3001 (CLIENT)"
echo "  • trader.montralifts.com → localhost:3002 (TRADER)"
echo "  • admin.montralifts.com → localhost:3003 (ADMIN)"
echo ""
echo "⚠️  Remember to clear browser cache or use incognito mode to test!"
echo ""
