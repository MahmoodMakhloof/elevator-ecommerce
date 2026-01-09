# DeliveryNote System - Flow Diagrams & Quick Reference

**Version:** 2.0  
**Date:** January 9, 2026

---

## Complete System Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                   B2B MARKETPLACE DELIVERY & COMMISSION FLOW             │
└─────────────────────────────────────────────────────────────────────────┘

╔═══════════════════════════════════════════════════════════════════════╗
║ PHASE 1: ORDER PLACEMENT                                              ║
╚═══════════════════════════════════════════════════════════════════════╝

   Customer                Platform              Vendor
      │                        │                    │
      │───1. Place Order──────▶│                    │
      │                        │                    │
      │◀───2. Order Conf.──────│                    │
      │    (Order#12345)       │                    │
      │                        │                    │
      │                        │──3. Split Order───▶│
      │                        │   (SubOrder A)     │
      │                        │──(SubOrder B)─────▶│
      │                        │   (Multiple Vendors)│

╔═══════════════════════════════════════════════════════════════════════╗
║ PHASE 2: FULFILLMENT                                                  ║
╚═══════════════════════════════════════════════════════════════════════╝

   Vendor A              Platform              Database
      │                        │                    │
      │───4. Accept SubOrder──▶│                    │
      │                        │──Update Status────▶│
      │                        │   ACCEPTED         │
      │                        │                    │
      │───5. Ship Items────────▶│                   │
      │                        │──Update Status────▶│
      │                        │   SHIPPED          │
      │                        │                    │
      │───6. Mark Delivered────▶│                   │
      │                        │──Update Status────▶│
      │                        │   DELIVERED        │
      │                        │                    │
      │                        │──Create DN────────▶│
      │                        │   DN-2026-000042   │
      │                        │   status=PENDING   │

╔═══════════════════════════════════════════════════════════════════════╗
║ PHASE 3: DELIVERY CONFIRMATION (TRIGGER POINT)                       ║
╚═══════════════════════════════════════════════════════════════════════╝

   Vendor/Client         Platform              Commission System
      │                        │                    │
      │───7. Confirm Delivery─▶│                    │
      │   (Click button)       │                    │
      │                        │                    │
      │                        │──▶ ATOMIC TRANSACTION
      │                        │   ┌────────────────────────┐
      │                        │   │ 1. Update DN           │
      │                        │   │    status=CONFIRMED    │
      │                        │   │    confirmationType=   │
      │                        │   │    VENDOR_CLICK        │
      │                        │   │    confirmedAt=NOW()   │
      │                        │   │                        │
      │                        │   │ 2. Update SubOrder     │
      │                        │   │    status=DELIVERED    │
      │                        │   │                        │
      │                        │   │ 3. Create Commission   │
      │                        │   │    Record              │
      │                        │   │    - Calculate amount  │
      │                        │   │    - status=ACCRUED    │
      │                        │   │    - Link to DN        │
      │                        │   │                        │
      │                        │   │ 4. Create LedgerEntry  │
      │                        │   │    type=COMMISSION_    │
      │                        │   │         RECEIVED       │
      │                        │   │    direction=IN        │
      │                        │   └────────────────────────┘
      │                        │                    │
      │◀───Confirmation OK─────│                    │
      │                        │                    │

╔═══════════════════════════════════════════════════════════════════════╗
║ PHASE 4: MONTHLY INVOICING (ADMIN-TRIGGERED)                         ║
╚═══════════════════════════════════════════════════════════════════════╝

   Admin                  Platform              Invoice System
      │                        │                    │
      │───8. Generate Invoices─▶│                   │
      │   (Month: Jan 2026)    │                    │
      │                        │                    │
      │                        │──Query ACCRUED────▶│
      │                        │   CommissionRecords│
      │                        │   for period       │
      │                        │                    │
      │                        │◀──Return records───│
      │                        │                    │
      │                        │──Group by Trader──▶│
      │                        │   Create invoices  │
      │                        │   COMM-2026-001    │
      │                        │                    │
      │                        │──Update records───▶│
      │                        │   status=INVOICED  │
      │                        │                    │
      │◀───Invoices Generated──│                    │
      │    (15 invoices)       │                    │
      │                        │                    │
      │───9. Issue Invoice────▶│                    │
      │   to Trader            │────Send Email─────▶│
      │                        │    (PDF attached)  │

╔═══════════════════════════════════════════════════════════════════════╗
║ PHASE 5: PAYMENT TRACKING (MANUAL)                                   ║
╚═══════════════════════════════════════════════════════════════════════╝

   Vendor                Platform              Payment System
      │                        │                    │
      │──10. Pay Commission───▶│                    │
      │    (Bank transfer)     │                    │
      │                        │                    │
      │──Upload Receipt───────▶│                    │
      │                        │                    │
      │                        │──Verify Payment───▶│
      │                        │   Create PAYIN     │
      │                        │   LedgerEntry      │
      │                        │                    │
      │                        │──Update Invoice───▶│
      │                        │   status=PAID      │
      │                        │                    │
      │                        │──Update Commission─▶│
      │                        │   status=PAID      │
      │                        │                    │
      │◀───Payment Confirmed───│                    │

```

---

## Delivery Confirmation Flow (Detailed)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     DELIVERY CONFIRMATION FLOW                           │
│                     (Core Business Logic)                                │
└─────────────────────────────────────────────────────────────────────────┘

START: Vendor/Client clicks "Confirm Delivery" button
   │
   ▼
┌──────────────────────────────────────────┐
│ 1. Validate DeliveryNote Status          │
│    ✓ Must be PENDING                     │
│    ✗ Cannot be CONFIRMED or REJECTED     │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ 2. Start Database Transaction            │
│    (Atomic operation)                    │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ 3. Update DeliveryNote                   │
│    - status = CONFIRMED                  │
│    - confirmationType = VENDOR_CLICK     │
│    - confirmedAt = NOW()                 │
│    - confirmedBy = user.id               │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ 4. Update SubOrder                       │
│    - status = DELIVERED                  │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ 5. Check if Commission Already Exists    │
│    Query: CommissionRecord by subOrderId │
└──────────────┬───────────────────────────┘
               │
        ┌──────┴────────┐
        │               │
    EXISTS          NOT EXISTS
        │               │
        │               ▼
        │      ┌────────────────────────────────┐
        │      │ 6. Calculate Commission        │
        │      │    rate = trader.commissionRate│
        │      │    base = subOrder.total       │
        │      │    amount = base * rate / 100  │
        │      └────────┬───────────────────────┘
        │               │
        │               ▼
        │      ┌────────────────────────────────┐
        │      │ 7. Create CommissionRecord     │
        │      │    - subOrderId                │
        │      │    - traderId                  │
        │      │    - commissionRate            │
        │      │    - baseAmount                │
        │      │    - commissionAmount          │
        │      │    - status = ACCRUED          │
        │      │    - accruedAt = NOW()         │
        │      └────────┬───────────────────────┘
        │               │
        │               ▼
        │      ┌────────────────────────────────┐
        │      │ 8. Link Commission to DN       │
        │      │    deliveryNote.               │
        │      │    commissionRecordId = CR.id  │
        │      └────────┬───────────────────────┘
        │               │
        │               ▼
        │      ┌────────────────────────────────┐
        │      │ 9. Update SubOrder             │
        │      │    - commissionAccrued = true  │
        │      │    - commissionRate = rate     │
        │      │    - commissionAmount = amount │
        │      └────────┬───────────────────────┘
        │               │
        │               ▼
        │      ┌────────────────────────────────┐
        │      │ 10. Create LedgerEntry         │
        │      │     - entryType =              │
        │      │       COMMISSION_RECEIVED      │
        │      │     - amount = commissionAmount│
        │      │     - direction = IN           │
        │      │     - userId = platformUserId  │
        │      │     - balanceBefore = X        │
        │      │     - balanceAfter = X + amount│
        │      │     - checksum = SHA256(...)   │
        │      └────────┬───────────────────────┘
        │               │
        └───────────────┘
                        │
                        ▼
               ┌────────────────────────────────┐
               │ 11. Commit Transaction         │
               │     (All or nothing)           │
               └────────┬───────────────────────┘
                        │
                        ▼
               ┌────────────────────────────────┐
               │ 12. Log Success                │
               │     "Delivery DN-2026-000042   │
               │      confirmed, commission     │
               │      250 EGP accrued"          │
               └────────┬───────────────────────┘
                        │
                        ▼
                    SUCCESS
               Return: {
                 deliveryNote: {...},
                 commissionRecord: {...}
               }
```

---

## Commission Calculation Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     COMMISSION CALCULATION LOGIC                         │
└─────────────────────────────────────────────────────────────────────────┘

INPUT: SubOrder (confirmed delivery)
   │
   ▼
┌──────────────────────────────────────────┐
│ Get Trader Profile                       │
│   trader = SubOrder.trader               │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ Get Commission Rate                      │
│   rate = trader.customCommissionRate     │
│          ?? trader.defaultCommissionRate │
│   (Use custom if set, else default)     │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ Get Base Amount                          │
│   baseAmount = SubOrder.total            │
│   (Client-facing price)                  │
└──────────────┬───────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────┐
│ Calculate Commission                     │
│   commissionAmount =                     │
│     (baseAmount * rate) / 100            │
│                                          │
│   Example:                               │
│   - baseAmount = 10,000 EGP             │
│   - rate = 2.5%                         │
│   - commission = 10,000 * 2.5 / 100     │
│                = 250 EGP                │
└──────────────┬───────────────────────────┘
               │
               ▼
OUTPUT: CommissionRecord {
  subOrderId: "uuid",
  traderId: "uuid",
  commissionRate: 2.5,
  baseAmount: 10000,
  commissionAmount: 250,
  status: "ACCRUED"
}
```

---

## State Transition Diagrams

### DeliveryNote Status

```
┌─────────┐
│ PENDING │  ← Initial state (created)
└────┬────┘
     │
     │ confirm()
     ▼
┌───────────┐
│ CONFIRMED │  ← Final state (triggers commission)
└───────────┘

     OR

┌─────────┐
│ PENDING │
└────┬────┘
     │
     │ reject()
     ▼
┌──────────┐
│ REJECTED │  ← Final state (no commission)
└──────────┘

⚠️  State transitions are ONE-WAY
    CONFIRMED/REJECTED cannot go back to PENDING
    (Admin override required for corrections)
```

### CommissionRecord Status

```
┌──────────┐
│ ACCRUED  │  ← Initial state (delivery confirmed)
└────┬─────┘
     │
     │ generateInvoice()
     ▼
┌───────────┐
│ INVOICED  │  ← Included in monthly invoice
└────┬──────┘
     │
     │ markPaid()
     ▼
┌──────┐
│ PAID │  ← Final state (trader paid commission)
└──────┘

     OR

┌──────────┐
│ ACCRUED  │
└────┬─────┘
     │
     │ waive()
     ▼
┌────────┐
│ WAIVED │  ← Exceptional case (admin decision)
└────────┘
```

### SubOrder Status (With DeliveryNote)

```
┌─────────┐
│ PENDING │
└────┬────┘
     │
     ▼
┌───────────┐
│ CONFIRMED │
└────┬──────┘
     │
     ▼
┌──────────┐
│ ASSIGNED │
└────┬─────┘
     │
     ▼
┌──────────┐
│ ACCEPTED │
└────┬─────┘
     │
     ▼
┌──────────┐
│ SHIPPED  │  ← DeliveryNote can be created here
└────┬─────┘
     │
     ▼
┌───────────┐
│ DELIVERED │ ← DeliveryNote status = CONFIRMED
└────┬──────┘   Commission accrued
     │
     ▼
┌────────────────┐
│ CASH_RECEIVED  │ ← Final state (COD)
└────────────────┘
```

---

## Quick Reference Tables

### Confirmation Types

| Type | Who Confirms | Use Case | Auto-Commission? |
|------|-------------|----------|------------------|
| `VENDOR_CLICK` | Vendor | Vendor marks delivered | ✅ Yes |
| `CLIENT_ACK` | Customer | Customer acknowledges | ✅ Yes |
| `ADMIN_OVERRIDE` | Admin | Manual correction | ✅ Yes |
| `AUTO` | System (cron) | Timeout (48h default) | ✅ Yes |

### Status Summary

| Entity | Status | Meaning | Next Action |
|--------|--------|---------|-------------|
| DeliveryNote | `PENDING` | Awaiting confirmation | Vendor/Client confirms |
| DeliveryNote | `CONFIRMED` | Delivery verified | Commission accrued |
| DeliveryNote | `REJECTED` | Delivery disputed | Return/refund process |
| CommissionRecord | `ACCRUED` | Commission calculated | Include in monthly invoice |
| CommissionRecord | `INVOICED` | Included in invoice | Wait for payment |
| CommissionRecord | `PAID` | Trader paid | No action (complete) |
| CommissionRecord | `WAIVED` | Commission forgiven | No action (exceptional) |

### Ledger Entry Types

| Entry Type | Direction | Description | When Created |
|------------|-----------|-------------|--------------|
| `COMMISSION_RECEIVED` | `IN` | Platform revenue | Delivery confirmed |
| `TRADER_PAYOUT` | `OUT` | Pay vendor | Manual payout |
| `PAYIN` | `IN` | Trader pays commission | Commission payment received |
| `PAYMENT_RECEIVED` | `IN` | Customer payment | Order payment received |
| `REFUND` | `OUT` | Refund customer | Order cancelled/returned |

---

## Business Rules Summary

### ✅ Allowed Actions

1. **Create DeliveryNote**
   - SubOrder status: `SHIPPED`, `DELIVERED`, or `CASH_RECEIVED`
   - No existing delivery note for SubOrder
   - Items match SubOrder items

2. **Confirm Delivery**
   - DeliveryNote status: `PENDING`
   - User has permission (vendor, client, or admin)
   - Triggers commission accrual automatically

3. **Reject Delivery**
   - DeliveryNote status: `PENDING`
   - Reason provided
   - Updates SubOrder to `REJECTED`

4. **Auto-Confirm**
   - DeliveryNote status: `PENDING`
   - Delivery older than timeout period (default: 48h)
   - Cron job runs daily

### ❌ Forbidden Actions

1. **Cannot create multiple delivery notes** for same SubOrder
   - Unique constraint enforced at DB level

2. **Cannot confirm already confirmed** delivery note
   - Status transitions are one-way (PENDING → CONFIRMED)

3. **Cannot accrue commission** without delivery confirmation
   - Business logic enforced in service layer

4. **Cannot change status** from CONFIRMED back to PENDING
   - Immutability enforced (admin override only)

5. **Cannot delete** delivery note with linked commission
   - Foreign key constraint (SET NULL on delete)

---

## Data Validation Rules

### DeliveryNote Creation

```typescript
// Required fields
deliveryNoteNumber: string;  // Generated automatically
subOrderId: string;          // Must exist and be unique
items: JSON;                 // Must not be empty
customerDetails: JSON;       // Must include: name, address, phone

// Optional fields
orderId: string;             // Parent order reference
deliveredBy: string;         // Vendor ID (can be null)
deliveredAt: DateTime;       // Defaults to NOW()
notes: string;               // Additional notes
```

### Confirmation Validation

```typescript
// Required
confirmationType: enum;      // VENDOR_CLICK | CLIENT_ACK | ADMIN_OVERRIDE | AUTO
confirmedBy: string;         // User ID who confirmed

// Generated
confirmedAt: DateTime;       // Set to NOW()

// Validation
- DeliveryNote.status === 'PENDING'
- SubOrder must exist and be active
- User must have permission to confirm
```

### Commission Validation

```typescript
// Validation before accrual
- SubOrder.total > 0
- Trader.commissionRate >= 0 && <= 100
- No existing CommissionRecord for SubOrder
- DeliveryNote.status === 'CONFIRMED'

// Calculation
commissionAmount = (subOrder.total * commissionRate) / 100
commissionAmount = Math.round(commissionAmount * 100) / 100  // 2 decimal places
```

---

## Error Handling

### Common Errors

| Error | Cause | Solution |
|-------|-------|----------|
| `Delivery note already exists` | Duplicate creation | Get existing delivery note |
| `SubOrder not found` | Invalid ID | Verify SubOrder exists |
| `Delivery already confirmed` | Duplicate confirmation | No action needed |
| `Cannot reject confirmed delivery` | Invalid status transition | Admin override required |
| `Commission already exists` | Duplicate accrual | Check existing commission |
| `Trader not found` | Invalid trader ID | Verify trader assignment |

### Recovery Procedures

1. **Missing Commission for Confirmed Delivery**
   ```typescript
   // Admin action: Manually accrue commission
   const commission = await commissionService.accrueCommission(subOrderId);
   await deliveryNoteService.linkCommission(deliveryNoteId, commission.id);
   ```

2. **Incorrect Confirmation Status**
   ```typescript
   // Admin override: Change status
   await deliveryNoteService.adminOverride(deliveryNoteId, {
     status: 'CONFIRMED',
     confirmationType: 'ADMIN_OVERRIDE',
     confirmedBy: adminUserId,
     reason: 'Correction: delivery was completed'
   });
   ```

3. **Orphaned Delivery Note**
   ```typescript
   // Link to SubOrder
   await prisma.deliveryNote.update({
     where: { id: deliveryNoteId },
     data: { subOrderId: correctSubOrderId }
   });
   ```

---

## Performance Considerations

### Indexes

All critical queries are indexed:

```sql
-- Fast lookups
CREATE INDEX delivery_notes_subOrderId_idx ON delivery_notes(subOrderId);
CREATE INDEX delivery_notes_status_idx ON delivery_notes(status);
CREATE INDEX delivery_notes_deliveredBy_idx ON delivery_notes(deliveredBy);

-- Fast joins
CREATE INDEX delivery_notes_commissionRecordId_idx ON delivery_notes(commissionRecordId);

-- Date range queries
CREATE INDEX delivery_notes_deliveredAt_idx ON delivery_notes(deliveredAt);
CREATE INDEX delivery_notes_confirmedAt_idx ON delivery_notes(confirmedAt);

-- Compound queries
CREATE INDEX delivery_notes_deliveredBy_status_idx ON delivery_notes(deliveredBy, status);
```

### Query Optimization

- Use `include` for related data (avoid N+1 queries)
- Paginate large result sets (default: 20 per page)
- Cache trader commission rates (rarely change)
- Batch operations for monthly invoice generation

---

## Monitoring & Alerts

### Key Metrics to Track

1. **Delivery Confirmation Rate**
   - Target: >95% within 48 hours
   - Alert: <80% confirmation rate

2. **Pending Deliveries**
   - Target: <50 pending at any time
   - Alert: >100 pending for >48 hours

3. **Commission Accrual**
   - Target: 100% for confirmed deliveries
   - Alert: Any confirmed delivery without commission

4. **Monthly Invoice Generation**
   - Target: Generated on 1st of each month
   - Alert: Not generated by 3rd of month

### Sample Monitoring Query

```sql
-- Dashboard metrics
SELECT 
  COUNT(*) AS total_deliveries,
  SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
  SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) AS confirmed,
  SUM(CASE WHEN status = 'CONFIRMED' AND commissionRecordId IS NULL THEN 1 ELSE 0 END) AS missing_commission,
  AVG(TIMESTAMPDIFF(HOUR, deliveredAt, confirmedAt)) AS avg_confirmation_hours
FROM delivery_notes
WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 30 DAY);
```

---

## Testing Checklist

### Unit Tests

- ✅ Generate delivery note number (sequential)
- ✅ Create delivery note (valid SubOrder)
- ✅ Prevent duplicate delivery notes
- ✅ Confirm delivery (PENDING → CONFIRMED)
- ✅ Reject delivery (PENDING → REJECTED)
- ✅ Calculate commission correctly
- ✅ Create ledger entry on confirmation
- ✅ Link commission to delivery note

### Integration Tests

- ✅ End-to-end flow: Create → Confirm → Commission → Ledger
- ✅ Transaction rollback on error
- ✅ Multiple confirmation types (vendor, client, admin, auto)
- ✅ Monthly invoice generation
- ✅ Trader summary calculations

### E2E Tests

- ✅ Vendor portal: Create and confirm delivery
- ✅ Client portal: Acknowledge receipt
- ✅ Admin portal: Override and manage deliveries
- ✅ Cron job: Auto-confirm pending deliveries

---

## Summary

This DeliveryNote system provides:

✅ **Simple Architecture**: One delivery note per SubOrder  
✅ **Clear Workflow**: Delivery → Confirmation → Commission → Ledger → Invoice  
✅ **Audit-Ready**: Complete timestamp and confirmation trail  
✅ **Integration**: Seamless with existing Commission and Ledger systems  
✅ **Flexible**: Supports multiple confirmation types  
✅ **Scalable**: Ready for future enhancements (signatures, photos, GPS)  

**Key Insight:** The DeliveryNote acts as the **single source of truth** for delivery verification and the **trigger point** for the entire commission workflow.
