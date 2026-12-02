# DeliveryNote System Design

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

**Version:** 2.0  
**Date:** January 9, 2026  
**Status:** Design Complete - Ready for Implementation

---

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [System Architecture](#system-architecture)
3. [Data Model (Prisma Schema)](#data-model-prisma-schema)
4. [Entity Relationship Diagram](#entity-relationship-diagram)
5. [Business Rules & Workflow](#business-rules--workflow)
6. [Integration with Commission & Ledger](#integration-with-commission--ledger)
7. [API Design](#api-design)
8. [Audit & Compliance](#audit--compliance)
9. [Implementation Checklist](#implementation-checklist)

---

## Executive Summary

The **DeliveryNote System** provides proof-of-delivery documentation for B2B marketplace transactions. It serves as the **trigger mechanism** for commission accrual while maintaining a simple, audit-ready architecture.

### Key Principles
- **Platform as Facilitator**: System tracks deliveries and commissions but does NOT handle payments
- **Vendors Get Paid Directly**: Clients pay vendors directly; platform only collects commission
- **One Delivery Note per SubOrder**: Simple, enforceable constraint
- **Audit-Ready**: Timestamps + confirmation types provide proof of delivery
- **Commission Trigger**: Delivery confirmation → Commission accrual → Ledger update → Invoice

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    B2B Marketplace Flow                          │
└─────────────────────────────────────────────────────────────────┘

1. Order Placement
   Order → SubOrder(s) → Assigned to Vendor(s)

2. Delivery & Confirmation
   Vendor Delivers → DeliveryNote Created → Status: Confirmed
   
3. Commission Accrual (Automatic)
   DeliveryNote.status = Confirmed → CommissionRecord Created
   
4. Ledger Update (Automatic)
   CommissionRecord → LedgerEntry (COMMISSION_RECEIVED)
   
5. Monthly Invoicing (Admin-Triggered)
   CommissionRecords → CommissionInvoice (Monthly)
   
6. Payment Tracking (Manual)
   Vendor Pays Commission → CommissionInvoice.status = PAID
```

---

## Data Model (Prisma Schema)

### Enhanced DeliveryNote Model

```prisma
// Delivery Note Status
enum DeliveryNoteStatus {
  PENDING    // Delivery created, awaiting confirmation
  CONFIRMED  // Delivery confirmed (triggers commission)
  REJECTED   // Delivery disputed/rejected
}

// Confirmation Type (Audit Trail)
enum DeliveryConfirmationType {
  AUTO           // System auto-confirmed (e.g., after timeout)
  VENDOR_CLICK   // Vendor manually confirmed delivery
  CLIENT_ACK     // Client acknowledged receipt
  ADMIN_OVERRIDE // Admin manually confirmed
}

// Enhanced DeliveryNote Model
model DeliveryNote {
  id                   String                    @id @default(uuid())
  deliveryNoteNumber   String                    @unique // DN-2025-000001
  
  // Relations (MANDATORY: SubOrder, OPTIONAL: Order)
  subOrderId           String                    @unique // ONE delivery note per SubOrder
  subOrder             SubOrder                  @relation(fields: [subOrderId], references: [id], onDelete: Cascade)
  orderId              String?                   // Optional: Parent order reference
  order                Order?                    @relation(fields: [orderId], references: [id], onDelete: SetNull)
  
  // Delivery Details
  deliveredBy          String?                   // Vendor/Trader ID
  vendor               TraderProfile?            @relation(fields: [deliveredBy], references: [id], onDelete: SetNull)
  deliveredAt          DateTime?                 // Actual delivery timestamp
  
  // Status & Confirmation
  status               DeliveryNoteStatus        @default(PENDING)
  confirmationType     DeliveryConfirmationType?
  confirmedAt          DateTime?                 // When status changed to CONFIRMED
  confirmedBy          String?                   // User ID who confirmed (vendor, client, or admin)
  
  // Items (NO PRICES - stored as JSON)
  // Format: [{ itemId, itemName, quantity, unit }]
  items                Json
  
  // Customer Details (JSON)
  // Format: { name, address, phone, email?, notes? }
  customerDetails      Json
  
  // Commission Link (Set when commission is accrued)
  commissionRecordId   String?                   @unique
  commissionRecord     CommissionRecord?         @relation(fields: [commissionRecordId], references: [id], onDelete: SetNull)
  
  // Metadata
  notes                String?                   @db.Text
  attachments          Json?                     // Optional: photos, signatures (future)
  
  // Audit Trail
  createdAt            DateTime                  @default(now())
  updatedAt            DateTime                  @updatedAt
  
  @@index([subOrderId])
  @@index([orderId])
  @@index([deliveredBy])
  @@index([status])
  @@index([deliveredAt])
  @@index([commissionRecordId])
  @@map("delivery_notes")
}
```

### Updated CommissionRecord (Add Reverse Relation)

```prisma
model CommissionRecord {
  id               String                 @id @default(uuid())
  
  // SubOrder Reference
  subOrderId       String                 @unique
  subOrder         SubOrder               @relation(fields: [subOrderId], references: [id], onDelete: Cascade)
  
  // Trader Reference
  traderId         String
  trader           TraderProfile          @relation(fields: [traderId], references: [id])
  
  // Order Reference (for reporting)
  orderId          String?
  
  // Commission Details
  commissionRate   Float                  // Percentage applied (e.g., 2.5)
  baseAmount       Float                  // SubOrder total used for calculation
  commissionAmount Float                  // Calculated commission
  
  // Status Tracking
  status           CommissionStatus       @default(ACCRUED)
  
  // Invoice Link
  invoiceId        String?
  invoice          CommissionInvoice?     @relation(fields: [invoiceId], references: [id])
  
  // ✅ NEW: Reverse relation to DeliveryNote
  deliveryNote     DeliveryNote?          // One-to-one (optional, set when delivery confirmed)
  
  // Timestamps
  accruedAt        DateTime               @default(now()) // When delivered
  invoicedAt       DateTime?              // When included in invoice
  paidAt           DateTime?              // When trader paid
  
  // Metadata
  notes            String?                @db.Text
  
  createdAt        DateTime               @default(now())
  updatedAt        DateTime               @updatedAt
  
  @@index([subOrderId])
  @@index([traderId])
  @@index([orderId])
  @@index([status])
  @@index([accruedAt])
  @@map("commission_records")
}
```

### Updated SubOrder (Add Reverse Relation)

```prisma
model SubOrder {
  id                String                @id @default(uuid())
  orderId           String
  traderId          String?               // Assigned trader
  status            SubOrderStatus        @default(PENDING)
  total             Float                 // Total price for this SubOrder
  internalPrice     Float?                // Internal supplier price
  adminMargin       Float?                // Admin margin
  
  // ... (existing fields)
  
  // Relations
  order             Order                 @relation(fields: [orderId], references: [id], onDelete: Cascade)
  trader            TraderProfile?        @relation("SubOrderAssignments", fields: [traderId], references: [id])
  subOrderItems     SubOrderItem[]
  assignmentHistory SubOrderAssignment[]
  invoices          Invoice[]
  payments          Payment[]
  ledgerEntries     LedgerEntry[]
  
  // ✅ NEW: One-to-one relation with DeliveryNote
  deliveryNote      DeliveryNote?         // Only one delivery note per SubOrder
  
  // Commission
  commissionRecord  CommissionRecord?
  
  // ... (rest of fields)
  
  @@map("sub_orders")
}
```

---

## Entity Relationship Diagram

```mermaid
erDiagram
    Order ||--o{ SubOrder : "contains"
    SubOrder ||--|| DeliveryNote : "has one"
    SubOrder ||--o| CommissionRecord : "triggers"
    DeliveryNote ||--o| CommissionRecord : "links to"
    CommissionRecord }o--|| TraderProfile : "belongs to"
    CommissionRecord }o--o| CommissionInvoice : "included in"
    CommissionRecord ||--o{ LedgerEntry : "creates"
    CommissionInvoice }o--|| TraderProfile : "issued to"
    TraderProfile ||--o{ TraderLedger : "has ledgers"
    
    Order {
        uuid id PK
        string orderNumber
        string userId
        float total
        OrderStatus status
    }
    
    SubOrder {
        uuid id PK
        uuid orderId FK
        uuid traderId FK
        float total
        float internalPrice
        float adminMargin
        SubOrderStatus status
    }
    
    DeliveryNote {
        uuid id PK
        string deliveryNoteNumber UK
        uuid subOrderId FK-UK "ONE per SubOrder"
        uuid orderId FK-Optional
        string deliveredBy FK
        datetime deliveredAt
        DeliveryNoteStatus status
        DeliveryConfirmationType confirmationType
        datetime confirmedAt
        string confirmedBy
        json items "NO PRICES"
        json customerDetails
        uuid commissionRecordId FK-Optional
    }
    
    CommissionRecord {
        uuid id PK
        uuid subOrderId FK-UK
        uuid traderId FK
        float commissionRate
        float baseAmount
        float commissionAmount
        CommissionStatus status
        uuid invoiceId FK-Optional
        datetime accruedAt
    }
    
    CommissionInvoice {
        uuid id PK
        string invoiceNumber UK
        uuid traderId FK
        datetime periodStart
        datetime periodEnd
        float totalCommission
        CommissionInvoiceStatus status
    }
    
    LedgerEntry {
        uuid id PK
        string entryType
        uuid orderId FK-Optional
        uuid subOrderId FK-Optional
        float amount
        string direction
        datetime createdAt
    }
    
    TraderProfile {
        uuid id PK
        string companyName
        float defaultCommissionRate
        float commissionBalance
    }
    
    TraderLedger {
        uuid id PK
        uuid traderId FK
        datetime periodStart
        datetime periodEnd
        float openingBalance
        float commissionAccrued
        float commissionPaid
        float closingBalance
    }
```

---

## Business Rules & Workflow

### 1. Delivery Note Creation

**Trigger:** Vendor marks SubOrder as "DELIVERED" or "SHIPPED"

```typescript
// Pseudo-code
async function createDeliveryNote(subOrderId: string) {
  // ✅ RULE: One delivery note per SubOrder
  const existing = await prisma.deliveryNote.findUnique({
    where: { subOrderId }
  });
  
  if (existing) {
    throw new Error('Delivery note already exists for this SubOrder');
  }
  
  const subOrder = await prisma.subOrder.findUnique({
    where: { id: subOrderId },
    include: { order: true, subOrderItems: { include: { orderItem: { include: { item: true } } } } }
  });
  
  // Generate delivery note number
  const deliveryNoteNumber = await generateDeliveryNoteNumber(); // DN-2025-000001
  
  // Extract items (NO PRICES)
  const items = subOrder.subOrderItems.map(soi => ({
    itemId: soi.orderItem.itemId,
    itemName: soi.orderItem.item.name,
    quantity: soi.orderItem.quantity,
    unit: 'PCS' // or from item
  }));
  
  // Customer details
  const customerDetails = {
    name: subOrder.order.shippingAddress.name,
    address: subOrder.order.shippingAddress.street,
    phone: subOrder.order.shippingAddress.phone,
    city: subOrder.order.shippingAddress.city
  };
  
  const deliveryNote = await prisma.deliveryNote.create({
    data: {
      deliveryNoteNumber,
      subOrderId,
      orderId: subOrder.orderId,
      deliveredBy: subOrder.traderId,
      deliveredAt: new Date(),
      status: 'PENDING',
      items,
      customerDetails
    }
  });
  
  return deliveryNote;
}
```

### 2. Delivery Confirmation

**Trigger:** Vendor/Client/Admin confirms delivery

```typescript
async function confirmDelivery(
  deliveryNoteId: string,
  confirmationType: 'VENDOR_CLICK' | 'CLIENT_ACK' | 'ADMIN_OVERRIDE',
  confirmedBy: string
) {
  const deliveryNote = await prisma.deliveryNote.findUnique({
    where: { id: deliveryNoteId },
    include: { subOrder: true }
  });
  
  if (deliveryNote.status === 'CONFIRMED') {
    throw new Error('Delivery already confirmed');
  }
  
  // ✅ ATOMIC TRANSACTION: Update delivery note + Trigger commission
  const result = await prisma.$transaction(async (tx) => {
    // 1. Update delivery note
    const updatedNote = await tx.deliveryNote.update({
      where: { id: deliveryNoteId },
      data: {
        status: 'CONFIRMED',
        confirmationType,
        confirmedAt: new Date(),
        confirmedBy
      }
    });
    
    // 2. Update SubOrder status
    await tx.subOrder.update({
      where: { id: deliveryNote.subOrderId },
      data: { status: 'DELIVERED' }
    });
    
    // 3. Accrue commission (if not already done)
    let commissionRecord = await tx.commissionRecord.findUnique({
      where: { subOrderId: deliveryNote.subOrderId }
    });
    
    if (!commissionRecord) {
      commissionRecord = await accrueCommission(tx, deliveryNote.subOrder);
      
      // Link commission to delivery note
      await tx.deliveryNote.update({
        where: { id: deliveryNoteId },
        data: { commissionRecordId: commissionRecord.id }
      });
    }
    
    return { updatedNote, commissionRecord };
  });
  
  return result;
}
```

### 3. Commission Accrual

**Trigger:** Delivery note status = CONFIRMED

```typescript
async function accrueCommission(tx: PrismaTransaction, subOrder: SubOrder) {
  // Get trader's commission rate
  const trader = await tx.traderProfile.findUnique({
    where: { id: subOrder.traderId }
  });
  
  const commissionRate = trader.customCommissionRate ?? trader.defaultCommissionRate;
  const baseAmount = subOrder.total;
  const commissionAmount = (baseAmount * commissionRate) / 100;
  
  // Create commission record
  const commissionRecord = await tx.commissionRecord.create({
    data: {
      subOrderId: subOrder.id,
      traderId: subOrder.traderId,
      orderId: subOrder.orderId,
      commissionRate,
      baseAmount,
      commissionAmount,
      status: 'ACCRUED',
      accruedAt: new Date()
    }
  });
  
  // Update SubOrder commission fields
  await tx.subOrder.update({
    where: { id: subOrder.id },
    data: {
      commissionAccrued: true,
      commissionRate,
      commissionAmount
    }
  });
  
  // Create ledger entry (COMMISSION_RECEIVED)
  await ledgerService.logCommissionReceived({
    orderId: subOrder.orderId,
    subOrderId: subOrder.id,
    amount: commissionAmount,
    commissionRate
  });
  
  return commissionRecord;
}
```

---

## Integration with Commission & Ledger

### Flow Diagram

```
┌─────────────────┐
│  DeliveryNote   │
│ status=CONFIRMED│
└────────┬────────┘
         │
         ▼
┌─────────────────────┐
│ CommissionRecord    │
│ status=ACCRUED      │
│ - Calculate amount  │
│ - Link to SubOrder  │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│   LedgerEntry       │
│ type=COMMISSION_    │
│      RECEIVED       │
│ - Platform IN       │
│ - Update balance    │
└────────┬────────────┘
         │
         ▼ (Monthly)
┌─────────────────────┐
│ CommissionInvoice   │
│ - Aggregate records │
│ - Generate PDF      │
│ - Send to trader    │
└─────────────────────┘
```

### Ledger Integration

**Entry Type:** `COMMISSION_RECEIVED`  
**Direction:** `IN` (Platform receives commission)  
**Triggered By:** Delivery confirmation

```typescript
// From ledger.service.ts (already implemented)
await ledgerService.logCommissionReceived({
  orderId: 'order-uuid',
  subOrderId: 'suborder-uuid',
  amount: 250.00,        // Commission amount
  commissionRate: 2.5     // Percentage
});

// Creates LedgerEntry:
{
  entryType: 'COMMISSION_RECEIVED',
  userId: 'platform-user-id',
  orderId: 'order-uuid',
  amount: 250.00,
  direction: 'IN',
  balanceBefore: 10000.00,
  balanceAfter: 10250.00,
  description: 'Platform commission received (2.5%) for order XXX, sub-order YYY'
}
```

### Monthly Invoice Generation

**Trigger:** Admin-initiated (monthly cron job or manual)

```typescript
async function generateMonthlyInvoices(year: number, month: number) {
  // Get all ACCRUED commissions for the period
  const commissions = await prisma.commissionRecord.findMany({
    where: {
      status: 'ACCRUED',
      accruedAt: {
        gte: new Date(year, month, 1),
        lt: new Date(year, month + 1, 1)
      }
    },
    include: { trader: true, subOrder: true, deliveryNote: true }
  });
  
  // Group by trader
  const byTrader = groupBy(commissions, c => c.traderId);
  
  const invoices = [];
  for (const [traderId, records] of byTrader) {
    const totalCommission = records.reduce((sum, r) => sum + r.commissionAmount, 0);
    
    const invoice = await prisma.commissionInvoice.create({
      data: {
        invoiceNumber: await generateCommissionInvoiceNumber(), // COMM-2026-001
        traderId,
        periodStart: new Date(year, month, 1),
        periodEnd: new Date(year, month + 1, 0),
        totalCommission,
        status: 'DRAFT',
        subOrdersSummary: records.map(r => ({
          subOrderId: r.subOrderId,
          deliveryNoteNumber: r.deliveryNote?.deliveryNoteNumber,
          amount: r.baseAmount,
          commission: r.commissionAmount
        }))
      }
    });
    
    // Update commission records
    await prisma.commissionRecord.updateMany({
      where: { id: { in: records.map(r => r.id) } },
      data: {
        status: 'INVOICED',
        invoiceId: invoice.id,
        invoicedAt: new Date()
      }
    });
    
    invoices.push(invoice);
  }
  
  return invoices;
}
```

---

## API Design

### Endpoints

#### 1. Create Delivery Note
```http
POST /api/trader/delivery-notes
Authorization: Bearer {vendor-token}

Request:
{
  "subOrderId": "uuid",
  "deliveredAt": "2026-01-09T14:30:00Z",
  "notes": "Delivered to front desk"
}

Response:
{
  "id": "uuid",
  "deliveryNoteNumber": "DN-2026-000042",
  "status": "PENDING",
  "subOrderId": "uuid",
  "items": [...],
  "customerDetails": {...}
}
```

#### 2. Confirm Delivery (Vendor)
```http
POST /api/trader/delivery-notes/{id}/confirm
Authorization: Bearer {vendor-token}

Response:
{
  "id": "uuid",
  "status": "CONFIRMED",
  "confirmationType": "VENDOR_CLICK",
  "confirmedAt": "2026-01-09T14:35:00Z",
  "commissionRecord": {
    "id": "uuid",
    "commissionAmount": 250.00,
    "status": "ACCRUED"
  }
}
```

#### 3. Client Acknowledgment (Optional)
```http
POST /api/client/delivery-notes/{id}/acknowledge
Authorization: Bearer {client-token}

Request:
{
  "signature": "base64-encoded-signature", // Future
  "feedback": "Received in good condition"
}

Response:
{
  "id": "uuid",
  "status": "CONFIRMED",
  "confirmationType": "CLIENT_ACK",
  "confirmedAt": "2026-01-09T15:00:00Z"
}
```

#### 4. Get Delivery Note
```http
GET /api/delivery-notes/{id}
Authorization: Bearer {token}

Response:
{
  "id": "uuid",
  "deliveryNoteNumber": "DN-2026-000042",
  "status": "CONFIRMED",
  "confirmationType": "VENDOR_CLICK",
  "subOrder": {...},
  "items": [
    { "itemName": "Product A", "quantity": 10, "unit": "PCS" }
  ],
  "customerDetails": {...},
  "deliveredAt": "2026-01-09T14:30:00Z",
  "confirmedAt": "2026-01-09T14:35:00Z",
  "commissionRecord": {...}
}
```

#### 5. List Delivery Notes (Admin)
```http
GET /api/admin/delivery-notes
Authorization: Bearer {admin-token}

Query Params:
- status: PENDING|CONFIRMED|REJECTED
- traderId: uuid
- startDate: ISO date
- endDate: ISO date
- page: number
- limit: number

Response:
{
  "data": [...],
  "pagination": {
    "total": 150,
    "page": 1,
    "limit": 20
  }
}
```

---

## Audit & Compliance

### Audit Trail Fields

Every DeliveryNote provides:

1. **Creation Audit**
   - `createdAt`: When delivery note was created
   - `deliveredBy`: Vendor who delivered
   - `deliveredAt`: Delivery timestamp

2. **Confirmation Audit**
   - `status`: Current status (PENDING → CONFIRMED → REJECTED)
   - `confirmationType`: How it was confirmed (AUTO | VENDOR_CLICK | CLIENT_ACK | ADMIN_OVERRIDE)
   - `confirmedAt`: When confirmation occurred
   - `confirmedBy`: User ID who confirmed

3. **Commission Link**
   - `commissionRecordId`: Direct link to accrued commission
   - Proves delivery → commission causality

4. **Immutability**
   - Once `status = CONFIRMED`, cannot be changed (except by admin override)
   - All changes logged in `updatedAt`

### Compliance Features

✅ **Proof of Delivery**: Timestamp + vendor signature (vendor confirmation)  
✅ **Traceability**: DeliveryNote → SubOrder → Order → Customer  
✅ **Transparency**: No prices on delivery note (prevents disputes)  
✅ **Auditability**: Full trail from delivery → commission → invoice → payment  
✅ **Data Integrity**: Unique constraint on `subOrderId` prevents duplicates

---

## Implementation Checklist

### Phase 1: Database Migration
- [ ] Add `DeliveryNoteStatus` enum
- [ ] Add `DeliveryConfirmationType` enum
- [ ] Update `DeliveryNote` model with new fields
- [ ] Add `deliveryNote` relation to `CommissionRecord`
- [ ] Add `deliveryNote` relation to `SubOrder`
- [ ] Create migration: `npx prisma migrate dev --name enhance_delivery_notes`
- [ ] Run migration on dev/test/prod

### Phase 2: Backend Services
- [ ] Create `delivery-note.service.ts`
  - [ ] `createDeliveryNote(subOrderId)`
  - [ ] `confirmDelivery(id, confirmationType, confirmedBy)`
  - [ ] `rejectDelivery(id, reason)`
  - [ ] `getDeliveryNote(id)`
  - [ ] `listDeliveryNotes(filters)`
- [ ] Update `commission.service.ts`
  - [ ] Link commission to delivery note on accrual
  - [ ] Prevent commission without delivery confirmation
- [ ] Create `delivery-note.controller.ts`
  - [ ] Vendor endpoints
  - [ ] Client endpoints
  - [ ] Admin endpoints

### Phase 3: Integration
- [ ] Update `suborder.service.ts`
  - [ ] Auto-create delivery note when status = DELIVERED
  - [ ] Validate delivery note exists before status changes
- [ ] Update `commission.service.ts`
  - [ ] Check delivery note status before accrual
  - [ ] Link commission record to delivery note
- [ ] Update `ledger.service.ts`
  - [ ] Already supports commission tracking (no changes needed)

### Phase 4: Frontend (Trader Portal)
- [ ] Delivery note creation UI
- [ ] Delivery confirmation button
- [ ] Delivery note list/history
- [ ] Print delivery note (PDF)

### Phase 5: Frontend (Client Portal)
- [ ] View delivery notes for orders
- [ ] Optional: Client acknowledgment button
- [ ] Delivery history

### Phase 6: Admin Portal
- [ ] Delivery notes dashboard
- [ ] Manual confirmation/override
- [ ] Audit reports
- [ ] Commission linkage view

### Phase 7: Testing
- [ ] Unit tests: Service methods
- [ ] Integration tests: Full flow (delivery → commission → ledger)
- [ ] E2E tests: API endpoints
- [ ] Load tests: Concurrent delivery confirmations

### Phase 8: Documentation
- [ ] API documentation (Swagger/OpenAPI)
- [ ] User guide (Vendors)
- [ ] Admin guide
- [ ] Troubleshooting guide

---

## Future Enhancements (Optional)

### 1. Partial Deliveries
```prisma
enum DeliveryType {
  FULL
  PARTIAL
}

model DeliveryNote {
  deliveryType DeliveryType @default(FULL)
  partialQuantities Json? // { itemId: deliveredQuantity }
}
```

### 2. Digital Signatures
```prisma
model DeliveryNote {
  clientSignature String? @db.Text // Base64 encoded
  vendorSignature String? @db.Text
  signedAt DateTime?
}
```

### 3. Photo Attachments
```prisma
model DeliveryNote {
  photos Json? // Array of URLs
}
```

### 4. GPS Location
```prisma
model DeliveryNote {
  deliveryLocation Json? // { lat, lng, accuracy }
}
```

### 5. Auto-Confirmation (Timeout)
```typescript
// Cron job: Auto-confirm deliveries after 48 hours
async function autoConfirmPendingDeliveries() {
  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
  
  const pending = await prisma.deliveryNote.findMany({
    where: {
      status: 'PENDING',
      deliveredAt: { lt: cutoff }
    }
  });
  
  for (const note of pending) {
    await confirmDelivery(note.id, 'AUTO', 'system');
  }
}
```

---

## Summary

This design provides:

✅ **Simple Architecture**: One delivery note per SubOrder  
✅ **Clear Workflow**: Delivery → Confirmation → Commission → Ledger → Invoice  
✅ **Audit-Ready**: Complete timestamp and confirmation trail  
✅ **Integration**: Seamless with existing Commission and Ledger systems  
✅ **Flexible**: Supports multiple confirmation types  
✅ **Scalable**: Ready for future enhancements (signatures, photos, GPS)  

**Next Steps:**
1. Review and approve this design
2. Run database migration
3. Implement backend services
4. Build frontend UIs
5. Test end-to-end flow
6. Deploy to production

---

**Questions or Concerns?**  
Contact: Senior System Designer  
Date: January 9, 2026
