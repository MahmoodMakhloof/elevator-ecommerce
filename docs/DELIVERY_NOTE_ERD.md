# DeliveryNote System - Entity Relationship Diagram

**Version:** 2.0  
**Date:** January 9, 2026

---

## Visual ERD (Mermaid)

```mermaid
erDiagram
    Order ||--o{ SubOrder : "contains"
    Order ||--o{ DeliveryNote : "may have"
    SubOrder ||--|| DeliveryNote : "has exactly one"
    SubOrder ||--o| CommissionRecord : "triggers commission"
    DeliveryNote ||--o| CommissionRecord : "linked to"
    CommissionRecord }o--|| TraderProfile : "belongs to"
    CommissionRecord }o--o| CommissionInvoice : "included in"
    CommissionInvoice }o--|| TraderProfile : "issued to"
    TraderProfile ||--o{ TraderLedger : "has monthly ledgers"
    CommissionRecord ||--o{ LedgerEntry : "creates entries"
    TraderProfile ||--o{ DeliveryNote : "delivers"
    
    Order {
        uuid id PK
        string orderNumber UK
        string userId FK "Customer"
        string traderId FK "Optional trader"
        OrderStatus status
        float total "Client price"
        float internalSupplierPrice "Hidden"
        float adminMargin "Hidden"
        datetime createdAt
        datetime updatedAt
    }
    
    SubOrder {
        uuid id PK
        uuid orderId FK "Parent order"
        uuid traderId FK "Assigned vendor"
        SubOrderStatus status
        float total "SubOrder total"
        float internalPrice "Vendor cost"
        float adminMargin "Platform profit"
        datetime assignedAt
        datetime acceptedAt
        datetime deliveredAt
        datetime cashReceivedAt
        float commissionRate "Applied rate"
        float commissionAmount "Calculated"
        boolean commissionAccrued "Flag"
    }
    
    DeliveryNote {
        uuid id PK
        string deliveryNoteNumber UK "DN-2025-000001"
        uuid subOrderId FK-UK "ONE per SubOrder"
        uuid orderId FK "Optional parent"
        string deliveredBy FK "Vendor ID"
        datetime deliveredAt "Delivery timestamp"
        DeliveryNoteStatus status "PENDING/CONFIRMED/REJECTED"
        DeliveryConfirmationType confirmationType "AUTO/VENDOR_CLICK/CLIENT_ACK/ADMIN_OVERRIDE"
        datetime confirmedAt "Confirmation time"
        string confirmedBy "User ID who confirmed"
        json items "NO PRICES - item list"
        json customerDetails "Name, address, phone"
        uuid commissionRecordId FK-UK "Optional commission link"
        text notes "Metadata"
        json attachments "Photos, signatures"
        datetime createdAt
        datetime updatedAt
    }
    
    CommissionRecord {
        uuid id PK
        uuid subOrderId FK-UK "One per SubOrder"
        uuid traderId FK "Vendor owes commission"
        uuid orderId FK "For reporting"
        float commissionRate "% applied"
        float baseAmount "SubOrder total"
        float commissionAmount "Calculated commission"
        CommissionStatus status "ACCRUED/INVOICED/PAID/WAIVED"
        uuid invoiceId FK "Monthly invoice"
        datetime accruedAt "When delivered"
        datetime invoicedAt "When included in invoice"
        datetime paidAt "When trader paid"
        text notes
    }
    
    CommissionInvoice {
        uuid id PK
        string invoiceNumber UK "COMM-2026-001"
        uuid traderId FK "Issued to vendor"
        datetime periodStart "Month start"
        datetime periodEnd "Month end"
        float totalCommission "Sum of commissions"
        json subOrdersSummary "List of subOrders"
        CommissionInvoiceStatus status "DRAFT/ISSUED/PAID/OVERDUE/CANCELLED"
        datetime issuedAt
        datetime dueDate
        datetime paidAt
        string pdfUrl "Generated PDF"
    }
    
    LedgerEntry {
        uuid id PK
        string entryType "PAYMENT_RECEIVED/COMMISSION_RECEIVED/TRADER_PAYOUT/PAYIN"
        string description
        float amount
        string currency "EGP"
        string direction "IN/OUT"
        float balanceBefore "Audit trail"
        float balanceAfter "Audit trail"
        uuid orderId FK "Optional"
        uuid subOrderId FK "Optional"
        uuid paymentId FK "Optional"
        uuid financialTransferId FK "Optional"
        string fromUserId FK "Sender"
        string toUserId FK "Receiver"
        string userId FK "Balance owner"
        string checksum "SHA256 hash"
        json metadata
        datetime createdAt
    }
    
    TraderProfile {
        uuid id PK
        string userId FK "User account"
        string companyName
        string companySlug UK
        float defaultCommissionRate "Default %"
        float customCommissionRate "Override"
        float commissionBalance "Current outstanding"
        boolean isVerified
        boolean isActive
    }
    
    TraderLedger {
        uuid id PK
        uuid traderId FK "Vendor"
        datetime periodStart "Month start"
        datetime periodEnd "Month end"
        string periodLabel "January 2026"
        float openingBalance "From prev month"
        float commissionAccrued "Earned in period"
        float commissionPaid "Paid in period"
        float closingBalance "Carried forward"
        json details "Breakdown"
    }
```

---

## Cardinality Summary

| Relationship | Type | Constraint | Description |
|-------------|------|-----------|-------------|
| Order → SubOrder | 1:N | - | One order can have multiple SubOrders (split by vendor) |
| SubOrder → DeliveryNote | 1:1 | **UNIQUE** | **ONE delivery note per SubOrder** (enforced) |
| DeliveryNote → CommissionRecord | 1:1 | UNIQUE | One commission per delivery note (optional until confirmed) |
| SubOrder → CommissionRecord | 1:1 | UNIQUE | One commission per SubOrder |
| CommissionRecord → CommissionInvoice | N:1 | - | Multiple commissions in one monthly invoice |
| CommissionRecord → LedgerEntry | 1:N | - | One commission creates multiple ledger entries |
| TraderProfile → CommissionRecord | 1:N | - | One vendor has many commissions |
| TraderProfile → CommissionInvoice | 1:N | - | One vendor receives many monthly invoices |
| TraderProfile → TraderLedger | 1:N | - | One vendor has one ledger per month |
| TraderProfile → DeliveryNote | 1:N | - | One vendor delivers many orders |

---

## Key Constraints

### 1. **Unique Constraints**

```sql
-- ONE delivery note per SubOrder (enforced at DB level)
ALTER TABLE delivery_notes 
  ADD CONSTRAINT delivery_notes_subOrderId_unique 
  UNIQUE (subOrderId);

-- ONE commission record per SubOrder (enforced at DB level)
ALTER TABLE commission_records 
  ADD CONSTRAINT commission_records_subOrderId_unique 
  UNIQUE (subOrderId);

-- ONE delivery note per commission record (enforced at DB level)
ALTER TABLE delivery_notes 
  ADD CONSTRAINT delivery_notes_commissionRecordId_unique 
  UNIQUE (commissionRecordId);
```

### 2. **Foreign Key Constraints**

```sql
-- DeliveryNote → SubOrder (CASCADE delete)
ALTER TABLE delivery_notes 
  ADD CONSTRAINT delivery_notes_subOrderId_fkey 
  FOREIGN KEY (subOrderId) REFERENCES sub_orders(id) 
  ON DELETE CASCADE;

-- DeliveryNote → CommissionRecord (SET NULL on delete)
ALTER TABLE delivery_notes 
  ADD CONSTRAINT delivery_notes_commissionRecordId_fkey 
  FOREIGN KEY (commissionRecordId) REFERENCES commission_records(id) 
  ON DELETE SET NULL;

-- CommissionRecord → SubOrder (CASCADE delete)
ALTER TABLE commission_records 
  ADD CONSTRAINT commission_records_subOrderId_fkey 
  FOREIGN KEY (subOrderId) REFERENCES sub_orders(id) 
  ON DELETE CASCADE;
```

### 3. **Business Rules (Application-Level)**

- ❌ Cannot create multiple delivery notes for same SubOrder
- ❌ Cannot accrue commission without delivery confirmation
- ❌ Cannot change delivery note status from CONFIRMED to PENDING (immutability)
- ✅ Can create delivery note with status = PENDING (awaiting confirmation)
- ✅ Admin can override any status (with audit trail)

---

## Data Flow Sequence

```
┌─────────┐     ┌──────────┐     ┌──────────────┐     ┌──────────────────┐
│  Order  │────▶│ SubOrder │────▶│ DeliveryNote │────▶│ CommissionRecord │
└─────────┘     └──────────┘     └──────────────┘     └──────────────────┘
                                                                │
                                                                ▼
                                                       ┌─────────────────┐
                                                       │  LedgerEntry    │
                                                       │ (COMMISSION_    │
                                                       │   RECEIVED)     │
                                                       └─────────────────┘
                                                                │
                                                                ▼ (Monthly)
                                                       ┌──────────────────┐
                                                       │ CommissionInvoice│
                                                       └──────────────────┘
                                                                │
                                                                ▼
                                                       ┌─────────────────┐
                                                       │  TraderLedger   │
                                                       │  (Monthly View) │
                                                       └─────────────────┘
```

### Step-by-Step Flow

1. **Order Created** → Customer places order
2. **SubOrder Created** → Order split by vendor
3. **SubOrder Assigned** → Vendor accepts SubOrder
4. **Vendor Ships** → SubOrder.status = SHIPPED
5. **Vendor Delivers** → Creates DeliveryNote (status = PENDING)
6. **Delivery Confirmed** → DeliveryNote.status = CONFIRMED
   - Triggers CommissionRecord creation
   - Creates LedgerEntry (COMMISSION_RECEIVED)
   - Updates SubOrder.commissionAccrued = true
7. **Monthly Invoice** → Admin generates CommissionInvoice
   - Groups all ACCRUED commissions by trader
   - Updates CommissionRecord.status = INVOICED
8. **Trader Pays** → CommissionInvoice.status = PAID
   - Updates CommissionRecord.status = PAID
   - Creates LedgerEntry (PAYIN)
9. **Ledger Updated** → TraderLedger reflects monthly activity

---

## Field Mappings

### DeliveryNote → CommissionRecord

| DeliveryNote Field | CommissionRecord Field | Mapping Logic |
|-------------------|----------------------|---------------|
| `subOrderId` | `subOrderId` | Direct FK reference |
| `deliveredBy` | `traderId` | Vendor who delivered |
| `status = CONFIRMED` | `status = ACCRUED` | Confirmation triggers accrual |
| `confirmedAt` | `accruedAt` | Same timestamp |
| `commissionRecordId` | `id` | Link back to commission |

### CommissionRecord → LedgerEntry

| CommissionRecord Field | LedgerEntry Field | Mapping Logic |
|-----------------------|-------------------|---------------|
| `commissionAmount` | `amount` | Same value |
| `subOrderId` | `subOrderId` | Direct FK reference |
| `orderId` | `orderId` | Parent order reference |
| `accruedAt` | `createdAt` | Same timestamp |
| - | `entryType` | Always "COMMISSION_RECEIVED" |
| - | `direction` | Always "IN" (platform receives) |

---

## Indexes for Performance

```sql
-- Fast lookups by SubOrder
CREATE INDEX delivery_notes_subOrderId_idx ON delivery_notes(subOrderId);

-- Fast filtering by status
CREATE INDEX delivery_notes_status_idx ON delivery_notes(status);

-- Fast vendor queries
CREATE INDEX delivery_notes_deliveredBy_idx ON delivery_notes(deliveredBy);

-- Fast commission lookups
CREATE INDEX delivery_notes_commissionRecordId_idx ON delivery_notes(commissionRecordId);

-- Compound index for vendor + status
CREATE INDEX delivery_notes_deliveredBy_status_idx ON delivery_notes(deliveredBy, status);

-- Fast date range queries
CREATE INDEX delivery_notes_deliveredAt_idx ON delivery_notes(deliveredAt);
CREATE INDEX delivery_notes_confirmedAt_idx ON delivery_notes(confirmedAt);

-- Unique business constraints
CREATE UNIQUE INDEX delivery_notes_deliveryNoteNumber_key ON delivery_notes(deliveryNoteNumber);
CREATE UNIQUE INDEX delivery_notes_subOrderId_unique ON delivery_notes(subOrderId);
CREATE UNIQUE INDEX delivery_notes_commissionRecordId_unique ON delivery_notes(commissionRecordId);
```

---

## Sample Queries

### 1. Get all delivery notes for a vendor
```sql
SELECT * FROM delivery_notes 
WHERE deliveredBy = 'vendor-uuid' 
ORDER BY deliveredAt DESC;
```

### 2. Get pending confirmations
```sql
SELECT * FROM delivery_notes 
WHERE status = 'PENDING' 
  AND deliveredAt < DATE_SUB(NOW(), INTERVAL 24 HOUR);
```

### 3. Get delivery note with commission details
```sql
SELECT 
  dn.*,
  cr.commissionAmount,
  cr.status AS commissionStatus,
  so.total AS subOrderTotal
FROM delivery_notes dn
LEFT JOIN commission_records cr ON dn.commissionRecordId = cr.id
LEFT JOIN sub_orders so ON dn.subOrderId = so.id
WHERE dn.id = 'delivery-note-uuid';
```

### 4. Get all confirmed deliveries for commission period
```sql
SELECT 
  dn.deliveryNoteNumber,
  dn.confirmedAt,
  so.total,
  cr.commissionAmount,
  tp.companyName AS vendorName
FROM delivery_notes dn
INNER JOIN sub_orders so ON dn.subOrderId = so.id
INNER JOIN commission_records cr ON dn.commissionRecordId = cr.id
INNER JOIN trader_profiles tp ON dn.deliveredBy = tp.id
WHERE dn.status = 'CONFIRMED'
  AND dn.confirmedAt BETWEEN '2026-01-01' AND '2026-01-31'
ORDER BY dn.confirmedAt ASC;
```

### 5. Audit: Find delivery notes without commission
```sql
SELECT * FROM delivery_notes 
WHERE status = 'CONFIRMED' 
  AND commissionRecordId IS NULL;
```

---

## Enums Reference

### DeliveryNoteStatus
```typescript
enum DeliveryNoteStatus {
  PENDING    // Delivery created, awaiting confirmation
  CONFIRMED  // Delivery confirmed (triggers commission)
  REJECTED   // Delivery disputed/rejected
}
```

### DeliveryConfirmationType
```typescript
enum DeliveryConfirmationType {
  AUTO           // System auto-confirmed (e.g., after timeout)
  VENDOR_CLICK   // Vendor manually confirmed delivery
  CLIENT_ACK     // Client acknowledged receipt
  ADMIN_OVERRIDE // Admin manually confirmed
}
```

### CommissionStatus
```typescript
enum CommissionStatus {
  ACCRUED  // Commission calculated, not yet invoiced
  INVOICED // Included in an invoice
  PAID     // Trader paid the commission
  WAIVED   // Commission waived (exceptional cases)
}
```

### CommissionInvoiceStatus
```typescript
enum CommissionInvoiceStatus {
  DRAFT     // Being prepared
  ISSUED    // Sent to trader
  PAID      // Trader paid
  OVERDUE   // Past due date
  CANCELLED // Cancelled/voided
}
```

---

## Data Integrity Rules

### At Application Level (Enforced by Backend)

1. **Creation Rules**
   - ✅ Delivery note can only be created for SubOrder in status: SHIPPED, DELIVERED, CASH_RECEIVED
   - ✅ Cannot create delivery note if one already exists for SubOrder
   - ✅ Items must match SubOrder items (no extra items allowed)

2. **Confirmation Rules**
   - ✅ Only PENDING delivery notes can be confirmed
   - ✅ Confirmation automatically triggers commission accrual
   - ✅ Cannot un-confirm (status change is one-way: PENDING → CONFIRMED)

3. **Commission Rules**
   - ✅ Commission can only be accrued after delivery confirmation
   - ✅ Commission amount based on SubOrder.total and TraderProfile.commissionRate
   - ✅ Commission creates LedgerEntry (COMMISSION_RECEIVED)

4. **Invoice Rules**
   - ✅ Only ACCRUED commissions can be included in invoices
   - ✅ Once invoiced, commission status changes to INVOICED
   - ✅ Invoice includes all commissions for trader in period

### At Database Level (Enforced by Constraints)

1. **Uniqueness**
   - ✅ `deliveryNoteNumber` is globally unique
   - ✅ `subOrderId` can only have one delivery note
   - ✅ `commissionRecordId` can only link to one delivery note

2. **Referential Integrity**
   - ✅ DeliveryNote.subOrderId → SubOrder.id (CASCADE delete)
   - ✅ DeliveryNote.commissionRecordId → CommissionRecord.id (SET NULL)
   - ✅ CommissionRecord.subOrderId → SubOrder.id (CASCADE delete)

3. **NOT NULL Requirements**
   - ✅ `deliveryNoteNumber` (required)
   - ✅ `subOrderId` (required)
   - ✅ `items` (required)
   - ✅ `customerDetails` (required)

---

## Summary

This ERD provides a complete view of how the DeliveryNote system integrates with:

- ✅ **Order/SubOrder** hierarchy
- ✅ **Commission** calculation and tracking
- ✅ **Ledger** accounting system
- ✅ **Invoicing** for vendors
- ✅ **TraderLedger** for monthly reconciliation

**Key Insight:** The DeliveryNote acts as the **trigger point** for the entire commission workflow. Without a confirmed delivery note, no commission is accrued, ensuring that platform revenue is only earned when deliveries are verified.
