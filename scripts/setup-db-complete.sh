#!/bin/bash
# Complete database setup with proper permissions

set -e

echo "🔧 Setting up database with proper permissions..."

# Never hardcode credentials here: read them from the environment / .env.
source .env 2>/dev/null || true
MYSQL_ROOT_PASS="${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD must be set (export it or put it in .env)}"
MYSQL_USER="elevator"
MYSQL_DB="elevator_dev"

echo "📝 Configuring MySQL user: $MYSQL_USER"

docker compose -f docker-compose.dev.yml exec -T mysql mysql -uroot -p"$MYSQL_ROOT_PASS" << SQL
-- Grant all necessary permissions
GRANT CREATE, DROP, ALTER, SELECT, INSERT, UPDATE, DELETE, INDEX, CREATE TEMPORARY TABLES, LOCK TABLES ON *.* TO '$MYSQL_USER'@'%';
FLUSH PRIVILEGES;

-- Verify
SHOW GRANTS FOR '$MYSQL_USER'@'%';
SQL

echo ""
echo "✅ Database setup complete!"
echo ""
echo "🧪 Testing connection..."
docker compose -f docker-compose.dev.yml exec backend npm run prisma:generate

echo ""
echo "📝 Now you can run migrations:"
echo "   Option 1 (recommended): docker compose -f docker-compose.dev.yml exec backend npm run prisma:migrate:deploy"
echo "   Option 2: docker compose -f docker-compose.dev.yml exec backend npm run prisma:migrate"
