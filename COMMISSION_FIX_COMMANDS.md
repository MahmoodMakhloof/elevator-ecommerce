# Commission Fix - Quick Commands

## Step 1: Check Current Status
```bash
cd backend
npx ts-node scripts/check-project-order-commission-status.ts
```

This will show you:
- Whether migration columns exist
- Which project orders have commission values
- Which project orders need fixing
- Status of recent offers

## Step 2: Apply Migration
```bash
cd backend
npx ts-node scripts/apply-supplier-prices-migration.ts
```

This adds the supplier price columns to the database.

## Step 3: Generate Prisma Client
```bash
cd backend
npm run prisma:generate
```

This updates the Prisma client with the new schema.

## Step 4: Fix Existing Project Orders
```bash
cd backend
npx ts-node scripts/fix-project-order-commission.ts
```

This recalculates and sets commission for all existing project orders.

## Step 5: Restart Backend
```bash
# If using Docker
docker-compose restart backend

# If running locally
cd backend
npm run start:dev
```

## Verify Fix
```bash
cd backend
npx ts-node scripts/check-project-order-commission-status.ts
```

Should show all project orders with correct commission values.

## Test New Flow
1. Login as customer
2. Create a new project with BOM items
3. Confirm BOM
4. Generate offers (or wait for automatic generation)
5. Accept an offer
6. Check that project order has commission values set
7. Login as trader
8. View the project order
9. Verify commission information is displayed

## Troubleshooting

### Migration fails
If the migration script fails, you can apply it manually:
```sql
ALTER TABLE `supplier_offers` ADD COLUMN `supplierTotalPrice` DOUBLE NULL;
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierUnitPrice` DOUBLE NULL;
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierTotalPrice` DOUBLE NULL;
```

### Prisma client errors
```bash
cd backend
rm -rf node_modules/.prisma
npm run prisma:generate
```

### Backend won't start
Check logs for errors:
```bash
docker-compose logs backend
```

Make sure Prisma client was regenerated after schema changes.
