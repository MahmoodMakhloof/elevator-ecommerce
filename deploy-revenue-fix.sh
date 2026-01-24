#!/bin/bash

# Deploy Revenue Tracking Fix for Docker Compose Dev
# This script stops, rebuilds, starts services and fixes existing data

set -e  # Exit on error

echo "🚀 Deploying Revenue Tracking Fix..."
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Step 1: Stop services
echo -e "${YELLOW}⏹️  Step 1/6: Stopping services...${NC}"
docker-compose -f docker-compose.dev.yml down
echo -e "${GREEN}✅ Services stopped${NC}"
echo ""

# Step 2: Rebuild backend
echo -e "${YELLOW}🔨 Step 2/6: Rebuilding backend...${NC}"
docker-compose -f docker-compose.dev.yml build backend
echo -e "${GREEN}✅ Backend rebuilt${NC}"
echo ""

# Step 3: Start services
echo -e "${YELLOW}🚀 Step 3/6: Starting services...${NC}"
docker-compose -f docker-compose.dev.yml up -d
echo -e "${GREEN}✅ Services started${NC}"
echo ""

# Step 4: Wait for backend to be ready
echo -e "${YELLOW}⏳ Step 4/6: Waiting for backend to be ready...${NC}"
echo "Waiting 15 seconds for services to initialize..."
sleep 15

# Check if backend is running
if docker-compose -f docker-compose.dev.yml ps | grep -q "backend.*Up"; then
  echo -e "${GREEN}✅ Backend is running${NC}"
else
  echo -e "${YELLOW}⚠️  Backend might not be ready yet. Check logs:${NC}"
  echo "   docker-compose -f docker-compose.dev.yml logs backend"
fi
echo ""

# Step 5: Verify scripts folder is mounted
echo -e "${YELLOW}🔍 Step 5/6: Verifying scripts folder...${NC}"
if docker-compose -f docker-compose.dev.yml exec -T backend ls scripts/fix-delivered-cod-payment-status.ts > /dev/null 2>&1; then
  echo -e "${GREEN}✅ Scripts folder mounted correctly${NC}"
else
  echo -e "${YELLOW}⚠️  Scripts folder not found. Restarting backend...${NC}"
  docker-compose -f docker-compose.dev.yml restart backend
  sleep 10
fi
echo ""

# Step 6: Run migration script
echo -e "${YELLOW}🔧 Step 6/6: Running migration script to fix existing data...${NC}"
echo ""
docker-compose -f docker-compose.dev.yml exec -T backend npx ts-node scripts/fix-delivered-cod-payment-status.ts
echo ""

# Success message
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✅ Revenue Tracking Fix Deployed Successfully!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${BLUE}📊 Next Steps:${NC}"
echo "   1. Open Admin Dashboard: http://localhost:3003/dashboard/analytics"
echo "   2. Check 'Total Revenue' - should show correct amount"
echo "   3. Verify revenue trends chart has data"
echo ""
echo -e "${BLUE}📝 View Logs:${NC}"
echo "   Backend:        docker-compose -f docker-compose.dev.yml logs -f backend"
echo "   All services:   docker-compose -f docker-compose.dev.yml logs -f"
echo ""
echo -e "${BLUE}🔍 Check Services:${NC}"
echo "   docker-compose -f docker-compose.dev.yml ps"
echo ""
echo -e "${GREEN}✨ Done!${NC}"
