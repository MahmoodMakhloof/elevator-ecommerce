# Design Document: Project Order Status Management and Commission System

## Overview

This design extends the ProjectOrder system to mirror the status management, printing, and commission tracking capabilities of the existing SubOrder system. The implementation will reuse existing patterns and services from the SubOrder implementation while adapting them for the simpler ProjectOrder model (which has no sub-order splitting).

### Key Design Decisions

1. **Reuse SubOrder Patterns**: Leverage existing status management, commission calculation, and printing logic from SubOrders
2. **Unified Commission Service**: Extend CommissionService to handle both SubOrders and ProjectOrders with shared ledger logic
3. **Consistent UI/UX**: Mirror the SubOrder details page design for familiarity and reduced learning curve
4. **Idempotent Operations**: Ensure commission accrual can be safely retried without creating duplicates
5. **Status Validation**: Implement strict state machine for status transitions to prevent invalid states

## Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (Next.js)                       │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  ProjectOrder Details Page                             │ │
│  │  - Status Management UI                                │ │
│  │  - Print Buttons (Invoice, Delivery Note)             │ │
│  │  - Financial Summary Display                          │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ HTTP/REST
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                  Backend (NestJS + Prisma)                   │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  ProjectOrdersController                               │ │
│  │  - GET /project-orders/:id                            │ │
│  │  - PATCH /project-orders/:id/status                   │ │
│  │  - POST /project-orders/:id/delivery-failure          │ │
│  │  - GET /project-orders/:id/invoice-html               │ │
│  │  - GET /project-orders/:id/delivery-note-html         │ │
│  └────────────────────────────────────────────────────────┘ │
│                            │                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  ProjectOrdersService                                  │ │
│  │  - updateStatus()                                      │ │
│  │  - reportDeliveryFailure()                            │ │
│  │  - generateInvoiceHTML()                              │ │
│  │  - generateDeliveryNoteHTML()                         │ │
│  └────────────────────────────────────────────────────────┘ │
│                            │                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  CommissionService (Extended)                          │ │
│  │  - accrueProjectOrderCommission()                     │ │
│  │  - calculateCommissionRate()                          │ │
│  │  - createLedgerEntry()                                │ │
│  └────────────────────────────────────────────────────────┘ │
│                            │                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  DeliveryNoteService (Reused)                         │ │
│  │  - createDeliveryNote()                               │ │
│  │  - generateDeliveryNoteHTML()                         │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                  Database (PostgreSQL)                       │
│  - ProjectOrder (extended with status fields)               │
│  - CommissionRecord (supports projectOrderId)               │
│  - CommissionLedgerEntry                                    │
│  - DeliveryNote                                             │
│  - TraderProfile (commissionBalance)                        │
└─────────────────────────────────────────────────────────────┘
```

### Status State Machine

```
┌──────────┐
│ PENDING  │
└────┬─────┘
     │ payment confirmed
     ▼
┌──────────┐
│CONFIRMED │
└────┬─────┘
     │ trader ships
     ▼
┌──────────┐     delivery failure      ┌──────────────────┐
│ SHIPPED  ├────────────────────────────▶│DELIVERY_FAILED  │
└────┬─────┘                            └──────────────────┘
     │ successful delivery
     ▼
┌──────────┐
│DELIVERED │ ◄── Commission Accrued
└──────────┘

     │ (any status)
     ▼
┌──────────┐
│CANCELLED │
└──────────┘
```

## Components and Interfaces

### Backend Services

#### ProjectOrdersService

```typescript
class ProjectOrdersService {
  /**
   * Get project order details with related data
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns Project order with items, customer, commission data
   */
  async getProjectOrderDetails(
    projectOrderId: string,
    traderId: string
  ): Promise<ProjectOrderDetails>;

  /**
   * Update project order status with validation
   * @param projectOrderId - Project order ID
   * @param newStatus - Target status
   * @param traderId - Trader ID for authorization
   * @throws BadRequestException if transition is invalid
   */
  async updateStatus(
    projectOrderId: string,
    newStatus: OrderStatus,
    traderId: string
  ): Promise<ProjectOrder>;

  /**
   * Report delivery failure for a shipped project order
   * @param projectOrderId - Project order ID
   * @param reason - Failure reason code
   * @param notes - Additional notes
   * @param traderId - Trader ID for authorization
   */
  async reportDeliveryFailure(
    projectOrderId: string,
    reason: string,
    notes: string | undefined,
    traderId: string
  ): Promise<ProjectOrder>;

  /**
   * Generate HTML invoice for printing
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns HTML string
   */
  async generateInvoiceHTML(
    projectOrderId: string,
    traderId: string
  ): Promise<string>;

  /**
   * Generate delivery note HTML for printing
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns HTML string
   */
  async generateDeliveryNoteHTML(
    projectOrderId: string,
    traderId: string
  ): Promise<string>;

  /**
   * Validate status transition
   * @param currentStatus - Current order status
   * @param newStatus - Target status
   * @returns true if transition is valid
   */
  private validateStatusTransition(
    currentStatus: OrderStatus,
    newStatus: OrderStatus
  ): boolean;

  /**
   * Trigger commission accrual after delivery
   * @param projectOrderId - Project order ID
   */
  private async triggerCommissionAccrual(
    projectOrderId: string
  ): Promise<void>;
}
```

#### CommissionService (Extended)

```typescript
class CommissionService {
  // Existing methods for SubOrders...

  /**
   * Accrue commission for a delivered ProjectOrder
   * Idempotent: Can be called multiple times safely
   * @param projectOrderId - Project order ID
   * @returns Created or existing CommissionRecord
   */
  async accrueProjectOrderCommission(
    projectOrderId: string
  ): Promise<CommissionRecord>;

  /**
   * Calculate commission for project order
   * @param projectOrder - Project order with items
   * @returns Commission details
   */
  private calculateProjectOrderCommission(
    projectOrder: ProjectOrder
  ): {
    supplierPrice: number;
    sellingPrice: number;
    margin: number;
  };

  /**
   * Create commission ledger entry
   * Shared logic for SubOrders and ProjectOrders
   * @param traderId - Trader ID
   * @param amount - Commission amount
   * @param commissionRecordId - Commission record ID
   * @param description - Entry description
   */
  private async createLedgerEntry(
    traderId: string,
    amount: number,
    commissionRecordId: string,
    description: string
  ): Promise<CommissionLedgerEntry>;
}
```

### Frontend Components

#### ProjectOrderDetailsPage

```typescript
// Location: frontend-trader/app/dashboard/project-orders/[id]/page.tsx

interface ProjectOrderDetailsPageProps {
  params: { id: string };
}

export default function ProjectOrderDetailsPage({
  params
}: ProjectOrderDetailsPageProps) {
  // State management
  const [projectOrder, setProjectOrder] = useState<ProjectOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showDeliveryFailureDialog, setShowDeliveryFailureDialog] = useState(false);

  // Handlers
  const handleStatusUpdate = async () => { /* ... */ };
  const handleReportDeliveryFailure = async () => { /* ... */ };
  const handlePrintOrderDetails = async () => { /* ... */ };
  const handlePrintDeliveryNote = async () => { /* ... */ };

  // Render sections:
  // - Header with status badge
  // - Progress stepper
  // - Action bar (print buttons, status update)
  // - Financial summary card
  // - Customer information card
  // - Items list table
  // - Status update dialog
  // - Delivery failure dialog
}
```

#### API Client Methods

```typescript
// Location: frontend-trader/lib/api/client.ts

class APIClient {
  /**
   * Get project order details
   */
  async getProjectOrder(id: string): Promise<ProjectOrder>;

  /**
   * Update project order status
   */
  async updateProjectOrderStatus(
    id: string,
    status: OrderStatus
  ): Promise<ProjectOrder>;

  /**
   * Report delivery failure
   */
  async reportProjectOrderDeliveryFailure(
    id: string,
    reason: string,
    notes?: string
  ): Promise<ProjectOrder>;

  /**
   * Get project order invoice HTML
   */
  async getProjectOrderInvoiceHTML(id: string): Promise<string>;

  /**
   * Get project order delivery note HTML
   */
  async getProjectOrderDeliveryNoteHTML(id: string): Promise<string>;

  /**
   * Generate delivery note for project order
   */
  async generateProjectOrderDeliveryNote(
    id: string
  ): Promise<{ html: string }>;
}
```

## Data Models

### ProjectOrder (Extended)

```prisma
model ProjectOrder {
  id                    String         @id @default(uuid())
  orderNumber           String         @unique
  projectId             String         @unique
  userId                String
  traderId              String
  status                OrderStatus    @default(PENDING)
  paymentStatus         PaymentStatus  @default(PENDING)
  paymentMethod         PaymentMethod?
  total                 Float
  currency              String         @default("EGP")
  shippingCost          Float          @default(0)
  tax                   Float          @default(0)
  notes                 String?
  shippingAddress       Json?
  billingAddress        Json?
  
  // NEW: Status tracking fields
  shippedAt             DateTime?
  deliveredAt           DateTime?
  deliveryFailedAt      DateTime?
  deliveryFailureReason Json?
  cancellationReason    String?
  
  // NEW: Commission fields
  commissionRate        Float?
  commissionAmount      Float?
  commissionAccrued     Boolean        @default(false)
  
  createdAt             DateTime       @default(now())
  updatedAt             DateTime       @updatedAt

  // Relations
  project               Project        @relation("ProjectToOrder", fields: [projectId], references: [id], onDelete: Cascade)
  user                  User           @relation("ProjectOrders", fields: [userId], references: [id])
  trader                TraderProfile  @relation("TraderProjectOrders", fields: [traderId], references: [id])
  items                 ProjectOrderItem[]
  commissionRecord      CommissionRecord? // NEW: One-to-one relation
  deliveryNote          DeliveryNote?     // NEW: One-to-one relation

  @@index([projectId])
  @@index([userId])
  @@index([traderId])
  @@index([status])
  @@index([orderNumber])
  @@map("project_orders")
}
```

### CommissionRecord (Extended)

```prisma
model CommissionRecord {
  id                String             @id @default(uuid())
  
  // SubOrder Reference (existing)
  subOrderId        String?            @unique
  subOrder          SubOrder?          @relation(fields: [subOrderId], references: [id], onDelete: Cascade)
  
  // NEW: ProjectOrder Reference
  projectOrderId    String?            @unique
  projectOrder      ProjectOrder?      @relation(fields: [projectOrderId], references: [id], onDelete: Cascade)
  
  // Trader Reference
  traderId          String
  trader            TraderProfile      @relation(fields: [traderId], references: [id])
  
  // Order Reference (for reporting)
  orderId           String?
  
  // Commission Details
  supplierPrice     Float
  sellingPrice      Float
  margin            Float
  
  // Status Tracking
  status            CommissionStatus   @default(ACCRUED)
  
  // Invoice Link
  invoiceId         String?
  invoice           CommissionInvoice? @relation(fields: [invoiceId], references: [id])
  
  // Delivery Note Link
  deliveryNote      DeliveryNote?
  
  // Ledger Entries
  ledgerEntries     CommissionLedgerEntry[]
  
  // Timestamps
  accruedAt         DateTime           @default(now())
  invoicedAt        DateTime?
  paidAt            DateTime?
  
  // Metadata
  notes             String?            @db.Text
  
  createdAt         DateTime           @default(now())
  updatedAt         DateTime           @updatedAt

  @@index([subOrderId])
  @@index([projectOrderId]) // NEW
  @@index([traderId])
  @@index([orderId])
  @@index([status])
  @@index([accruedAt])
  @@map("commission_records")
}
```

### DeliveryNote (Extended)

```prisma
model DeliveryNote {
  id                    String                    @id @default(uuid())
  deliveryNoteNumber    String                    @unique
  
  // Relations (SubOrder OR ProjectOrder)
  subOrderId            String?                   @unique
  subOrder              SubOrder?                 @relation(fields: [subOrderId], references: [id], onDelete: Cascade)
  
  // NEW: ProjectOrder relation
  projectOrderId        String?                   @unique
  projectOrder          ProjectOrder?             @relation(fields: [projectOrderId], references: [id], onDelete: Cascade)
  
  orderId               String?
  order                 Order?                    @relation(fields: [orderId], references: [id], onDelete: SetNull)
  
  // Delivery Details
  deliveredBy           String?
  vendor                TraderProfile?            @relation(fields: [deliveredBy], references: [id], onDelete: SetNull)
  deliveredAt           DateTime?
  
  // Status & Confirmation
  status                DeliveryNoteStatus        @default(PENDING)
  confirmationType      DeliveryConfirmationType?
  confirmedAt           DateTime?
  confirmedBy           String?
  
  // Items (JSON)
  items                 Json
  
  // Customer Details (JSON)
  customerDetails       Json
  
  // Commission Link
  commissionRecordId    String?                   @unique
  commissionRecord      CommissionRecord?         @relation(fields: [commissionRecordId], references: [id], onDelete: SetNull)
  
  // Metadata
  notes                 String?                   @db.Text
  attachments           Json?
  
  // Audit Trail
  createdAt             DateTime                  @default(now())
  updatedAt             DateTime                  @updatedAt

  @@index([subOrderId])
  @@index([projectOrderId]) // NEW
  @@index([orderId])
  @@index([deliveredBy])
  @@index([status])
  @@index([deliveredAt])
  @@index([confirmedAt])
  @@index([commissionRecordId])
  @@map("delivery_notes")
}
```

## Status Transition Logic

### Valid Transitions

```typescript
const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'DELIVERY_FAILED', 'CANCELLED'],
  DELIVERED: [], // Terminal state
  DELIVERY_FAILED: ['SHIPPED', 'CANCELLED'], // Allow retry
  CANCELLED: [], // Terminal state
};

function validateStatusTransition(
  currentStatus: OrderStatus,
  newStatus: OrderStatus
): boolean {
  const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  return allowedTransitions.includes(newStatus);
}
```

### Status Update Flow

```
1. Validate trader authorization (projectOrder.traderId === requestingTraderId)
2. Validate status transition (current → new)
3. Update status and timestamp fields
4. If status === SHIPPED:
   - Create DeliveryNote record
   - Set shippedAt timestamp
5. If status === DELIVERED:
   - Set deliveredAt timestamp
   - Trigger commission accrual (async)
6. If status === DELIVERY_FAILED:
   - Set deliveryFailedAt timestamp
   - Store failure reason in deliveryFailureReason (JSON)
7. If status === CANCELLED:
   - Store cancellation reason
8. Save to database
9. Return updated project order
```

## Commission Calculation Logic

### Calculation Formula

```typescript
interface CommissionCalculation {
  supplierPrice: number;  // Sum of (item.unitPrice * quantity) for all items
  sellingPrice: number;   // projectOrder.total
  margin: number;         // sellingPrice - supplierPrice
}

function calculateProjectOrderCommission(
  projectOrder: ProjectOrder
): CommissionCalculation {
  // Calculate supplier price from project order items
  const supplierPrice = projectOrder.items.reduce((sum, item) => {
    // Assuming ProjectOrderItem has unitPrice (supplier price)
    return sum + (item.unitPrice * item.quantity);
  }, 0);

  const sellingPrice = projectOrder.total;
  const margin = sellingPrice - supplierPrice;

  return {
    supplierPrice,
    sellingPrice,
    margin
  };
}
```

### Commission Accrual Flow

```
1. Check if commission already accrued (projectOrder.commissionAccrued === true)
   - If yes, return existing CommissionRecord (idempotent)
2. Validate projectOrder.status === DELIVERED
3. Calculate commission using calculateProjectOrderCommission()
4. Begin database transaction:
   a. Create CommissionRecord:
      - projectOrderId: projectOrder.id
      - traderId: projectOrder.traderId
      - supplierPrice, sellingPrice, margin
      - status: ACCRUED
      - accruedAt: now()
   b. Update ProjectOrder:
      - commissionAccrued: true
      - commissionAmount: margin
   c. Update TraderProfile:
      - commissionBalance += margin
   d. Create CommissionLedgerEntry:
      - traderId: projectOrder.traderId
      - entryType: 'ACCRUED'
      - amount: margin
      - balanceBefore: previous balance
      - balanceAfter: previous balance + margin
      - commissionRecordId: created record ID
      - description: "Commission accrued for ProjectOrder {orderNumber}"
5. Commit transaction
6. Return CommissionRecord
```

## Printing and Document Generation

### Invoice HTML Template

```html
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>فاتورة طلب مشروع - {orderNumber}</title>
  <style>
    /* Reuse SubOrder invoice styles */
    body { font-family: 'Cairo', sans-serif; }
    .header { text-align: center; margin-bottom: 30px; }
    .info-section { margin: 20px 0; }
    .items-table { width: 100%; border-collapse: collapse; }
    .items-table th, .items-table td { border: 1px solid #ddd; padding: 8px; }
    .totals { margin-top: 20px; text-align: left; }
    @media print { /* Print-specific styles */ }
  </style>
</head>
<body>
  <div class="header">
    <h1>فاتورة طلب مشروع</h1>
    <p>رقم الطلب: {orderNumber}</p>
    <p>التاريخ: {createdAt}</p>
  </div>
  
  <div class="info-section">
    <h3>بيانات العميل</h3>
    <p>الاسم: {customerName}</p>
    <p>الهاتف: {customerPhone}</p>
    <p>العنوان: {shippingAddress}</p>
  </div>
  
  <div class="info-section">
    <h3>بيانات المورد</h3>
    <p>الشركة: {traderCompanyName}</p>
    <p>الهاتف: {traderPhone}</p>
  </div>
  
  <table class="items-table">
    <thead>
      <tr>
        <th>المنتج</th>
        <th>الكمية</th>
        <th>سعر الوحدة</th>
        <th>الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      {items.map(item => `
        <tr>
          <td>{item.name}</td>
          <td>{item.quantity}</td>
          <td>{item.unitPrice} جنيه</td>
          <td>{item.totalPrice} جنيه</td>
        </tr>
      `)}
    </tbody>
  </table>
  
  <div class="totals">
    <p>الإجمالي الفرعي: {subtotal} جنيه</p>
    <p>تكلفة الشحن: {shippingCost} جنيه</p>
    <p>الضريبة: {tax} جنيه</p>
    <p><strong>الإجمالي النهائي: {total} جنيه</strong></p>
  </div>
  
  <div class="footer">
    <p>الحالة: {status}</p>
    <p>طريقة الدفع: {paymentMethod}</p>
  </div>
</body>
</html>
```

### Delivery Note HTML Template

```html
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>إذن تسليم - {deliveryNoteNumber}</title>
  <style>
    /* Similar to invoice but simpler, no prices */
    body { font-family: 'Cairo', sans-serif; }
    .signature-section { margin-top: 50px; border-top: 1px solid #000; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>إذن تسليم</h1>
    <p>رقم الإذن: {deliveryNoteNumber}</p>
    <p>رقم الطلب: {orderNumber}</p>
    <p>تاريخ التسليم: {deliveryDate}</p>
  </div>
  
  <div class="customer-info">
    <h3>بيانات المستلم</h3>
    <p>الاسم: {customerName}</p>
    <p>الهاتف: {customerPhone}</p>
    <p>العنوان: {deliveryAddress}</p>
  </div>
  
  <table class="items-table">
    <thead>
      <tr>
        <th>المنتج</th>
        <th>الكمية</th>
        <th>الوحدة</th>
      </tr>
    </thead>
    <tbody>
      {items.map(item => `
        <tr>
          <td>{item.name}</td>
          <td>{item.quantity}</td>
          <td>قطعة</td>
        </tr>
      `)}
    </tbody>
  </table>
  
  <div class="signature-section">
    <p>توقيع المستلم: _________________</p>
    <p>التاريخ: _________________</p>
    <p>الملاحظات: _________________</p>
  </div>
</body>
</html>
```



## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

### Property Reflection

After analyzing all acceptance criteria, I identified several areas where properties can be consolidated:

1. **Status transition validation** (1.7, 9.1-9.7): Instead of separate properties for each valid/invalid transition, we can have one comprehensive property that validates all transitions against the state machine.

2. **Timestamp recording** (1.3, 1.4): These can be combined into a single property that verifies all status changes correctly update their corresponding timestamp fields.

3. **Commission calculation** (3.1, 8.2): These are testing the same calculation logic and can be combined.

4. **Idempotence** (3.5, 8.5): These are testing the same idempotence property and can be combined.

5. **HTML generation** (2.1, 2.2, 6.4, 6.5, 10.5): These can be consolidated into properties about HTML generation containing required fields.

6. **API endpoint existence** (6.1-6.6): These are structural requirements about API design, not behavioral properties. The behavior (authorization, validation, data return) is what we test.

### Core Properties

**Property 1: Status Transition Validation**
*For any* project order and any target status, attempting a status transition should succeed if and only if the transition is valid according to the state machine (CONFIRMED→SHIPPED, SHIPPED→DELIVERED, SHIPPED→DELIVERY_FAILED, any→CANCELLED), and should fail with a 400 error for invalid transitions.
**Validates: Requirements 1.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7**

**Property 2: Status Change Timestamp Recording**
*For any* project order, when status changes to SHIPPED, DELIVERED, or DELIVERY_FAILED, the corresponding timestamp field (shippedAt, deliveredAt, deliveryFailedAt) should be set to the current time.
**Validates: Requirements 1.3, 1.4**

**Property 3: Delivery Failure Recording**
*For any* project order with status SHIPPED, when a delivery failure is reported with a reason, the status should change to DELIVERY_FAILED and the failure reason should be stored in deliveryFailureReason field.
**Validates: Requirements 1.5**

**Property 4: Cancellation Recording**
*For any* project order, when cancelled with a reason, the status should change to CANCELLED and the cancellation reason should be stored in cancellationReason field.
**Validates: Requirements 1.6**

**Property 5: Commission Calculation Correctness**
*For any* project order with items, when status changes to DELIVERED, the calculated commission should equal (total - sum of all item supplier prices).
**Validates: Requirements 3.1, 8.2**

**Property 6: Commission Record Creation**
*For any* project order, when status changes to DELIVERED, a CommissionRecord should be created with status ACCRUED, projectOrderId set, subOrderId null, and margin equal to the calculated commission.
**Validates: Requirements 3.2, 8.3**

**Property 7: Trader Balance Update**
*For any* project order, when commission is accrued, the trader's commissionBalance should increase by exactly the commission amount.
**Validates: Requirements 3.3**

**Property 8: Commission Ledger Entry Creation**
*For any* project order, when commission is accrued, a CommissionLedgerEntry should be created with entryType ACCRUED, amount equal to commission, and balanceAfter equal to balanceBefore plus commission amount.
**Validates: Requirements 3.4**

**Property 9: Commission Accrual Idempotence**
*For any* project order, calling accrueProjectOrderCommission multiple times should result in exactly one CommissionRecord, one ledger entry, and the trader balance should increase by the commission amount only once.
**Validates: Requirements 3.5, 8.5**

**Property 10: Commission Balance Aggregation**
*For any* trader, the total commission balance should equal the sum of all ACCRUED commission records from both SubOrders and ProjectOrders.
**Validates: Requirements 4.4**

**Property 11: Invoice HTML Contains Required Fields**
*For any* project order, the generated invoice HTML should contain: order number, customer name, customer phone, customer address, trader company name, all item names, all item quantities, all item prices, subtotal, shipping cost, tax, and total amount.
**Validates: Requirements 2.3**

**Property 12: Delivery Note HTML Contains Required Fields and Excludes Prices**
*For any* project order with status SHIPPED or DELIVERED, the generated delivery note HTML should contain: delivery note number, customer name, customer address, all item names, all item quantities, delivery date, and signature section, and should NOT contain any price information.
**Validates: Requirements 2.4, 10.3**

**Property 13: Delivery Note Creation on Shipped Status**
*For any* project order, when status changes to SHIPPED, a DeliveryNote record should be created with a unique delivery note number in format DN-YYYY-NNNNNN, projectOrderId set, and items list populated.
**Validates: Requirements 10.1, 10.2**

**Property 14: Commission and Delivery Note Linking**
*For any* project order, when status changes to DELIVERED, the created CommissionRecord should be linked to the DeliveryNote via commissionRecordId.
**Validates: Requirements 10.4**

**Property 15: Trader Authorization**
*For any* project order and any trader ID, API requests to access or modify the project order should succeed if and only if the trader ID matches the project order's assigned traderId.
**Validates: Requirements 6.7**

**Property 16: Terminal State Immutability**
*For any* project order with status DELIVERED or CANCELLED, attempting to change the status to any other value should fail with a 400 error.
**Validates: Requirements 9.5, 9.6**

**Property 17: Ledger Entry Structure Consistency**
*For any* commission ledger entry (whether from SubOrder or ProjectOrder), the entry should have the same structure: traderId, entryType, amount, balanceBefore, balanceAfter, commissionRecordId, and description.
**Validates: Requirements 8.4**

**Property 18: Backward Compatibility**
*For any* existing project order without the new status tracking fields (shippedAt, deliveredAt, etc.), querying and displaying the project order should not cause errors and should treat null values as "not yet occurred".
**Validates: Requirements 7.5**

## Error Handling

### Error Scenarios and Responses

1. **Invalid Status Transition**
   - Error: `BadRequestException`
   - Message: "Invalid status transition from {currentStatus} to {newStatus}"
   - HTTP Status: 400

2. **Unauthorized Access**
   - Error: `ForbiddenException`
   - Message: "You are not authorized to access this project order"
   - HTTP Status: 403

3. **Project Order Not Found**
   - Error: `NotFoundException`
   - Message: "Project order {id} not found"
   - HTTP Status: 404

4. **Commission Already Accrued**
   - Behavior: Return existing CommissionRecord (idempotent)
   - No error thrown

5. **Commission Calculation Failure**
   - Error: Logged but not thrown
   - Behavior: Project order status is updated, commission accrual can be retried manually
   - Notification: Admin notification sent for manual intervention

6. **Delivery Note Generation Failure**
   - Error: `BadRequestException`
   - Message: "Cannot generate delivery note for project order with status {status}"
   - HTTP Status: 400

7. **Missing Required Fields**
   - Error: `BadRequestException`
   - Message: "Missing required field: {fieldName}"
   - HTTP Status: 400

### Error Recovery Strategies

1. **Commission Accrual Retry**: Admin can manually trigger commission accrual via admin panel
2. **Status Rollback**: Not supported - status changes are permanent (except for DELIVERY_FAILED which can retry to SHIPPED)
3. **Delivery Note Regeneration**: Can be regenerated at any time for SHIPPED/DELIVERED orders
4. **Transaction Rollback**: All database operations use transactions to ensure atomicity

## Testing Strategy

### Dual Testing Approach

This feature will use both unit tests and property-based tests for comprehensive coverage:

- **Unit tests**: Verify specific examples, edge cases, and error conditions
- **Property tests**: Verify universal properties across all inputs

Together, these provide comprehensive coverage where unit tests catch concrete bugs and property tests verify general correctness.

### Property-Based Testing Configuration

- **Library**: We will use `fast-check` for TypeScript/JavaScript property-based testing
- **Iterations**: Minimum 100 iterations per property test
- **Tagging**: Each property test will include a comment referencing the design document property
- **Tag Format**: `// Feature: project-order-status-commission, Property {number}: {property_text}`

### Test Categories

#### 1. Status Management Tests

**Unit Tests:**
- Test specific valid transitions (CONFIRMED → SHIPPED, SHIPPED → DELIVERED)
- Test specific invalid transitions (DELIVERED → SHIPPED)
- Test timestamp recording for each status
- Test error messages for invalid transitions

**Property Tests:**
- Property 1: Status Transition Validation (100+ random transitions)
- Property 2: Status Change Timestamp Recording (100+ random status changes)
- Property 16: Terminal State Immutability (100+ attempts to modify terminal states)

#### 2. Commission Calculation Tests

**Unit Tests:**
- Test commission calculation with specific item prices
- Test commission accrual with zero margin
- Test commission accrual with negative margin (should fail)
- Test commission record creation with specific values

**Property Tests:**
- Property 5: Commission Calculation Correctness (100+ random project orders)
- Property 6: Commission Record Creation (100+ random deliveries)
- Property 7: Trader Balance Update (100+ random commission accruals)
- Property 8: Commission Ledger Entry Creation (100+ random accruals)
- Property 9: Commission Accrual Idempotence (100+ repeated accrual attempts)
- Property 10: Commission Balance Aggregation (100+ random commission records)

#### 3. Document Generation Tests

**Unit Tests:**
- Test invoice HTML generation with specific order data
- Test delivery note HTML generation with specific order data
- Test HTML escaping for special characters in customer names
- Test delivery note generation for non-SHIPPED/DELIVERED orders (should fail)

**Property Tests:**
- Property 11: Invoice HTML Contains Required Fields (100+ random project orders)
- Property 12: Delivery Note HTML Contains Required Fields and Excludes Prices (100+ random orders)
- Property 13: Delivery Note Creation on Shipped Status (100+ random status changes)

#### 4. Authorization Tests

**Unit Tests:**
- Test authorized trader can access their project order
- Test unauthorized trader cannot access other trader's project order
- Test admin can access any project order

**Property Tests:**
- Property 15: Trader Authorization (100+ random access attempts with different trader IDs)

#### 5. Integration Tests

**Unit Tests:**
- Test complete flow: CONFIRMED → SHIPPED → DELIVERED with commission accrual
- Test complete flow: CONFIRMED → SHIPPED → DELIVERY_FAILED → SHIPPED → DELIVERED
- Test cancellation at various stages
- Test printing at various stages

**Property Tests:**
- Property 14: Commission and Delivery Note Linking (100+ random deliveries)
- Property 17: Ledger Entry Structure Consistency (100+ random ledger entries from both sources)
- Property 18: Backward Compatibility (100+ queries of old project orders)

### Test Data Generation

For property-based tests, we will generate:

1. **Random Project Orders**:
   - Random order numbers
   - Random statuses
   - Random item lists (1-20 items)
   - Random prices (supplier: 100-10000 EGP, selling: supplier * 1.1-2.0)
   - Random customer information
   - Random trader assignments

2. **Random Status Transitions**:
   - All possible (currentStatus, newStatus) pairs
   - Both valid and invalid combinations

3. **Random Commission Records**:
   - Mix of SubOrder and ProjectOrder sources
   - Random amounts (100-50000 EGP)
   - Random statuses (ACCRUED, INVOICED, PAID)

4. **Random Trader IDs**:
   - For authorization testing
   - Mix of matching and non-matching IDs

### Example Property Test

```typescript
// Feature: project-order-status-commission, Property 1: Status Transition Validation
describe('Status Transition Validation', () => {
  it('should validate all status transitions according to state machine', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          currentStatus: fc.constantFrom(...Object.values(OrderStatus)),
          newStatus: fc.constantFrom(...Object.values(OrderStatus)),
          projectOrder: projectOrderArbitrary(),
        }),
        async ({ currentStatus, newStatus, projectOrder }) => {
          // Set up project order with current status
          projectOrder.status = currentStatus;
          await prisma.projectOrder.create({ data: projectOrder });

          // Attempt transition
          const isValidTransition = VALID_TRANSITIONS[currentStatus]?.includes(newStatus) || false;

          if (isValidTransition) {
            // Should succeed
            const result = await projectOrdersService.updateStatus(
              projectOrder.id,
              newStatus,
              projectOrder.traderId
            );
            expect(result.status).toBe(newStatus);
          } else {
            // Should fail with 400
            await expect(
              projectOrdersService.updateStatus(
                projectOrder.id,
                newStatus,
                projectOrder.traderId
              )
            ).rejects.toThrow(BadRequestException);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### Test Coverage Goals

- **Line Coverage**: Minimum 80%
- **Branch Coverage**: Minimum 75%
- **Property Test Coverage**: All 18 properties must have corresponding property tests
- **Unit Test Coverage**: All error conditions and edge cases must have unit tests
