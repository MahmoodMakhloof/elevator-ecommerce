#!/bin/bash
# Script to run prisma generate inside Docker container

set -e

echo "🔧 Generating Prisma Client inside Docker container..."

# Check if using docker-compose
if docker-compose -f docker-compose.dev.yml ps backend 2>/dev/null | grep -q "Up"; then
    echo "Using docker-compose..."
    docker-compose -f docker-compose.dev.yml exec backend npx prisma generate
elif docker ps | grep -q "elevator-backend-dev"; then
    echo "Using docker exec..."
    docker exec elevator-backend-dev npx prisma generate
else
    echo "❌ Backend container is not running!"
    echo "Please start it first with: docker-compose -f docker-compose.dev.yml up -d backend"
    exit 1
fi

echo "✅ Prisma Client generated successfully!"

