# Module Audit Report: Delivery Notes & Returns

## Executive Summary

Delivery notes trigger order status changes and commission accrual, but the confirmation flow lacks caller authorization in the service layer and project-order commission is deferred outside the delivery-note transaction. The returns module enforces a state machine but allows duplicate commission reversals and duplicate stock restoration under concurrency. Returns can be created multiple times for the same items, on unpaid orders, and after the return window due to using `order.updatedAt`. These issues cause revenue leakage, inventory inflation, and fulfillment disputes.

## Architecture Review

- **DeliveryNote:** One per `SubOrder` or `ProjectOrder`; status `PENDING`/`CONFIRMED`/`REJECTED`.
- **Confirmation:** Vendor/client/admin confirms; auto-confirm cron after timeout.
- **Returns:** `ReturnRequest` + `ReturnRequestItem`; split by trader; state machine enforced.
- **Commission reversal:** Refund-only returns reverse commission proportionally.

## Business Logic Review

- Delivery note confirmation updates sub-order/project-order to `DELIVERED` and triggers commission.
- Returns allowed only on `DELIVERED` orders.
- Exchange returns are tracked but not fulfilled.

## Security Review

- `DeliveryNotesService.confirmDelivery` does not perform object-level authorization; relies on caller.
- Auto-confirm cron can confirm any pending note regardless of current order status.
- Returns do not verify `paymentStatus === PAID`.

## Performance Review

- Auto-confirm cron iterates all pending notes older than timeout.
- Returns analytics loads all returns in date range unbounded.

## Database Review

- `DeliveryNote.items` and `customerDetails` stored as JSON.
- `ReturnRequest` has `commissionReversedAt` marker but no DB constraint.
- All money fields `Float`.

## API Review

- Delivery note create/confirm/reject/list; auto-confirm cron.
- Return create/update-status/admin list/analytics.

## Code Quality Review

- HTML generation for delivery notes is large and inline; loads external CDN scripts in invoice iframe.
- Return analytics formula is meaningless.

## Production Risks

1. Unauthorized delivery confirmation triggers commission.
2. Commission accrual lost for project orders due to deferred transaction.
3. Duplicate commission reversal and stock restoration.
4. Multiple returns for same items.
5. Returns on unpaid COD orders.
6. Return window extended by any order update.

## Discovered Bugs

### Bug 1: confirmDelivery Does Not Authorize Caller
- **Severity:** High
- **Location:** `backend/src/delivery-notes/delivery-notes.service.ts:362-555`
- **Why:** Service accepts `confirmedBy` string and `confirmationType` without validating caller permissions.
- **Best solution:** Move `assertDeliveryNoteAccess` into `confirmDelivery` or require validated user.

### Bug 2: Project-Order Commission Deferred Outside Transaction
- **Severity:** Medium
- **Location:** `backend/src/delivery-notes/delivery-notes.service.ts:396-548`
- **Why:** Project-order commission accrual runs after delivery-note transaction commits.
- **Best solution:** Use saga/outbox pattern with pending job row.

### Bug 3: confirmDelivery Can Resurrect Cancelled Project Order
- **Severity:** High
- **Location:** `backend/src/delivery-notes/delivery-notes.service.ts:418-425`
- **Why:** Updates project order to `DELIVERED` regardless of current status.
- **Best solution:** Lock and re-read project order; reject if not `SHIPPED`.

### Bug 4: Duplicate Commission Reversal on Concurrent Completion
- **Severity:** Critical
- **Location:** `backend/src/returns/returns.service.ts:855-878`
- **Why:** `commissionReversedAt` guard based on stale read; no row lock.
- **Best solution:** Use `updateMany` with `commissionReversedAt: null` inside transaction.

### Bug 5: Duplicate Stock Restoration on Concurrent Completion
- **Severity:** Critical
- **Location:** `backend/src/returns/returns.service.ts:836-846,923-940`
- **Why:** `isFirstCompletion` decided from pre-update read.
- **Best solution:** Lock return row and perform stock restoration inside transaction.

### Bug 6: Commission Reversal Not Atomic with Return Completion
- **Severity:** Critical
- **Location:** `backend/src/returns/returns.service.ts:855-879`
- **Why:** Return status updated in one transaction, then `reverseCommissionForReturn` runs separately.
- **Best solution:** Move reversal inside status-update transaction.

### Bug 7: Reversing Invoiced Commission Then Paying Invoice Double-Collects
- **Severity:** Critical
- **Location:** `backend/src/commissions/commission.service.ts:615-706`; `backend/src/commissions/commission-invoice.service.ts:368-469`
- **Why:** Reversal leaves record `INVOICED`; invoice paid at original total.
- **Best solution:** Recompute invoice total net of reversals or issue credit note.

### Bug 8: Customer Can Return Same Items Multiple Times
- **Severity:** Critical
- **Location:** `backend/src/returns/returns.service.ts:154-429`
- **Why:** Only checks quantity against single request, not aggregate existing returns.
- **Best solution:** Aggregate already-requested/returned quantities per order item.

### Bug 9: Return Window Uses order.updatedAt
- **Severity:** High
- **Location:** `backend/src/returns/returns.service.ts:216-224`
- **Why:** Any post-delivery update resets `updatedAt`, extending window.
- **Best solution:** Use `order.deliveredAt` or latest `DeliveryNote.confirmedAt`.

### Bug 10: Returns Allowed on Unpaid Orders
- **Severity:** High
- **Location:** `backend/src/returns/returns.service.ts:200-224`
- **Why:** Only checks `order.status === DELIVERED`, not `paymentStatus === PAID`.
- **Best solution:** Reject returns on unpaid orders (except shipping-error if required).

### Bug 11: Stock Restoration Silent and Non-Atomic
- **Severity:** High
- **Location:** `backend/src/returns/returns.service.ts:923-940`
- **Why:** `updateMany` succeeds even if zero rows match; runs outside status transaction.
- **Best solution:** Check count and wrap in transaction.

### Bug 12: Returns Restore Stock to Wrong Supplier
- **Severity:** Medium
- **Location:** `backend/src/returns/returns.service.ts:929-932`
- **Why:** Uses `returnRequest.traderId` instead of supplier at stock decrement time.
- **Best solution:** Record original supplier on return.

### Bug 13: Exchange Returns Incomplete
- **Severity:** High
- **Location:** `backend/src/returns/returns.service.ts`
- **Why:** `exchangeItemId`/`exchangeQuantity` stored but no exchange order created.
- **Best solution:** Re-implement exchange fulfillment or remove exchange type.

### Bug 14: Return State Machine Too Permissive
- **Severity:** Medium
- **Location:** `backend/src/returns/returns.service.ts:24-32`
- **Why:** Allows `REQUESTED → APPROVED → COMPLETED` without `PROCESSING`.
- **Best solution:** Enforce `REQUESTED → UNDER_REVIEW → APPROVED → PROCESSING → COMPLETED`.

### Bug 15: Return Rate Formula Meaningless
- **Severity:** Medium
- **Location:** `backend/src/returns/returns.service.ts:745-748`
- **Why:** `totalReturns / (totalSales / 1000) * 100` is not a valid rate.
- **Best solution:** Use `totalReturns / totalPaidOrders * 100` or refunded value / sales value.

## Recommended Fixes

1. Add authorization to `confirmDelivery`.
2. Lock project order during delivery confirmation.
3. Make return completion + commission reversal + stock restoration atomic.
4. Aggregate return quantities per order item.
5. Use `deliveredAt` for return window; require `paymentStatus === PAID`.
6. Fix invoice/reversal double-collection.
7. Record original supplier for stock restoration.

## Priority

- P0: Duplicate reversal/restoration, multiple returns, unpaid returns.
- P1: Delivery authorization, wrong supplier restoration, return window.
- P2: Exchange fulfillment, state machine strictness, analytics formula.

## Estimated Fix Time

- Return atomicity + quantity checks: 1 week.
- Delivery authorization + project order locking: 3–4 days.
- Invoice/reversal interaction: 3–4 days.

## Confidence Level

High. Findings verified by direct code reads.
