#!/bin/bash
# Setup complete database permissions for Prisma migrations

set -e

echo "🔧 Setting up complete database permissions for Prisma..."

docker compose -f docker-compose.dev.yml exec mysql bash -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" << SQL
-- Grant all necessary permissions for Prisma migrations
GRANT CREATE, DROP, ALTER, SELECT, INSERT, UPDATE, DELETE, INDEX, 
      CREATE TEMPORARY TABLES, LOCK TABLES, REFERENCES ON *.* TO "elevator"@"%";
FLUSH PRIVILEGES;

-- Verify
SHOW GRANTS FOR "elevator"@"%";
SQL
' 2>&1 | grep -v "Warning"

echo ""
echo "✅ Database permissions configured!"
echo ""
echo "📝 Now you can use:"
echo "   - prisma migrate dev (with shadow database)"
echo "   - prisma migrate deploy (without shadow database - recommended)"
