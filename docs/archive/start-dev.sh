#!/bin/bash

# Script لتشغيل بيئة التطوير بسهولة

echo "🚀 Starting Development Environment..."
echo ""

# التحقق من وجود Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# استخدام docker compose (الجديد) أو docker-compose (القديم)
if docker compose version &> /dev/null; then
    DOCKER_COMPOSE="docker compose"
else
    DOCKER_COMPOSE="docker-compose"
fi

echo "📦 Building and starting services..."
echo ""

# Build و Start
$DOCKER_COMPOSE -f docker-compose.dev.yml up --build -d

echo ""
echo "✅ Development environment is starting!"
echo ""
echo "📍 Services will be available at:"
echo "   - Backend API: http://localhost:4422/api/v1"
echo "   - Swagger Docs: http://localhost:4422/api-docs"
echo "   - Client Frontend: http://localhost:3001"
echo "   - Trader Frontend: http://localhost:3002"
echo "   - Admin Frontend: http://localhost:3003"
echo "   - Landing Page: http://localhost:3000"
echo ""
echo "📊 View logs: docker compose -f docker-compose.dev.yml logs -f"
echo "🛑 Stop services: docker compose -f docker-compose.dev.yml down"
echo ""
echo "⏳ Waiting for services to be ready..."
sleep 5

# التحقق من حالة الـ services
echo ""
echo "📋 Service Status:"
$DOCKER_COMPOSE -f docker-compose.dev.yml ps

echo ""
echo "💡 Tip: Run migrations with:"
echo "   docker compose -f docker-compose.dev.yml exec backend npx prisma migrate dev"
echo ""

