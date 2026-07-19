# Module Audit Report: Payments, Wallet & Paymob

## Executive Summary

The payments layer has a functional Paymob integration, but the webhook accepts forged callbacks because HMAC verification is stubbed out and the paid amount is not validated. Wallet top-ups can be overwritten from `CONFIRMED` to `CANCELLED` due to missing row locks. Manual wallet credits are not idempotent and allow `reason: TOPUP`, creating a path to generate money without a corresponding bank receipt. All monetary values are `Float`. These issues allow an attacker to obtain goods without paying and an insider to create unbacked wallet balances.

## Architecture Review

- **Payment gateway:** Paymob (iframe + server-to-server callback).
- **Wallet:** Customer wallet with ledger (`WalletTransaction`) and top-up request flow (`WalletTopup`).
- **Card payments:** `PaymentTransaction` records Paymob order/transaction IDs.
- **COD deposit guard:** Large COD orders require an admin-confirmed deposit.
- **Manual entries:** FINANCE/ADMIN users can credit/debit wallets.

## Business Logic Review

- Paymob `createPayment` registers an order and payment key, then creates a local `PaymentTransaction`.
- `handleWebhook` updates order to `PAID` and releases fulfillment.
- Wallet top-ups go `PENDING → RECEIPT_SUBMITTED → CONFIRMED/REJECTED/CANCELLED`.
- Manual credits/debits bypass the top-up receipt flow.

## Security Review

- **Critical:** Webhook HMAC verification not implemented.
- **Critical:** Webhook does not verify `amount_cents`.
- **Critical:** `cancelTopup`/`rejectTopup` can overwrite a confirmed top-up.
- **High:** Manual credit allows `reason: TOPUP` with arbitrary amount.
- **High:** Manual credit/debit not idempotent.
- **Medium:** `PaymentTransaction.status` is `String`, not enum.
- **Medium:** Multiple pending payment intents can be created per order.

## Performance Review

- `createPayment` makes 3 sequential HTTP calls to Paymob; no timeout observed in `authenticate`/`registerOrder`/`requestPaymentKey`.
- Wallet reconciliation loads all transactions; acceptable for small wallets but unbounded.

## Database Review

- `CustomerWallet.balance`, `WalletTransaction.amount`, `WalletTopup.amount` are `Float`.
- `PaymentTransaction.paymobTransactionId` has index but not unique.
- `WalletTransaction.topupId` is `@unique` nullable.
- No DB constraints preventing negative wallet balances.

## API Review

- `POST /payments/paymob`, `POST /payments/paymob/callback`.
- `POST /wallet/topups`, `POST /wallet/topups/:id/submit-receipt`, `POST /wallet/topups/:id/cancel`.
- Admin: `POST /admin/wallet/:userId/credit`, `POST /admin/wallet/:userId/debit`, `POST /admin/wallet/topups/:id/confirm`, `POST /admin/wallet/topups/:id/reject`.

## Code Quality Review

- `WalletService.applyEntryTx` uses raw `SELECT ... FOR UPDATE` for wallet balance — good pattern.
- `confirmTopup` locks the top-up row — good.
- `cancelTopup`/`rejectTopup` do not lock or use conditional updates — inconsistent.

## Production Risks

1. Fake Paymob callbacks mark orders paid for free.
2. Amount mismatch callbacks fulfill underpaid orders.
3. Confirmed top-ups can be reverted to cancelled.
4. Manual credits create money without receipts.
5. Duplicate manual entries via retries.
6. Multiple pending Paymob intents cause reconciliation confusion.

## Discovered Bugs

### Bug 1: Paymob Webhook Accepts Forged Callbacks
- **Severity:** Critical
- **Location:** `backend/src/payments/paymob.service.ts:137-227` (esp. 153-160); `backend/src/payments/paymob.controller.ts:66-73`
- **Why:** Controller reads `x-paymob-signature` header but service never compares it. `buildHmacString` only logs length.
- **Reproduce:** `curl -X POST .../payments/paymob/callback -d '{"obj":{"success":true,"amount_cents":1,"order":{"merchant_order_id":"<unpaid-order-id>"}}}'`
- **Root cause:** HMAC verification treated as optional and never implemented.
- **Best solution:** Compute HMAC-SHA512 over exact Paymob fields and use `crypto.timingSafeEqual`. Require `PAYMOB_HMAC_SECRET`.
- **Code changes:**
  ```ts
  async handleWebhook(payload: any, signature?: string) {
    const obj = payload?.obj;
    if (!obj) throw new BadRequestException('Missing Paymob callback object');
    if (!signature || !this.hmacSecret) throw new UnauthorizedException('Missing signature/HMAC secret');
    const expected = crypto.createHmac('sha512', this.hmacSecret).update(this.buildHmacString(obj)).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
      throw new UnauthorizedException('Invalid Paymob signature');
    }
    // ...existing logic
  }
  ```

### Bug 2: Webhook Does Not Verify Paid Amount
- **Severity:** High
- **Location:** `backend/src/payments/paymob.service.ts:175-186`
- **Why:** `obj.amount_cents` is not compared against `order.total` or stored `PaymentTransaction.amountCents`. An attacker can pay 0.01 EGP for a 100,000 EGP order.
- **Reproduce:** Send callback with `amount_cents: 1` for high-value order.
- **Root cause:** No amount reconciliation.
- **Best solution:** Lock payment intent and verify equality.
- **Code changes:**
  ```ts
  const paymentTx = await tx.paymentTransaction.findFirst({ where: { orderId: order.id, status: 'PENDING' } });
  if (!paymentTx) throw new BadRequestException('No pending payment intent');
  if (obj.amount_cents !== paymentTx.amountCents) throw new BadRequestException('Amount mismatch');
  if (obj.amount_cents !== Math.round(order.total * 100)) throw new BadRequestException('Amount mismatch');
  ```

### Bug 3: Confirmed Top-Up Can Be Overwritten as Cancelled/Rejected
- **Severity:** Critical
- **Location:** `backend/src/wallet/wallet-topup.service.ts:53-58,97-107`
- **Why:** `cancelTopup`/`rejectTopup` read status without row lock and perform unconditional update. A confirm transaction can commit between the read and the update, and the cancel update then overwrites `CONFIRMED` to `CANCELLED`.
- **Reproduce:** Send confirm and cancel requests simultaneously for same top-up.
- **Root cause:** No lock/conditional update.
- **Best solution:** Use `updateMany` with status-in allowed set.
- **Code changes:**
  ```ts
  const { count } = await this.prisma.walletTopup.updateMany({
    where: { id: topupId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
    data: { status: 'CANCELLED' },
  });
  if (count === 0) throw new BadRequestException('Top-up is no longer cancellable');
  ```

### Bug 4: Manual Wallet Credit Allows reason: TOPUP
- **Severity:** High
- **Location:** `backend/src/wallet/wallet-admin.controller.ts:50-66`; `backend/src/wallet/wallet.service.ts:91-94`; `backend/src/wallet/dto/wallet.dto.ts:26-41`
- **Why:** `ManualEntryDto.reason` accepts any `WalletEntryReason`, including `TOPUP`. FINANCE/ADMIN can credit a wallet without a bank receipt.
- **Reproduce:** `POST /admin/wallet/<userId>/credit { "amount": 1000000, "reason": "TOPUP" }`.
- **Root cause:** No restriction on manual credit reasons.
- **Best solution:** Exclude `TOPUP` from manual credit reasons; add amount ceiling and dual approval.

### Bug 5: Manual Credit/Debit Not Idempotent
- **Severity:** High
- **Location:** `backend/src/wallet/wallet-admin.controller.ts:50-66`; `backend/src/wallet/wallet.service.ts:91-99`
- **Why:** No idempotency key; network retries or double-clicks create duplicate ledger entries.
- **Reproduce:** Send two rapid identical credit requests; balance incremented twice.
- **Root cause:** No idempotency mechanism.
- **Best solution:** Require `idempotencyKey`, store with unique constraint.

### Bug 6: Top-Ups Can Be Confirmed Without Receipt
- **Severity:** Medium
- **Location:** `backend/src/wallet/wallet-topup.service.ts:68-95`
- **Why:** `confirmTopup` accepts `PENDING` status and does not require `proofImageUrl`.
- **Reproduce:** Create PENDING top-up, call confirm; wallet credited with no evidence.
- **Root cause:** Status check too permissive.
- **Best solution:** Require `status === 'RECEIPT_SUBMITTED'` and non-empty `proofImageUrl`.

### Bug 7: Multiple Paymob Payment Intents Per Order
- **Severity:** Medium
- **Location:** `backend/src/payments/paymob.service.ts:77-131,204-214`
- **Why:** `createPayment` only checks `paymentStatus !== PAID` and creates a new `PaymentTransaction` each time. Webhook's `updateMany` can mark multiple intents PAID with one `paymobTransactionId`.
- **Reproduce:** Call `POST /payments/paymob` twice for same order; complete one payment.
- **Root cause:** No single-active-intent invariant.
- **Best solution:** Reject creation if a `PENDING` intent exists for the order.

### Bug 8: PaymentTransaction.paymobTransactionId Not Unique
- **Severity:** Low
- **Location:** `backend/prisma/schema.prisma:2120`
- **Why:** Same Paymob transaction ID can be stored multiple times.
- **Root cause:** Index but no unique constraint.
- **Best solution:** Add `@unique`.

### Bug 9: Wallet Mutations Lack Audit Logs/Notifications
- **Severity:** Medium
- **Location:** `backend/src/wallet/wallet.service.ts:67-80`
- **Why:** No `ActivityLog` or customer notification after wallet entry.
- **Root cause:** Missing side effects.
- **Best solution:** Fire async audit log and notification.

### Bug 10: PaymentTransaction Status Inconsistency
- **Severity:** Low
- **Location:** `backend/src/payments/paymob.service.ts:368`; `backend/prisma/schema.prisma:2123`
- **Why:** Cron sets status to `"CANCELED"` while documented states are `PENDING | PAID | FAILED`.
- **Root cause:** String status without enum.
- **Best solution:** Introduce `PaymentTransactionStatus` enum.

### Bug 11: Local Payment Transaction ID Uses Math.random
- **Severity:** Low
- **Location:** `backend/src/payments/paymob.service.ts:107-109`
- **Why:** `ptx-${Date.now()}-${Math.random()}` is not guaranteed unique and inconsistent with UUID strategy.
- **Root cause:** Manual ID generation.
- **Best solution:** Use `randomUUID()` from `crypto` or let Prisma assign UUID.

## Recommended Fixes

1. Implement Paymob HMAC verification.
2. Verify callback amount against order/payment intent.
3. Make top-up cancel/reject atomic and conditional.
4. Restrict manual credit reasons and add idempotency.
5. Require receipt before confirming top-up.
6. Enforce one pending payment intent per order.
7. Add `PaymentTransactionStatus` enum and unique `paymobTransactionId`.
8. Emit audit logs/notifications for wallet mutations.

## Priority

- P0: Paymob HMAC + amount verification, top-up race.
- P1: Manual credit restrictions + idempotency.
- P2: Payment intent uniqueness, status enum, audit logging.

## Estimated Fix Time

- Paymob webhook security: 2–3 days.
- Wallet top-up atomicity: 2 days.
- Manual credit controls: 2–3 days.

## Confidence Level

High. Findings verified by direct code reads.
