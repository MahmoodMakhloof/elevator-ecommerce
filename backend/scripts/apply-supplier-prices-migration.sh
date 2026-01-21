#!/bin/bash

# Apply migration to add supplier prices to offers
echo "Applying migration: add_supplier_prices_to_offers"

# Get database connection details from .env
source .env

# Extract database details
DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
DB_PASS=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')

echo "Database: $DB_NAME on $DB_HOST:$DB_PORT"

# Apply migration using docker exec
docker exec -i $(docker ps -qf "name=mysql") mysql -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" << 'EOF'
-- AlterTable
ALTER TABLE `supplier_offers` ADD COLUMN `supplierTotalPrice` DOUBLE NULL AFTER `totalPrice`;

-- AlterTable
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierUnitPrice` DOUBLE NULL AFTER `unitPrice`,
    ADD COLUMN `supplierTotalPrice` DOUBLE NULL AFTER `totalPrice`;
EOF

if [ $? -eq 0 ]; then
    echo "✓ Migration applied successfully"
    
    # Generate Prisma client
    echo "Generating Prisma client..."
    npm run prisma:generate
    
    echo "✓ Done!"
else
    echo "✗ Migration failed"
    exit 1
fi
