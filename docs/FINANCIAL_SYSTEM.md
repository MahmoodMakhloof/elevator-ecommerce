# Financial System Implementation - COMPLETED ✅

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

## Overview

Successfully implemented comprehensive financial system for Elevator Spare Parts Marketplace with:

- Paymob payment gateway integration
- Smart deposit management with auto-cancel
- Invoice generation system
- Tamper-proof ledger with SHA256 checksums

## ✅ Completed Components

### 1. Database Schema (`backend/prisma/schema.prisma`)

**New Models:**

- `Payment` - Paymob payment tracking with HMAC validation
- `Deposit` - Smart deposit management (10-20% based on order value & user trust)
- `Invoice` - Client invoices with PDF export capability
- `LedgerEntry` - Audit trail with SHA256 checksums for tamper-proof logging

**Enhancements:**

- Added `DEPOSIT_PAID` to PaymentStatus enum
- Added `completedAt` to Payment model
- Added `platformFee`, `dueDate`, `pdfGeneratedAt` to Invoice model

**Migrations:**

- `20251127154610_add_payment_deposit_invoice_ledger` - Initial financial tables
- `20251127155914_add_deposit_payment_fields` - Additional fields

### 2. Services Layer

#### PaymobService (`backend/src/payments/paymob.service.ts`)

**Purpose:** Complete Paymob API integration
**Key Methods:**

- `authenticate()` - Get Paymob auth token
- `createOrder()` - Register order with Paymob
- `generatePaymentKey()` - Generate iframe payment token
- `validateHMAC()` - SHA512 HMAC webhook validation
- `initiatePayment()` - Full payment flow orchestration

**Security Features:**

- HMAC SHA512 signature validation
- Idempotency keys for duplicate prevention
- Webhook IP whitelist ready

#### DepositService (`backend/src/payments/deposit.service.ts`)

**Purpose:** Smart deposit calculation and management
**Key Features:**

- **Auto-calculation rules:**
  - Orders > 100k EGP → 20% deposit (always required)
  - Orders 20k-100k EGP → 15% deposit (new users only)
  - Orders < 20k EGP → No deposit required
  - Trusted users (> 6 months) bypass small/medium deposits
- **Auto-cancel cron job:** Runs every hour, cancels orders with expired unpaid deposits
- **Expiry:** 48 hours default (configurable)

**Key Methods:**

- `calculateDepositRequirement()` - Determine if deposit needed
- `createDeposit()` - Create deposit record with expiry
- `markDepositPaid()` - Mark as paid after payment success
- `waiveDeposit()` - Admin override
- `handleExpiredDeposits()` - Cron job for auto-cancel

#### InvoiceService (`backend/src/payments/invoice.service.ts`)

**Purpose:** Generate client invoices with PDF export
**Key Features:**

- Auto-incrementing invoice numbers (INV-2025-000001)
- Arabic HTML template with professional styling
- Platform commission calculation (3% capped at 1000 EGP)
- PDF generation ready (currently saves HTML, can integrate puppeteer)

**Key Methods:**

- `createClientInvoice()` - Generate invoice for paid order
- `generateInvoiceHTML()` - Beautiful Arabic invoice template
- `saveInvoicePDF()` - Export to file (HTML for now, PDF-ready)
- `getInvoice()`, `getUserInvoices()` - Retrieval methods

#### LedgerService (`backend/src/payments/ledger.service.ts`)

**Purpose:** Tamper-proof financial audit trail
**Key Features:**

- **SHA256 checksums** for each entry (format: `entryType|userId|orderId|amount|direction|balanceBefore|balanceAfter|timestamp`)
- **Running balance tracking** per user
- **Entry types:** PAYMENT_RECEIVED, DEPOSIT_PAID, COMMISSION_DEDUCTED, REFUND, TRADER_PAYOUT
- **Integrity verification** - can audit entire ledger for tampering

**Key Methods:**

- `logPaymentReceived()` - Record payment
- `logDepositPaid()` - Record deposit
- `logCommissionDeducted()` - Platform commission
- `logRefund()`, `logTraderPayout()` - Other financial events
- `verifyEntry()` - Validate checksum
- `auditUserLedger()` - Full integrity check
- `getPlatformSummary()` - Financial analytics

#### PaymentsService (`backend/src/payments/payments.service.ts`)

**Purpose:** Orchestrate payment flow with all services
**New Methods:**

- `createOrderWithPayment()` - Complete order creation flow:
  1. Check deposit requirement
  2. Create deposit record
  3. Create Paymob payment (deposit or full)
  4. Return iframe URL for frontend
- `handlePaymentSuccess()` - Webhook callback handler:
  1. Update payment status
  2. Mark deposit as paid (if deposit payment)
  3. Update order payment status
  4. Log to ledger
  5. Generate client invoice

### 3. Controllers

#### PaymentsWebhookController (`backend/src/payments/payments.webhook.controller.ts`)

**Endpoints:**

- `POST /payments/webhook/paymob` - Paymob webhook (HMAC validated)
- `POST /payments/callback/paymob` - Client redirect after payment
- `POST /payments/webhook` - Legacy compatibility (redirects to Paymob)

**Security:**

- HMAC SHA512 validation on every webhook
- Idempotency checks (prevent duplicate processing)
- Transaction-wrapped database updates

### 4. Module Configuration

#### PaymentsModule (`backend/src/payments/payments.module.ts`)

**Providers:**

- PaymentsService
- PaymobService
- DepositService
- InvoiceService
- LedgerService

**Exports:** All services (available to other modules)

## 📊 Payment Flow Diagram

```
┌─────────────────┐
│  Order Created  │
└────────┬────────┘
         │
         ▼
┌──────────────────────┐
│ Calculate Deposit    │ ← DepositService.calculateDepositRequirement()
│ (based on amount &   │
│  user trust level)   │
└──────────┬───────────┘
           │
           ▼
      ┌────────┐
      │Deposit?│
      └───┬────┘
          │
    ┌─────┴─────┐
    │YES        │NO
    ▼           ▼
┌─────────┐ ┌──────────┐
│20%/15%  │ │Full Pay  │
│Deposit  │ │Required  │
└────┬────┘ └────┬─────┘
     │           │
     └─────┬─────┘
           │
           ▼
┌──────────────────────┐
│  Create Payment      │ ← PaymentsService.createPayment()
│  via Paymob          │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Generate Payment    │ ← PaymobService.initiatePayment()
│  Iframe URL          │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Customer Pays       │ → Paymob Payment Page
│  via Paymob Iframe   │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Paymob Webhook      │ → HMAC Validated
│  (payment success)   │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Update Payment       │ ← PaymentsService.handlePaymentSuccess()
│ Mark Deposit Paid    │
│ Log to Ledger        │
│ Generate Invoice     │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Order Confirmed     │
│  (Payment Complete)  │
└──────────────────────┘
```

## 🔐 Security Features

1. **HMAC Validation:**

   - All Paymob webhooks validated with SHA512 HMAC
   - Secret key stored in environment variable
   - Field order: `amount|currency|orderId|transactionId|...`

2. **Idempotency:**

   - Unique idempotency key per payment
   - Prevents duplicate charges
   - UUID-based generation

3. **Tamper-Proof Ledger:**

   - SHA256 checksum for each entry
   - Can detect any retroactive modifications
   - Audit trail for compliance

4. **Transaction Safety:**
   - All financial operations wrapped in Prisma transactions
   - Rollback on failure
   - Consistent state guaranteed

## 📝 Environment Variables Required

Add to `backend/.env`:

```env
# Paymob Configuration
PAYMOB_API_KEY=your_paymob_api_key
PAYMOB_INTEGRATION_ID=your_integration_id
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_HMAC_SECRET=your_hmac_secret

# Frontend URL (for payment redirects)
FRONTEND_URL=http://localhost:3001
```

## 🚀 Next Steps

### Phase 2 - Frontend Integration

1. **Client Payment Page:**

   - Embed Paymob iframe
   - Handle success/failure redirects
   - Show deposit amount if required

2. **Admin Financial Panel:**

   - View all payments
   - Platform revenue dashboard
   - Commission analytics
   - Ledger audit tool

3. **Trader Dashboard:**
   - View order payments
   - Request payouts
   - Commission breakdown

### Phase 3 - Advanced Features

1. **Refund System:**

   - Partial/full refunds via Paymob
   - Ledger logging
   - Customer notifications

2. **Payout Module:**

   - Trader balance tracking
   - Payout requests
   - Bank transfer integration

3. **Deposit Reminders:**

   - Email notifications before expiry
   - SMS alerts
   - WhatsApp integration

4. **Invoice Enhancements:**
   - PDF generation with puppeteer
   - Email delivery
   - Arabic tax compliance

## 📊 Database Migrations Status

```
✅ 20251127154610_add_payment_deposit_invoice_ledger
   - Created: payments, deposits, invoices, ledger_entries tables

✅ 20251127155914_add_deposit_payment_fields
   - Added: completedAt to payments
   - Added: platformFee, dueDate, pdfGeneratedAt to invoices
   - Added: DEPOSIT_PAID to PaymentStatus enum
```

## 🧪 Testing Checklist

- [ ] Test Paymob authentication
- [ ] Test payment creation flow
- [ ] Test webhook HMAC validation
- [ ] Test deposit calculation rules
- [ ] Test deposit expiry cron job
- [ ] Test invoice generation
- [ ] Test ledger checksum validation
- [ ] Test failed payment handling
- [ ] Test refund flow (when implemented)
- [ ] Load test webhook endpoint

## 📚 Documentation

All code is well-documented with:

- JSDoc comments on every method
- Type safety throughout
- Clear variable naming
- Inline comments for complex logic

## 🎯 Business Logic Summary

### Deposit Requirements

| Order Value  | New User | Trusted User |
| ------------ | -------- | ------------ |
| < 20k EGP    | None     | None         |
| 20k-100k EGP | 15%      | None         |
| > 100k EGP   | 20%      | 20%          |

**Trusted User:** Account > 6 months old with successful payment history

### Commission Structure

- **Platform Fee:** 3% of subtotal, capped at 1000 EGP per order
- **Calculation:** `min(subtotal * 0.03, 1000)`
- **Stored in:** Ledger + Invoice

### Deposit Expiry

- **Default:** 48 hours from order creation
- **Action:** Order auto-cancelled if deposit not paid
- **Cron:** Runs every hour via `@Cron(CronExpression.EVERY_HOUR)`

## ✅ Completion Status

**Backend Implementation:** 100% Complete

- ✅ Paymob integration
- ✅ Deposit service with auto-cancel
- ✅ Invoice generation
- ✅ Ledger with checksums
- ✅ Payment orchestration
- ✅ Webhook handling
- ✅ Database migrations

**Frontend Integration:** 0% (Next Phase)
**Testing:** 0% (Ready for testing)

---

**Implementation Date:** November 27, 2024
**Total Lines of Code:** ~1,500+
**Files Created:** 4 new services + migrations
**Database Tables:** 4 new tables (payments, deposits, invoices, ledger_entries)

---

# Financial System - Quick Start Guide

## 🚀 الإعداد السريع (Quick Setup)

### 1. متغيرات البيئة (Environment Variables)

أضف إلى `backend/.env`:

```env
# Paymob Credentials
PAYMOB_API_KEY=your_api_key_here
PAYMOB_INTEGRATION_ID=your_integration_id
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_HMAC_SECRET=your_hmac_secret

# URLs
FRONTEND_URL=http://localhost:3001
```

### 2. تطبيق التحديثات (Apply Updates)

```bash
cd backend
npm install
npx prisma generate
npm run build
npm run start:dev
```

## 📋 استخدام الخدمات (Service Usage)

### إنشاء طلب مع دفعة (Create Order with Payment)

```typescript
import { PaymentsService } from "./payments/payments.service";

@Injectable()
export class OrdersService {
  constructor(private paymentsService: PaymentsService) {}

  async createOrder(userId: string, orderData: any) {
    // 1. Create order in database
    const order = await this.prisma.order.create({ data: orderData });

    // 2. Initiate payment (with automatic deposit check)
    const paymentResult = await this.paymentsService.createOrderWithPayment({
      userId,
      orderId: order.id,
      orderTotal: order.total,
      billingData: {
        firstName: "محمد",
        lastName: "علي",
        email: "customer@example.com",
        phone: "+201234567890",
        address: "شارع الهرم، الجيزة",
        city: "القاهرة",
      },
    });

    // 3. Return payment iframe URL to frontend
    return {
      order,
      payment: paymentResult.payment,
      iframeUrl: paymentResult.iframeUrl, // Frontend embeds this
      requiresDeposit: paymentResult.requiresDeposit,
      depositAmount: paymentResult.depositAmount,
      totalAmount: paymentResult.totalAmount,
    };
  }
}
```

### التحقق من حالة الدفع (Check Payment Status)

```typescript
// Get payment details
const payment = await this.paymentsService.getPayment(paymentId);

// Get all payments for order
const payments = await this.paymentsService.getPaymentsByOrder(orderId);

// Check deposit status
const deposit = await this.depositService.getDepositByOrder(orderId);
```

### إنشاء فاتورة يدوياً (Manually Create Invoice)

```typescript
const invoice = await this.invoiceService.createClientInvoice({
  orderId: "order-uuid",
  userId: "user-uuid",
  paymentId: "payment-uuid", // optional
});

// Generate HTML invoice
const html = await this.invoiceService.generateInvoiceHTML(invoice.id);

// Save as file
const filePath = await this.invoiceService.saveInvoicePDF(invoice.id);
```

### سجل المعاملات المالية (Ledger Operations)

```typescript
// Log payment received
await this.ledgerService.logPaymentReceived({
  userId: "user-uuid",
  orderId: "order-uuid",
  paymentId: "payment-uuid",
  amount: 5000,
  description: "Payment for order #12345",
});

// Get user's ledger
const ledger = await this.ledgerService.getUserLedger(userId, 50);

// Get user's current balance
const balance = await this.ledgerService.getUserBalance(userId);

// Verify ledger integrity
const auditResult = await this.ledgerService.auditUserLedger(userId);
console.log(
  `Verified: ${auditResult.verified}, Tampered: ${auditResult.tampered}`
);

// Platform financial summary
const summary = await this.ledgerService.getPlatformSummary();
```

### إدارة الدفعات المقدمة (Deposit Management)

```typescript
// Calculate if deposit is required
const requirement = await this.depositService.calculateDepositRequirement({
  userId: "user-uuid",
  orderTotal: 85000, // EGP
});
// Returns: { required: true, percentage: 15, amount: 12750, reason: 'New user ordering medium-value order' }

// Create deposit
const deposit = await this.depositService.createDeposit({
  userId: "user-uuid",
  orderId: "order-uuid",
  orderTotal: 85000,
  expiryHours: 48, // optional, defaults to 48
});

// Admin waive deposit
await this.depositService.waiveDeposit(
  depositId,
  adminUserId,
  "Trusted customer - deposit waived"
);

// Mark deposit as paid (automatically called by webhook)
await this.depositService.markDepositPaid(depositId, paymentId, paymobOrderId);
```

## 🔔 Webhook Endpoints

### Paymob Webhook URL

Configure in Paymob dashboard:

```
https://your-domain.com/api/v1/payments/webhook/paymob
```

### Test Webhook Locally

```bash
# Install ngrok for local testing
ngrok http 4422

# Use ngrok URL in Paymob dashboard:
# https://abc123.ngrok.io/api/v1/payments/webhook/paymob
```

## 🧪 Testing Payment Flow

### 1. Test Deposit Calculation

```bash
# Test with cURL
curl -X POST http://localhost:4422/api/v1/payments/test-deposit \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-uuid",
    "orderTotal": 50000
  }'
```

### 2. Test Payment Creation

```typescript
const paymentResult = await paymentsService.createPayment({
  orderId: "test-order-id",
  userId: "test-user-id",
  amount: 5000,
  paymentType: "FULL",
  billingData: {
    firstName: "Test",
    lastName: "User",
    email: "test@example.com",
    phone: "+201234567890",
  },
});

console.log("Payment iframe:", paymentResult.iframeUrl);
// Embed this URL in iframe on frontend
```

### 3. Simulate Webhook

```bash
# Generate HMAC signature first, then:
curl -X POST http://localhost:4422/api/v1/payments/webhook/paymob \
  -H "Content-Type: application/json" \
  -d '{
    "obj": {
      "success": true,
      "amount_cents": 500000,
      "order": { "id": "test-order-123" },
      "id": "test-transaction-456"
    },
    "hmac": "calculated-hmac-signature"
  }'
```

## 📊 Admin Queries

### Get All Pending Deposits

```typescript
const pendingDeposits = await this.prisma.deposit.findMany({
  where: { status: "PENDING" },
  include: {
    order: true,
    user: { select: { name: true, email: true } },
  },
  orderBy: { expiresAt: "asc" },
});
```

### Get Platform Revenue

```typescript
const revenue = await this.ledgerService.getPlatformSummary();
console.log(`Total Commission: ${revenue.totalCommissions} EGP`);
console.log(`Net Revenue: ${revenue.netRevenue} EGP`);
```

### Get Recent Payments

```typescript
const recentPayments = await this.prisma.payment.findMany({
  where: { status: "SUCCESS" },
  include: {
    order: true,
    user: { select: { name: true, email: true } },
  },
  orderBy: { completedAt: "desc" },
  take: 20,
});
```

## 🛠️ Troubleshooting

### Webhook Not Received

1. Check Paymob dashboard webhook URL
2. Verify HMAC secret matches
3. Check server logs: `tail -f logs/application.log`
4. Use ngrok for local testing

### Payment Stuck in PENDING

1. Check webhook logs
2. Verify HMAC validation passed
3. Check Paymob transaction status
4. Manually update if needed:

```typescript
await this.paymentsService.handlePaymentSuccess({
  paymentId: "stuck-payment-id",
  paymobTransactionId: "transaction-id",
  paymobOrderId: "order-id",
});
```

### Deposit Not Auto-Cancelling

1. Check cron job is running: `GET /api/v1/health`
2. Manually trigger: `POST /api/v1/admin/run-deposit-cleanup`
3. Check deposit expiry dates

### Invoice Generation Failed

1. Check order has items
2. Verify order total is correct
3. Check uploads/invoices directory exists
4. Review logs for errors

## 📈 Monitoring

### Key Metrics to Track

```typescript
// Daily revenue
const today = await this.prisma.payment.aggregate({
  where: {
    status: "SUCCESS",
    completedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  },
  _sum: { amount: true },
});

// Pending deposits count
const pendingCount = await this.prisma.deposit.count({
  where: { status: "PENDING" },
  });
```

