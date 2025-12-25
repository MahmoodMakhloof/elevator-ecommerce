#!/bin/bash
# Quick fix to add PAYMOB to paymentMethod enum on VPS
# Run: ssh root@158.220.116.112 'bash -s' < fix-vps-paymob.sh

set -e

echo "🔧 Fixing PAYMOB enum on VPS..."

cd /var/www/elevator-ecommerce

# Get MySQL password from docker compose
MYSQL_PASSWORD=$(docker compose exec -T mysql printenv MYSQL_ROOT_PASSWORD | tr -d '\r')

# Run SQL to fix enum
echo "📝 Updating paymentMethod enum..."
docker compose exec -T mysql mysql -u root -p"${MYSQL_PASSWORD}" elevator_marketplace -e "
ALTER TABLE \`orders\` MODIFY \`paymentMethod\` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'PAYMOB') NULL;
"

echo "✅ Enum updated! Verifying..."
docker compose exec -T mysql mysql -u root -p"${MYSQL_PASSWORD}" elevator_marketplace -e "
SHOW COLUMNS FROM \`orders\` LIKE 'paymentMethod';
"

echo "🔄 Restarting backend..."
docker compose restart backend

echo "✅ Done! Check if backend is healthy:"
sleep 3
docker compose ps backend

