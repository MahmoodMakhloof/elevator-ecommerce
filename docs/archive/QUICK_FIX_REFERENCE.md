# Quick Fix Reference - Project Order Commission

## 🚀 Quick Start (3 Commands)

```bash
cd backend

# 1. Apply migration
npx ts-node scripts/apply-supplier-prices-migration.ts

# 2. Generate Prisma client
npm run prisma:generate

# 3. Fix existing orders
npx ts-node scripts/fix-project-order-commission.ts

# 4. Restart backend
docker-compose restart backend
```

## 📋 What Was Fixed

| Issue | Solution |
|-------|----------|
| Commission values NULL in project orders | Now calculated and set when offer is accepted |
| Trader can't see commission | Now displayed in order details |
| Supplier prices not stored | Added fields to store supplier prices in offers |
| Commission accrual fails | Now works correctly with proper values |

## 🔍 Check Status

```bash
cd backend
npx ts-node scripts/check-project-order-commission-status.ts
```

## 📊 Commission Formula

```
Commission = Order Total - Supplier Total
Rate = (Commission / Supplier Total) × 100%
```

Example:
- Customer pays: **10,250 EGP**
- Trader receives: **10,000 EGP**
- Platform commission: **250 EGP (2.5%)**

## ✅ Verification

1. Create new project → Accept offer
2. Check: `commissionAmount` and `commissionRate` are set
3. Login as trader → View order
4. Check: Commission info is displayed
5. Mark as delivered
6. Check: Commission accrues correctly

## 📁 Key Files Changed

- `backend/prisma/schema.prisma` - Added supplier price fields
- `backend/src/projects/offers.service.ts` - Store supplier prices
- `backend/src/projects/projects.service.ts` - Calculate commission
- `backend/src/projects/project-orders.service.ts` - Display commission

## 🆘 Troubleshooting

**Migration fails?**
```bash
# Apply manually via SQL
ALTER TABLE `supplier_offers` ADD COLUMN `supplierTotalPrice` DOUBLE NULL;
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierUnitPrice` DOUBLE NULL;
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierTotalPrice` DOUBLE NULL;
```

**Prisma errors?**
```bash
cd backend
rm -rf node_modules/.prisma
npm run prisma:generate
```

**Backend won't start?**
```bash
docker-compose logs backend
# Check for errors, ensure Prisma client was regenerated
```

## 📚 Full Documentation

- `PROJECT_ORDER_COMMISSION_COMPLETE_FIX.md` - Complete technical details
- `PROJECT_ORDER_COMMISSION_FIX_GUIDE.md` - Step-by-step guide
- `COMMISSION_FIX_COMMANDS.md` - All commands reference
