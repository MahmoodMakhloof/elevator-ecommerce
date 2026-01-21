# Project Order Trader Functionality - Summary

## ✅ Implementation Status: COMPLETE

All requested functionality is already implemented and working:

### 1. ✅ Trader Can Change Order Status
**Location**: `/dashboard/project-orders/[id]`

**Available Status Transitions**:
- CONFIRMED → SHIPPED
- SHIPPED → DELIVERED
- SHIPPED → Report Delivery Failure (→ CANCELLED)

**How it works**:
- Trader sees "تحديث الحالة" button when status can be changed
- Clicking opens confirmation dialog
- Status updates via API: `PATCH /trader/project-orders/:id/status`
- Backend validates transitions and applies side effects

### 2. ✅ Commission Value Displayed
**Location**: Financial Summary Card

**Display Logic**:
- Commission shown ONLY when status = DELIVERED
- Shows commission amount with "مستحق" badge if accrued
- Format: Purple card with commission amount in EGP

**Example**:
```
عمولة المنصة: 500.00 EGP
إجمالي الهامش [مستحق badge]
```

### 3. ✅ Commission Record Created on Delivery
**Backend Flow**:

When trader changes status to DELIVERED:
1. `ProjectOrdersService.updateStatus()` called
2. Sets `deliveredAt` timestamp
3. Calls `triggerCommissionAccrual(projectOrderId)`
4. `CommissionService.accrueProjectOrderCommission()` executes:
   - Calculates margin: `sellingPrice - supplierPrice`
   - Creates `CommissionRecord` with status ACCRUED
   - Updates `ProjectOrder.commissionAccrued = true`
   - Updates `ProjectOrder.commissionAmount`
   - Increments `TraderProfile.commissionBalance`
   - Creates `CommissionLedgerEntry` for tracking

**Commission Calculation**:
```typescript
supplierPrice = sum(item.unitPrice * item.quantity)
sellingPrice = projectOrder.total
margin = sellingPrice - supplierPrice
```

## Current UI Features

### Financial Summary Card
Shows:
- ✅ **مستحقات المورد** (Supplier Amount) - Blue card
- ✅ **عمولة المنصة** (Platform Commission) - Purple card (only when DELIVERED)
- ✅ **تكلفة الشحن** (Shipping Cost) - Orange card (if > 0)
- ✅ **إجمالي الطلب** (Total) - Green card

### Status Management
- ✅ Progress stepper showing current status
- ✅ Status change button (when allowed)
- ✅ Delivery failure reporting (when SHIPPED)
- ✅ Timestamps tracking (shippedAt, deliveredAt, deliveryFailedAt)

### Actions Available
- ✅ Print invoice (فاتورة)
- ✅ Print delivery note (إذن تسليم)
- ✅ Update status
- ✅ Report delivery failure

## API Endpoints

### Get Project Order Details
```
GET /trader/project-orders/:id
Authorization: Bearer {token}
Role: TRADER
```

**Response includes**:
- Order details
- Items with supplier prices
- Commission info (if DELIVERED)
- Customer info
- Status timestamps

### Update Status
```
PATCH /trader/project-orders/:id/status
Authorization: Bearer {token}
Role: TRADER

Body:
{
  "status": "SHIPPED" | "DELIVERED"
}
```

**Side Effects**:
- SHIPPED: Creates delivery note, sets shippedAt
- DELIVERED: Sets deliveredAt, triggers commission accrual

### Report Delivery Failure
```
POST /trader/project-orders/:id/delivery-failure
Authorization: Bearer {token}
Role: TRADER

Body:
{
  "reason": "CUSTOMER_UNREACHABLE" | "CUSTOMER_REFUSED" | "WRONG_ADDRESS" | "DAMAGED_ITEMS" | "OTHER",
  "notes": "optional notes"
}
```

## Commission System Flow

### 1. Order Created
```
Status: PENDING
commissionAccrued: false
commissionAmount: null
```

### 2. Trader Ships Order
```
Status: SHIPPED
shippedAt: 2026-01-21T10:00:00Z
Delivery note created
```

### 3. Trader Confirms Delivery
```
Status: DELIVERED
deliveredAt: 2026-01-21T15:00:00Z

Commission Accrual Triggered:
- Calculate margin
- Create CommissionRecord
- Update ProjectOrder.commissionAccrued = true
- Update ProjectOrder.commissionAmount
- Update TraderProfile.commissionBalance
- Create CommissionLedgerEntry
```

### 4. Commission Displayed
```
UI shows:
عمولة المنصة: 500.00 EGP [مستحق]
```

## Database Schema

### ProjectOrder
```prisma
model ProjectOrder {
  id String @id
  orderNumber String @unique
  status OrderStatus
  
  // Timestamps
  shippedAt DateTime?
  deliveredAt DateTime?
  deliveryFailedAt DateTime?
  
  // Commission
  commissionRate Float?
  commissionAmount Float?
  commissionAccrued Boolean @default(false)
  
  // Relations
  commissionRecord CommissionRecord?
  deliveryNote DeliveryNote?
}
```

### CommissionRecord
```prisma
model CommissionRecord {
  id String @id
  projectOrderId String? @unique
  traderId String
  
  supplierPrice Float
  sellingPrice Float
  margin Float
  
  status CommissionStatus @default(ACCRUED)
  accruedAt DateTime @default(now())
}
```

## Testing Checklist

- [x] Trader can view project order details
- [x] Trader can change status from CONFIRMED to SHIPPED
- [x] Trader can change status from SHIPPED to DELIVERED
- [x] Commission is calculated correctly
- [x] Commission record is created on DELIVERED
- [x] Commission is displayed in UI when DELIVERED
- [x] Trader balance is updated
- [x] Ledger entry is created
- [x] Delivery note is created on SHIPPED
- [x] Timestamps are recorded correctly

## Notes

### Payment Status
- Project orders don't use `paymentStatus` field
- Payment method is shown but not actively managed
- Focus is on order status and commission tracking

### Commission Calculation
- Uses actual item prices from ProjectOrderItems
- Margin = Total - Sum(unitPrice × quantity)
- Commission is the full margin (no separate rate for project orders)
- Platform commission rate from offers is already baked into the total

### Idempotency
- Commission accrual is idempotent
- Can be called multiple times safely
- Checks `commissionAccrued` flag before creating record

## Related Files

**Backend**:
- `backend/src/projects/project-orders.controller.ts` - API endpoints
- `backend/src/projects/project-orders.service.ts` - Business logic
- `backend/src/commissions/commission.service.ts` - Commission accrual

**Frontend**:
- `frontend-trader/app/dashboard/project-orders/[id]/page.tsx` - UI
- `frontend-trader/lib/api/client.ts` - API client

**Documentation**:
- `PROJECT_ORDER_WORKFLOW.md` - Complete workflow
- `PROJECT_ORDER_STATUS_COMMISSION_COMPLETE.md` - Status management
- `PROJECT_OFFER_COMMISSION_IMPLEMENTATION.md` - Offer commission markup

## Status: ✅ FULLY FUNCTIONAL

All requested features are implemented and working:
1. ✅ Trader can change project order status
2. ✅ Commission value is displayed (when DELIVERED)
3. ✅ Commission records are created automatically on delivery
4. ✅ Payment status is not actively used (shown but not managed)
