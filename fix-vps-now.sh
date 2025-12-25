#!/bin/bash
# Quick fix script to run on VPS
# Run this: ssh root@158.220.116.112 'bash -s' < fix-vps-now.sh

set -e

echo "🔧 Fixing VPS - Running migrations..."

cd /var/www/elevator-ecommerce

# Pull latest code
echo "📥 Pulling latest code..."
git fetch origin
git reset --hard origin/master

# Run migrations
echo "🗄️ Running database migrations..."
docker compose exec -T backend npx prisma migrate deploy

# Restart backend to apply changes
echo "🔄 Restarting backend..."
docker compose restart backend

echo "✅ Done! Check logs:"
docker compose logs -f backend --tail=50

