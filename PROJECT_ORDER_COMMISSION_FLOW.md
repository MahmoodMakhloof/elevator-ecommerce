# Project Order Commission Flow

## Before Fix ❌

```
Customer Creates Project
         ↓
    Confirms BOM
         ↓
  Offers Generated
  (supplier prices calculated but NOT stored)
         ↓
  Customer Accepts Offer
         ↓
  Project Order Created
  ❌ commissionAmount: NULL
  ❌ commissionRate: NULL
         ↓
  Trader Views Order
  ❌ Can't see commission
         ↓
  Order Delivered
         ↓
  Commission Accrual
  ⚠️ May fail or use wrong values
```

## After Fix ✅

```
Customer Creates Project
         ↓
    Confirms BOM
         ↓
  Offers Generated
  ✅ Supplier prices STORED in database
  ✅ Marked-up prices shown to customer
         ↓
  Customer Accepts Offer
         ↓
  Project Order Created
  ✅ commissionAmount: 250 EGP
  ✅ commissionRate: 2.5%
  ✅ Items store supplier prices
         ↓
  Trader Views Order
  ✅ Sees commission: 250 EGP (2.5%)
  ✅ Knows exactly what they'll owe
         ↓
  Order Delivered
         ↓
  Commission Accrual
  ✅ Creates CommissionRecord with correct margin
  ✅ Updates trader balance
  ✅ Creates ledger entry
```

## Data Flow

### 1. Offer Generation
```
BOM Item: Door System
  ↓
Supplier Listing: 10,000 EGP
  ↓
Platform Commission Rate: 2.5%
  ↓
Marked-up Price: 10,250 EGP
  ↓
SupplierOfferItem:
  - unitPrice: 10,250 EGP        (shown to customer)
  - supplierUnitPrice: 10,000 EGP (stored for commission)
```

### 2. Order Creation
```
Customer Accepts Offer
  ↓
Calculate Commission:
  - Supplier Total: 10,000 EGP
  - Order Total: 10,250 EGP
  - Commission: 250 EGP
  - Rate: 2.5%
  ↓
ProjectOrder:
  - total: 10,250 EGP
  - commissionAmount: 250 EGP
  - commissionRate: 2.5%
  ↓
ProjectOrderItems:
  - unitPrice: 10,000 EGP (supplier price)
  - totalPrice: 10,000 EGP
```

### 3. Commission Accrual (On Delivery)
```
Order Status → DELIVERED
  ↓
Commission Service:
  - supplierPrice: 10,000 EGP (from items)
  - sellingPrice: 10,250 EGP (from order.total)
  - margin: 250 EGP
  ↓
CommissionRecord Created:
  - projectOrderId: xxx
  - traderId: yyy
  - margin: 250 EGP
  - status: ACCRUED
  ↓
Trader Balance Updated:
  - commissionBalance += 250 EGP
  ↓
Ledger Entry Created:
  - entryType: ACCRUED
  - amount: 250 EGP
  - balanceAfter: updated
```

## Database Schema

### Before Fix
```sql
-- SupplierOffer
totalPrice: 10,250 EGP
supplierTotalPrice: NULL ❌

-- SupplierOfferItem
unitPrice: 10,250 EGP
totalPrice: 10,250 EGP
supplierUnitPrice: NULL ❌
supplierTotalPrice: NULL ❌

-- ProjectOrder
total: 10,250 EGP
commissionAmount: NULL ❌
commissionRate: NULL ❌
```

### After Fix
```sql
-- SupplierOffer
totalPrice: 10,250 EGP
supplierTotalPrice: 10,000 EGP ✅

-- SupplierOfferItem
unitPrice: 10,250 EGP
totalPrice: 10,250 EGP
supplierUnitPrice: 10,000 EGP ✅
supplierTotalPrice: 10,000 EGP ✅

-- ProjectOrder
total: 10,250 EGP
commissionAmount: 250 EGP ✅
commissionRate: 2.5 ✅

-- ProjectOrderItem
unitPrice: 10,000 EGP ✅ (supplier price)
totalPrice: 10,000 EGP ✅
```

## API Response

### Trader Views Project Order

**Before Fix:**
```json
{
  "id": "xxx",
  "orderNumber": "PRJ-2026-000001",
  "total": 10250,
  "commissionAmount": null,  ❌
  "commissionRate": null,    ❌
  "status": "PENDING"
}
```

**After Fix:**
```json
{
  "id": "xxx",
  "orderNumber": "PRJ-2026-000001",
  "total": 10250,
  "commissionAmount": 250,   ✅
  "commissionRate": 2.5,     ✅
  "status": "PENDING",
  "items": [
    {
      "itemId": "yyy",
      "quantity": 1,
      "unitPrice": 10000,      ✅ (supplier price)
      "totalPrice": 10000      ✅
    }
  ]
}
```

## Commission Visibility

### Customer View
- Sees: **Total: 10,250 EGP**
- Doesn't see: Commission breakdown (transparent)

### Trader View
- Sees: **Total: 10,250 EGP**
- Sees: **Commission: 250 EGP (2.5%)**
- Sees: **You'll receive: 10,000 EGP**
- Knows: What they'll owe the platform

### Admin View
- Sees: **Order Total: 10,250 EGP**
- Sees: **Supplier Price: 10,000 EGP**
- Sees: **Platform Commission: 250 EGP**
- Sees: **Commission Status: ACCRUED/INVOICED/PAID**

## Key Points

1. **Transparent Pricing**: Customer sees final price, trader sees commission breakdown
2. **Accurate Tracking**: All commission data stored from the start
3. **Correct Accrual**: Commission calculated from stored supplier prices
4. **Financial Clarity**: Traders know exactly what they'll owe
5. **Backward Compatible**: Old orders can be fixed with script
