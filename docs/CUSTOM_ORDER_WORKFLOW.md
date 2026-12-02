# Custom Order & Payment Workflow Implementation

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

## Overview

This document outlines the complete custom order and payment workflow implementation for the Elevator Spare Parts Marketplace.

## Workflow Summary

### 1. **Client Journey**

```
Cart → Checkout → Create Order → Navigate to Paymob → Payment Success/Failure → Return to Website
```

### 2. **Payment Success Flow**

- ✅ Webhook receives payment confirmation
- ✅ Order status automatically changes from `PENDING` to `CONFIRMED` (order is reserved)
- ✅ Payment status changes to `DEPOSIT_PAID` or `PAID`
- ✅ Deposit record updated with payment details
- ✅ Invoice and ledger entries created

### 3. **Payment Failure Flow**

- ✅ Client can retry payment from order details page
- ✅ "Pay Deposit" button shown for orders with `PENDING` or `FAILED` payment status
- ✅ Retry generates new Paymob payment link without creating duplicate order
- ✅ Previous failed attempts tracked in database

### 4. **Admin View**

- ✅ Full deposit information displayed (amount, percentage, status, expiry)
- ✅ Payment attempt history visible
- ✅ Clear indicator when deposit is paid and order is reserved
- ✅ Remaining balance calculation shown

---

## Implementation Details

### Backend Changes

#### 1. **New Endpoint: Retry Payment**

**File:** `backend/src/payments/payments.controller.ts`

```typescript
@Post("retry/:orderId")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
async retryPayment(
  @Param("orderId") orderId: string,
  @Req() req: any,
  @Body() body: { billingData: any },
)
```

**Features:**

- Validates user owns the order
- Checks order is eligible for retry (not cancelled, not already paid, not expired)
- Generates new Paymob payment link for existing order
- Returns iframe URL for payment

#### 2. **Retry Payment Service Method**

**File:** `backend/src/payments/payments.service.ts`

**Method:** `retryPayment()`

**Validations:**

- ✅ Order exists
- ✅ User authorization (owns the order)
- ✅ Order not cancelled
- ✅ Payment not already completed
- ✅ Deposit not expired

**Behavior:**

- Determines correct payment amount (deposit vs. full)
- Creates new payment record
- Generates Paymob payment link
- Logs retry attempt

#### 3. **Auto-Confirm Orders on Deposit Payment**

**File:** `backend/src/payments/payments.service.ts`

**Modified:** `handlePaymentSuccess()`

**Change:**

```typescript
await tx.order.update({
  where: { id: payment.orderId },
  data: {
    paymentStatus: payment.paymentType === "FULL" ? "PAID" : "DEPOSIT_PAID",
    // Auto-confirm order when deposit is paid (reserves the order)
    status:
      payment.paymentType === "DEPOSIT" && payment.order.status === "PENDING"
        ? "CONFIRMED"
        : payment.order.status,
  },
});
```

**Result:** Orders automatically move to `CONFIRMED` status when deposit is paid, reserving inventory.

#### 4. **Enhanced Order Query**

**File:** `backend/src/orders/orders.service.ts`

**Modified:** `findOne()` method

**Added includes:**

```typescript
include: {
  user: { ... },
  deposit: true,  // ✅ Include deposit information
  payments: {     // ✅ Include all payment attempts
    orderBy: { createdAt: "desc" },
  },
  orderItems: { ... },
}
```

---

### Frontend Changes

#### 1. **Client Order Details Page - Retry Payment UI**

**File:** `frontend-client/app/orders/[id]/page.tsx`

**Features Added:**

- ✅ Import statements for toast notifications and icons
- ✅ State management for retry button loading state
- ✅ Payment status detection from order data
- ✅ Deposit information extraction
- ✅ `handleRetryPayment()` function with billing data preparation
- ✅ Conditional retry payment section (only shows for PENDING/FAILED)
- ✅ Visual warning banner with payment status
- ✅ Deposit expiry countdown display
- ✅ Prominent "Pay Deposit" button with amount

**UI Components:**

```tsx
{
  /* Retry Payment Section */
}
{
  (paymentStatus === "PENDING" || paymentStatus === "FAILED") && (
    <Card className="border-yellow-200 dark:border-yellow-900">
      <CardContent className="pt-6">
        {/* Warning Banner */}
        <div className="rounded-lg bg-yellow-50 dark:bg-yellow-900/20 p-4 mb-4">
          <AlertCircle /> Payment Failed/Pending Message
        </div>

        {/* Pay Now Button */}
        <Button onClick={handleRetryPayment} disabled={isRetrying}>
          Pay Deposit ({amount})
        </Button>
      </CardContent>
    </Card>
  );
}
```

#### 2. **Admin Order Details Page - Deposit Information**

**File:** `frontend-admin/app/dashboard/orders/[id]/page.tsx`

**Features Added:**

- ✅ "Deposit Paid" badge in order information card
- ✅ Complete deposit information section showing:
  - Deposit required (Yes/No)
  - Deposit status badge (PAID/EXPIRED/PENDING)
  - Deposit amount with percentage
  - Order total
  - Remaining balance calculation
  - Paid at timestamp (if paid)
  - Expires at timestamp (if unpaid)
- ✅ Payment attempts history with:
  - Amount
  - Timestamp
  - Status badge (SUCCESS/FAILED/PENDING)

**UI Components:**

```tsx
{
  /* Deposit Details Section */
}
{
  (order as any).deposit && (
    <Card className="border-2 shadow-lg">
      <CardHeader>
        <CardTitle>Deposit Information</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Grid of deposit details */}
        {/* Payment attempts history */}
      </CardContent>
    </Card>
  );
}
```

#### 3. **API Client Method**

**File:** `frontend-client/lib/api/client.ts`

**Added:**

```typescript
async retryPayment(orderId: string, billingData: any) {
  const response = await this.client.post(`/payments/retry/${orderId}`, {
    billingData,
  });
  return response.data;
}
```

---

## Key Features

### ✅ Retry Payment Functionality

- Clients can retry failed payments without creating new orders
- Generates new Paymob payment link for existing order
- Tracks retry attempts in database
- Validates order eligibility before allowing retry

### ✅ Auto-Confirm on Deposit Payment

- Order status automatically changes to `CONFIRMED` when deposit is paid
- Reserves inventory immediately upon deposit payment
- Prevents stock issues and ensures order fulfillment

### ✅ Comprehensive Admin Visibility

- Full deposit breakdown (amount, percentage, total, balance)
- Payment attempt history with status
- Deposit expiry tracking
- Clear visual indicators for payment status

### ✅ User Experience Enhancements

- Clear payment failure notifications
- Prominent retry button on order page
- Deposit expiry countdown
- Visual warning banners
- Loading states during retry

### ✅ Security & Validation

- User authorization checks (can only retry own orders)
- Order status validation (no retry for cancelled/paid orders)
- Deposit expiry validation
- Prevents duplicate orders

---

## Additional Customizations (Recommended for Future)

### 1. **Email Notifications**

- Send email when payment fails with retry link
- Send confirmation email when deposit is paid
- Send reminder before deposit expires

### 2. **SMS Alerts**

- SMS notification for payment status
- SMS reminder for expiring deposits

### 3. **Admin Actions**

- "Resend Payment Link" button for admin
- Manual deposit bypass for trusted customers
- Bulk order status updates

### 4. **Analytics Dashboard**

- Track payment success/failure rates
- Monitor deposit conversion rates
- Analyze retry effectiveness

### 5. **Payment History Page**

- Dedicated page showing all payment attempts
- Filter by status, date, amount
- Export payment history

### 6. **Deposit Expiry Countdown**

- Real-time countdown timer on order page
- Visual urgency indicators (red when < 24 hours)
- Push notifications before expiry

---

## Testing Checklist

### Backend Tests

- [ ] Retry payment with valid order
- [ ] Retry payment with invalid order ID
- [ ] Retry payment as different user (should fail)
- [ ] Retry payment for cancelled order (should fail)
- [ ] Retry payment for already paid order (should fail)
- [ ] Retry payment for expired deposit (should fail)
- [ ] Webhook updates order status to CONFIRMED
- [ ] Order query includes deposit and payments

### Frontend Tests

- [ ] Retry button shows for PENDING/FAILED orders
- [ ] Retry button hidden for PAID/CONFIRMED orders
- [ ] Retry button redirects to Paymob
- [ ] Admin sees deposit details
- [ ] Admin sees payment attempts
- [ ] Client sees deposit expiry warning
- [ ] Loading states work correctly

### Integration Tests

- [ ] End-to-end payment retry flow
- [ ] Webhook → Order confirmation flow
- [ ] Multiple retry attempts tracked
- [ ] Payment success updates all records correctly

---

## Database Schema Notes

### Payment Model

- `status`: PENDING, SUCCESS, FAILED, REFUNDED
- `paymentType`: FULL, DEPOSIT, REMAINING
- `orderId`: Foreign key to Order

### Deposit Model

- `status`: PENDING, PAID, EXPIRED, CANCELLED
- `amount`: Calculated deposit amount
- `percentage`: Deposit percentage (10, 15, 20, 30)
- `expiresAt`: Expiry timestamp
- `paidAt`: Payment timestamp

### Order Model

- `status`: PENDING, CONFIRMED, SHIPPED, DELIVERED, CANCELLED
- `paymentStatus`: PENDING, DEPOSIT_PAID, PAID, FAILED, REFUNDED
- `depositPaid`: Boolean flag
- `depositAmount`: Actual deposit paid

---

## API Endpoints

### Retry Payment

```
POST /api/v1/payments/retry/:orderId
Headers: Authorization: Bearer <token>
Body: { billingData: { firstName, lastName, email, phone, ... } }
Response: { iframeUrl: "https://...", paymentId: "..." }
```

### Get Order (with deposit & payments)

```
GET /api/v1/orders/:id
Headers: Authorization: Bearer <token>
Response: {
  id, status, paymentStatus, total,
  deposit: { amount, percentage, status, expiresAt, paidAt, ... },
  payments: [{ id, amount, status, createdAt, ... }],
  ...
}
```

---

## Configuration

### Environment Variables

```bash
# Backend
PAYMOB_API_KEY=your_api_key
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_INTEGRATION_ID=your_integration_id
PAYMOB_HMAC_SECRET=your_hmac_secret
FRONTEND_URL=http://localhost:3001

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:4422/api/v1
```

### Paymob Setup

1. Set Return URL to: `http://localhost:4422/api/v1/payments/callback/paymob`
2. Enable webhook to: `http://localhost:4422/api/v1/webhooks/paymob`
3. Configure HMAC secret in environment

---

## Status

### ✅ Implemented

- Retry payment backend endpoint
- Retry payment service logic
- Auto-confirm orders on deposit payment
- Client retry payment UI
- Admin deposit details view
- Enhanced order queries with deposit/payments
- Frontend API client method

### 🚧 Pending (Optional)

- Email notifications
- SMS alerts
- Admin resend payment link
- Analytics dashboard
- Payment history page
- Real-time deposit countdown

---

## Deployment Notes

1. **Database Migration:** No schema changes required (using existing models)
2. **Backend Deployment:** Deploy updated PaymentsService and OrdersService
3. **Frontend Deployment:** Deploy updated client and admin pages
4. **Environment Variables:** Ensure all Paymob credentials are set
5. **Testing:** Test retry flow in staging before production
6. **Monitoring:** Monitor payment success rates and retry effectiveness

---

## Support & Maintenance

### Common Issues

- **Retry button not showing:** Check paymentStatus field in order data
- **Retry fails:** Verify user authorization and order eligibility
- **Deposit not auto-confirming:** Check webhook HMAC validation
- **Admin can't see deposit:** Ensure order query includes deposit relation

### Monitoring

- Track retry payment success rate
- Monitor deposit expiry cancellations
- Watch for failed webhook deliveries
- Alert on unusual payment patterns

---

**Implementation Date:** November 28, 2025  
**Version:** 1.0  
**Status:** ✅ Complete & Ready for Testing
