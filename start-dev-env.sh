#!/bin/bash

# Start Development Environment
# This script starts all development services using docker-compose.dev.yml

set -e

echo "🚀 Starting development environment..."

# Change to project directory
cd "$(dirname "$0")"

# Check if docker-compose.dev.yml exists
if [ ! -f "docker-compose.dev.yml" ]; then
    echo "❌ Error: docker-compose.dev.yml not found!"
    exit 1
fi

# Remove any orphaned containers first
echo "🧹 Cleaning up orphaned containers..."
docker compose -f docker-compose.dev.yml down 2>/dev/null || true

# Build images first (this ensures they exist)
echo "🔨 Building images (this may take a few minutes)..."
docker compose -f docker-compose.dev.yml build

# Start all services
echo "📦 Starting all services..."
docker compose -f docker-compose.dev.yml up -d

# Wait a moment for services to start
echo "⏳ Waiting for services to initialize..."
sleep 5

# Show status
echo ""
echo "📊 Service Status:"
docker compose -f docker-compose.dev.yml ps

echo ""
echo "✅ Development environment started!"
echo ""
echo "🌐 Services available at:"
echo "   - Backend API: http://localhost:4422"
echo "   - Frontend Client: http://localhost:3001"
echo "   - Frontend Trader: http://localhost:3002"
echo "   - Frontend Admin: http://localhost:3003"
echo "   - Frontend Landing: http://localhost:3000"
echo "   - MySQL: localhost:3306"
echo ""
echo "📝 View logs with: docker compose -f docker-compose.dev.yml logs -f [service_name]"
echo "🛑 Stop services with: docker compose -f docker-compose.dev.yml down"

