#!/bin/bash
# Setup development database with proper permissions

set -e

echo "🔧 Setting up development database permissions..."

docker compose -f docker-compose.dev.yml exec -T mysql mysql -uroot -p${MYSQL_ROOT_PASSWORD:-root} << SQL
-- Grant CREATE DATABASE permission for shadow database
GRANT CREATE ON *.* TO 'elevator'@'%';
FLUSH PRIVILEGES;
SELECT '✅ Permissions granted successfully' AS status;
SQL

echo ""
echo "✅ Database setup complete!"
echo "📝 Now you can run migrations:"
echo "   docker compose -f docker-compose.dev.yml exec backend npm run prisma:migrate"
