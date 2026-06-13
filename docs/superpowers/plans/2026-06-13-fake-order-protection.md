# Fake-Order Protection Implementation Plan (BREAK-THE-SYSTEM cases 3+7, priority 1)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Stop the fake-COD-order attack: tiered COD caps per customer history, customer-attributed delivery failures (no more punishing the supplier), auto-block of abusive customers, stricter rate limit on order creation.

**Architecture:** No new module. Schema adds 2 fields to `User`; policy keys join the existing `platform-settings.util.ts` registry; enforcement lives in `OrdersService.create` and `SubOrdersService.reportDeliveryFailure`; admin unblock endpoint in `users` module.

**Key existing facts (verified):**
- `ReportDeliveryFailureDto.reason` is already an enum: `CLIENT_NOT_AVAILABLE | CLIENT_REFUSED | PAYMENT_NOT_READY | SITE_NOT_READY | OTHER` (`backend/src/sub-orders/dto/report-delivery-failure.dto.ts`).
- Today `reportDeliveryFailure` applies `applyReliabilityEvent(traderId, "DELIVERY_FAILURE")` (−8) for EVERY first failure regardless of cause (`sub-orders.service.ts:2562`), and the reschedule-then-fail branch cancels the sub-order without any customer-side record.
- `OrdersService.create` computes the final `total` at `orders.service.ts:197`; payment is hardcoded COD at `:199-200`. No cap of any kind.
- Policy settings pattern: `POLICY_KEYS`/`POLICY_DEFAULTS` + `getNumericSetting` in `backend/src/common/platform-settings.util.ts`.
- Throttler v6 — route override syntax `@Throttle({ default: { limit, ttl } })`.
- Customers have NO self-cancel endpoint; cancellation happens via staff/trader `updateStatus` and the delivery-failure flow — so customer-attribution hooks ONLY into the delivery-failure flow (cases doc §7 policy maps onto it).

**Attribution table (the core decision):**

| reason | trader −8? | customer counter +1? |
|---|---|---|
| CLIENT_NOT_AVAILABLE | no | yes |
| CLIENT_REFUSED | no | yes |
| PAYMENT_NOT_READY | no | yes |
| SITE_NOT_READY | no | no (neutral — reschedule expected) |
| OTHER | yes (status quo) | no |

Auto-block: when `failedDeliveries` reaches `customer_failed_delivery_block_threshold` (default 3), set `orderingBlockedAt` and notify the customer + admins. Blocked customers get 403 from `OrdersService.create`. Admin can unblock (resets counter).

**COD cap:** `cap = min(cod_cap_new_customer_egp + deliveredOrders × cod_cap_step_egp, cod_cap_max_egp)`; defaults 20 000 / 10 000 / 200 000; `cod_cap_new_customer_egp = 0` disables the feature. Enforced against `outstanding + newTotal` where outstanding = Σ`total` of the customer's orders not in `DELIVERED/CANCELLED`.

---

### Task 1: Schema + policy keys

**Files:** `backend/prisma/schema.prisma`, `backend/src/common/platform-settings.util.ts`

- [ ] Add to `model User` (after `isActive`):
```prisma
  // Fake-order protection: counts customer-caused delivery failures; ordering
  // is blocked once the counter reaches the policy threshold (admin can reset).
  failedDeliveries  Int       @default(0)
  orderingBlockedAt DateTime?
```
- [ ] Add to `POLICY_KEYS`:
```typescript
  /** COD cap (EGP) for a customer with zero delivered orders. 0 = COD caps disabled. */
  COD_CAP_NEW_CUSTOMER: "cod_cap_new_customer_egp",
  /** COD cap increase (EGP) per successfully delivered order. */
  COD_CAP_STEP: "cod_cap_step_egp",
  /** Absolute COD cap ceiling (EGP) regardless of history. */
  COD_CAP_MAX: "cod_cap_max_egp",
  /** Customer-caused delivery failures before ordering is auto-blocked. 0 = never block. */
  CUSTOMER_FAILED_DELIVERY_BLOCK_THRESHOLD: "customer_failed_delivery_block_threshold",
```
- [ ] Add to `POLICY_DEFAULTS`: `20000`, `10000`, `200000`, `3` respectively.
- [ ] `npx prisma validate && npx prisma generate`
- [ ] Commit: `feat(schema): customer failed-delivery counter + COD-cap policy keys`

### Task 2: COD cap + blocked-customer gate in OrdersService.create (TDD)

**Files:** `backend/src/orders/orders.service.ts`, spec `backend/src/orders/orders.service.spec.ts` (extend existing)

- [ ] Tests first (extend existing spec, mock prisma pattern): blocked customer → 403 before any pricing work; cap exceeded → 400 mentioning the cap; cap honors delivered-count step; `cod_cap_new_customer_egp=0` disables; outstanding orders counted.
- [ ] Implement in `create`: top-of-method user load (`failedDeliveries`, `orderingBlockedAt`) → `ForbiddenException` if blocked; after final `total` (line ~197) the cap check via `getNumericSetting`.
- [ ] Commit: `feat(orders): tiered COD cap + blocked-customer gate`

### Task 3: Customer-attributed delivery failures + auto-block (TDD)

**Files:** `backend/src/sub-orders/sub-orders.service.ts`, spec extension

- [ ] Tests: CLIENT_REFUSED → no `applyReliabilityEvent`, customer counter incremented; OTHER → trader penalized, no counter; SITE_NOT_READY → neither; counter reaching threshold sets `orderingBlockedAt` + SYSTEM_ALERT notification; reschedule-cancel branch also attributes.
- [ ] Implement: private `CUSTOMER_FAULT_REASONS = new Set(["CLIENT_NOT_AVAILABLE","CLIENT_REFUSED","PAYMENT_NOT_READY"])`; private `applyCustomerDeliveryFailure(userId)` doing increment + threshold check + notifications; wire into both branches of `reportDeliveryFailure`; trader penalty only for `OTHER`.
- [ ] Commit: `feat(sub-orders): attribute delivery failures to customers, stop punishing suppliers`

### Task 4: Admin unblock endpoint + order-creation throttle

**Files:** `backend/src/users/users.controller.ts` + service, `backend/src/orders/orders.controller.ts`

- [ ] `PATCH /users/:id/unblock-ordering` `@Roles('ADMIN')` → `{ failedDeliveries: 0, orderingBlockedAt: null }`, returns safe fields only.
- [ ] `@Throttle({ default: { limit: 5, ttl: 60000 } })` on `POST /orders` create route.
- [ ] Unit tests for unblock (admin path + 404).
- [ ] Commit: `feat(users,orders): admin unblock-ordering + stricter order-creation throttle`

### Task 5: E2E + full verification

**Files:** `backend/test/e2e/fake-order-protection.e2e-spec.ts`

- [ ] E2E: customer blocked after 3 customer-caused failures → POST /orders 403; admin unblock → can order again; trader reliability untouched on CLIENT_REFUSED, dropped on OTHER; COD cap 400 on oversized first order; throttle returns 429 on burst (skip if throttler disabled in test env — check how other e2e handle throttling).
- [ ] `npm test` + new e2e suite + `tsc --noEmit`; commit.

### Out of scope (deferred, documented in BREAK-THE-SYSTEM-CASES.md)

- Phone OTP (needs an SMS provider decision + credentials from the user).
- Deposits on large non-cabin orders.
- Estimated-shipping display at checkout (case 7 improvement).
- Admin UI for blocked customers (backend endpoint only for now).
