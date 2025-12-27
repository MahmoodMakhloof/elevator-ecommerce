#!/bin/bash
# Fix database permissions for Prisma migrations

set -e

echo "🔧 Fixing database permissions..."

# Read password from .env (handle special characters)
source .env 2>/dev/null || true

MYSQL_ROOT_PASS="${MYSQL_ROOT_PASSWORD:-root}"
MYSQL_USER="${MYSQL_USER:-elevator}"

echo "📝 Granting CREATE DATABASE permission to user: $MYSQL_USER"
echo "🔐 Using root password from .env"

# Use environment variable to avoid password in command line
export MYSQL_PWD="$MYSQL_ROOT_PASS"

docker compose -f docker-compose.dev.yml exec -T mysql mysql -uroot << SQL
-- Grant CREATE DATABASE permission for shadow database
GRANT CREATE ON *.* TO '$MYSQL_USER'@'%';
FLUSH PRIVILEGES;

-- Verify permissions
SHOW GRANTS FOR '$MYSQL_USER'@'%';
SQL

unset MYSQL_PWD

echo ""
echo "✅ Permissions granted successfully!"
echo "📝 Now you can run migrations:"
echo "   docker compose -f docker-compose.dev.yml exec backend npm run prisma:migrate"
