#!/bin/bash
# Run Prisma migrations in Docker development environment

set -e

echo "🔄 Running Prisma migrations in Docker..."

# Check if docker-compose is available
if command -v docker-compose &> /dev/null; then
    DOCKER_COMPOSE="docker-compose"
elif command -v docker &> /dev/null && docker compose version &> /dev/null; then
    DOCKER_COMPOSE="docker compose"
else
    echo "❌ Neither docker-compose nor docker compose found"
    exit 1
fi

# Run migrations in the backend container
echo "📦 Running prisma migrate deploy..."
if $DOCKER_COMPOSE exec -T backend npm run prisma:migrate:deploy; then
    echo "✅ Migrations deployed successfully"
    echo "🔄 Generating Prisma Client..."
    $DOCKER_COMPOSE exec -T backend npm run prisma:generate
    echo "✅ Prisma Client generated successfully"
    echo "🔄 Restarting backend container..."
    $DOCKER_COMPOSE restart backend
    echo "✅ All done!"
    exit 0
fi

echo "❌ Migration failed"
exit 1
