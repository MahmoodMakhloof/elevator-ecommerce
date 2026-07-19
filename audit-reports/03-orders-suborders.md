# Module Audit Report: Orders, SubOrders & Fulfillment

## Executive Summary

The order lifecycle has the right high-level concepts (deposit guards, supplier grouping, sub-order assignment) but critical gaps in atomicity, money precision, and stock reservation. Orders can be created without reserving stock, sub-order creation happens outside the order transaction, and money is rounded to whole EGP. Concurrent order acceptance in the RFQ path can create duplicate project orders. Without fixing these, the platform will oversell, lose orders to 500s under load, and produce incorrect financial records.

## Architecture Review

- **Order creation:** `OrdersService.create()` groups items by supplier via `planSuppliersForOrder`, locks listings, re-checks stock, creates the `Order` and `OrderItem`s in a transaction.
- **Fulfillment release:** For non-deposit/non-card orders, `SubOrdersService.createSubOrdersForOrder()` runs **after** the order transaction.
- **Stock lifecycle:** Stock is checked but not reserved; decrement happens later in `assignSubOrderToTrader`.
- **Payment gating:** Card orders and deposit-held orders stay in `PENDING` until payment/deposit confirmation.

## Business Logic Review

- COD cap/deposit logic is present and reasonable.
- Client-supplied shipping cost is ignored — good.
- Loyalty discount is capped by margin — good.
- Order number generation uses `Date.now()` + `Math.random()` — not unique-safe.
- Money is rounded to integer EGP, losing piastres.

## Security Review

- `findAll`/`findOne` filter by `userId`/`traderId` but need review for admin/customer boundaries.
- `manuallyAssignTrader` checks ownership but uses gross stock only.
- No authorization check on `settleDeposit` other than admin controller guard (assumed).

## Performance Review

- `findAll` includes deep nested relations (`supplierListings.supplier.user`) causing heavy response payloads.
- `planSuppliersForOrder` reads all listings into memory.
- No caching of section/service lookups.

## Database Review

- `Order.total`, `OrderItem.price`, `SubOrder.total` are `Float`.
- `OrderItem @@unique([orderId, itemId])` with nullable `itemId` is fragile.
- No `CHECK` constraints on quantities or prices.

## API Review

- `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, admin deposit settlement.
- Status update endpoints need stronger state-machine validation.

## Code Quality Review

- Heavy use of `any` in sub-order grouping.
- Mixed Arabic/English log messages.
- Dead code branches (`if (false && ...)`).

## Production Risks

1. Order number collisions.
2. No stock reservation at checkout → overselling.
3. Sub-order creation outside order transaction → orphaned orders.
4. Integer EGP rounding → financial discrepancy.
5. Race conditions in manual assignment and fallback cron.
6. RFQ `acceptOffer` can create duplicate project orders.

## Discovered Bugs

### Bug 1: No Stock Reservation at Checkout
- **Severity:** Critical
- **Location:** `backend/src/orders/orders.service.ts:245-281,361`; `backend/src/sub-orders/sub-orders.service.ts:49-181`; `backend/src/pricing-engine/pricing-engine.service.ts:215`
- **Why:** Checkout checks gross stock and locks listings briefly, but never increments `reservedStock`. Real decrement happens later in `assignSubOrderToTrader`. For card/deposit orders the delay can be minutes/hours; multiple confirmed orders can compete for the same physical units.
- **Reproduce:** Item A has stock=1. Two customers place card orders simultaneously; both succeed. First paid order decrements stock to 0; second is stuck paid-but-unfulfillable.
- **Root cause:** Reservation lifecycle not modeled.
- **Best solution:** Reserve at order creation, decrement on assignment/acceptance, release on cancellation/refund/timeout.
- **Code changes:**
  ```ts
  // Inside orders.service.ts create() transaction
  await tx.supplierListing.updateMany({
    where: { itemId, supplierId, stock: { gte: qty } },
    data: { reservedStock: { increment: qty } },
  });
  ```

### Bug 2: SubOrder Creation Not Transactional with Order
- **Severity:** Critical
- **Location:** `backend/src/orders/orders.service.ts:337-359`
- **Why:** `createSubOrdersForOrder` is called after the order transaction commits. If it fails, the order exists without sub-orders. The catch-and-log pattern masks the failure.
- **Reproduce:** Cause `createSubOrdersForOrder` to throw after order creation.
- **Root cause:** Fulfillment not part of the order creation transaction.
- **Best solution:** Either include sub-order creation in the same transaction or implement a reliable saga/outbox with retry.

### Bug 3: Order Number Collisions
- **Severity:** High
- **Location:** `backend/src/orders/orders.service.ts:237`
- **Why:** `ORD-${Date.now()}-${Math.random()}` can collide under high concurrency. The `@unique` constraint on `orderNumber` will throw P2002 and the customer gets a 500.
- **Reproduce:** Fire many concurrent order creations.
- **Root cause:** Non-atomic sequence generation.
- **Best solution:** Use atomic counter table or `retryOnUniqueCollision` helper.

### Bug 4: Money Rounded to Integer EGP
- **Severity:** High
- **Location:** `backend/src/orders/orders.service.ts:108,160,216,225`; many places in `sub-orders.service.ts`
- **Why:** `Math.round` to integer loses piastres (0.01 EGP). Order totals, sub-order totals, and margins will not match invoices.
- **Reproduce:** Create an order with fractional prices; observe integer totals.
- **Root cause:** Schema Float + integer rounding convention.
- **Best solution:** Use Decimal and standard `round2` (2 decimals) consistently.

### Bug 5: Manual Assignment Over-Reserves
- **Severity:** High
- **Location:** `backend/src/orders/orders.service.ts:1204-1368` (esp. 1308-1355)
- **Why:** Availability check uses `(listing.stock || 0) < quantity`, ignoring `reservedStock`. Multiple manual assignments can reserve the same unit.
- **Reproduce:** Listing stock=5, reservedStock=5; admin manually assigns qty=3; reservation succeeds → reservedStock=8.
- **Root cause:** Effective availability not used.
- **Best solution:** Check `stock - reservedStock` and wrap unreserve+reserve in transaction.

### Bug 6: Supplier Accept/Reject Non-Atomic
- **Severity:** High
- **Location:** `backend/src/supplier-orders/supplier-orders.service.ts:222-330,335-563`
- **Why:** Status updated first, then stock updated separately without transaction or `gte` guard.
- **Reproduce:** Two traders accept different pending assignments for same item concurrently; both status updates succeed, then both decrement stock without floor.
- **Root cause:** State change and inventory change not atomic.
- **Best solution:** Wrap status + stock in transaction with guarded `updateMany`.

### Bug 7: Timeout Fallback Cron Reserves Stock Non-Atomically
- **Severity:** High
- **Location:** `backend/src/services/score-recalc-cron.service.ts:46-149`
- **Why:** Marks timeout, decrements old supplier reservedStock, creates new assignment, increments new supplier reservedStock — none transactional, no `gte` guard.
- **Reproduce:** Two timed-out assignments for same item run concurrently; reservedStock becomes negative.
- **Root cause:** Reservations managed outside assignment creation transaction.
- **Best solution:** Wrap in transaction with `FOR UPDATE` and guarded updates.

### Bug 8: Order Planner Reads Stock Outside Transaction
- **Severity:** High
- **Location:** `backend/src/orders/orders.service.ts:664-877`; `backend/src/sub-orders/sub-orders.service.ts:3613-3773,3338-3475`
- **Why:** Plans supplier grouping, then later decrements stock. No atomic reservation bridge.
- **Reproduce:** Plan selects supplier S; another order consumes S's stock before assignment.
- **Root cause:** Planning and inventory mutation decoupled.
- **Best solution:** Move planning inside checkout transaction and reserve immediately.

### Bug 9: RFQ acceptOffer Race → Duplicate Awards
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:786-990` (esp. 815)
- **Why:** Guard `projectOrders.length > 0` is checked outside the transaction. Two concurrent acceptances both see zero project orders and create multiple awards.
- **Reproduce:** Two concurrent `POST /projects/:id/accept-offer` requests.
- **Root cause:** TOCTOU between read-time guard and write-time state.
- **Best solution:** Lock project row with `FOR UPDATE` and re-check inside transaction.

### Bug 10: Project Order Number Collisions
- **Severity:** High
- **Location:** `backend/src/projects/projects.service.ts:883-907`
- **Why:** `prisma.projectOrder.count()` used to derive sequence; concurrent acceptances compute same number.
- **Reproduce:** Concurrent acceptOffer calls.
- **Root cause:** Read-max-then-increment pattern.
- **Best solution:** Atomic sequence table or retry on unique collision.

### Bug 11: Project Orders Created Without Stock Reservation
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:860-878,909-939`; `backend/src/projects/offers.service.ts:107-120`
- **Why:** Stock is checked but not reserved/decremented when project orders are created.
- **Reproduce:** Accept offers for same item from multiple projects simultaneously.
- **Root cause:** No reservation lifecycle in RFQ.
- **Best solution:** Inside acceptOffer transaction, lock listings with `FOR UPDATE`, verify effective stock, and decrement/reserve.

### Bug 12: Project Status Machine Missing
- **Severity:** Medium
- **Location:** `backend/src/projects/projects.service.ts`, `backend/src/projects/offers.service.ts`
- **Why:** `PENDING_QUOTES` and `QUOTED` statuses defined but never used; project jumps from `DRAFT` to `ORDERED`.
- **Reproduce:** Inspect project status after generating offers.
- **Root cause:** Status transitions not implemented.
- **Best solution:** Set `PENDING_QUOTES`/`QUOTED` and validate transitions.

### Bug 13: Post-Award Project/BOM Mutation Allowed
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:134-186,188-201,203-375,402-418`
- **Why:** `update`, `remove`, `addBomItem`, `updateBomItem`, `removeBomItem`, `unconfirmBom` do not check `status`. Customer can delete active project orders or mutate BOM after award.
- **Reproduce:** Award project, then PATCH/DELETE it.
- **Root cause:** Missing state guards.
- **Best solution:** Reject mutations if `status === 'ORDERED'` or project orders exist.

### Bug 14: Project Order Cancellation Does Not Revert Parent Status
- **Severity:** Medium
- **Location:** `backend/src/projects/project-orders.service.ts:257-333,347-403`
- **Why:** When last project order is cancelled, parent `Project` remains `ORDERED`.
- **Root cause:** No cascade status update.
- **Best solution:** After cancellation, check remaining active project orders and update project status.

## Recommended Fixes

1. Implement stock reservation lifecycle at checkout.
2. Generate order numbers atomically.
3. Move sub-order creation into order transaction or use outbox saga.
4. Use Decimal for all money.
5. Lock project rows during acceptOffer and reserve stock.
6. Add status guards to project/BOM mutations.
7. Make supplier accept/reject and timeout cron atomic.

## Priority

- P0: Stock reservation, acceptOffer race, post-award mutation.
- P1: Order number collisions, money precision, manual assignment over-reserve.
- P2: Project status machine, cancellation status revert.

## Estimated Fix Time

- Stock reservation lifecycle: 1.5–2 weeks.
- Order/RFQ atomicity fixes: 1 week.
- Money precision migration: 2–3 weeks (cross-cutting).

## Confidence Level

High. Findings verified by direct code reads.
