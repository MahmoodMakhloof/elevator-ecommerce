#!/bin/bash

# Deploy to Production Server
# Usage: ./scripts/deploy-prod.sh

set -e

echo "🚀 Starting deployment to production server..."

# Variables
COMPOSE_FILE="docker-compose.yml"
REGISTRY="ghcr.io"
USERNAME="${DOCKER_USERNAME:-mahmoodmakhloof}"
DEPLOY_DIR="/var/www/elevator-ecommerce"

# Confirmation prompt for production
read -p "⚠️  You are about to deploy to PRODUCTION. Continue? (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
  echo "❌ Deployment cancelled"
  exit 1
fi

# Navigate to deployment directory
cd "$DEPLOY_DIR"

# Pull latest code
echo "📦 Pulling latest code..."
git fetch --all
git reset --hard origin/master

# Login to registry if token provided
if [ -n "$GITHUB_TOKEN" ]; then
  echo "🔐 Logging in to GitHub Container Registry..."
  echo "$GITHUB_TOKEN" | docker login ghcr.io -u "$USERNAME" --password-stdin
fi

# Set registry env vars
export DOCKER_REGISTRY="$REGISTRY"
export DOCKER_USERNAME="$USERNAME"

# Pull latest images
echo "🐳 Pulling latest Docker images..."
docker compose -f $COMPOSE_FILE pull

# Create backup point
echo "💾 Creating backup reference..."
BACKUP_TAG="backup-$(date +%Y%m%d-%H%M%S)"
docker compose -f $COMPOSE_FILE exec -T mysql mysqldump -u root -p"${MYSQL_ROOT_PASSWORD}" "${MYSQL_DATABASE}" > "/tmp/${BACKUP_TAG}.sql" 2>/dev/null || echo "⚠️  Database backup skipped"

# Stop old containers
echo "🛑 Stopping old containers..."
docker compose -f $COMPOSE_FILE down --timeout 30

# Start new containers
echo "▶️  Starting new containers..."
docker compose -f $COMPOSE_FILE up -d

# Wait for backend
echo "⏳ Waiting for backend to be ready..."
timeout=60
until [ "$(docker inspect --format='{{.State.Health.Status}}' elevator-backend 2>/dev/null)" == "healthy" ] || [ $timeout -le 0 ]; do
  echo "Waiting... ($timeout seconds remaining)"
  sleep 5
  timeout=$((timeout - 5))
done

if [ $timeout -le 0 ]; then
  echo "❌ Backend health check failed!"
  echo "📋 Backend logs:"
  docker compose -f $COMPOSE_FILE logs backend --tail=50
  echo ""
  read -p "Continue anyway? (yes/no): " force_continue
  if [ "$force_continue" != "yes" ]; then
    echo "🔄 Rolling back..."
    git reset --hard HEAD~1
    docker compose -f $COMPOSE_FILE pull
    docker compose -f $COMPOSE_FILE up -d
    exit 1
  fi
fi

# Run migrations
echo "🔄 Running database migrations..."
docker compose -f $COMPOSE_FILE exec -T backend npx prisma migrate deploy || echo "Migration skipped or failed"

# Clean up
echo "🧹 Cleaning up old images..."
docker image prune -af --filter "until=72h"

echo ""
echo "✅ Deployment to production completed successfully!"
echo "🔍 Service status:"
docker compose -f $COMPOSE_FILE ps
echo ""
echo "📋 View logs: docker compose -f $COMPOSE_FILE logs -f"
echo "🔄 Restart: docker compose -f $COMPOSE_FILE restart"
echo "🛑 Stop: docker compose -f $COMPOSE_FILE down"
echo "💾 Backup saved (if successful): /tmp/${BACKUP_TAG}.sql"
