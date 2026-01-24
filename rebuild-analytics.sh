#!/bin/bash

echo "🔄 Rebuilding and Restarting Analytics System..."
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Stop containers
echo -e "${YELLOW}⏹️  Stopping containers...${NC}"
docker-compose down

# Rebuild backend
echo ""
echo -e "${YELLOW}🔨 Rebuilding backend...${NC}"
docker-compose build backend

# Rebuild frontend-admin
echo ""
echo -e "${YELLOW}🔨 Rebuilding frontend-admin...${NC}"
docker-compose build frontend-admin

# Start all services
echo ""
echo -e "${YELLOW}🚀 Starting all services...${NC}"
docker-compose up -d

# Wait a bit for services to start
echo ""
echo -e "${YELLOW}⏳ Waiting for services to start...${NC}"
sleep 5

# Show status
echo ""
echo -e "${GREEN}✅ Services Status:${NC}"
docker-compose ps

echo ""
echo -e "${GREEN}📊 Analytics Dashboard:${NC}"
echo "   Admin Dashboard: http://localhost:3003/dashboard"
echo "   Analytics Page:  http://localhost:3003/dashboard/analytics"
echo ""
echo -e "${YELLOW}📝 View logs:${NC}"
echo "   Backend:        docker-compose logs -f backend"
echo "   Frontend Admin: docker-compose logs -f frontend-admin"
echo ""
echo -e "${GREEN}✅ Done!${NC}"
