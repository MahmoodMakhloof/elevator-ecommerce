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

## 3. Supplier pays Montra: one reusable path («فواتير مونترا»)

Stage 2 (branch `stage2/money-paths`). The tender fee path was the one complete "someone pays Montra" flow
(wallet or receipt → admin confirms → entitlement). The same shape is now one reusable service for what is
not already a dedicated flow: `backend/src/platform-charges/`, table `platform_charges`.

**Flow.** `issue` (idempotent) → payer pays from the **wallet** (EGP, instant) or attaches a **bank-transfer
receipt** (`POST /upload/receipt`, one receipt backs one invoice) → an admin confirms in the ops inbox
(`platformCharges`, page «فواتير مونترا») → the entitlement is granted. A rejected receipt returns the invoice to
`PENDING` with the reason (the obligation stays); an admin may waive an open invoice (`VOID`, reason required).

| Rule (docs/MONEY.md convention) | How it holds |
|---|---|
| Idempotency key | Issue: `idempotencyKey` unique (`USED_FEATURED:<listing>:<n>`, `CONTRACT_COMMISSION:<contract>:<month>`). Wallet debit: `platform-charge:<id>` (one charge, one debit). |
| Same transaction as the state change | Wallet pay = debit + `CONFIRMED` + entitlement in one `$transaction`; admin confirm = lock row + `CONFIRMED` + entitlement in one `$transaction`. |
| A test | `backend/test/e2e/stage2-money-paths.e2e-spec.ts` (real MySQL) plus `platform-charge-policy.spec.ts`. |
| Ledger | A `CONFIRMED` row is never edited again: it is the receivable ledger (`GET /admin/platform-charges/summary`: owed / collected per kind and currency, overdue). Wallet payments also have their own `wallet_transactions` entry. Confirm, reject, waive and wallet pay write an activity-log row (`PAYMENT_PROCESSED`). |

| Kind | Who pays | Issued | Entitlement on confirm | Switch |
|---|---|---|---|---|
| `USED_FEATURED` | used-market seller (any user) | when the seller asks (`POST /me/platform-charges/used-featured`); needs the switch on and a price; one open invoice per listing | `used_listings.featuredUntil` = max(now, current) + `usedMarket.featuredDays` | `usedMarket.featuredEnabled` |
| `CONTRACT_COMMISSION` | the provider | daily 04:10 Cairo job (`platform-charges.scheduler.ts`), one invoice per started contract month; due 14 days after the month starts (advisory) | none: paying settles the bill | `providers.contractBilling` |

**Maintenance contracts: the model chosen.** Montra **never holds the contract money**. The customer and the provider
settle the monthly price directly; Montra bills the **provider** `providers.contractCommissionPercent` of the monthly
price, one invoice per started contract month. The percent is **frozen on the contract** when an `IN_APP` contract is
proposed (`service_contracts.commissionPercent`), so a later setting change never reprices a signed contract. Only
accepted `IN_APP` contracts are billed; months that began before a cancellation stay billable, later ones are never
issued; contracts created from an accepted tender offer stay `OFF_PLATFORM`. This needs no hold, payout or refund
flow (those would be needed only if Montra collected the customer's money) and applies to **new** contracts only.
Why not collect and pay out: it makes Montra a payment intermediary with custody, refunds and disputes on every visit,
which the pilot cannot staff (audit B-8), and it contradicts the "supplier pays, demand stays near-free" rule (D3).

**Founding traders** («تاجر مؤسس», docs/OPEN_MARKET.md) move no money: a founding supplier gets the free SUBSCRIBED open-market period (a plan row, no charge or
invoice, never shortening a paid period), a founding factory only a badge and chain priority among equally priced factories (prices and margins untouched;
`foundingFactoryUntil` is recorded for a future factory subscription, which does not exist yet).

**Already complete, left on their own tables** (same flow, built earlier; verified, not migrated to avoid
touching live money code): market trader subscription (`market_subscriptions`), provider subscription
(`provider_subscriptions`), market featured placement (`market_featured_placements`), tender creation and entry fees
(`tender_payments`). Their only gaps were empty price maps (now guarded, below) and that featured-placement receipts
had no ops-inbox queue (added: `marketFeatured`). Moving them onto `platform_charges` is a follow-up (the trader
«فواتير مونترا» page already links to their pages).

**Payer screens.** Trader portal `/dashboard/charges` (gate `canUsePortal()`; owner only: a team member is another
user and sees nothing); storefront `/account/charges` (providers and consumers selling used parts; linked from the
provider nav). Suppliers see only each invoice's amount: no rate, no margin. Mobile parity: follow-up.

## 4. Opening the profit switches

**Prerequisites (hard, in the settings registry write path).** `guardProfitSwitchWrites`
(`backend/src/monetization/monetization-readiness.ts`) runs in every settings write path (unified screen, market
settings, services settings, the raw key/value editor). It refuses (400 `PROFIT_SWITCH_NOT_PAYABLE`) a resulting state
where a switch is on with no way to pay: `market.phase` QUOTA/SUBSCRIPTION without `market.subscriptionPrices`,
`providers.phase` SUBSCRIPTION without `providers.subscriptionPrices`, `market.featuredEnabled` without
`market.featuredPrices`, `usedMarket.featuredEnabled` without `usedMarket.featuredPrice` > 0 and a duration,
`providers.contractBilling` with a 0 commission. Clearing the price of a switch that is on is refused too. Defaults stay
off/empty; no price is invented. The tender fees need no map: the fee is the price.

**Readiness and gates (advisory).** `monetization.earliestOpenDate` (default empty = every switch locked) and the panel
«جاهزية الربح» (`/dashboard/monetization`, `GET /admin/monetization/readiness`). Gates (thresholds are settings,
`monetization.gate.*`, **hypotheses** until the pilot gives baselines):

| Gate | Measured from | Default threshold |
|---|---|---|
| First-offer time | median minutes, last 30 days: `GrowthKpisService.report` | <= 60 |
| Supplier response rate | dispatched requests answered, last 30 days: same report | >= 40% |
| Active traders with a confirmed deal | traders with an offer in 90 days having a customer-confirmed `BOUGHT` | >= 20% |
| Ops review deadline | ops-inbox queues whose oldest item is older than `approvals.slaHours` | 0 overdue |

A gate with too small a sample (`monetization.gate.minSample`) or an unreadable source is **«no data»** and never a pass.
Which gates a switch needs and the recommended order (decision 1–2): step 1 `tenders.entryFee` + `market.featuredEnabled`
(opt-in, throttle nothing); step 2 `providers.phase` SUBSCRIPTION, `providers.contractBilling`, `usedMarket.featuredEnabled`;
step 3 `market.phase` QUOTA; step 4 `market.phase` SUBSCRIPTION (paid ranking, last); `tenders.creationFee` is marked
not recommended (decision 3: keep 0).

**Opening early.** Turning a switch on when the date is not reached or a gate does not pass answers 409
`MONETIZATION_CONFIRMATION_REQUIRED` with the unmet reasons. The save is repeated with `confirmOpen: ["<plan id>"]`
(the admin types the switch id, e.g. `market.featuredEnabled`); each opening, with or without override, and each
closing is written to the activity log (`entityType profit_switch`, action `profit_switch_opened[_override]` /
`profit_switch_closed`). The market and services editors accept the same `confirmOpen` field.

## 5. Deal-confirmation signal (audit B-4)

`GET /admin/monetization/deal-signals` (card «جودة تأكيد الصفقات» on «مؤشرات النمو»): **self-reported** (customer
`BOUGHT`, Montra concierge deals excluded), **corroborated** (the trader also reported `SOLD`), **inferred** (trader
`SOLD`, no customer `BOUGHT`), **disputed** (customer `BOUGHT`, trader `NOT_SOLD`) and Montra-fulfilled (own line).
It reports a lower bound (self-reported) and an upper bound (plus inferred), never one merged number.
`dealReward.amounts` accepts at most 100 per deal per country; `dealReward.monthlyCap` at most 20 per customer per
month; the credit is not withdrawable unless `dealReward.withdrawable` (existing `cashableBalance` rule). Off by
default (empty amounts).

## Managed market payments (chat invoices)

In `market.mode = MANAGED` the trader sends an invoice in the chat and the customer pays **Montra**, never the trader. Code: `backend/src/market-chat/market-invoice*.ts`.

**Money in**: a `platform_charges` row of kind `MARKET_INVOICE` (reference prefix `MV`). Wallet payment debits in the same transaction (key `platform-charge:<id>`); a bank / InstaPay receipt waits for ADMIN or FINANCE (`/dashboard/market-payments`). The generic charge endpoints refuse this kind (409 `USE_MARKET_PAYMENTS`) and `/me/platform-charges` hides it. Montra's confirmation moves the invoice to `PAID`, posts a system message and notifies both sides; the trader reads «بانتظار تأكيد مونترا» until then.

**Figures** (Decimal, frozen at issue): `goodsSubtotal`, `deliveryFee`, `traderTotal = goods + delivery` (what the trader gets in full), `serviceFee = computePlatformDues(goods, market.managed.commissionPercent).margin` (never on delivery), `payableTotal = traderTotal + serviceFee`. Single-margin model: the cut is added once on the customer side. The percent is a profit switch (default 0).

**Hold and settlement** reuse the trader dues ledger (the cabin-deposit escrow pattern), no parallel ledger: confirmation appends `DEPOSIT_PAYABLE` (−`traderTotal`, key `DEPOSIT_PAYABLE:market-invoice:<id>`); settlement appends `ACCRUED` (+dues, key `ACCRUED:market-invoice:<id>`) so the held money nets against what the trader owes and the existing supplier payout pays the rest. Receipt is confirmed by the customer, automatically after `market.managed.autoReceiptDays`, or Montra decides a dispute: `RELEASE`, `REFUND` (customer wallet, reason REFUND, key `market-invoice-refund:<id>`) or `PARTIAL`.

**Invariant on every path**: `toTrader + platformDues + refund = payableTotal`. Exactly-once: each transition is a conditional `updateMany`; settlement is claimed by the unique `settlementKey` in the same transaction as the ledger entries and the refund. Proven by `test/e2e/managed-market-payments.e2e-spec.ts` (real MySQL), including the race on double payment and Σ ledger = balance.

## Instant technician jobs: commission and settlement (technicians PR2)

Switch: `services.jobCommissionEnabled` (profit switch, default OFF) + `services.jobCommissionPercent` (default 0). Code: `backend/src/service-jobs/instant/instant-jobs.service.ts` (`settle`, `adminResolveDispute`), `instant-policy.ts` (`computeCommission`), `platform-charges/platform-charge-policy.ts` (`JOB_COMMISSION`, prefix `JC`).

**Payment itself stays direct** (cash or transfer to the technician): Montra never holds this money in PR2. The commission is what the technician then owes Montra, billed as a `platform_charges` invoice of kind `JOB_COMMISSION` (reference prefix `JC`, due in 14 days) that he pays under «فواتير مونترا» (`/account/charges`) from the wallet or by transfer and receipt, like every other charge kind. Customers never see commission, percent or invoice.

**Figures** (Prisma Decimal, ROUND_HALF_UP to the job currency decimals): `commissionBase = services.jobCommissionBase`: `LABOUR_AND_VISIT` = confirmed amount − report `partsTotal` (floored at 0), or `TOTAL` = confirmed amount; `commission = base × percent / 100`; `net = confirmed − commission`. The percent is **snapshotted on the assignment at creation** (`commissionPercent`, 0 when the switch is off or the percent is 0), so flipping the switch or changing the percent never reprices a job in flight.

**Lifecycle.** `PAID` stamps `settleAfter = paidAt + services.disputeWindowHours` (default 48). The scheduler sweep (`settle`, inside the cron lock) moves `PAID → SETTLED` once `settleAfter` has passed. `DISPUTED` jobs are never swept. A customer or technician may dispute from `REPORTED` or from `PAID` inside the window (409 after it); an admin or FINANCE user resolves `CONFIRM` (back to `PAID`, settles when the window is over), `ADJUST {amount}` (rewrites the confirmed amount, then as CONFIRM) or `CANCEL` (job cancelled, no commission), always with a note.

**Exactly-once.** The claim (`updateMany` where `state = PAID AND settleAfter <= now`), the `service_job_settlements` row (`jobId` unique) and `PlatformChargesService.issue` (idempotency key `JOB_COMMISSION:<jobId>`; settlement key `JOB_SETTLE:<jobId>`) are ONE transaction. Two sweeps racing, a retry after a crash or a second pod give exactly one settlement row and at most one charge per job. At 0% the settlement row is still written and no charge is issued.

**Dues limit.** `services.providerDuesLimit` (`{"EG": 500}`, default `{}`): the open `JOB_COMMISSION` invoices (PENDING / RECEIPT_SUBMITTED) per technician and currency are compared with the limit of the job's country; above it the technician is skipped in new **instant** waves only (offers are never blocked) and sees a banner on his screens («عليك مستحقات لمونترا») linking to `/account/charges`.

**Earnings.** `GET /provider/earnings?from&to` (technician): per currency jobs, gross, commission, net (disputed jobs listed, not totalled; unsettled commission is the projection from the frozen percent) + the dues banner. Admin: `GET /admin/services/instant/settlements` (list + KPIs: settled, billed, awaiting settlement, open disputes, open dues).

**Channel preset.** CLOSE of the technicians channel also sets `services.jobCommissionEnabled = 1` (precondition `COMMISSION_PERCENT_ZERO` blocks it while the percent is 0); REOPEN sets it back to 0. Since PR3 it also sets `services.jobPayment = THROUGH_MONTRA` (REOPEN: `DIRECT_CASH`); preconditions `PAYMENT_DETAILS_MISSING` (BLOCK: no `platform_bank_details`) and `NON_EGP_ONLY` (WARN: a non-EGP country is enabled, those jobs stay direct). No `WALLET_WITHDRAWALS_OFF` precondition: no wallet-withdrawal flag exists.

### Instant jobs through Montra (PR3, `services.jobPayment`)

Profit switch `services.jobPayment` = `DIRECT_CASH` (default, prod unchanged) | `THROUGH_MONTRA` (SWITCH_PLAN step 3, typed phrase `services.jobPayment`). **Snapshotted per job** on `ServiceJobAssignment.paymentMode` at creation and only for EGP jobs (`stampPaymentMode`): a later flip never moves a job in flight, and a SAR job stays direct.

- **Customer pays Montra**: `POST /service-jobs/:id/instant/pay {method: WALLET|BANK_TRANSFER, proofImageUrl?}`. A `JOB_PAYMENT` platform charge (prefix `JP`, `subjectType ServiceJob`, key `JOB_PAYMENT:<jobId>`, amount = the report total, created lazily at pay time; while PENDING it follows a revised report). Wallet: debit + charge CONFIRMED + job `REPORTED → PAID` in ONE transaction (`markJobPaidTx`, conditional `updateMany` claim, so a double submit gives one debit). Bank: receipt → `RECEIPT_SUBMITTED` (report locked: `PAYMENT_UNDER_REVIEW`) → ADMIN/FINANCE confirms or rejects via `POST /admin/services/instant/payments/:chargeId/{confirm,reject}` (the generic charge endpoints refuse `JOB_PAYMENT`, `USE_JOB_PAYMENTS`). Cash confirmation answers 409 `PAYMENT_THROUGH_MONTRA`; nothing auto-confirms.
- **Settlement** credits the technician wallet `net = paid − commission` (`WalletEntryReason.SERVICE_JOB_PAYOUT`, idempotency `job-payout:<jobId>`, `walletTxId` on the settlement row) instead of issuing a `JOB_COMMISSION` invoice; commission = gross − net stays on the settlement row. Settlement refuses (and logs) when the `JOB_PAYMENT` charge is not CONFIRMED or does not equal confirmed + refund. The technician withdraws it through the existing wallet withdrawal flow.
- **Disputes on held money** (only after payment: `DISPUTE_AFTER_PAYMENT`): conservation `customer paid = technician net + Montra commission + customer refund`. CONFIRM: refund 0. ADJUST (lower amount): refund = paid − amount to the customer wallet (`job-refund:<jobId>`, `REFUND`), same transaction as the decision; above the paid amount is `ADJUST_ABOVE_PAID`. REFUND / CANCEL of a held payment: full refund, no payout, job cancelled. REFUND on a direct-cash job: `REFUND_NOT_HELD`. Admin plain cancel of a held payment: `USE_RESOLVE_DISPUTE`.
- Technician sees «مدفوع لمونترا، يصلك بعد المهلة» until settlement, then «في محفظتك»; the customer never sees commission.

Proven by `test/e2e/service-jobs-instant.e2e-spec.ts` (PR3 block): wallet double submit, receipt confirm/reject, cash refusal, parallel sweeps credit once, refund / adjust conservation, mid-flight flip, channel preset.

Proven by `test/e2e/service-jobs-instant.e2e-spec.ts` (real MySQL): both bases, 0%, concurrent sweeps, retry, dispute blocks settlement, resolve paths, dues exclusion, customers never see commission.

## One-button channel close («لوحة القنوات»)

Owner rule: every channel starts simple, direct and free; after 6-12 months each is closed one by one, in one button press plus a little config from the dashboard. **Close** = open/direct/free -> managed/paid; **reopen** = back. Admin page `/dashboard/channels`; `GET /admin/monetization/channels` returns, per channel, the state (OPEN / CLOSED / PARTIAL), each switch's current, open and closed value, the config fields with registry metadata, and the **close dry run** (blocking problems, warnings, whether a typed phrase is required and which). Presets and their preconditions are tabulated in `docs/SETTINGS.md`.

- **One batch, normal guards.** `POST /admin/monetization/channels/:channel/close` runs the settings write guard and the profit-switch guard (prerequisites, `PROFIT_SWITCH_NOT_PAYABLE`, typed phrase `MONETIZATION_CONFIRMATION_REQUIRED` before `monetization.earliestOpenDate` or with unmet KPI gates; `confirmOpen` carries the phrases), writes every switch together, resets the settings caches, writes the usual `profit_switch_*` audit rows and one `channel_closed` / `channel_reopened` activity-log row (`entityType: channel`, `metadata.writes`). `dryRun: true` changes nothing.
- **Not ready = 409 `CHANNEL_NOT_READY`** with `problems[]` (`messageAr` / `messageEn`, severity BLOCK or WARN). The button is disabled while a BLOCK problem exists. Reopen is never blocked and needs no phrase.
- **New requests only.** A job, request or invoice keeps the mode it was created in; flipping a channel never rewrites one in flight.
- **Defaults.** Nothing is closed on deploy; the panel only reads until an admin presses a button.
- Proven by `backend/test/e2e/channels-panel.e2e-spec.ts` (list shape, `CHANNEL_NOT_READY`, phrases before the earliest date, OPEN -> CLOSED -> OPEN for all six channels with activity rows, 403 for non-admins).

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
