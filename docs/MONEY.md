# Money: one commission source, one trader dues ledger

Reorg phase 2, workstream 2A (branch `reorg/phase-2-money`). This file lists the
money sources before and after the change, so a new money path knows where to
plug in. Supplier selection and `lockedUnitCost` belong to workstream 2B and are
not covered here.

## 1. Commission rate: one resolver

**After:** `backend/src/pricing-engine/commission-policy.ts` is the only place
that decides what Montra charges on a store item.

| What | Function | Read from |
|---|---|---|
| Live scheme (banded, or the flat fallback) | `resolveCommissionScheme` | `commission_bands`, `commission_rate`, `commission_max_cap_egp` |
| Commission C on supplier price S | `commissionForSupplierPrice` (bands: `calculateBandedCommission`) | the scheme |
| Effective rate C / S | `effectiveCommissionRate` | the scheme |
| Minimum margin | `resolveMinimumMarginRate` | `minimum_margin_rate` (missing or invalid → 1%) |
| Verified-pro waiver | `resolveProWaiverPct` + `pro-discount.ts` (`computeProPrice`, `capLoyaltyForPro`) | `pro.*` settings |
| **Cabin, separate source** | `cabinCommissionRatePercent` (market quote), `cabinManufacturerQuoteRatePercent` (legacy single-manufacturer quote) | `cabin_commission_rate` (+ manufacturer rates, legacy quote only) |

How the scheme is chosen. These are the same numbers as before:
- no `commission_bands` row: default bands. Marginal rates are 5% up to 25,000 EGP, 3% up to 100,000 and 1.5% above that. The engine also creates the row.
- valid row: those bands.
- invalid or blank row: the legacy rate `min(S × commission_rate, commission_max_cap_egp)`, with defaults of 3% and 1,000.

Who uses it:
- `PricingEngineService.calculatePrice` builds the customer price from C, the minimum margin and the dearest credible supplier.
- Orders, sub-orders, the item lists and the cart take that engine result. The pro overlay and checkout's pro + loyalty cap go through `pro-discount.ts`.
- Accrual books `adminMargin` (sale price − supplier price) through `computePlatformDues`, so invoices, the ledger and reports all carry the engine's number. Nothing applies a rate again downstream.
- The admin pricing preview (`AdminService.getPricingSettings`) calls the same resolver.
- The trader portal never shows a rate (supplier privacy). It shows only amounts from the ledger.

### Sources before → after

| # | Before | After |
|---|---|---|
| 1 | Pricing engine read `commission_bands` / `commission_rate` / `commission_max_cap_egp` / `minimum_margin_rate` and chose the scheme inline | Reads the rows, then calls the resolver for the scheme and C |
| 2 | `AdminService.getPricingSettings` re-implemented the choice (`parsedBands ?? (row ? [] : DEFAULT)`) and the flat formula | Calls the resolver |
| 3 | `getActiveCommissionBands` in `commission-bands.ts`: an invalid row gave the **default bands** (the engine used the flat fallback) | Removed. It had no callers and its rule disagreed with the engine. |
| 4 | `CommissionService.calculateCommissionRate`: trader `customCommissionRate` > `defaultCommissionRate` > 2.5% | Removed. It had no callers, and store items never used a per-trader rate. |
| 5 | `CommissionService.calculateCommissionRateForType` had the cabin VIP/setting/default cascade inline | Loads the inputs only. The rule is `cabinManufacturerQuoteRatePercent`. |
| 6 | `CabinMarketPricingService` read `cabin_commission_rate` directly | `cabinCommissionRatePercent(setting)` |
| 7 | `platform_commission_rate` (0.025, "project offers"): admin settings, DTO and seed only | Not a source. No code reads it since the projects archive. See Flagged. |
| 8 | `providers.bookingCommissionPercent` / `providers.contractCommissionPercent` | Unchanged. These are separate products (provider bookings and contracts), not store-item commission. |
| 9 | `frontend-admin` PricingTab `bandedCommission()` | Unchanged. It is a preview of bands the admin has typed but not saved, with the same marginal formula. The saved preview comes from the backend `examples`. |

Guard: `commissions/ledger-single-writer.spec.ts` fails if a source file
outside the resolver, the engine, admin settings or the settings registry
names `commission_rate` / `commission_max_cap_egp`.

## 2. Trader dues: one ledger

**Authoritative ledger:** `commission_ledger_entries` (`CommissionLedgerEntry`).
Every movement is one append-only row with an exactly-once `idempotencyKey`
(unique). The chain is `balanceAfter(n) = balanceAfter(n−1) + amount(n)`
starting from 0, so **Σ amount = latest balanceAfter = the balance**. Sign: a
positive balance means the trader owes the platform. A negative balance means
the platform owes the trader.

**Only writer:** `backend/src/commissions/trader-dues-ledger.ts`,
`appendTraderLedgerEntries(tx, traderId, entries, opts?)`. It runs inside the
caller's transaction, together with the state change (record status, invoice paid,
deposit settled). In order, it:
1. takes the trader row lock;
2. skips keys that are already booked;
3. chains each entry, with strictly increasing `createdAt`;
4. moves the cache by the net, using one atomic increment or decrement.

| Movement | Entry | Key |
|---|---|---|
| Delivered sub-order or cabin order, dues | `ACCRUED +` | `ACCRUED:<recordId>` |
| Money the platform holds for that order | `DEPOSIT_PAYABLE −` | `DEPOSIT_PAYABLE:<recordId>` |
| Refund return reverses dues | `REVERSED −` | `REVERSED:<recordId>:<returnRequestId>` |
| Refund return gives held money back to the customer | `DEPOSIT_PAYABLE_REVERSED +` | `DEPOSIT_PAYABLE_REVERSED:<recordId>:<returnRequestId>` |
| Admin waiver | `WAIVED −` | `WAIVED:<recordId>` |
| Invoice paid (transfer confirmed or admin) | `PAID −` | `PAID:invoice:<invoiceId>` |
| Legacy cabin: dues taken from the deposit | `PAID −` | `PAID:record:<recordId>` |
| Supplier payout | `PAYOUT +` | `PAYOUT:ref:<traderId>:<reference>` (sha256 when longer than 191) |
| Cabin deposit paid out to the factory | `PAYOUT +` | `PAYOUT:cabin:<recordId>` |

Writers moved onto it:
- `CommissionService`: sub-order and cabin accrual, return reversal, held-money reversal, waiver, supplier payout.
- `CommissionInvoiceService.markInvoicePaid`.
- `DepositEscrowService`: settlement, plus the escrow release after the customer confirms.
- `DeliveryNotesService`: the backfill of a missing ACCRUED entry.

Guard: `ledger-single-writer.spec.ts` fails if any other source file creates
ledger rows or moves `commissionBalance`.

### Other stores (derived, not sources)

| Store | Role now |
|---|---|
| `trader_profiles.commissionBalance` | **Cache** of the ledger tip. It is written only by the ledger writer and read by everyone: trader dues panel and position, admin financial and trader stats, credit limit, account deletion, payouts. The reconciliation (below) checks it. |
| `trader_ledgers` (monthly) | **Report**. `updateLedgerForPeriod` rebuilds it from the ledger chain each time it is read. |
| `commission_records` | **Per-order document**: dues per order and their status (ACCRUED/INVOICED/PAID/WAIVED/REVERSED). Used to build invoices and per-order breakdowns. It is not a balance. |
| `commission_invoices.totalCommission` | **Billing document**. Paying it books a `PAID` entry. |
| `commission_payments` | **Receipt workflow**: transfer receipts and payments from held money. It has no balance of its own. A held-balance payment needs no ledger entry, because dues and held money drop together and the net balance does not move. |
| Customer wallet (`wallet_transactions`) | A customer ledger. It is separate and unchanged. It already has its own idempotency keys. |

### Migration and backfill

`backend/prisma/migrations/20261204100000_trader_dues_ledger` does three things:
1. It adds `idempotencyKey VARCHAR(191) NULL UNIQUE`.
2. It backfills existing rows with the key the code now writes for the same movement. Only the first row of each movement gets that key; a duplicate gets `LEGACY:<id>`, so a legacy double-booking stays visible instead of breaking the unique index.
3. It creates the index.

Every `UPDATE` only fills `NULL` keys, so the backfill can run again safely.
The column stays nullable in the DB because seeds and e2e fixtures insert raw
rows. Code cannot write a row without a key: the writer refuses it.

### Reconciliation

- `ledger-invariants.ts` → `reconcileLedger(rows, cached)` is pure. It returns:
  - Σ amount, the chain tip and the cache drift;
  - chain breaks, sign mismatches, entries with no key, and duplicate keys.
- `TraderLedgerService.verifyLedgerBalance(traderId)`: the same response shape as before, now built on it. Admin page: «دفتر العمولات» → «تحقق».
- `TraderLedgerService.reconcileAllTraders()`: read-only. It runs:
  - as `GET /admin/commissions/ledger/reconcile`;
  - from the admin button «مطابقة أرصدة كل التجار» on the ledger page;
  - as a nightly cron, `reconcile-trader-dues-ledger` at 03:17 Cairo, which logs an error when it finds drift.
- It never "fixes" the cache. The ledger decides, and drift is a bug to investigate.

### Specs

- `pricing-engine/commission-policy.spec.ts`: scheme choice, band edges (25,000 / 100,000, continuity), flat fallback, the pro waiver and its caps, and the cabin source.
- `commissions/ledger-invariants.spec.ts`: idempotent accrual, Σ = balance, a payment cannot apply twice, the reconciliation detects problems, and key shapes.
- `commissions/trader-dues-ledger.spec.ts`: the DB writer against an in-memory transaction (lock, chain, net cache move, replay, backfill option).
- `commissions/trader-ledger.reconcile.spec.ts`: verify and reconcile-all.
- `commissions/ledger-single-writer.spec.ts`: the single-writer and single-rate-source guards.

## Flagged (behaviour differences found, not silently changed unless noted)

1. **Fixed: `getLedgerSummary.outstandingBalance`** (admin monthly ledger summary) was this month's Σ accrued − Σ paid. That ignored opening balances, reversals, waivers, held money and payouts. It is now Σ `closingBalance` of the month's rows, which the ledger chain produces.
2. **Fixed: the delivery-note backfill** of a missing ACCRUED entry chained from the cached balance when the trader had no entries. Its first entry did not start at 0, which broke Σ = balance. It also re-added the margin when the cache already held it. It now chains from the ledger, and it skips the cache only when the cache already equals tip + margin.
3. **Minor, engine:** a garbage `minimum_margin_rate`, `commission_rate` or cap value used to give `NaN` prices. It now uses the default (1%, 3%, 1,000), as the admin screen already showed. If creating the `commission_bands` row fails, the engine now prices with the default bands instead of the flat fallback. `commissionRate` for a supplier price ≤ 0 now reports the first band rate instead of the flat setting.
4. **Not changed, legacy cabin quote:** `CabinPricingService` (public single-manufacturer quote) still applies a manufacturer VIP rate (`customCommissionRate`), then the cabin setting, then the manufacturer default, then 2.5%. The market quote (`CabinMarketPricingService`, the real order flow) uses only `cabin_commission_rate`. The two quotes can disagree for a VIP manufacturer. Owner decision needed: retire the legacy quote, or drop the VIP rate.
5. **Not changed, admin trader page** still edits `customCommissionRate`. It affects only that legacy cabin quote (4), never store items. The label suggests otherwise.
6. **Not changed, dead setting:** `platform_commission_rate` ("project offers", 2.5%) is still in admin settings, the DTO and the seed, but nothing reads it since the projects archive.
7. **Not changed, reports by record status:** `GET /admin/commissions/reports/summary` and `CommissionService.getTraderBalance().breakdown` sum `margin` without subtracting `reversedAmount`. These are revenue reports, not balances, but they overstate dues after partial refunds.
8. **Not changed, marketing demo:** `frontend-client/components/join/FactoryDemo.tsx` shows a 10% commission (`DEMO_COMMISSION_RATE`). The real cabin rate is 4% and store bands are 5/3/1.5%.

## Currency on the screens (not EGP by default)

Money is shown in the currency of the entity it belongs to, never a hard-wired pound:

- Orders, cabin orders and wallets carry their own `currency` (default `EGP` = the Egypt country value); notifications, the payment start and the cabin deposit texts use it (`cabin/deposit-escrow.service.ts`, `orders.service.ts`).
- The shipping estimate returns the currency of the destination zone's country (`ShippingEstimateService.currencyOfSection`, EGP when it cannot be read).
- Storefront: `useStoreCurrency()` (cart, checkout, product card and page, analytics events) = the customer's country currency from `GET /geo/countries/:code/commerce`; the wallet page uses the wallet's currency.
- Trader portal: `usePortalCurrency()` / `<Money />` / `formatCurrency` follow the business country's currency; the cabin price-list units are `{cur}` templates.
- Unchanged on purpose: the wallet-payment gate `WALLET_CURRENCY = EGP` (wallets are single-currency; other countries pay by bank transfer) and the store pricing formula (owner decision).
