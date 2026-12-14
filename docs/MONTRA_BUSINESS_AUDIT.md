# MONTRA — Business Audit (Phase 0)

Date: 2026-12-13 · Branch: `audit/phase-0-discovery` (worktree `elevator-phase0b`) · Scope: the business as built, product line by product line, versus the business as stated.
Companion: `MONTRA_BUSINESS_MODEL.md` (canvas, segments, pricing, liquidity, KPIs, open decisions).
Method: read-only review of docs, settings registry, commission policy, the supplier agreement template, and the separate `montra-erp` repo. Nothing was run, built or deployed. Nothing was measured: **there is no verified traction data in the repo or in the brief, and none is invented here.**

Tags: `[VERIFIED: path]` seen in code/docs · `[EXISTING CAPABILITY]` built and in the repo · `[ASSUMPTION]` · `[HYPOTHESIS]` · `[RECOMMENDATION]` · `[ROADMAP]`.
Severity: **P0** blocks launch · **P1** high business impact · **P2** important · **P3** enhancement.

---

## 0. Owner decisions this audit treats as binding

Source: `[VERIFIED: docs/MASTER_PLAN.md §2]`.

| # | Decision | Consequence for this audit |
|---|---|---|
| D1 | All 8 parts stay; year one is mostly free | No finding recommends charging the demand side early |
| D2 | Profit switches exist in admin settings, are locked, open after ~1 year: `market.phase`, `providers.phase`, `providers.contractBilling`, `usedMarket.featuredEnabled`, `tenders.creationFee`, `tenders.entryFee` | Audited below as a switch inventory (§2) |
| D3 | Demand side near-free; supply side (traders, factories, technicians, companies) pays later | Findings test whether the supply side has a reason to pay |
| D4 | Data from day one, above all deal confirmation «اشتريت؟ من مين؟ بكام؟» | B-4 audits whether the data will actually arrive |
| D5 | Single-margin store price; no COD (bank transfer FULL or DEPOSIT); no payment gateway «مش دلوقتي»; cabin worst-cost + 4%, 40% escrow deposit, no waiver | Treated as fixed |
| D6 | Open RFQ market: buyer reveals the trader's number and deals directly; store: Montra picks the supplier, customer never sees it | Leakage analysis (B-2) respects both |

---

## 1. Product-line audit

Legend for "Money today": what the code actually collects right now with default settings.

| Line | Value created today | Money today (defaults) | How it could earn | Switch / settings | Live vs locked | Human dependency |
|---|---|---|---|---|---|---|
| **Open RFQ market** (`docs/OPEN_MARKET.md`) | Customer posts a multi-line request (photos, voice, files, ≤30 lines); every matching trader is pushed; offers compared in a table; reveal → direct deal; 24h+ rating; «هل اشتريت؟» deal question | **None.** `market.phase = OPEN` (free, unlimited) | (1) Trader quota → subscription; (2) featured placement; (3) concierge margin on Montra-fulfilled deals | `market.phase` OPEN/QUOTA/SUBSCRIPTION, `market.freeOffersPerMonth` (20), `market.subscriptionPrices` (`{}`), `market.featuredEnabled` (0), `market.concierge.marginPercent` (`{}`) | Free flow live. Quota/subscription code built (wallet or bank receipt, admin approval) but no price set. Featured purchase built. | Concierge: admin opens requests from WhatsApp, adds offers for WhatsApp-only traders, tracks fulfilment. Rescue alerts and supplier tasks for unmet demand. |
| **Store** (`docs/STORE.md`, `MONEY.md`) | Priced catalogue, one price, Montra picks supplier, bank transfer/InstaPay or wallet, deposit option, shipping estimate | **Yes, already.** Margin = customer price − supplier price, default bands 5% to 25k EGP, 3% to 100k, 1.5% above, min margin 1% | Already earning per order. Pro waiver gives part of it back. | `commission_bands`, `minimum_margin_rate`, `order_deposit_enabled` (1), `order_deposit_percent` (0.25), `pro.*` (waiver 0) | Live (single-margin) | Receipt review by finance; manual payouts and invoices; «يحتاج توفير» sourcing queue; returns; disputes |
| **Services «اطلب فني» + companies** (`docs/SERVICES.md`) | Verified technician/company directory, job posts with offers, reveal, rating, maintenance contracts (visit log, off-platform money) | **None.** `providers.phase = OPEN` | Provider subscription after a free monthly quota; contract billing; booking commission | `providers.phase` (OPEN, SUBSCRIPTION), `providers.freeJobsPerMonth` (5), `providers.subscriptionPrices` (`{}`), `providers.contractBilling` (0) | Subscription built. **Contract billing is built** (commission invoices on `platform_charges`, Stage 2; docs/MONEY.md §3). Booking through Montra was removed (docs/SERVICES.md). | Verification review; report handling |
| **Tenders** (`docs/TENDERS.md`) | Customer publishes a sealed-bid tender (any service category or SUPPLY); verified companies (and traders for SUPPLY) pay to join and bid; customer awards; contacts revealed | **None.** `tenders.creationFee = 0`, `tenders.entryFee = 0` | Entry fee (supply side) and creation fee (demand side), per country | `tenders.creationFee`, `tenders.entryFee`, `tenders.feesByCountry`, `tenders.enabled` | **Fully built and refund-safe** (wallet/transfer, idempotent refunds). The only line whose money path is complete. | Tender payment receipts reviewed by finance |
| **Used market** (`docs/USED_MARKET.md`) | OLX-style classifieds; anyone sells; safety-critical categories need admin approval; «مطلوب» wanted ads; deal question | **None** | Featured listings | `usedMarket.featuredEnabled` (0), `featuredPrice`, `featuredDays` | **Payment for featuring is built** (a `USED_FEATURED` invoice on `platform_charges`, Stage 2; docs/MONEY.md §3) | Safety-listing approvals; fraud/duplicate reports |
| **BOM tool** (`docs/BOM_TOOL.md`) | Free: specs → bill of materials → Excel, «تقديري» cost range, buy lines from store, request quotes, or convert to tender | **None** by design | Feeds RFQ, store and tender (lead generation, not a product to charge) | none | Live | none |
| **Cabin studio** (`docs/cabin/`, `MONEY.md`) | Customer designs a cabin, ordered from a factory chain; 40% deposit escrow; 60% cash to factory | **Yes.** Worst chain cost + 4%; deposit held by platform, settled after delivery confirmation | Already earning; dues taken from the held deposit | `cabin_commission_rate` (4), `cabin_deposit_percent` (0.4) | Live | Deposit receipt review, assignment escalation (`cabinEscalated`), disputes, deposit settle/forfeit |
| **Pro pricing** (`docs/PRO_PRICING.md`) | Verified technicians/companies pay less on store items: Montra waives part of its own commission | **Negative** when on (reduces margin); default off (`pro.discountEnabled` 0, waivers 0) | Acquisition/retention lever for the supply-side-adjacent buyers, not a revenue line | `pro.technicianCommissionWaiverPct`, `pro.companyCommissionWaiverPct`, `pro.minMarginPct`, `pro.maxCombinedDiscountPct` | Built, off | Pro verification review |
| **Montra ERP** (separate repo) | Field-service/maintenance SaaS: faults, dispatch, tracking, spare parts, contracts, preventive plans, offline technician app, reports, 7 sector templates | **Plans and billing coded** (Paymob/Moyasar need keys). Not integrated with the marketplace. | Per-company subscription with technician/branch limits; self-hosted license | `packages/shared/src/plans.ts` in `montra-erp` | Coded through phase 7 ("payments need provider keys"; "offline app awaiting device test") | Tenant support, billing reconciliation |

Evidence: `[VERIFIED: docs/MASTER_PLAN.md]`, `[VERIFIED: backend/src/settings/settings-registry.ts:768,823,1289,2138,2308,2548,2564]`, `[VERIFIED: backend/src/pricing-engine/commission-policy.ts]`, `[VERIFIED: docs/SERVICES.md "Phase 3 BOOKING"]`, `[VERIFIED: docs/USED_MARKET.md "Featured"]`, `[VERIFIED: /Users/mahmoodmakhloof/Projects/montra-erp/packages/shared/src/plans.ts]`.

Arithmetic on the default bands (marginal, per `calculateBandedCommission`): supplier price 1,000 EGP → commission 50 (5%); 25,000 → 1,250 (5%); 100,000 → 3,500 (3.5%); 300,000 → 6,500 (2.17%). `[VERIFIED: backend/src/pricing-engine/commission-bands.ts]` for bands; the figures are arithmetic, not observed revenue. Because the price must also clear the dearest credible supplier (`Smax × (1+m)`), the realised margin can be higher than the bands.

---

## 2. Profit-switch inventory (what the locked switches can really do)

The owner lists six switches. The registry has **seven** `profitSwitch: true` entries; the extra one is `market.featuredEnabled`. `[VERIFIED: settings-registry.ts]`

| Switch | Default | Can earn money today if flipped? | Missing before it can | Who pays | Fit with D3 |
|---|---|---|---|---|---|
| `market.phase` → QUOTA/SUBSCRIPTION | OPEN | Yes, code complete; **price map empty** (`market.subscriptionPrices = {}`) so SUBSCRIPTION sells nothing until a price is set | Prices per country; trader ROI evidence (B-9) | Traders (supply) | Yes |
| `market.featuredEnabled` (not in owner list) | 0 | Yes (`market-featured.service.ts` plans/creates placements) | Prices (`market.featuredPrices`), capacity per category | Traders | Yes. **Owner did not list it: confirm it is locked.** |
| `providers.phase` → SUBSCRIPTION | OPEN | Yes (wallet or bank receipt) | Price map empty (`{}`) | Technicians/companies | Yes |
| `providers.contractBilling` | 0 | **Built (Stage 2).** Commission invoices on `platform_charges`, refused while the commission is empty | Open from the readiness panel after `monetization.earliestOpenDate` | Companies/customers | Partly (customer pays the contract price) |
| `usedMarket.featuredEnabled` | 0 | **No.** Badge only, set manually by admin | Build paid featuring | Sellers (any user, incl. consumers) | Yes (sellers = supply) |
| `tenders.creationFee` | 0 | Yes, complete incl. refunds | Fee level | **Customer (demand)** | **Conflicts with D3** (see B-11) |
| `tenders.entryFee` | 0 | Yes, complete incl. refunds | Fee level; bidder pool size | Companies/traders (supply) | Yes |

Not switches but money-relevant and live: store margin bands, cabin 4%, `market.concierge.marginPercent`, `pro.*` waivers, `referral.rewardAmounts`, `dealReward.amounts` (both default empty = no cost), `providers.bookingCommissionPercent` (10, unused), `providers.contractCommissionPercent`.

---

## 3. Findings

### B-1 · Marketplace and ERP are two disconnected products on one VPS — **P1**

- **Description.** Montra ERP is a real, mature product (phases 0–7, NestJS + Drizzle + PostgreSQL/RLS, Flutter technician app, plans and billing, self-hosted licence) but shares **nothing** with the marketplace: separate repo, stack, database, identity, billing. The prior Phase-0 docs said "ERP not found"; that is corrected here. `[VERIFIED: montra-erp/README.md, docs/MONTRA_PRODUCT_AUDIT.md table row "Montra ERP"]`.
  - No marketplace reference exists in the ERP code (grep for marketplace/part-request integration returns nothing but deploy scripts). Its spare-part "outside purchase" captures `supplierName` as free text with an invoice photo `[VERIFIED: montra-erp apps/api/src/db/schema.ts:909]`.
  - Deploy scripts put ERP on the **same VPS** as the marketplace (`erp.montralift.com`, shared nginx and certbot) `[VERIFIED: montra-erp/deploy/docker-compose.prod.yml, deploy/README.md]`. Whether it is live was **not verified**.
  - The marketplace had a production compromise on 2026-07-20 `[VERIFIED: project memory security-incident-2026-07; not re-read]`; co-hosting a paying-customer SaaS on that host raises blast radius for both.
- **Business impact.** The strongest liquidity lever the business has (B-3) is unbuilt. Two sets of customer relationships, two billing stacks (ERP Paymob/Moyasar vs marketplace "no gateway now"), two logins for the same maintenance company.
- **Recommendation `[RECOMMENDATION]`.** Keep repos and databases separate. Build a thin, consented integration (phone-linked account + API) in this order: (1) ERP "need part" → marketplace RFQ draft; (2) ERP purchase record → marketplace deal confirmation; (3) marketplace verified-company profile ↔ ERP tenant badge. Move ERP to its own host before the first paying tenant.
- **Implementation implication.** Identity linking (marketplace is phone-OTP; ERP supports phone/email), a service-to-service token, an ERP outbound webhook/API client, new marketplace endpoint accepting RFQ drafts from a linked tenant, event names for attribution. Roughly one cross-repo workstream plus an infra move. `[ROADMAP]`.
- **Files.** `/Users/mahmoodmakhloof/Projects/montra-erp/{README.md,deploy/,packages/shared/src/plans.ts}`, `docs/MONTRA_PRODUCT_AUDIT.md`.

### B-2 · The reveal-the-number RFQ model leaks by design, and there is no revenue tied to deal value — **P1**

- **Description.** After the reveal the deal happens off-platform; Montra "stays out" `[VERIFIED: docs/OPEN_MARKET.md intro]`. Revenue options on this line (quota, subscription, featured) are **time- or slot-based, not value-based** `[VERIFIED: market-phase.ts]`. Attempts to hide data are leaky: text is masked but "**files cannot be masked**: a phone written inside a sheet or PDF reaches the other side" `[VERIFIED: docs/OPEN_MARKET.md Files]`; the reveal is deliberately the only record of who won.
- **What leakage actually is here.** Three distinct leaks: (a) buyer↔trader repeat business after first contact (unrecoverable, by design); (b) trader side-channel inside attachments/notes; (c) concierge deals where Montra is principal (cost/sell/margin stored, `MarketDeal.marginAmount`) `[VERIFIED: schema.prisma MarketDeal]`. Only (c) has revenue.
- **Why this is not fixed by restrictions.** Restricting contact would contradict D6 and the product's chief draw (fast price discovery) and would be unenforceable in Egypt's WhatsApp-first trade. The supplier agreement's non-circumvention clause (§7) is written for the store and the cancelled project-RFQ flow, not the open market `[VERIFIED: legal/SUPPLIER_AGREEMENT.md §7.3]`.
- **Recommendation `[RECOMMENDATION]`.** Accept leakage on the open market and monetise **access and visibility** (subscription, featured), not the deal. Pay for value that survives the reveal: ratings and confirmed-deal history (trust profile), price intelligence, ERP workflows (B-1), tenders and the escrowed cabin/store paths for buyers who want protection. Measure leakage rather than fight it: reveal→«اشتريت» conversion by trader and by category.
- **Implementation implication.** No code to restrict. Add a trader-visible reveal→deal funnel (data exists) and make the agreement's §7 explicit that it applies to store/Montra-picked flows only.

### B-3 · Liquidity cold start has tools but no plan, and no demand-side anchor — **P1**

- **Description.** Supply-seeding mechanics exist: founding traders (`market.foundingMaxPerCountry` 50, `foundingFreeMonths` 12), priority window for founding traders, trader signed-link replies without registration (`/r/<token>`), «تاجر خفيف» WhatsApp-only traders, WhatsApp fallback, backfill, widen-reach, rescue and supplier tasks, QR shop stickers, pilot scope and waitlist `[VERIFIED: market-phase.ts, docs/OPEN_MARKET.md, docs/ANALYTICS.md, docs/PILOT.md]`. Demand tools: SEO catalogue (~1,198 items) and 30 articles, Meta landing, referral, deal reward `[VERIFIED: docs/MONTRA_PRODUCT_AUDIT.md; docs/REFERRAL.md; docs/DEAL_REWARD.md]`.
  - Missing: a written supplier-acquisition and verification funnel, target supplier density per category/governorate, a repeatable reason for a buyer to come back, and a first-order demand anchor. The ERP (B-1) is that anchor.
  - The catalogue and RFQ pools are only as useful as live supplier coverage; the store depends on Montra picking a supplier, and "needs sourcing" is an admin queue.
- **Recommendation.** See `MONTRA_BUSINESS_MODEL.md §4`. `[RECOMMENDATION]`.
- **Implication.** Needs ops capacity (B-9) and the ERP demand loop, not new market features.

### B-4 · The data asset the owner wants (deal confirmation) is self-reported, optional and thinly incentivised — **P1**

> **Stage 2 status:** signal split built (docs/MONEY.md §5); `dealReward.amounts` validated small (<= 100) and `monthlyCap` <= 20; ERP signal still needs B-1.

- **Description.** `MarketDeal` rows come from the buyer's answer; `amount` is "approximate" and optional; the trader may dispute only after the fact `[VERIFIED: schema.prisma MarketDeal; docs/DEAL_REWARD.md]`. The reward that would lift response is **off** (`dealReward.amounts` empty). The doc itself says "people rarely answer it" `[VERIFIED: docs/DEAL_REWARD.md]`. The north-star metric (confirmed deals/week) is built on this answer `[VERIFIED: docs/ANALYTICS.md]`. Referral qualification also relies on it.
- **Impact.** North-star can be under-counted by an unknown factor, and per-trader scores built on it will be noisy. Because D4 makes this the key year-one deliverable, it is the first thing to harden.
- **Recommendation `[RECOMMENDATION]`.** (1) Turn on a small `dealReward.amounts` in the pilot (cost-capped: `monthlyCap` 5, 72h hold exist). (2) Triangulate with a second signal: trader-side confirmation (`traderDealAskHours` exists), ERP purchase records (B-1), review submitted, order placed after a reveal. (3) Report "confirmed" and "inferred" separately; never present one as the other.
- **Implication.** Mostly settings plus a derived-signal query; ERP signal needs B-1.

### B-5 · Locked switches cannot all earn; two are not built and one is unlisted — **P2**

> **Stage 2 status:** `usedMarket.featuredEnabled` and `providers.contractBilling` now have a complete payment path (docs/MONEY.md §3); every switch is refused while its price/fee is empty (docs/MONEY.md §4). `market.featuredEnabled` has a complete path already (verified). Prices are still unset on purpose.

See §2. `providers.contractBilling` and `usedMarket.featuredEnabled` can be flipped but produce no revenue; `market.subscriptionPrices` and `providers.subscriptionPrices` are empty, so flipping the phase alone sells nothing; `market.featuredEnabled` is a seventh switch the owner did not list.
- **Recommendation.** Treat "open the switch" as a launch checklist item: price, ROI evidence, ops owner, rollback (each phase has a profit-off value `OPEN`). Contract billing and used-featured are now built (Stage 2); they open like any other switch. `[RECOMMENDATION]`.
- **Implication.** Registry already marks `profitOffValue`; add a pre-flight checklist to the admin switch UI `[ROADMAP]`.

### B-6 · "Open after about a year" is a calendar rule, not a readiness rule — **P2**

> **Stage 2 status:** `monetization.earliestOpenDate` + the readiness panel + typed, audit-logged confirmation built (docs/MONEY.md §4). Thresholds are hypotheses.

- **Description.** MASTER_PLAN §4 phase 5 says to open the switches one by one "after about a year, by decision" and watch the effect in «المؤشرات» `[VERIFIED: docs/MASTER_PLAN.md]`. Paywalling the supply side (a quota on offers) before supply density and trader ROI exist would throttle the scarce side of a cold-start marketplace.
- **Recommendation `[RECOMMENDATION]`.** Keep the date as the earliest date and add KPI gates (see model §6): supplier response rate, first-offer latency, reveal→deal conversion, share of traders who got ≥1 confirmed deal. Open reversible, opt-in switches first (featured, tender entry fee), the throttling switch (quota) last.
- **Implication.** KPI thresholds are `[HYPOTHESIS]` until the pilot yields baselines.

### B-7 · Supplier agreement template is stale against the built money model — **P2**

- **Description.** `legal/SUPPLIER_AGREEMENT.md` still defines Montra's fee as two parts: commission **plus** a separate "pricing difference" (§5.1), a COD collection clause (§6.1) and non-circumvention aimed at "project offers"/BOM flows (§7.3–7.5). Built reality: single margin (customer price − trader price), no COD, projects RFQ cancelled `[VERIFIED: legal/SUPPLIER_AGREEMENT.md §5–7 vs docs/MASTER_PLAN.md §2, docs/STORE.md]`. It is marked as a template to be lawyer-reviewed, with blanks.
- **Impact.** Signing suppliers on this text creates obligations the system does not enforce and omits ones it needs (payout timing, credit limit already in §5.5, price-lock rule, anonymity of customer data, concierge-margin disclosure).
- **Recommendation.** Lawyer-reviewed rewrite before the first signature; add sections for the open-market (no non-circumvention), cabin escrow (40/60), concierge. `[RECOMMENDATION]`. Not a code change.

### B-8 · The business runs on manual operations that are not yet staffed — **P1**

- **Description.** The admin "needs action" inbox lists 20+ queues: order/cabin/tender/provider-subscription/service receipts, commission payments, cabin disputes and escalations, sub-orders needing sourcing and delivery failures, verifications, partner applications, three report queues, used-listing safety review, price-deviation review, item requests, returns, support, supplier tasks, wallet withdrawals/adjustments, referral and deal-reward review, pilot waitlist `[VERIFIED: docs/OPS_INBOX.md]`. With no payment gateway, every payment is a bank-transfer receipt a human confirms; payouts are manual.
  - MASTER_PLAN phase 4 lists "who reviews receipts, approvals and reports, and the response time" as an **owner decision still open** `[VERIFIED: docs/MASTER_PLAN.md §4 phase 4]`.
  - Reconciliation of trader dues is automated and read-only (nightly) `[VERIFIED: docs/MONEY.md]`, a strength.
- **Recommendation.** Name an owner and an SLA per queue before the pilot (model §7). Keep the pilot scope narrow (Greater Cairo; store + RFQ + «اطلب فني») via `pilot.hiddenSections` / `pilot.regions`. `[RECOMMENDATION]`.
- **Implication.** Ops headcount or part-time roles; no code beyond the existing inbox.

### B-9 · Supply-side willingness to pay is untested and the ROI is not shown to the trader — **P2**

- **Description.** D3 makes the supply side pay. Today a trader sees market stats (`requestsReceived`, `offersSent`, `responseRate`, `contactRate`, `rating`) `[VERIFIED: docs/OPEN_MARKET.md "Trader history and stats"]` but no statement of "value won" (confirmed deals, amount) because that answer is the buyer's and sparse (B-4).
- **Recommendation.** A monthly trader summary: leads received, reveals, confirmed deals, value, rank vs category median. Show it from month one so a quota or subscription later is a continuation, not a surprise. `[RECOMMENDATION]`.
- **Implication.** Reports from existing tables; no new tracking.

### B-10 · Tender creation fee charges the demand side — **P2**

- **Description.** `tenders.creationFee` is paid by the customer, in tension with D3. It is refund-safe (refunded when no bids or cancelled before anyone joined) `[VERIFIED: docs/TENDERS.md Fees and refunds]`. It also taxes the customer who creates the supply that makes the entry fee valuable.
- **Recommendation.** Keep creation fee at 0 (or a small refundable anti-spam deposit) and monetise only `tenders.entryFee` from companies. Flag in the owner decisions (model §8, #3). `[RECOMMENDATION]`.

### B-11 · Concierge makes Montra a principal in some deals, which sits awkwardly with "Montra stays out" — **P2**

- **Description.** `market.concierge.*`: an admin can add an offer under «مونترا» with a margin % added to the trader's price, "never shown to the customer or the trader"; `MarketDeal` stores cost/sell/margin and fulfilment status `[VERIFIED: settings-registry.ts:2037–2045, schema.prisma MarketDeal, docs/FEATURE_MATRIX.md concierge rows]`. It is a legitimate hedge against leakage (revenue from deals that would otherwise leave) and a data source, but it is the only RFQ path with deal-value revenue and it relies on a hidden margin.
- **Risks.** Trader trust if discovered; liability when Montra, not the trader, is the apparent seller; legal template silent on it; scales with admin hours.
- **Recommendation.** Keep, label it clearly as a managed service («خدمة مونترا»), disclose the arrangement to traders in the agreement, and report it separately in KPIs so organic marketplace health is not confused with managed-service revenue. `[RECOMMENDATION]`.

### B-12 · Internal docs and the business guide describe a model that no longer exists — **P2**

- **Description.** `BUSINESS_OVERVIEW.html` (the Arabic business guide) describes the pre-reorg model: managed project RFQ, COD, Montra as the party that "collects money and the commission" `[VERIFIED: BUSINESS_OVERVIEW.html, extracted text]`. `SYSTEM_OVERVIEW.md` is flagged stale in `docs/MONTRA_PRODUCT_AUDIT.md PR-3`. Project convention says the guide must be refreshed after big business changes.
- **Recommendation.** Regenerate `BUSINESS_OVERVIEW.html` from `MONTRA_BUSINESS_MODEL.md` once the owner answers the open decisions. `[ROADMAP]`.

### B-13 · Multi-country and currency readiness is uneven across the two products — **P2**

- **Description.** The marketplace still hard-codes `'EGP'`/`formatEGP` in places and has one wallet currency; MASTER_PLAN says this must be fixed before opening another country `[VERIFIED: docs/MASTER_PLAN.md §3 deferred items; docs/MONEY.md "Currency on the screens"]`. The ERP already prices in EGP and SAR and routes billing by country `[VERIFIED: montra-erp plans.ts, billing.ts]`.
- **Impact.** For KSA/GCC the ERP can lead; the marketplace cannot sell there yet. Brief language about GCC launch timing is an owner decision (`MONTRA_IMPLEMENTATION_ROADMAP.md`).
- **Recommendation.** Sequence: ERP in KSA first (SAR already priced), marketplace after currency/tax/phone work. `[RECOMMENDATION]`.

### B-14 · Store anonymity plus "Montra picks the supplier" concentrates fulfilment risk on Montra — **P2**

- **Description.** The customer never sees the supplier; Montra selects (reserved → priced → cheapest eligible → «يحتاج توفير») and takes the customer's bank transfer; suppliers are paid manually from ledger dues `[VERIFIED: docs/SUPPLIER_SELECTION.md, docs/MONEY.md]`. Failures (stock-out, wrong part, safety-critical parts) land on Montra's brand while the supplier agreement pushes liability back to the supplier.
- **Recommendation.** Keep, but (a) restrict store sales of safety-critical parts to verified-brand suppliers (agreement §2.3 already requires brand authorisation), (b) show «تقديري» on shipping as built, (c) track "needs sourcing" and delivery-failure rates as launch KPIs. `[RECOMMENDATION]`.

### B-15 · Incentive programmes are built but have no unit economics — **P3**

- **Description.** `referral.rewardAmounts`, `dealReward.amounts`, loyalty and pro waivers are all configurable; none has a cost model against expected margin or LTV. The deal reward is wallet credit and non-withdrawable by default, which limits cash cost `[VERIFIED: docs/REFERRAL.md, docs/DEAL_REWARD.md]`.
- **Recommendation.** Set each programme's budget as a % of monthly platform margin and review at the first pilot read-out. `[RECOMMENDATION]`.

### B-16 · Claims about "intelligence", "from our clients" and shipping promises exceed what exists — **P1 (cross-ref)**

- **Description.** Carried from the product audit: client logos under «من عملائنا» need owner confirmation (PR-1, P0 for human approval); product meta promises 14-day returns and "original" for every item (PR-2); "Montra AI / Intelligence" has no shipped product beyond a chatbot and price-intelligence views `[VERIFIED: docs/MONTRA_PRODUCT_AUDIT.md; docs/FEATURE_MATRIX.md "Price intelligence"]`.
- **Business impact.** Trust is the product in a market with counterfeit-part risk; an unsupported claim can cost more than it earns.
- **Recommendation.** Resolve PR-1/PR-2 before paid acquisition; do not sell "intelligence" until a defined product ships. `[RECOMMENDATION]`.

### B-17 · Operational concentration on one owner and one host — **P2**

- **Description.** One decision-maker (ownership of merges and deploys is explicit: "owner merges, because merge = deploy") `[VERIFIED: docs/MASTER_PLAN.md §4 and §5.8]`; one VPS hosts both products (B-1); deploys have previously failed on a full disk `[VERIFIED: MASTER_PLAN §3 "النشر"]`.
- **Recommendation.** Named backup operator, runbook, separate ERP host, automated disk cleanup (already listed as a gap). `[RECOMMENDATION]`.

---

## 4. Gap analysis: stated business vs code

| Stated | Built | Gap |
|---|---|---|
| "The demand side stays near-free" | Store margin is already charged (inside the price); tender creation fee exists for customers | Clarify that store margin is not "free" (owner decision #14); creation fee stays 0 (B-10) |
| "Supply side pays later" | Quota/subscription/featured/entry fee built; prices unset; no ROI report | B-5, B-9 |
| "Data from day one" | An analytics event catalogue, funnels, growth KPIs, trust profile, price intelligence | Deal-answer response (B-4); no ERP signal |
| "Montra stays out of RFQ deals" | True except concierge managed deals | B-11 |
| "Customers never see suppliers" | Enforced at API boundary (store, trust profile) | Open-market traders are named by design; the two models coexist; copy must not blur them |
| Ecosystem (marketplace + ERP + intelligence) | ERP exists separately; intelligence does not | B-1, B-16 |
| "Payment gateway: not now" | Bank transfer + wallet + receipts | ERP has Paymob/Moyasar coded; decide scope (model §8 #7) |

---

## 5. Risk register (business)

| Risk | Likelihood `[ASSUMPTION]` | Impact | Mitigation |
|---|---|---|---|
| Thin supplier density → empty RFQ responses → buyers stop coming | High at launch | Fatal to liquidity | Founding traders, concierge, ERP loop, pilot scope (model §4) |
| Leakage makes RFQ unmonetisable | Certain after reveal | Medium (monetise access, not deals) | B-2 |
| Deal data too sparse to steer | Medium | High (D4 fails) | B-4 |
| Ops backlog on manual receipts/payouts | High if unstaffed | High (trust, cash) | B-8 |
| Counterfeit/unsafe part causes harm | Low–Medium | Severe (legal, brand) | Brand authorisation, safety-critical review, agreement §3 |
| ERP competes for owner attention before marketplace has traction | Medium | Medium | Sequence by demand-loop value (model §4.8) |
| Paywalling supply before ROI | Medium | High | B-6, B-9 |
| Shared-host incident hits both products | Low–Medium | High | B-1, B-17 |

---

## 6. Summary table

| ID | Title | Sev | Type |
|---|---|---|---|
| B-1 | Marketplace and ERP disconnected, same VPS | P1 | strategy / infra |
| B-2 | RFQ reveal leakage, no value-based revenue | P1 | monetisation |
| B-3 | Liquidity cold start without a plan or anchor | P1 | growth |
| B-4 | Deal-confirmation data thin and self-reported | P1 | data |
| B-8 | Manual operations not staffed | P1 | ops |
| B-16 | Trust claims exceed what exists (cross-ref) | P1 | trust |
| B-5 | Locked switches: two unbuilt, prices unset, one unlisted (seven switches in registry) | P2 | monetisation |
| B-6 | Switch opening is date-based, not readiness-based | P2 | monetisation |
| B-7 | Supplier agreement stale | P2 | legal |
| B-9 | Supply-side ROI not shown | P2 | monetisation |
| B-10 | Tender creation fee on demand side | P2 | pricing |
| B-11 | Concierge principal-style margin | P2 | trust / revenue |
| B-12 | Business guide and overview docs stale | P2 | docs |
| B-13 | Multi-country readiness uneven | P2 | expansion |
| B-14 | Fulfilment risk concentrated on Montra | P2 | risk |
| B-17 | Owner/host concentration | P2 | resilience |
| B-15 | Incentive programmes lack unit economics | P3 | finance |

No new P0 is raised from the business side. PR-1 (client logos) remains the standing P0 requiring human approval `[VERIFIED: docs/MONTRA_PRODUCT_AUDIT.md]`.

## 7. What could not be verified

- Whether `erp.montralift.com` is live, or ERP has any paying tenants.
- Production catalogue size and any live traders/orders (the brief says ~1,198 items and pre-launch disposable data; this audit did not query any database).
- Real commission revenue, deal-answer rates, response rates, supplier counts (none exist in the repo as data).
- Competitor prices (the ERP competitor doc covers features, not prices).
- Currency unit of ERP plan prices (interpreted as minor units; see model §3).
- The status of the 2026-12 PRs that may have changed switches after the worktree base (`5d9b7c70`).
