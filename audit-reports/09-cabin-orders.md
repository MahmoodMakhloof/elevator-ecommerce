# Module Audit Report: Cabin Orders (Design-Your-Cabin)

## Executive Summary

The cabin order module mirrors the project-order flow with mandatory deposits held in escrow. Order numbers and deposit operations have race conditions. Commission accrual runs outside the status-update transaction. The deposit escrow service does not lock the cabin order row, allowing double confirmation, double settlement, and duplicate refund/forfeit transactions. These issues can overpay manufacturers, double-collect commission, or leave delivered orders without accrued commission.

## Architecture Review

- **Design:** `CabinDesign` (draft) → `CabinOrder` (submitted).
- **Pricing:** Manufacturer-specific `CabinPricingProfile` + material/door/floor options.
- **Deposit:** Mandatory deposit held by platform; verified by admin, settled after delivery, refunded/forfeited on cancellation.
- **Commission:** Accrued on `DELIVERED` status.

## Business Logic Review

- `createFromDesign` re-quotes server-side — good.
- Deposit status gate prevents manufacturing start until confirmed — good.
- Commission accrual deferred outside status update — bad.

## Security Review

- `updateStatus` checks `manufacturerId` ownership.
- Deposit escrow operations should be admin-only (controller-guarded).
- No row-level locking on deposit state transitions.

## Performance Review

- `generateOrderNumber` uses `prisma.cabinOrder.count()` — collision risk.
- `listManufacturerOrders`/`listAllOrders` unbounded.

## Database Review

- `CabinOrder.total`, `manufacturerPrice`, `platformMarkup`, `depositAmount` are `Float`.
- `DepositTransaction @@unique([cabinOrderId, type])` prevents duplicate movements of same kind but causes 500s on races.

## API Review

- Client: create from design, list/get my orders.
- Manufacturer: list/get/update status.
- Admin: confirm/settle/refund/forfeit deposit.

## Code Quality Review

- Status state machine defined locally.
- Deposit logic separated into `DepositEscrowService` — good separation.
- Order number generation is unsafe.

## Production Risks

1. Order number collisions.
2. Double deposit confirmation/settlement/refund.
3. Commission accrual lost due to status/accrual split.
4. Design submitted twice creating duplicate orders.
5. Money precision issues.

## Discovered Bugs

### Bug 1: Cabin Order Number Collisions
- **Severity:** Critical
- **Location:** `backend/src/cabin/cabin-orders.service.ts:247-251`
- **Why:** `prisma.cabinOrder.count()` used for sequence.
- **Best solution:** Use `retryOnUniqueCollision` or atomic counter.

### Bug 2: createFromDesign Race
- **Severity:** High
- **Location:** `backend/src/cabin/cabin-orders.service.ts:50-124`
- **Why:** Design `status` checked outside transaction; `CabinOrder.cabinDesignId @unique` can cause 500 on concurrent submissions.
- **Best solution:** Lock design row inside transaction and re-check status.

### Bug 3: confirmDeposit Not Race-Idempotent
- **Severity:** Critical
- **Location:** `backend/src/cabin/deposit-escrow.service.ts:78-126`
- **Why:** Early return for `CONFIRMED`/`WAIVED` outside transaction; inner transaction does not re-read/lock order.
- **Best solution:** Lock order row at start of transaction and re-check `depositStatus`.

### Bug 4: settleDeposit Race / Double Settlement
- **Severity:** Critical
- **Location:** `backend/src/cabin/deposit-escrow.service.ts:177-291`
- **Why:** Guards checked outside transaction; no row lock. Commission record status can change between read and write.
- **Best solution:** Lock order and re-read commission record inside transaction.

### Bug 5: recordTerminalMovement Not Idempotent
- **Severity:** High
- **Location:** `backend/src/cabin/deposit-escrow.service.ts:373-395`
- **Why:** `requireCancelledWithEscrow()` reads status outside transaction; duplicate refund/forfeit attempts can occur.
- **Best solution:** Lock order and re-check status inside transaction.

### Bug 6: Commission Record Can Be Invoiced During settleDeposit
- **Severity:** High
- **Location:** `backend/src/cabin/deposit-escrow.service.ts:190-211`
- **Why:** Commission record fetched and status checked before transaction; invoice generator can flip it to `INVOICED` in window.
- **Best solution:** Re-read commission record with `FOR UPDATE` inside settle transaction.

### Bug 7: Commission Accrual Outside Status Update
- **Severity:** Critical
- **Location:** `backend/src/cabin/cabin-orders.service.ts:145-205`
- **Why:** Status updated in one transaction, then `accrueCabinOrderCommission` called after commit.
- **Best solution:** Move accrual into same transaction or use outbox.

### Bug 8: Money Stored as Float
- **Severity:** Critical
- **Location:** `backend/prisma/schema.prisma:1839-1906`
- **Why:** All cabin pricing/deposit/commission fields use `Float`.
- **Best solution:** Migrate to `Decimal(19,4)`.

## Recommended Fixes

1. Fix order number generation.
2. Lock design row in `createFromDesign`.
3. Lock cabin order row in all deposit escrow operations.
4. Move commission accrual into status-update transaction.
5. Migrate money to Decimal.

## Priority

- P0: Deposit race conditions, commission accrual atomicity, order number collisions.
- P1: Design submission race, money precision.

## Estimated Fix Time

- Deposit escrow locking: 3–4 days.
- Commission/status atomicity: 2–3 days.
- Order number + design race: 2 days.

## Confidence Level

High. Findings verified by direct code reads.
