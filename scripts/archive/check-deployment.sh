#!/bin/bash

# Deployment Health Check Script
# Usage: ./scripts/check-deployment.sh

set -e

echo "🔍 Checking deployment health..."
echo ""

# Check if docker is running
if ! docker ps > /dev/null 2>&1; then
    echo "❌ Docker is not running!"
    exit 1
fi

echo "✅ Docker is running"
echo ""

# Check MySQL health
echo "📊 MySQL Status:"
if docker compose exec -T mysql mysqladmin ping -h localhost -u root -p${MYSQL_ROOT_PASSWORD} --silent 2>/dev/null; then
    echo "✅ MySQL is healthy"
else
    echo "❌ MySQL is not responding"
    echo "📋 MySQL logs:"
    docker compose logs mysql --tail=20
fi
echo ""

# Check backend health
echo "📊 Backend Status:"
if docker compose exec -T backend curl -f http://localhost:4422/health > /dev/null 2>&1; then
    echo "✅ Backend is healthy"
    docker compose exec -T backend curl http://localhost:4422/health 2>/dev/null
else
    echo "❌ Backend health check failed"
    echo "📋 Backend logs:"
    docker compose logs backend --tail=30
fi
echo ""

# Check all service status
echo "📊 All Services:"
docker compose ps
echo ""

# Check resource usage
echo "📊 Resource Usage:"
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}"
echo ""

# Check recent logs
echo "📋 Recent Logs (last 10 lines per service):"
docker compose logs --tail=10
echo ""

echo "✅ Health check completed!"
