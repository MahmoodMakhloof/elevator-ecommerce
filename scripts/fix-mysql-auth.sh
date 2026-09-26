#!/bin/bash
# Fix MySQL authentication plugin issue

set -e

echo "🔧 Fixing MySQL authentication plugin..."

# Read password from .env
source .env 2>/dev/null || true
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD must be set (export it or put it in .env)}"
MYSQL_APP_PASS="${MYSQL_PASSWORD:?MYSQL_PASSWORD must be set (export it or put it in .env)}"

echo "📝 Changing authentication plugin for existing user..."

# Connect and fix authentication
docker compose -f docker-compose.dev.yml exec -T mysql mysql -uroot -p"$MYSQL_ROOT_PASS" << SQL
-- Change authentication plugin for existing user
ALTER USER 'elevator'@'%' IDENTIFIED WITH mysql_native_password BY '$MYSQL_APP_PASS';
FLUSH PRIVILEGES;

-- Verify
SELECT user, host, plugin FROM mysql.user WHERE user='elevator';
SQL

echo ""
echo "✅ MySQL authentication fixed!"
echo "🔄 Restarting backend..."
docker compose -f docker-compose.dev.yml restart backend

echo ""
echo "✅ Done! Backend should connect now."
