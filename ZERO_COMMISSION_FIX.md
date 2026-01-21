# Zero Commission Fix Guide

## Problem
Project orders show commission as 0.00 EGP even though they should have commission.

## Root Cause
The offers were created **before** the migration that adds supplier price fields. When the offer doesn't have `supplierUnitPrice` and `supplierTotalPrice`, the code falls back to using the marked-up prices, which makes:
- Order items store marked-up prices (e.g., 10,250 EGP)
- Order total is same as item total (10,250 EGP)
- Commission = Total - Item Total = 0 EGP

## Solution Steps

### Step 1: Debug Current State
```bash
cd backend
npx ts-node scripts/debug-project-order-commission.ts
```

This will show you exactly what's wrong with each order.

### Step 2: Apply Migration (if not done)
```bash
cd backend
npx ts-node scripts/apply-supplier-prices-migration.ts
npm run prisma:generate
```

### Step 3: Fix Zero Commission Orders
```bash
cd backend
npx ts-node scripts/fix-zero-commission-orders.ts
```

This script will:
1. Find all project orders with zero/null commission
2. Reverse-calculate supplier prices from marked-up prices
3. Update order items with correct supplier prices
4. Calculate and set correct commission values

### Step 4: Re-accrue Commission (if already delivered)
```bash
cd backend
npx ts-node scripts/reaccrue-project-order-commission.ts
```

This script will:
1. Find delivered orders with zero commission in records
2. Update commission records with correct margin
3. Adjust trader balances
4. Create adjustment ledger entries

### Step 5: Restart Backend
```bash
docker-compose restart backend
```

### Step 6: Regenerate Offers for Future Projects
For projects that haven't been ordered yet:
1. Delete old offers
2. Regenerate offers (they will now include supplier prices)

## How It Works

### Reverse Calculation
When items have marked-up prices, we reverse-calculate:

```
Given:
- Order Total (marked-up): 10,250 EGP
- Platform Commission Rate: 2.5%

Calculate:
- Supplier Total = Order Total / (1 + 0.025) = 10,000 EGP
- Commission = Order Total - Supplier Total = 250 EGP
- Commission Rate = (250 / 10,000) × 100 = 2.5%
```

### Example Fix

**Before:**
```
Order Total: 10,250 EGP
Item 1: 10,250 EGP (marked-up price)
Commission: 0 EGP ❌
```

**After:**
```
Order Total: 10,250 EGP
Item 1: 10,000 EGP (supplier price)
Commission: 250 EGP ✅
```

## Verification

### Check Order Details
```sql
SELECT 
  orderNumber,
  total,
  commissionAmount,
  commissionRate
FROM project_orders
WHERE orderNumber IN ('PRJ-2026-000002', 'PRJ-2026-000003');
```

Should show non-zero commission values.

### Check Commission Records
```sql
SELECT 
  po.orderNumber,
  cr.supplierPrice,
  cr.sellingPrice,
  cr.margin,
  cr.status
FROM commission_records cr
JOIN project_orders po ON cr.projectOrderId = po.id
WHERE po.orderNumber IN ('PRJ-2026-000002', 'PRJ-2026-000003');
```

Should show correct margin values.

### Check Trader Balance
```sql
SELECT 
  tp.companyName,
  tp.commissionBalance,
  SUM(cr.margin) as totalCommission
FROM trader_profiles tp
LEFT JOIN commission_records cr ON cr.traderId = tp.id
WHERE cr.status = 'ACCRUED'
GROUP BY tp.id;
```

Balance should match total accrued commission.

## Prevention

To prevent this in the future:

1. **Always apply migrations before creating offers**
2. **Regenerate offers after schema changes**
3. **Check commission values after accepting offers**
4. **Monitor commission accrual logs**

## Troubleshooting

### Commission still zero after fix?
- Check if migration was applied: `DESCRIBE supplier_offer_items;`
- Check if Prisma client was regenerated: `npm run prisma:generate`
- Check backend logs for errors

### Trader balance incorrect?
- Run re-accrual script: `npx ts-node scripts/reaccrue-project-order-commission.ts`
- Check ledger entries for adjustments

### New orders still have zero commission?
- Regenerate offers for the project
- Check that backend was restarted after code changes
- Verify offer has `supplierTotalPrice` set

## Quick Commands

```bash
# 1. Debug
npx ts-node scripts/debug-project-order-commission.ts

# 2. Fix orders
npx ts-node scripts/fix-zero-commission-orders.ts

# 3. Re-accrue commission
npx ts-node scripts/reaccrue-project-order-commission.ts

# 4. Check status
npx ts-node scripts/check-project-order-commission-status.ts
```

## Expected Results

After running the fix:
- ✅ Commission amounts are non-zero
- ✅ Commission rates match platform rate (2.5%)
- ✅ Trader can see commission in order details
- ✅ Commission records have correct margin
- ✅ Trader balance is accurate
