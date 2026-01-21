# Project Order Commission Fix - Summary

## Issue
Project orders created from accepted offers don't have commission values, and traders can't see commission information.

## Root Cause
When creating project orders from offers, the commission fields (`commissionRate` and `commissionAmount`) were not being calculated and set.

## Solution
1. **Store supplier prices in offers** - Added `supplierTotalPrice` to offers and `supplierUnitPrice`/`supplierTotalPrice` to offer items
2. **Calculate commission on order creation** - Updated `acceptOffer()` to calculate commission = total - supplierTotal
3. **Display commission to traders** - Updated response normalization to always include commission info
4. **Fix existing orders** - Created script to recalculate commission for existing project orders

## Files Changed
- `backend/prisma/schema.prisma` - Added supplier price fields
- `backend/src/projects/offers.service.ts` - Store supplier prices when generating offers
- `backend/src/projects/projects.service.ts` - Calculate commission when accepting offers
- `backend/src/projects/project-orders.service.ts` - Normalize response with commission info
- `backend/scripts/apply-supplier-prices-migration.ts` - Migration script
- `backend/scripts/fix-project-order-commission.ts` - Fix existing orders

## Quick Start

### 1. Apply Migration
```bash
cd backend
npx ts-node scripts/apply-supplier-prices-migration.ts
npm run prisma:generate
```

### 2. Fix Existing Orders
```bash
npx ts-node scripts/fix-project-order-commission.ts
```

### 3. Restart Backend
```bash
# Docker
docker-compose restart backend

# Local
npm run start:dev
```

## What's Fixed
✅ New project orders have commission values set automatically  
✅ Traders can see commission amount and rate in order details  
✅ Commission accrual works correctly on delivery  
✅ Existing orders updated with calculated commission values  

## Testing
1. Create new project → Generate offers → Accept offer
2. Check project order has `commissionAmount` and `commissionRate`
3. Login as trader → View project order → See commission info
4. Mark as delivered → Verify commission accrues correctly

## Commission Calculation
```
Supplier Total = Sum of (item.unitPrice × item.quantity)
Commission Amount = Order Total - Supplier Total
Commission Rate = (Commission Amount / Supplier Total) × 100
```

Example:
- Order Total: 10,250 EGP (shown to customer)
- Supplier Total: 10,000 EGP (trader receives)
- Commission: 250 EGP (2.5%)
