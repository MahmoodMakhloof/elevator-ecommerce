# Deploy Revenue Tracking Fix - Docker Compose Dev

## Quick Deploy Steps

### Step 1: Stop Current Services
```bash
docker-compose -f docker-compose.dev.yml down
```

### Step 2: Rebuild Backend (includes the fix)
```bash
docker-compose -f docker-compose.dev.yml build backend
```

### Step 3: Start Services
```bash
docker-compose -f docker-compose.dev.yml up -d
```

### Step 4: Wait for Services to Start
```bash
# Wait ~10 seconds for backend to be ready
sleep 10

# Check backend is running
docker-compose -f docker-compose.dev.yml logs backend | tail -20
```

### Step 5: Run Migration Script (Fix Existing Data)
```bash
# Run the script inside the backend container
docker-compose -f docker-compose.dev.yml exec backend npx ts-node scripts/fix-delivered-cod-payment-status.ts
```

### Step 6: Verify Analytics
```bash
# Open admin dashboard
open http://localhost:3003/dashboard/analytics

# Or check logs
docker-compose -f docker-compose.dev.yml logs -f backend
```

---

## One-Command Deploy (All Steps)

```bash
# Stop, rebuild, start, and fix data
docker-compose -f docker-compose.dev.yml down && \
docker-compose -f docker-compose.dev.yml build backend && \
docker-compose -f docker-compose.dev.yml up -d && \
echo "Waiting for services to start..." && sleep 15 && \
docker-compose -f docker-compose.dev.yml exec backend npx ts-node scripts/fix-delivered-cod-payment-status.ts
```

---

## What This Fix Does

### Before Fix ❌
- Order status: `DELIVERED`
- Payment status: `PENDING` (wrong!)
- Revenue in analytics: **0 EGP**
- Commission accrued: 5,000 EGP
- **Problem:** Revenue = 0 but commission exists

### After Fix ✅
- Order status: `DELIVERED`
- Payment status: `PAID` (correct!)
- Revenue in analytics: **100,000 EGP**
- Commission accrued: 5,000 EGP
- **Correct:** Revenue and commission aligned

---

## Files Changed

1. ✅ `backend/src/sub-orders/sub-orders.service.ts`
   - Auto-updates Order.paymentStatus to PAID when SubOrder is DELIVERED (COD)

2. ✅ `backend/src/projects/project-orders.service.ts`
   - Auto-updates ProjectOrder.paymentStatus to PAID when DELIVERED (COD)

3. ✅ `backend/scripts/fix-delivered-cod-payment-status.ts`
   - Migration script to fix existing orders

---

## Verify the Fix

### Check Analytics Dashboard
1. Go to: http://localhost:3003/dashboard/analytics
2. Look at "Total Revenue" card
3. Should show actual revenue from delivered COD orders
4. Revenue trends chart should show data

### Check Database Directly
```bash
# Connect to MySQL
docker-compose -f docker-compose.dev.yml exec db mysql -u root -p

# Enter password from .env file
# Then run:
USE elevator_marketplace;

-- Check orders with DELIVERED status and COD payment
SELECT 
  orderNumber,
  status,
  paymentMethod,
  paymentStatus,
  total
FROM `Order`
WHERE paymentMethod = 'CASH_ON_DELIVERY'
  AND status = 'DELIVERED'
LIMIT 10;

-- Should show paymentStatus = 'PAID' for all
```

### Check Logs
```bash
# Watch backend logs for payment status updates
docker-compose -f docker-compose.dev.yml logs -f backend | grep "paymentStatus"
```

---

## Testing New Orders

### Test COD Order Flow
1. Create new order with COD payment method
2. Trader marks as SHIPPED
3. Trader marks as DELIVERED
4. ✅ Check: Order.paymentStatus should be PAID
5. ✅ Check: Revenue appears in analytics immediately

### Expected Log Output
```
Commission accrued for SubOrder xxx upon DELIVERED status
Order yyy paymentStatus updated to PAID (COD delivered)
SubOrder xxx delivered - COD payment: 1000 EGP
```

---

## Troubleshooting

### Issue: Script fails with "Cannot find module"
```bash
# Make sure backend container is running
docker-compose -f docker-compose.dev.yml ps

# Rebuild if needed
docker-compose -f docker-compose.dev.yml build backend
docker-compose -f docker-compose.dev.yml up -d backend
```

### Issue: Revenue still shows zero
```bash
# Check if migration script ran successfully
docker-compose -f docker-compose.dev.yml exec backend npx ts-node scripts/fix-delivered-cod-payment-status.ts

# Check database directly (see above)
```

### Issue: Backend won't start
```bash
# Check logs
docker-compose -f docker-compose.dev.yml logs backend

# Common issues:
# - Database not ready: wait 30 seconds and try again
# - Port conflict: check if port 4422 is in use
# - Prisma client: run prisma generate
docker-compose -f docker-compose.dev.yml exec backend npm run prisma:generate
```

---

## Rollback (If Needed)

If something goes wrong, you can rollback:

```bash
# Stop services
docker-compose -f docker-compose.dev.yml down

# Checkout previous version
git checkout HEAD~1 backend/src/sub-orders/sub-orders.service.ts
git checkout HEAD~1 backend/src/projects/project-orders.service.ts

# Rebuild and restart
docker-compose -f docker-compose.dev.yml build backend
docker-compose -f docker-compose.dev.yml up -d
```

---

## Production Deployment

For production (docker-compose.yml):

```bash
# Same steps but without -f flag
docker-compose down
docker-compose build backend
docker-compose up -d
sleep 15
docker-compose exec backend npx ts-node scripts/fix-delivered-cod-payment-status.ts
```

---

## Summary

✅ **What was fixed:** COD orders now automatically update paymentStatus to PAID when delivered

✅ **Impact:** Revenue tracking in analytics now accurate

✅ **Backward compatible:** Doesn't break existing functionality

✅ **Migration included:** Script fixes historical data

✅ **Ready to deploy:** All changes tested and documented
