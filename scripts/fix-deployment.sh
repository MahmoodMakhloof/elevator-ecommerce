#!/bin/bash

# Quick Deployment Fix Script
# Usage: ./scripts/fix-deployment.sh

set -e

echo "🔧 Fixing deployment issues..."
echo ""

# Remove obsolete version from docker-compose.yml
echo "📝 Cleaning docker-compose.yml..."
if grep -q "^version:" docker-compose.yml; then
    sed -i '/^version:/d' docker-compose.yml
    echo "✅ Removed obsolete 'version' field"
fi
echo ""

# Check current status
echo "📊 Current service status:"
docker compose ps
echo ""

# Stop all services
echo "🛑 Stopping all services..."
docker compose down --remove-orphans
echo ""

# Clean up any dead containers
echo "🧹 Cleaning up dead containers..."
docker system prune -f
echo ""

# Start MySQL first
echo "🗄️  Starting MySQL..."
docker compose up -d mysql
echo ""

# Wait for MySQL to be healthy
echo "⏳ Waiting for MySQL to be ready..."
timeout=60
counter=0
while [ $counter -lt $timeout ]; do
  if docker compose ps mysql | grep -q "healthy"; then
    echo "✅ MySQL is healthy!"
    break
  fi
  echo "⏳ Waiting... ($counter/$timeout)"
  sleep 2
  counter=$((counter + 2))
done

if [ $counter -ge $timeout ]; then
  echo "❌ MySQL failed to start. Checking logs:"
  docker compose logs mysql
  exit 1
fi
echo ""

# Start backend
echo "🚀 Starting backend..."
docker compose up -d backend
echo ""

# Wait for backend
echo "⏳ Waiting for backend to be ready..."
sleep 10
echo ""

# Run migrations
echo "🔄 Running database migrations..."
if docker compose exec -T backend npx prisma migrate deploy; then
  echo "✅ Migrations completed"
else
  echo "⚠️  Migrations skipped or failed"
  docker compose logs backend --tail=20
fi
echo ""

# Start all other services
echo "🚀 Starting all services..."
docker compose up -d
echo ""

# Final status check
echo "📊 Final service status:"
docker compose ps
echo ""

echo "✅ Deployment fix completed!"
echo ""
echo "🔍 Run './scripts/check-deployment.sh' to verify health"
