#!/bin/bash

# Trader Analytics Deployment Script
# This script deploys the enhanced trader analytics dashboard

set -e

echo "🚀 Deploying Enhanced Trader Analytics..."
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Step 1: Backup current dashboard
echo -e "${BLUE}Step 1: Backing up current dashboard...${NC}"
if [ -f "frontend-trader/app/dashboard/page.tsx" ]; then
    cp frontend-trader/app/dashboard/page.tsx frontend-trader/app/dashboard/page-backup-$(date +%Y%m%d-%H%M%S).tsx
    echo -e "${GREEN}✓ Backup created${NC}"
else
    echo -e "${YELLOW}⚠ No existing dashboard found${NC}"
fi

# Step 2: Deploy enhanced dashboard
echo -e "${BLUE}Step 2: Deploying enhanced dashboard...${NC}"
if [ -f "frontend-trader/app/dashboard/page-enhanced.tsx" ]; then
    cp frontend-trader/app/dashboard/page-enhanced.tsx frontend-trader/app/dashboard/page.tsx
    echo -e "${GREEN}✓ Enhanced dashboard deployed${NC}"
else
    echo -e "${RED}✗ Enhanced dashboard file not found${NC}"
    exit 1
fi

# Step 3: Install dependencies (if needed)
echo -e "${BLUE}Step 3: Checking dependencies...${NC}"
cd frontend-trader
if ! grep -q "recharts" package.json; then
    echo -e "${YELLOW}Installing recharts...${NC}"
    npm install recharts
    echo -e "${GREEN}✓ recharts installed${NC}"
else
    echo -e "${GREEN}✓ recharts already installed${NC}"
fi
cd ..

# Step 4: Regenerate Prisma client (backend)
echo -e "${BLUE}Step 4: Regenerating Prisma client...${NC}"
cd backend
npm run prisma:generate
echo -e "${GREEN}✓ Prisma client regenerated${NC}"
cd ..

# Step 5: Restart backend (development)
echo -e "${BLUE}Step 5: Backend restart required${NC}"
echo -e "${YELLOW}Please restart your backend server:${NC}"
echo -e "  cd backend && npm run start:dev"
echo ""

# Step 6: Restart frontend (development)
echo -e "${BLUE}Step 6: Frontend restart required${NC}"
echo -e "${YELLOW}Please restart your frontend-trader server:${NC}"
echo -e "  cd frontend-trader && npm run dev"
echo ""

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✓ Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${BLUE}Next Steps:${NC}"
echo "1. Restart backend server"
echo "2. Restart frontend-trader server"
echo "3. Login as a trader"
echo "4. Navigate to dashboard"
echo "5. Test different time periods (7d, 30d, 90d, 365d)"
echo ""
echo -e "${BLUE}Access Dashboard:${NC}"
echo "http://localhost:3002/dashboard"
echo ""
echo -e "${BLUE}API Endpoint:${NC}"
echo "GET /api/v1/traders/me/analytics?days=30"
echo ""
echo -e "${YELLOW}Note: If you encounter issues, restore backup:${NC}"
echo "  cp frontend-trader/app/dashboard/page-backup-*.tsx frontend-trader/app/dashboard/page.tsx"
echo ""
