#!/bin/bash
# Run Prisma migrations in development
# This script handles the shadow database permission issue

set -e

echo "🔄 Running Prisma migrations..."

cd "$(dirname "$0")/../backend" || cd /app

# Try migrate deploy first (no shadow database needed - simpler)
echo "📦 Running prisma migrate deploy..."
if npm run prisma:migrate:deploy; then
    echo "✅ Migrations deployed successfully"
    echo "🔄 Generating Prisma Client..."
    npm run prisma:generate
    exit 0
fi

echo "❌ Migration failed"
exit 1
