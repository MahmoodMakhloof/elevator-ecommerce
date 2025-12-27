#!/bin/bash

# Start Development Environment with Hot Reload
# This script starts all development services using docker-compose.dev.yml
# Optimized for fast hot reload and development workflow

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting development environment with hot reload...${NC}"

# Change to project directory
cd "$(dirname "$0")"

# Check if docker-compose.dev.yml exists
if [ ! -f "docker-compose.dev.yml" ]; then
    echo -e "${YELLOW}❌ Error: docker-compose.dev.yml not found!${NC}"
    exit 1
fi

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo -e "${YELLOW}❌ Error: Docker is not running! Please start Docker first.${NC}"
    exit 1
fi

# Parse command line arguments
MODE="detached"
if [ "$1" == "--logs" ] || [ "$1" == "-l" ]; then
    MODE="logs"
elif [ "$1" == "--rebuild" ] || [ "$1" == "-r" ]; then
    MODE="rebuild"
fi

# Cleanup function
cleanup() {
    echo -e "\n${YELLOW}🛑 Stopping services...${NC}"
    docker compose -f docker-compose.dev.yml down
    exit 0
}

# Trap Ctrl+C
trap cleanup INT TERM

if [ "$MODE" == "rebuild" ]; then
    echo -e "${YELLOW}🧹 Cleaning up existing containers...${NC}"
    docker compose -f docker-compose.dev.yml down -v 2>/dev/null || true
    
    echo -e "${BLUE}🔨 Rebuilding images (this may take a few minutes)...${NC}"
    docker compose -f docker-compose.dev.yml build --no-cache
elif [ "$MODE" == "logs" ]; then
    echo -e "${BLUE}📦 Starting services and showing logs...${NC}"
    docker compose -f docker-compose.dev.yml up --build
    exit 0
else
    # Remove any orphaned containers first
    echo -e "${YELLOW}🧹 Cleaning up orphaned containers...${NC}"
    docker compose -f docker-compose.dev.yml down 2>/dev/null || true

    # Build images if needed (only if they don't exist)
    echo -e "${BLUE}🔨 Building/updating images if needed...${NC}"
    docker compose -f docker-compose.dev.yml build

    # Start all services
    echo -e "${BLUE}📦 Starting all services...${NC}"
    docker compose -f docker-compose.dev.yml up -d

    # Wait for services to be ready
    echo -e "${BLUE}⏳ Waiting for services to initialize...${NC}"
    sleep 8

    # Check service health
    echo -e "${BLUE}🔍 Checking service health...${NC}"
    docker compose -f docker-compose.dev.yml ps

    echo ""
    echo -e "${GREEN}✅ Development environment started with hot reload!${NC}"
    echo ""
    echo -e "${GREEN}🌐 Services available at:${NC}"
    echo -e "   ${BLUE}•${NC} Backend API:     ${GREEN}http://localhost:4422${NC}"
    echo -e "   ${BLUE}•${NC} Frontend Client: ${GREEN}http://localhost:3001${NC}"
    echo -e "   ${BLUE}•${NC} Frontend Trader: ${GREEN}http://localhost:3002${NC}"
    echo -e "   ${BLUE}•${NC} Frontend Admin:  ${GREEN}http://localhost:3003${NC}"
    echo -e "   ${BLUE}•${NC} Frontend Landing: ${GREEN}http://localhost:3000${NC}"
    echo -e "   ${BLUE}•${NC} MySQL:           ${GREEN}localhost:3306${NC}"
    echo ""
    echo -e "${YELLOW}💡 Hot Reload Tips:${NC}"
    echo -e "   • Changes to code will automatically reload"
    echo -e "   • Backend: Changes in ${BLUE}backend/src${NC} auto-restart server"
    echo -e "   • Frontend: Changes auto-reload in browser"
    echo ""
    echo -e "${YELLOW}📝 Useful Commands:${NC}"
    echo -e "   • View logs:     ${BLUE}docker compose -f docker-compose.dev.yml logs -f [service]${NC}"
    echo -e "   • View all logs: ${BLUE}docker compose -f docker-compose.dev.yml logs -f${NC}"
    echo -e "   • Restart service: ${BLUE}docker compose -f docker-compose.dev.yml restart [service]${NC}"
    echo -e "   • Stop services: ${BLUE}docker compose -f docker-compose.dev.yml down${NC}"
    echo -e "   • Rebuild:       ${BLUE}./start-dev-env.sh --rebuild${NC}"
    echo ""
    echo -e "${YELLOW}🔄 To see logs in real-time, run:${NC}"
    echo -e "   ${BLUE}docker compose -f docker-compose.dev.yml logs -f${NC}"
fi

