# Project Order Commission Fix Guide

## Problem
Project orders created from accepted offers don't have commission values set, and traders can't see the commission information.

## Root Cause
1. When offers are generated, supplier prices are calculated but not stored in the database
2. When project orders are created from offers, commission fields are not calculated
3. The `acceptOffer` method doesn't set `commissionRate` and `commissionAmount`

## Solution Overview
1. Add supplier price fields to `SupplierOffer` and `SupplierOfferItem` models
2. Store supplier prices when generating offers
3. Calculate and set commission when creating project orders
4. Fix existing project orders with missing commission data

## Changes Made

### 1. Database Schema Updates
**File:** `backend/prisma/schema.prisma`

Added fields to `SupplierOffer`:
- `supplierTotalPrice` - Original supplier price (for commission calculation)

Added fields to `SupplierOfferItem`:
- `supplierUnitPrice` - Original supplier unit price
- `supplierTotalPrice` - Original supplier total price

### 2. Migration
**File:** `backend/prisma/migrations/20260121210000_add_supplier_prices_to_offers/migration.sql`

Adds the new columns to the database tables.

### 3. Offers Service Update
**File:** `backend/src/projects/offers.service.ts`

Updated `generateOffers()` to store supplier prices when creating offer items:
```typescript
const offerItemsData = offer.items.map((item) => ({
  // ... existing fields
  supplierUnitPrice: item.supplierUnitPrice,
  supplierTotalPrice: item.supplierTotalPrice,
}));
```

### 4. Projects Service Update
**File:** `backend/src/projects/projects.service.ts`

Updated `acceptOffer()` to calculate and set commission:
```typescript
// Calculate commission
const supplierTotalPrice = offer.supplierTotalPrice || 
  offer.items.reduce((sum, item) => sum + (item.supplierTotalPrice || item.totalPrice), 0);
const commissionAmount = offer.totalPrice - supplierTotalPrice;
const commissionRate = supplierTotalPrice > 0 
  ? (commissionAmount / supplierTotalPrice) * 100 
  : 0;

// Create project order with commission fields
const projectOrder = await this.prisma.projectOrder.create({
  data: {
    // ... existing fields
    commissionRate,
    commissionAmount,
    items: {
      create: offer.items.map((item) => ({
        // Store supplier prices in project order items
        unitPrice: item.supplierUnitPrice || item.unitPrice,
        totalPrice: item.supplierTotalPrice || item.totalPrice,
      })),
    },
  },
});
```

### 5. Project Orders Service Update
**File:** `backend/src/projects/project-orders.service.ts`

Updated `normalizeProjectOrderResponse()` to calculate commission if missing:
```typescript
const supplierTotal = projectOrder.items?.reduce(
  (sum, item) => sum + item.unitPrice * item.quantity,
  0
) || 0;

const commissionAmount = projectOrder.commissionAmount ?? (projectOrder.total - supplierTotal);
const commissionRate = projectOrder.commissionRate ?? 
  (supplierTotal > 0 ? ((projectOrder.total - supplierTotal) / supplierTotal) * 100 : 0);
```

## Step-by-Step Fix Instructions

### Step 1: Apply Database Migration
```bash
cd backend

# Option A: Using the TypeScript script (recommended)
npx ts-node scripts/apply-supplier-prices-migration.ts

# Option B: Using Prisma migrate (if shadow database works)
npx prisma migrate deploy
```

### Step 2: Generate Prisma Client
```bash
npm run prisma:generate
```

### Step 3: Fix Existing Project Orders
```bash
# Run the fix script to update existing project orders
npx ts-node scripts/fix-project-order-commission.ts
```

### Step 4: Restart Backend
```bash
# If using Docker
docker-compose restart backend

# If running locally
npm run start:dev
```

### Step 5: Regenerate Offers (Optional)
For existing projects that haven't been ordered yet, regenerate offers to include supplier prices:

1. Go to admin dashboard
2. For each project with offers, click "Regenerate Offers"
3. This will create new offers with supplier prices stored

## Verification

### 1. Check Database
```sql
-- Check if columns exist
DESCRIBE supplier_offers;
DESCRIBE supplier_offer_items;

-- Check existing project orders
SELECT 
  orderNumber,
  total,
  commissionAmount,
  commissionRate,
  commissionAccrued
FROM project_orders;
```

### 2. Test New Project Order Flow
1. Create a new project as a customer
2. Add BOM items and confirm BOM
3. Generate offers (admin or automatic)
4. Accept an offer
5. Check that the project order has:
   - `commissionAmount` set
   - `commissionRate` set
   - Items have supplier prices

### 3. Check Trader View
1. Login as the trader assigned to a project order
2. Navigate to project orders
3. Verify commission information is displayed:
   - Order total
   - Commission amount
   - Commission rate

### 4. Test Commission Accrual
1. Update project order status to DELIVERED
2. Check that commission is accrued correctly
3. Verify commission record is created with correct margin

## Expected Results

### Before Fix
- `commissionAmount`: NULL
- `commissionRate`: NULL
- Trader sees no commission info
- Commission accrual fails or uses incorrect values

### After Fix
- `commissionAmount`: Calculated value (e.g., 250.00 EGP)
- `commissionRate`: Calculated percentage (e.g., 2.5%)
- Trader sees commission info in order details
- Commission accrual works correctly on delivery

## Rollback Plan

If issues occur, you can rollback the migration:

```sql
-- Remove added columns
ALTER TABLE `supplier_offers` DROP COLUMN `supplierTotalPrice`;
ALTER TABLE `supplier_offer_items` DROP COLUMN `supplierUnitPrice`;
ALTER TABLE `supplier_offer_items` DROP COLUMN `supplierTotalPrice`;
```

Then revert the code changes using git:
```bash
git checkout HEAD -- backend/src/projects/offers.service.ts
git checkout HEAD -- backend/src/projects/projects.service.ts
git checkout HEAD -- backend/src/projects/project-orders.service.ts
git checkout HEAD -- backend/prisma/schema.prisma
```

## Notes

1. **Backward Compatibility**: The changes are backward compatible. Existing offers without supplier prices will fall back to using the marked-up prices.

2. **Commission Calculation**: Commission is calculated as the difference between the total price (shown to customer) and the supplier price (what trader receives).

3. **Future Orders**: All new project orders created after this fix will automatically have commission values set.

4. **Existing Orders**: The fix script updates existing orders based on their current item prices.

## Support

If you encounter issues:
1. Check the backend logs for errors
2. Verify database columns were added correctly
3. Ensure Prisma client was regenerated
4. Check that the backend was restarted after changes
