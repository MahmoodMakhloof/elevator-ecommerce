# Custom Order Workflow - Quick Start Guide

## 🚀 What's New?

Your elevator e-commerce platform now has a complete custom order and payment workflow:

1. ✅ **Retry Payment:** Customers can retry failed payments from their order page
2. ✅ **Auto-Confirm Orders:** Orders automatically confirmed when deposit is paid (reserves stock)
3. ✅ **Admin Visibility:** Full deposit tracking and payment history in admin dashboard
4. ✅ **Better UX:** Clear payment status indicators and retry buttons

---

## 📋 Quick Test Guide

### Test 1: Complete Order Flow

1. **Client creates order** → Goes to checkout
2. **Redirects to Paymob** → Pays deposit
3. **Webhook confirms** → Order status changes to `CONFIRMED` automatically
4. **Check admin dashboard** → See deposit paid badge and details

### Test 2: Retry Failed Payment

1. **Client has pending/failed order** → Navigate to order details
2. **See "Pay Deposit" button** → Click to retry
3. **Redirects to Paymob** → Complete payment
4. **Returns to site** → Order confirmed

### Test 3: Admin Deposit View

1. **Login as admin** → Go to Orders
2. **Click any order** → View deposit information section
3. **See full details:**
   - Deposit amount, percentage, status
   - Remaining balance
   - Payment attempt history
   - Expiry date (if unpaid)

---

## 🔧 Configuration Required

### 1. Paymob Dashboard Settings

**IMPORTANT:** Set the Return URL in your Paymob integration:

```
Return URL: http://localhost:4422/api/v1/payments/callback/paymob
```

For production:

```
Return URL: https://your-domain.com/api/v1/payments/callback/paymob
```

### 2. Environment Variables (Already Set)

```bash
# Backend (.env)
PAYMOB_API_KEY=your_key
PAYMOB_IFRAME_ID=your_iframe_id
PAYMOB_INTEGRATION_ID=5413474  # Your active integration
PAYMOB_HMAC_SECRET=your_secret
FRONTEND_URL=http://localhost:3001

# Frontend (.env.local)
NEXT_PUBLIC_API_URL=http://localhost:4422/api/v1
```

---

## 🎯 User Experience Flow

### Customer Journey

#### 1. Checkout with Deposit

```
1. Customer adds items to cart (total > 20,000 EGP)
2. Goes to checkout → System calculates deposit requirement
3. Shows: "Deposit required: 3,000 EGP (15%)"
4. Clicks "Proceed to Payment"
5. Redirects to Paymob iframe
```

#### 2. Payment Success

```
1. Customer completes payment on Paymob
2. Paymob webhook confirms payment
3. Order status: PENDING → CONFIRMED (auto)
4. Payment status: PENDING → DEPOSIT_PAID
5. Customer redirected to success page
6. Email/notification sent (if configured)
```

#### 3. Payment Failed

```
1. Payment fails on Paymob
2. Customer returns to site
3. Sees order in "Orders" page with status "Payment Failed"
4. Big yellow warning box:
   "Payment Failed - Retry Required"
   "Pay 3,000 EGP deposit to reserve your order"
   [Pay Deposit Now Button]
5. Clicks button → Redirects to Paymob again
6. Can retry unlimited times before deposit expires
```

#### 4. Order Details Page (Pending Payment)

```
Customer sees:
┌─────────────────────────────────────────┐
│ ⚠️  Deposit Payment Pending             │
│                                         │
│ Pay 3,000 EGP deposit to reserve        │
│ your order                              │
│                                         │
│ Expires: Nov 30, 2025 11:59 PM          │
│                                         │
│ [💳 Pay Deposit (3,000 EGP)]            │
└─────────────────────────────────────────┘
```

### Admin Dashboard

#### Order Details View

```
Admin sees:
┌─────────────────────────────────────────┐
│ Order Information                       │
├─────────────────────────────────────────┤
│ Status: CONFIRMED                       │
│ Payment Status: DEPOSIT_PAID            │
│ ✓ Deposit Paid ← New badge              │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ Deposit Information          ← New Card │
├─────────────────────────────────────────┤
│ Required: Yes                           │
│ Status: PAID                            │
│ Amount: 3,000 EGP (15%)                 │
│ Total: 20,000 EGP                       │
│ Balance: 17,000 EGP                     │
│ Paid At: Nov 28, 2025 10:30 AM          │
│                                         │
│ Payment Attempts:                       │
│ • 3,000 EGP - Nov 28, 10:30 - SUCCESS  │
│ • 3,000 EGP - Nov 28, 10:15 - FAILED   │
└─────────────────────────────────────────┘
```

---

## 🧪 Testing Scenarios

### Scenario 1: Successful First-Time Payment

```bash
# 1. Create test order
curl -X POST http://localhost:4422/api/v1/orders \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{"itemId": "...", "quantity": 1, "price": 25000}],
    "shippingAddress": "123 Test St",
    "paymentMethod": "CARD",
    "startPayment": true,
    "billingData": {...}
  }'

# Expected:
# - Order created with status: PENDING
# - Payment created with status: PENDING
# - Returns: { iframeUrl: "https://accept.paymob.com/..." }

# 2. Customer pays on Paymob → Success

# 3. Check order status
curl http://localhost:4422/api/v1/orders/<orderId> \
  -H "Authorization: Bearer <token>"

# Expected:
# - status: CONFIRMED (auto-updated)
# - paymentStatus: DEPOSIT_PAID
# - depositPaid: true
# - deposit.status: PAID
```

### Scenario 2: Payment Fails, Customer Retries

```bash
# 1. Customer has failed payment
# Order status: PENDING
# Payment status: FAILED

# 2. Customer clicks "Pay Deposit" on order page
# Frontend calls:
curl -X POST http://localhost:4422/api/v1/payments/retry/<orderId> \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{ "billingData": {...} }'

# Expected:
# - New payment record created
# - Returns: { iframeUrl: "https://..." }

# 3. Customer completes payment → Success

# 4. Webhook updates order
# Expected:
# - Order.status: CONFIRMED
# - Order.paymentStatus: DEPOSIT_PAID
# - Order has 2 payment records (1 failed, 1 success)
```

### Scenario 3: Unauthorized Retry Attempt

```bash
# User A tries to retry payment for User B's order
curl -X POST http://localhost:4422/api/v1/payments/retry/<userB_orderId> \
  -H "Authorization: Bearer <userA_token>" \
  -d '{ "billingData": {...} }'

# Expected:
# - 403 Forbidden
# - Error: "You cannot retry payment for this order"
```

### Scenario 4: Retry Cancelled Order

```bash
# Admin cancelled order
# Order.status: CANCELLED

# Customer tries to retry
curl -X POST http://localhost:4422/api/v1/payments/retry/<orderId> \
  -H "Authorization: Bearer <token>" \
  -d '{ "billingData": {...} }'

# Expected:
# - 400 Bad Request
# - Error: "Cannot retry payment for cancelled order"
```

### Scenario 5: Retry Already Paid Order

```bash
# Order already paid
# Order.paymentStatus: DEPOSIT_PAID

# Customer tries to retry
curl -X POST http://localhost:4422/api/v1/payments/retry/<orderId> \
  -H "Authorization: Bearer <token>" \
  -d '{ "billingData": {...} }'

# Expected:
# - 400 Bad Request
# - Error: "Order payment already completed"
```

---

## 🔍 How to Verify Implementation

### Backend Verification

```bash
# 1. Check endpoint exists
curl http://localhost:4422/api/v1/payments/retry/test-id \
  -H "Authorization: Bearer <token>" \
  -X POST \
  -d '{"billingData": {}}'

# Should return 404 (order not found) or 403 (not authorized)
# NOT 404 route not found

# 2. Check order includes deposit
curl http://localhost:4422/api/v1/orders/<orderId> \
  -H "Authorization: Bearer <token>"

# Response should include:
# {
#   ...,
#   "deposit": { "amount": 4422, "status": "PAID", ... },
#   "payments": [{ "amount": 4422, "status": "SUCCESS", ... }]
# }
```

### Frontend Verification

```bash
# 1. Navigate to: http://localhost:3001/orders/<orderId>
# 2. If payment is PENDING/FAILED, you should see:
#    - Yellow warning box
#    - "Pay Deposit" button
# 3. If payment is PAID, button should NOT appear

# Admin: http://localhost:3002/dashboard/orders/<orderId>
# Should see "Deposit Information" card with full details
```

---

## 📊 Monitoring & Analytics

### Key Metrics to Track

- Payment success rate (first attempt)
- Payment retry success rate
- Average retries per order
- Deposit expiry cancellations
- Time from order creation to payment
- Deposit to full payment conversion

### Database Queries

#### Payment Success Rate

```sql
SELECT
  COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) * 100.0 / COUNT(*) as success_rate
FROM payments
WHERE createdAt > DATE_SUB(NOW(), INTERVAL 30 DAY);
```

#### Orders Requiring Retry

```sql
SELECT COUNT(*) as retry_needed
FROM orders
WHERE paymentStatus IN ('PENDING', 'FAILED')
  AND status != 'CANCELLED'
  AND createdAt > DATE_SUB(NOW(), INTERVAL 7 DAY);
```

#### Deposit Conversion Rate

```sql
SELECT
  COUNT(CASE WHEN depositPaid = TRUE THEN 1 END) * 100.0 / COUNT(*) as deposit_conversion
FROM orders
WHERE createdAt > DATE_SUB(NOW(), INTERVAL 30 DAY);
```

---

## 🐛 Troubleshooting

### Issue: Retry button not showing

**Check:**

- Order paymentStatus is PENDING or FAILED
- Frontend correctly reads `order.paymentStatus`
- User is logged in

**Fix:**

```typescript
// In order details page, verify:
const paymentStatus = order.paymentStatus || (order as any).paymentStatus;
console.log("Payment status:", paymentStatus);
```

### Issue: Order not auto-confirming

**Check:**

- Webhook is receiving payment success
- HMAC validation passing
- Payment type is "DEPOSIT"
- Order status is "PENDING"

**Debug:**

```bash
# Check webhook logs
grep "handlePaymentSuccess" backend/logs/*

# Verify order update
SELECT status, paymentStatus, depositPaid FROM orders WHERE id = '<orderId>';
```

### Issue: Retry fails with 403

**Check:**

- User token is valid
- User owns the order (userId matches)

**Debug:**

```typescript
// In retryPayment service method
console.log("Order userId:", order.userId);
console.log("Request userId:", userId);
```

### Issue: Deposit details not showing in admin

**Check:**

- Order query includes deposit relation
- Deposit record exists for order

**Debug:**

```sql
SELECT o.id, o.status, d.amount, d.status as deposit_status
FROM orders o
LEFT JOIN deposits d ON d.orderId = o.id
WHERE o.id = '<orderId>';
```

---

## 🚀 Next Steps

### Immediate (Before Launch)

1. ✅ Test retry payment flow end-to-end
2. ✅ Verify webhook updates order status correctly
3. ✅ Test admin deposit view with real data
4. ✅ Set Paymob Return URL in dashboard
5. ✅ Test on staging environment

### Short-term (Post-Launch)

1. Add email notifications for payment status
2. Implement SMS alerts for failed payments
3. Create payment history page for customers
4. Add admin "resend payment link" feature
5. Set up monitoring and alerts

### Long-term (Optimization)

1. Add real-time deposit countdown timer
2. Implement payment analytics dashboard
3. Add bulk order status updates for admin
4. Create automated deposit reminder system
5. Optimize retry success rates based on data

---

## 📞 Support

If you encounter any issues:

1. Check logs: `backend/logs/`
2. Review Paymob dashboard for transaction details
3. Verify environment variables are set correctly
4. Test with Paymob test cards
5. Refer to `CUSTOM_ORDER_WORKFLOW.md` for full documentation

---

**Last Updated:** November 28, 2025  
**Status:** ✅ Ready for Testing  
**Next Review:** After first production deployment
