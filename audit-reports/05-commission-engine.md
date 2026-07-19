# Module Audit Report: Commission Engine

## Executive Summary

The commission engine correctly separates price margin from supplier commission and uses banded rates, but it is built on `Float` money and has several race conditions. Invoice payment can clobber concurrent accruals, invoices can be generated twice under horizontal scaling, commission waivers do not create ledger entries, and reversing an invoiced commission leads to double collection. Cron jobs lack distributed locks. These issues directly affect how much money the platform collects and owes suppliers.

## Architecture Review

- **Accrual trigger:** Delivery confirmation for `SubOrder`, `ProjectOrder`, or `CabinOrder`.
- **Dual revenue:** `priceMargin` (platform markup) + `supplierCommission` (banded commission on supplier price).
- **Ledger:** `CommissionLedgerEntry` records `ACCRUED`, `PAID`, `REVERSED`.
- **Invoicing:** `CommissionInvoice` aggregates `ACCRUED` records monthly or on demand.
- **Credit control:** `TraderProfile.creditBlocked` when balance >= effective limit.

## Business Logic Review

- Commission is accrued only after delivery — correct.
- Idempotency via `commissionAccrued` flag + `FOR UPDATE` on sub-order/project-order rows.
- Negative margin is rejected for project/cabin orders but **not** for sub-orders.
- Waived commissions decrement balance but create no ledger entry.
- Reversal of `INVOICED`/`PAID` records does not adjust invoice totals.

## Security Review

- `DeliveryNotesService.confirmDelivery` does not authorize the caller; relies on controller guards.
- Commission accrual runs inside delivery-note transaction for sub-orders but is deferred for project orders.

## Performance Review

- `markInvoicePaid` reads last ledger entry; not indexed by `(traderId, createdAt)` alone is insufficient for "latest" queries without deterministic ordering.
- Monthly invoice generation iterates all traders with accrued commissions.
- Cron jobs run on every instance without distributed locking.

## Database Review

- All commission amounts are `Float`.
- `CommissionRecord` has unique constraints on nullable FKs that MySQL treats as allowing multiple NULLs.
- No DB constraints preventing negative commission balances.

## API Review

- Admin endpoints for invoice generation, payment, cancellation.
- Trader endpoints for balance/quotes.
- Cron endpoints for monthly jobs.

## Code Quality Review

- Heavy use of `Math.round` and JS number arithmetic.
- Inconsistent rounding between pricing engine (`Math.round`) and commission service (`Math.round(... * 100) / 100`).
- `REVERSED` status missing from summary.

## Production Risks

1. `markInvoicePaid` overwrites concurrent accruals.
2. Duplicate invoices under horizontal scaling.
3. Waivers break ledger immutability.
4. Returns double-reverse or double-collect commission.
5. Cron jobs duplicate work across instances.
6. Negative-margin sub-orders create platform debt.
7. Invoice numbers collide under concurrency.

## Discovered Bugs

### Bug 1: markInvoicePaid Can Erase Concurrent Accruals
- **Severity:** Critical
- **Location:** `backend/src/commissions/commission-invoice.service.ts:394-444`
- **Why:** Reads last ledger entry for `balanceBefore`, computes `balanceAfter = balanceBefore - invoice.totalCommission`, and writes `commissionBalance` as absolute value. If a new commission accrues between read and write, the increment is lost.
- **Reproduce:** Admin clicks "mark paid" while another sub-order is delivered.
- **Root cause:** Absolute balance write based on stale snapshot.
- **Best solution:** Lock trader row and use atomic decrement.
- **Code changes:**
  ```ts
  const trader = await tx.traderProfile.findUnique({ where: { id: invoice.traderId }, select: { commissionBalance: true } });
  const balanceBefore = trader!.commissionBalance;
  const balanceAfter = balanceBefore - invoice.totalCommission;
  await tx.traderProfile.update({ where: { id: invoice.traderId }, data: { commissionBalance: { decrement: invoice.totalCommission } } });
  ```

### Bug 2: Commission Records Can Be Invoiced Twice
- **Severity:** High
- **Location:** `backend/src/commissions/commission-invoice.service.ts:32,67,109,222`
- **Why:** Invoice generation reads `ACCRUED` records then updates them in a separate transaction. No distributed lock or row-level lock during the read/update window.
- **Reproduce:** Two instances run `generateMonthlyInvoices` concurrently.
- **Root cause:** No locking.
- **Best solution:** Use `SELECT ... FOR UPDATE` on records or distributed Redis lock.

### Bug 3: Waiving Commission Breaks Ledger
- **Severity:** High
- **Location:** `backend/src/commissions/commission.service.ts:850-873`
- **Why:** Waiving decrements `commissionBalance` but creates no `CommissionLedgerEntry`.
- **Reproduce:** Waive an accrued commission, then call ledger verify.
- **Root cause:** Balance mutation without ledger entry.
- **Best solution:** Add `WAIVED` entry type and create ledger entry in same transaction.

### Bug 4: Reversed Commissions Do Not Reduce Invoice Totals
- **Severity:** High
- **Location:** `backend/src/commissions/commission.service.ts:615-706`; `backend/src/commissions/commission-invoice.service.ts:368-469`
- **Why:** When a record is `INVOICED` or `PAID`, reversal creates a `REVERSED` ledger entry but does not update `CommissionInvoice.totalCommission`. Paying the invoice later charges the original full amount.
- **Reproduce:** Invoice trader, complete refund return, then pay invoice.
- **Root cause:** Invoice amount snapshotted at creation.
- **Best solution:** Recompute invoice total from `SUM(margin - reversedAmount)` or issue credit note at payment.

### Bug 5: Return Commission Reversal Can Run Twice
- **Severity:** Critical
- **Location:** `backend/src/returns/returns.service.ts:855-878`
- **Why:** Guard `!returnRequest.commissionReversedAt` is checked before reversal; `commissionReversedAt` set in `updateData` after. No row lock.
- **Reproduce:** Two concurrent `PATCH /returns/:id` → `COMPLETED` for same refund return.
- **Root cause:** Check-and-set without atomicity.
- **Best solution:** Use `updateMany` with `commissionReversedAt: null` so only one wins.

### Bug 6: SubOrder Commission Accrual Allows Negative Margin
- **Severity:** High
- **Location:** `backend/src/commissions/commission.service.ts:62-77`
- **Why:** Validates presence of `internalPrice`/`adminMargin` but not `adminMargin >= 0`. Project/cabin paths throw on negative margin.
- **Reproduce:** Create order where `price < supplierPrice`, deliver it.
- **Root cause:** Missing validation.
- **Best solution:** Add same negative-margin guard.

### Bug 7: Cron Jobs Have No Distributed Locking
- **Severity:** High
- **Location:** `backend/src/commissions/commission-cron.service.ts:22,61,100,130`
- **Why:** `@Cron` runs on every NestJS instance.
- **Reproduce:** Deploy two containers; wait for 1st of month.
- **Root cause:** No distributed lock.
- **Best solution:** Redis/Redlock or DB advisory lock.

### Bug 8: Invoice Number Generation Race
- **Severity:** Medium
- **Location:** `backend/src/commissions/commission-invoice.service.ts:340-363`
- **Why:** Read-max-then-increment pattern.
- **Reproduce:** Two concurrent invoice creations.
- **Root cause:** No atomic sequence.
- **Best solution:** Atomic counter table/sequence.

### Bug 9: Dual Accrual Paths Use Different Idempotency Guards
- **Severity:** Medium
- **Location:** `backend/src/commissions/commission.service.ts:35`; `backend/src/delivery-notes/delivery-notes.service.ts:561`
- **Why:** `CommissionService.accrueCommission` guards on `commissionAccrued` flag; `DeliveryNotesService.accrueCommission` guards on existence of `CommissionRecord`.
- **Reproduce:** Manual data fix creates record without setting flag.
- **Root cause:** Logic duplicated and divergent.
- **Best solution:** Delegate to single `CommissionService` method inside same transaction.

### Bug 10: Project Order Commission Deferred Outside Transaction
- **Severity:** Medium
- **Location:** `backend/src/delivery-notes/delivery-notes.service.ts:396-548`
- **Why:** Project-order commission accrual runs after the delivery-note transaction commits.
- **Reproduce:** Crash between commit and deferred accrual.
- **Root cause:** Avoiding nested transactions.
- **Best solution:** Use saga/outbox pattern with pending job row.

### Bug 11: Status Update and Commission Accrual Not Atomic
- **Severity:** High
- **Location:** `backend/src/sub-orders/sub-orders.service.ts:2201`; `backend/src/projects/project-orders.service.ts:257`; `backend/src/cabin/cabin-orders.service.ts:145`
- **Why:** Status updated in one transaction, commission accrued in second. Failures caught and logged.
- **Reproduce:** Cause accrual to throw while marking delivered.
- **Root cause:** Financial side-effect decoupled.
- **Best solution:** Move accrual into same transaction or use outbox.

### Bug 12: Ledger Opening Balance Calculation Fragile
- **Severity:** Medium
- **Location:** `backend/src/commissions/trader-ledger.service.ts:16-33`
- **Why:** Assumes a contiguous monthly ledger sequence.
- **Reproduce:** Accrue in Jan, skip Feb, generate March ledger.
- **Root cause:** Looks for exactly `subMonths(periodStart, 1)`.
- **Best solution:** Find most recent ledger with `periodStart < current`.

### Bug 13: Inconsistent Rounding
- **Severity:** Medium
- **Location:** `backend/src/pricing-engine/pricing-engine.service.ts:220-225`; `backend/src/commissions/commission.service.ts:25-28`
- **Why:** Pricing engine rounds commission to integer; commission service rounds to 2 decimals.
- **Reproduce:** Quote supplier price producing fractional commission.
- **Root cause:** Two rounding policies.
- **Best solution:** Single `roundMoney()` utility using Decimal.

### Bug 14: DeliveryNotesService.accrueCommission Uses Wrong Balance Source
- **Severity:** Medium
- **Location:** `backend/src/delivery-notes/delivery-notes.service.ts:605-638`
- **Why:** Reads `traderProfile.commissionBalance` for `balanceBefore` instead of last ledger entry.
- **Root cause:** Inconsistent source of truth.
- **Best solution:** Always use latest ledger entry's `balanceAfter`.

### Bug 15: REVERSED Missing from Summary
- **Severity:** Low
- **Location:** `backend/src/commissions/commission.service.ts:778-815`
- **Why:** Switch handles `ACCRUED`, `INVOICED`, `PAID`, `WAIVED` but not `REVERSED`.
- **Best solution:** Add `totalReversed`/`countReversed`.

## Recommended Fixes

1. Make `markInvoicePaid` atomic with trader row lock and decrement.
2. Add distributed lock to invoice-generation cron.
3. Create ledger entry on waive.
4. Adjust invoice totals for reversals or issue credit notes.
5. Lock return requests during commission reversal.
6. Add negative-margin guard to sub-order accrual.
7. Use single accrual path with consistent idempotency.
8. Use atomic sequences for invoice/order numbers.
9. Move commission accrual into status-update transaction or outbox.

## Priority

- P0: `markInvoicePaid` race, return reversal race, negative margin.
- P1: Double invoicing, waiver ledger gap, invoice reversal totals.
- P2: Cron locks, rounding consistency, summary gaps.

## Estimated Fix Time

- Commission atomicity fixes: 1 week.
- Ledger/immutability fixes: 1 week.
- Cron locking + sequences: 2–3 days.

## Confidence Level

High. Findings verified by direct code reads and subagent cross-checks.
