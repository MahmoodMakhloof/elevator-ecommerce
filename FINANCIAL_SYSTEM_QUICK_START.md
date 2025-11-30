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

// Failed payments (last 7 days)
const failedPayments = await this.prisma.payment.count({
  where: {
    status: "FAILED",
    createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
  },
});
```

## 🔒 Security Best Practices

1. **Never expose HMAC secret**

   - Keep in `.env` file
   - Never commit to git
   - Use different keys for dev/prod

2. **Validate all webhooks**

   - Always check HMAC signature
   - Verify order exists
   - Check for duplicate processing

3. **Use HTTPS in production**

   - Paymob requires HTTPS for webhooks
   - Use SSL certificate

4. **Audit ledger regularly**
   ```typescript
   const auditResults = await Promise.all(
     userIds.map((id) => this.ledgerService.auditUserLedger(id))
   );
   const tamperedUsers = auditResults.filter((r) => r.tampered > 0);
   ```

## 📞 Support

- **Paymob Docs:** https://docs.paymob.com/
- **Paymob Support:** support@paymob.com
- **API Reference:** See `FINANCIAL_SYSTEM_IMPLEMENTATION.md`

---

**Last Updated:** November 27, 2024
