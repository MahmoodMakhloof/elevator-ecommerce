# MONTRA — Business Model

Date: 2026-12-13 · Branch: `audit/phase-0-discovery` · Companion: `MONTRA_BUSINESS_AUDIT.md` (finding IDs B-n referenced below).

**Evidence discipline.** There is no verified traction (users, revenue, supplier counts, conversion) anywhere in the repo or the brief; none is stated here. Every number in the "target" and "willingness-to-pay" cells is a `[HYPOTHESIS]` to be replaced by pilot baselines. Market sizes are deliberately absent: no source exists in the repo and none is invented.
Tags: `[VERIFIED: path]` · `[EXISTING CAPABILITY]` · `[ASSUMPTION]` · `[HYPOTHESIS]` · `[RECOMMENDATION]` · `[ROADMAP]`.
Binding owner decisions (D1–D6) are in the audit §0 and `[VERIFIED: docs/MASTER_PLAN.md §2]`. Where this document disagrees with one, it says so in §8 and does not apply it.

---

## 1. Business Model Canvas

| Block | Content | Reasoning |
|---|---|---|
| **Customer segments** | Demand: building owners/facility managers, developers, contractors/consultants, maintenance companies and technicians buying parts or services, enterprise procurement. Supply: parts traders/suppliers, cabin factories, installation/maintenance companies, technicians. Detail in §2. | A two-sided market where the same company is often on both sides (a maintenance company buys parts and sells maintenance). The ERP lets Montra serve that company as a single customer. |
| **Value propositions** | Demand: find an elevator part or provider fast, compare quotes, trust signals (verification, ratings, confirmed deals), one clear price in the store, protected deposit on cabins, free BOM and cost estimate. Supply: qualified leads in the exact category, a verified profile, a way to sell without a sales team, tender access; ERP: run field service and spare parts in one system. | Elevator parts are specialist, brand-specific and safety-relevant; discovery and trust are the scarce goods, not logistics `[ASSUMPTION]`. |
| **Channels** | SEO catalogue and 30 Arabic articles, Meta landing `/l/request` with Conversions API, WhatsApp concierge and templates, QR shop stickers, referral «هات زميلك», partner applications, direct sales to companies, ERP onboarding. `[VERIFIED: docs/ANALYTICS.md, docs/REFERRAL.md, docs/MONTRA_PRODUCT_AUDIT.md]` | WhatsApp-first trade; attribution tooling already exists to learn which channel converts. |
| **Customer relationships** | Free self-serve for buyers; concierge (managed) for hard requests; trust profile and ratings; support tickets; ERP: onboarding and account management for paying tenants. | Year-one aim is trust and data, not margin (D1, D4). |
| **Revenue streams** | **Live now:** store margin (default bands 5% / 3% / 1.5% marginal, min 1%), cabin 4% on worst chain cost. **Locked, built:** trader quota/subscription, featured placement, provider subscription, tender entry/creation fees. **Locked, built (on `platform_charges`, docs/MONEY.md §3):** in-app contract billing and commission, paid used-featured, instant-job commission. **Not built:** booking commission (booking through Montra was removed). **Separate product:** ERP plans (EGP/SAR), self-hosted licence. The ERP is sold separately, and is a possible offer to platform companies (not bundled into the marketplace free period). **Possible later:** enterprise procurement, anonymised price intelligence. `[VERIFIED: audit §1–2]` | Matches D2/D3: charge suppliers and companies after proving value. |
| **Key resources** | Catalogue (~1,198 live items) and its curation, the brand/part taxonomy and Arabic fuzzy search, the trader network (to be built), verification and trust profile, pricing/ledger engine with reconciliation, ERP codebase and sector templates, data (events, deals). `[VERIFIED: docs/MONTRA_PRODUCT_AUDIT.md; docs/MONEY.md]` | The compounding assets are data and network, not code. |
| **Key activities** | Supplier acquisition/verification, catalogue QA, RFQ follow-up and rescue, receipt/dispute handling, payout reconciliation, ERP onboarding and support, content/SEO. `[VERIFIED: docs/OPS_INBOX.md]` | Many are manual by decision ("no gateway now"). |
| **Key partners** | Parts suppliers and brand agents, cabin factories, couriers (shipping invoiced to the courier), banks/InstaPay for transfers, WhatsApp provider, payment gateways for ERP (Paymob/Moyasar, keys pending). **No partner or customer names are asserted.** | Brand authorisation for safety-critical parts is a partner dependency (agreement §2.3). |
| **Cost structure** | Hosting (one VPS), WhatsApp templates and SMS, ad spend (`growth_campaign_spend` entered manually), ops labour for receipts/verification/QA, legal review, incentives (referral/deal reward credits, loyalty, pro waivers), payment-gateway fees only if enabled. `[VERIFIED: docs/ANALYTICS.md growth spend]` | Labour, not infrastructure, is the dominant cost in a manual-ops model `[ASSUMPTION]`. |

---

## 2. Customer segments

Common caveat: willingness-to-pay (WTP) is a `[HYPOTHESIS]` for every segment; no interview or payment data exists. "Serves it today" lists existing features `[EXISTING CAPABILITY]`.

### 2.1 Buyers and demand side

| Segment | Problems | Current alternatives | Buying behaviour | Pain points | WTP hypothesis | Value proposition | Acquisition | Retention | Required capabilities | Montra feature today |
|---|---|---|---|---|---|---|---|---|---|---|
| **Building owners / facility managers** (small buildings, one or few lifts) | Lift breaks, they do not know the part, the technician quotes opaquely | Their maintenance contractor, WhatsApp groups, local shops | Reactive, urgent, price- and trust-driven, small tickets | Counterfeit parts, unclear price, finding a technician at night | Near zero for the platform; will pay parts price; may pay for a guaranteed visit `[HYPOTHESIS]` | «اطلب فني», quotes in minutes, ratings | SEO (fault codes, guides, answers), Meta landing, QR stickers, referral | Order status, reminder of maintenance, ratings reminders | Fast first offer, verified technicians | «اطلب فني», open market, guides/fault codes, store |
| **Developers / project owners** (new buildings) | Specify, procure and award many lifts, compare bids | Consultants, direct manufacturer relationships | Planned, large, multi-bid, relationship-heavy | Comparability of bids, document handling | Tender creation fee only if it is small and refundable; main value is data and shortlist `[HYPOTHESIS]` | Sealed-bid tender with files, verified companies | Direct outreach, BOM tool as lead magnet | Repeat projects; awards history | Tender flow, trust profile of bidders, files | Tenders, BOM tool |
| **Contractors / consultants** | Quantity take-offs, spec compliance, price check | Excel, supplier calls | Plan-driven, repeat | Rework when specs change | Free tool use; paid only via company plan `[HYPOTHESIS]` | BOM with «تقديري» range and Excel export, convert to RFQ/tender | SEO, direct | Saved projects | BOM engine, estimate, export | BOM tool (`docs/BOM_TOOL.md`) |
| **Maintenance companies and technicians as buyers** | Source parts for many sites quickly, protect margin | Several suppliers by phone | Frequent, repeat, price-sensitive, relationship with 2–3 suppliers | Stock-outs, downtime, paper invoices | Pays for convenience if prices are competitive; pro price waiver is the lever `[HYPOTHESIS]` | Pro price (waived commission), quote cart, wallet | Verification drive, ERP | ERP workflow lock-in, reorder lists | Pro verification, cart/RFQ | Pro pricing, quote cart, store |
| **Enterprise / procurement** (large owners, operators) | Vendor qualification, audit trail, framework pricing | Procurement departments, tenders outside Montra | Slow, formal, multi-approver | Supplier risk, compliance | Subscription/contract fee for private tendering, reporting `[HYPOTHESIS]` | Private tender flow, vetted suppliers, spend visibility | Direct sales after pilot proof | Annual contracts | Roles/approvals, invoices, SSO (not built) | Business accounts with team roles; tenders; no enterprise tier built `[ROADMAP]` |

### 2.2 Supply side

| Segment | Problems | Current alternatives | Buying behaviour (of Montra) | Pain points | WTP hypothesis | Value proposition | Acquisition | Retention | Required capabilities | Montra feature today |
|---|---|---|---|---|---|---|---|---|---|---|
| **Suppliers / traders** | Finding buyers beyond walk-ins and WhatsApp; price transparency pressure | Shop, agents, WhatsApp groups, Facebook | Pay for visible results; sensitive to being undercut or exposed | Time wasted on non-serious requests, margin compression | Modest monthly subscription once leads convert (registry examples show `{"EG":500}`, only an example) `[HYPOTHESIS]` | Qualified requests by category and region, signed-link replies with no app needed, trust badges, store orders assigned by price-lock | Founding-trader program, field visits, QR shop stickers, WhatsApp onboarding | Lead quality, stats, payouts on time | Fast alerts, easy pricing, price intelligence, reliable payouts | Open market, trader portal/app, market plan, store listings and Excel upload, commission ledger |
| **Cabin manufacturers / factories** | Idle capacity, design-to-order complexity | Direct sales, distributors | Pay a commission on won orders | Deposit risk, spec ambiguity, unpaid balances | 4% of worst-case cost is already charged; factories may pay for lead priority later `[HYPOTHESIS]` | Order flow with a protected 40% deposit, catalog the admin maintains, factory only prices it | Direct outreach | Delivery performance, payout speed | Factory chain assignment, escalation, settlement | Cabin studio, deposit escrow, business account with team roles |
| **Maintenance / installation companies** | Winning contracts, showcasing work | Tenders outside, referrals | Pay for relevant jobs and tender access | Pay-to-play fatigue, fake bidders | Subscription after free quota; tender entry fee per bid `[HYPOTHESIS]` | Verified profile with past-work gallery, job feed, sealed tenders, maintenance contract tooling | Verification drive, ERP | Job flow, ratings | Verification, job match, contracts | Services directory, tenders, contracts, ERP |
| **Technicians** | Getting jobs, getting paid | Word of mouth | Very price-sensitive | Low trust, no portfolio | Small subscription or none; their value is the pro-price buyer behaviour and ratings `[HYPOTHESIS]` | Profile, job feed, pro prices on parts | Referral, QR | Ratings, ERP technician app via employer | Verification | Provider profile, «اطلب فني», Pro pricing |

---

## 3. Monetization and pricing architecture

Principle: **demand side near-free; supply side pays later; every money switch opens reversibly and only against KPI gates** `[RECOMMENDATION]`, consistent with D1–D3.

### 3.1 Per transaction type

| Type | Today (year one) | Mapped locked switch / setting | Phase-2 hypothesis (after ~1 year, KPI-gated) | Who pays | Notes |
|---|---|---|---|---|---|
| **Store** | Single-margin price; margin = customer price − trader price; bands 5/3/1.5% marginal; min margin 1%; deposit option 25%; no COD | `commission_bands`, `minimum_margin_rate`, `order_deposit_percent`, `pro.*` | Keep. Review band edges once cost-to-serve is known | Customer (inside the price) | Live revenue. Confirm with owner it counts as "year-one free" (decision #14). Pro waiver stays 0 until margin data exists |
| **Open RFQ** | Free and unlimited | `market.phase` OPEN → QUOTA → SUBSCRIPTION; `market.freeOffersPerMonth` (20); `market.subscriptionPrices`; `market.featuredEnabled` | 1st: featured placement (opt-in, no throttling). 2nd: QUOTA with a generous free allowance. Last: SUBSCRIPTION with subscriber-first ranking | Traders | No success fee: contradicts D6 and leaks. Concierge margin is the only deal-value revenue (B-11) |
| **Services** | Free | `providers.phase` OPEN → SUBSCRIPTION; `providers.freeJobsPerMonth` (5); `providers.subscriptionPrices`; `providers.contractBilling` (built: commission invoices on `platform_charges`, off until opened) | Subscription for technicians/companies above the free quota, commission on in-app maintenance contracts | Providers | Contract billing is built and switch-controlled; booking commission is not built (booking through Montra was removed) |
| **Tenders** | Free (fees 0) | `tenders.entryFee`, `tenders.feesByCountry`; `tenders.creationFee` | Entry fee from companies per tender; creation fee 0 or small refundable deposit | Companies (entry); customer only if decision #3 differs | Only line with a complete, refund-safe money path |
| **Used** | Free | `usedMarket.featuredEnabled`, `featuredPrice`, `featuredDays` | Paid featured listings, needs build | Sellers | Low-priority revenue; the market's value is supply of surplus stock and the store↔used link |
| **Cabin** | Worst chain cost + 4%; 40% deposit escrow; 60% cash to factory; no waiver | `cabin_commission_rate`, `cabin_deposit_percent`, `cabin.depositHoldHours` | Keep. Consider factory lead-priority fee later | Customer (in price) / factory | Highest ticket; ops-heavy (escalation, disputes) |
| **BOM / estimate** | Free | none | Stays free (lead generation) | none | Feeds RFQ, store, tender |
| **ERP SaaS** | Coded: trial → starter/growth/business; self-hosted licence | `plans.ts` in `montra-erp` (see §3.2) | See §3.2 | Maintenance companies | Separate billing; Paymob/Moyasar keys pending |
| **Enterprise** | Not built | none | Annual contract: private tendering, spend reporting, roles, SLA `[ROADMAP]` | Large owners/operators | Define only after 2–3 design partners (not asserted to exist) |
| **Intelligence** | Price-intelligence views exist for admin and a hint on offers | none | Aggregated, anonymised price indices for paying subscribers; **not before** terms permit and data volume suffices | Suppliers, enterprise | No branding as "AI/Intelligence" until a defined product ships (audit B-16) |

### 3.2 ERP SaaS pricing: existing plans and hypothesis

Existing, `[VERIFIED: montra-erp/packages/shared/src/plans.ts]` (minor units; interpreted /100 `[ASSUMPTION]`; yearly = 10 months; trial uses the growth plan limits; 7-day grace then read-only):

| Plan | Technicians | Branches | EGP / month | SAR / month | EGP per tech-month | SAR per tech-month |
|---|---|---|---|---|---|---|
| starter | 5 | 1 | 1,250 | 299 | 250 | 59.8 |
| growth | 15 | 3 | 2,950 | 699 | 197 | 46.6 |
| business | 40 | unlimited | 5,950 | 1,399 | 149 | 35.0 |

**Hypotheses `[HYPOTHESIS]`** (no competitor price data exists in the repo):
- Keep a per-company base plus per-technician pricing, because the buyer's cost driver is the field team, and the existing tiers already decline per technician.
- **Egypt:** price low-friction and monthly; the existing starter anchors at a few hundred EGP per technician-month. Expect payment by bank transfer/InstaPay first (decision #7). Offer annual at 10 months (already built).
- **KSA/GCC:** SAR price points exist; the same per-technician logic applies, with higher absolute price and an invoicing/VAT requirement and Arabic+English contracts `[ASSUMPTION]`. Pursue only after the SAR billing path is proven with Moyasar.
- **Enterprise / large fleets:** a custom plan above 40 technicians or self-hosted licence with an update-period fee (already coded as licence with update period).
- Extra levers to test: add-on for WhatsApp customer updates, add-on for AI advice (both need keys), per-site fee for contract-heavy customers. Test one at a time.
- **Bundle with marketplace:** ERP tenant gets pro price on parts and verified-company badge in the marketplace; do not discount ERP for marketplace behaviour until the loop (§4.8) is built.

---

## 4. Marketplace liquidity strategy

Goal: for a buyer's first request, a **valid first offer within `growth.firstOfferMinutes`** (setting default 60), and enough repeat that traders see value.

### 4.1 Supplier acquisition and verification
- **Target `[RECOMMENDATION]`:** start with the 3 largest categories and Greater Cairo (pilot scope via `pilot.hiddenSections`, `pilot.regions`) `[EXISTING CAPABILITY: docs/PILOT.md]`. Per category, aim for a minimum number of responsive traders before opening it (threshold is a `[HYPOTHESIS]`; `market.priorityMinFounding` default 3 suggests the code's own floor).
- **Sources:** field visits to lift-parts shops, brand agents, existing contractors, partner applications (`partners.autoApproveSuppliers` approves unverified traders automatically after phone verification) `[VERIFIED: docs/OPS_INBOX.md]`, QR sticker per shop.
- **Founding program:** `market.foundingMaxPerCountry` 50 and `foundingFreeMonths` 12 exist `[VERIFIED: settings-registry.ts]`. Offer founding status in exchange for commitments (response within N hours, list N items, share price lists). Do not let founding status silently convert to a paid plan.
- **Verification ladder** (`docs/TRUST_PROFILE.md`): phone verified → document/brand authorisation → badge `VERIFIED`; safety-critical brands require the agent's authorisation (agreement §2.3) `[VERIFIED: legal/SUPPLIER_AGREEMENT.md]`.

### 4.2 Catalogue onboarding
- Supplier Excel upload with dry-run and price-deviation guard (±50% hold) `[VERIFIED: BUSINESS_OVERVIEW.html "حارس الانحراف"]`; item requests for missing products; admin-curated taxonomy and the «Product Identity» (brand, part number) as the matching key `[EXISTING CAPABILITY]`.
- QA is human (price review queue, item requests); see §7.
- Target: coverage of the head of the demand curve first (the most requested parts, from `search_performed` and unmet-demand reports) rather than total SKU count `[RECOMMENDATION]`.

### 4.3 Buyer acquisition
- Free tools first (BOM, fault codes, guides, calculator) → capture phone via OTP at the moment of need; SEO long-tail in Arabic; Meta landing `/l/request` (photo/voice/WhatsApp) with first-touch attribution and cost-per-request from entered spend `[EXISTING CAPABILITY]`.
- Buyers who are also maintenance companies are the repeat core; give them the pro price and, when available, the ERP.

### 4.4 RFQ distribution
- Dispatch to traders in the category/country (fan-out cap for uncategorised requests), WhatsApp fallback, reminders, widen-reach steps, priority window for founding traders, backfill for new traders `[VERIFIED: docs/OPEN_MARKET.md]`.
- Rule `[RECOMMENDATION]`: reduce noise before adding reach. Notify fewer, better-matched traders by category, brand, region and recent responsiveness; the supply side leaves when spammed.

### 4.5 Response management
- Metrics per request: time to first offer, number of valid offers, coverage of lines; per trader: response rate, median response minutes, offers per request, reveal rate `[VERIFIED: docs/ANALYTICS.md growth KPIs; GET /trader/market/stats]`.
- Rescue: admin alert after `market.rescueHours`, supplier tasks for unmet demand, concierge to fill the gap `[EXISTING CAPABILITY]`. Concierge doubles as a **liquidity bridge**: it answers real requests while supply is thin, and logs what was missing.

### 4.6 Supplier scoring on legitimate metrics
Use only things the supplier controls and the system measures, never the contact leak: response rate and speed, price competitiveness vs category median (price-intelligence), line coverage, fulfilment reliability (rejects/failed deliveries; `supplierScore`, reliability index in the store), ratings (24h-delayed, integrity rules), confirmed deals (both sides' answers), upheld reports, freshness of price list `[EXISTING CAPABILITY: docs/TRUST_PROFILE.md, SUPPLIER_SELECTION.md]`. Publish the formula to suppliers. Scores drive visibility and badges, not exclusion, until the data is trustworthy (B-4).

### 4.7 Off-platform leakage: handle with value, not restrictions
- Accept that the reveal ends the platform's visibility (D6). Make staying valuable: ratings and history that only exist on-platform; price history and intelligence; tender and cabin escrow for protection; warranty/returns for store; ERP workflows; wallet credit and deal reward for confirming; lead priority for traders who confirm deals.
- Do not mask harder or gate the reveal. Do not extend the supplier agreement's non-circumvention clause to RFQ (audit B-2, B-7).
- Measure leakage as reveals that never reach «اشتريت» and BOUGHT_ELSEWHERE answers (`deal.answered` outcomes `BOUGHT | NOT_YET | BOUGHT_ELSEWHERE | GAVE_UP`) `[VERIFIED: docs/USED_MARKET.md, docs/ANALYTICS.md]`.

### 4.8 The strongest lever: the ERP → marketplace demand loop `[RECOMMENDATION]` `[ROADMAP]`
| Step | ERP event | Marketplace effect | Why it solves liquidity |
|---|---|---|---|
| 1 | Technician files a part request on a work order, or a preventive plan needs parts | One-tap «اطلب عروض أسعار» creates a multi-line RFQ with asset brand/model/part number prefilled | Recurring, high-intent, structured demand with known brand/model, which raises trader response quality |
| 2 | Company approves the purchase | Reveal and compare; chosen supplier recorded | Demand is not seasonal; it follows installed base |
| 3 | Outside purchase logged (`supplierName`, invoice photo) | Auto-fills «اشتريت؟ من مين؟ بكام؟» as a *confirmed* deal signal | Solves the data problem (B-4) without asking the user |
| 4 | Part consumption history | Catalogue priority and price index by part and brand | Defensibility (§5) |
| 5 | ERP tenant verified | Verified-company badge, pro price on store | Gives suppliers a reason to serve these buyers first |
Requirements: phone-linked identity, consent for data sharing, API contract, event names for attribution (B-1). Build order: 1 → 3 → 5. Sizing and revenue effects are unknown and not estimated.

---

## 5. Strategic defensibility

| Asset | What it is | Why it is hard to copy | How it reinforces others |
|---|---|---|---|
| **Catalogue / product identity** | Curated brand, part number, Arabic names, taxonomy, fuzzy Arabic search, SEO pages | Needs sustained curation and local terminology; scraped lists are noisy `[ASSUMPTION]` | Better catalogue → better RFQ prefill → better supplier matching → better SEO traffic |
| **Supplier network** | Verified traders with response history and badges | Built through relationships and ops | Supplier density → faster first offers → buyer return → more reasons for suppliers to stay |
| **Price history / intelligence** | Offer prices by part/brand/region, supplier price-lock history, deviation guard | Accumulates only with volume and honest prices | Feeds BOM estimate, offer-vs-market hint, supplier scoring, optional paid index |
| **RFQ and deal data** | Requests, offers, reveals, confirmed deals, unmet demand | Needs trust to be answered | Shows what to stock/recruit; powers KPIs; basis for switch gating |
| **ERP-to-market workflows** | Installed-base-driven recurring demand, structured purchasing, confirmed deals | Requires owning the maintenance company's workflow | Converts ERP stickiness into marketplace demand and marketplace trust into ERP adoption |
| **Trust profile** | One cross-market profile: ratings, verifications, confirmed deals, upheld reports | Portable only inside Montra | Sustains buyer confidence after the reveal |

Reinforcement loop `[HYPOTHESIS]`: ERP creates demand with known parts → suppliers respond because demand is structured → confirmed deals and prices improve the catalogue and intelligence → better price/availability attracts more buyers and tenants. The loop fails if any link is thin; hence the pilot order in §4 and the gates in §6.

---

## 6. Business KPI framework

Targets are `[HYPOTHESIS]` starting thresholds for the pilot; replace with measured baselines after the first 8 weeks. "Existing" means the metric or its raw events are already in `docs/ANALYTICS.md` or the schema.

### 6.1 Marketplace

| KPI | Formula | Data source | Freq | Target `[HYPOTHESIS]` |
|---|---|---|---|---|
| **North star: confirmed deals / week** | `market_deals` BOUGHT (open + used) + `service_deals` HIRED, per week | `GET /admin/metrics`, tables `market_deals`, `service_deals` (existing) | Weekly | Trend up week over week; absolute set from pilot |
| Request → first valid offer, within N min | requests with ≥1 valid offer in `growth.firstOfferMinutes` ÷ settled requests | `GET /admin/growth/kpis` (existing) | Daily/weekly | Majority of settled requests |
| Median / P90 minutes to first offer | percentile of (first offer − posted) | same | Weekly | Median < 60 min |
| Requests with no offer | no-offer requests ÷ requests older than window | same; `market.unmetWindowDays` unmet-demand report | Weekly | Falling |
| Offers per request / line coverage | offers ÷ requests; `coverage.full` share | `part_offers`, `lineItems` | Weekly | ≥ 2 offers median |
| Reveal rate | requests with a reveal ÷ requests with ≥1 offer | event `market.contact_revealed` | Weekly | Track; no target until baseline |
| Reveal → deal answer rate | `deal.answered` ÷ reveals | `deal.answered`, `market_deals` | Weekly | Raise via reward; baseline first (B-4) |
| Deal confirmation: self vs inferred | self-reported ÷ (self + inferred) | deals + ERP/order signals (future) | Monthly | Report both separately |
| Supplier response rate | offers ÷ dispatches (per trader, category) | `GET /trader/market/stats`, growth KPIs | Weekly | Floor set per category from baseline |
| Supplier concentration | share of offers/deals from top 5 traders | offers/deals tables | Monthly | Avoid > 50% from top 5 `[ASSUMPTION]` |
| Repeat buyers | customers with next request within 30/60 days | growth KPIs (existing) | Monthly | Rising |
| Store: view → cart → order → paid | funnel counts | events `store.*` | Weekly | Baseline first |
| Store: needs-sourcing and delivery-failure rate | sub-orders `CONFIRMED` unassigned or `DELIVERY_FAILED` ÷ sub-orders | ops inbox keys `subOrdersNeedSourcing`, `subOrdersDeliveryFailed` | Weekly | Near zero |
| Store margin per order | Σ `adminMargin` ÷ orders | `commission_ledger_entries`, `orders` | Weekly | Positive after returns (net of `reversedAmount`) |
| Cabin: deposit → settled | settled ÷ confirmed | cabin orders, ops inbox `cabinEscalated`, `cabinDisputes` | Monthly | Track disputes ≈ 0 |
| Verified supplier share | verified traders ÷ active traders | `TraderProfile.isVerified`, event `provider.verified` | Monthly | Rising |
| Unmet demand by category/governorate | requests ending with 0 offers or 1 uncontacted | unmet-demand report | Weekly | Drives recruitment targets |
| Switch readiness score | gate checks listed in §8 #1 | composite | Monthly | All gates met before a paid switch opens |

### 6.2 ERP

| KPI | Formula | Data source | Freq | Target `[HYPOTHESIS]` |
|---|---|---|---|---|
| Trial → paid | tenants ACTIVE ÷ tenants created (cohort) | `PlatformStatsDto` (`tenants.trial`, `.active`), tenant `createdAt` | Monthly | Baseline first |
| Active tenants | tenants with `lastActiveAt` in 30 d | `PlatformTenantDto.lastActiveAt` | Weekly | Rising |
| Work orders per tenant | `workOrders30d` ÷ active tenants | `PlatformTenantDto.workOrders30d` | Weekly | Usage depth |
| Technician seats vs limit | `technicians` ÷ plan limit | `PlatformTenantDto.technicians`, plan | Monthly | Upgrade signal at ≥ 80% |
| MRR / revenue last 30 d | Σ paid per currency | `PlatformStatsDto.revenue30d` | Monthly | Per currency, never summed |
| Churn and read-only rate | tenants read-only ÷ active | `tenants.readOnly` | Monthly | Low |
| ERP→marketplace conversion (future) | ERP part requests that become RFQs | new event `[ROADMAP]` | Weekly | The loop's health |

### 6.3 Enterprise

| KPI | Formula | Data source | Freq | Target |
|---|---|---|---|---|
| Qualified enterprise accounts | accounts with ≥ 1 private tender | tenders by owner | Quarterly | Define after design partners |
| Tender award rate | `tenders.awarded` ÷ `tenders.published` | events `tenders.*` | Monthly | Track |
| Bids per tender | bids ÷ published tenders | `tenders.bid_submitted` | Monthly | ≥ 3 median `[HYPOTHESIS]` |

### 6.4 Platform

| KPI | Formula | Data source | Freq | Target |
|---|---|---|---|---|
| Ledger reconciliation drift | traders where Σ amount ≠ tip balance | `GET /admin/commissions/ledger/reconcile`, nightly job | Daily | 0 (a bug if > 0) |
| Ops queue age | oldest and count per inbox key | ops inbox `needs-action` | Daily | Within SLA (§7) |
| Verification turnaround | median hours from request to decision | `customer_verifications` | Weekly | Within SLA |
| Active users per surface | distinct users/anonymous IDs with ≥ 1 event | `analytics_events` | Weekly | Trend |
| Attribution mix and cost per request | requests per channel; spend ÷ requests | `part_request_attributions`, `growth_campaign_spend` | Weekly | Prune weak channels |
| Incentive cost ratio | wallet credits (referral, deal reward, loyalty, pro waiver) ÷ platform margin | wallet entries, ledger | Monthly | Set budget (audit B-15) |

---

## 7. Operational model: humans vs automation

| Workflow | Today | Human role | Automation now | Recommended direction `[RECOMMENDATION]` |
|---|---|---|---|---|
| **Supplier onboarding** | Partner application; auto-approve unverified traders after phone verification (`partners.autoApproveSuppliers`) | Field recruiter; admin reviews applications | Application intake, notices, signed-link replies | Keep human recruitment; automate welcome checklist («خطوات البداية») and price-list upload |
| **Verification** | Technician/company documents reviewed; traders `isVerified` by admin | Reviewer with SLA | Status notices, hide on revoke | Tier it: phone-only auto; documents human; brand authorisation human + stored proof |
| **Catalogue QA** | Price deviation guard holds ±50%; item requests; admin curation | Catalogue editor | Dry-run import, guard, reconciliation of price history | Add a weekly "top searched, no match" list from `search_performed` |
| **RFQ follow-up** | Dispatch, WhatsApp fallback, rescue alert, supplier tasks, concierge | Concierge/ops on thin categories | Dispatcher, reminders, widening, unmet-demand report | Ops handles only requests with 0 offers after `rescueHours`; track hours spent per request |
| **Order assignment (store)** | One supplier selector; «يحتاج توفير» queue | Sourcing admin | Selector, reservation, price lock | Alert on queue age; move repeat misses into supplier tasks |
| **Payments and receipts** | Bank transfer/InstaPay receipts for orders, cabin, tenders, subscriptions, wallet | Finance reviewer | Hold logic, exactly-once wallet, expiry cron | Name the reviewer and response time (open owner decision, MASTER_PLAN phase 4); consider a gateway only per decision #7 |
| **Payouts to suppliers** | Ledger dues; payouts recorded manually | Finance | Ledger, reconcile cron, invoices | Monthly payout run with a checklist |
| **Disputes and returns** | Cabin disputes, contract-visit disputes, returns, reports | Ops with authority | State machines, notices | Document the escalation ladder and refund rules before launch |
| **Trust and safety** | Reports queues; safety-critical used listings reviewed | Moderator | Masking, caps, mutes, duplicate photo hash | Weekly review; keep safety approvals human |
| **Reconciliation** | Nightly read-only ledger check | Finance reviews drift | Yes | Keep read-only; investigate drift as a bug |
| **ERP onboarding** | Self sign-up, sector templates, Excel import | Customer-success for first tenants | Templates, import, e-mail reports | White-glove for the first tenants; collect time-to-first-work-order |
| **Support** | Tickets, WhatsApp | Support agent | Ticket inbox | Shared inbox with macros in Egyptian Arabic |

Staffing is an owner decision; this table only says where a person is required today. No headcount is asserted.

---

## 8. Open decisions for the owner

Each has a recommendation; none is applied.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | What opens a profit switch: a date or evidence? | (a) calendar only; (b) earliest date + KPI gates; (c) KPI only | **(b).** Gates `[HYPOTHESIS]`: first-offer latency target met for N weeks; supplier response floor; ≥ X% of active traders with ≥ 1 confirmed deal; ops SLA met; ROI report live (audit B-6, B-9) |
| 2 | Order of opening | Featured vs tender entry vs quota vs subscription | **1.** `tenders.entryFee` and `market.featuredEnabled` (opt-in, non-throttling). **2.** `providers.phase` SUBSCRIPTION. **3.** `market.phase` QUOTA. **4.** SUBSCRIPTION ranking last (paid ranking dilutes trust) |
| 3 | `tenders.creationFee` charges the customer: keep or drop? | 0 / small refundable deposit / real fee | **0**, with entry fee only; contradicts D3 otherwise (audit B-10) |
| 4 | Success fee on RFQ deals? | None / opt-in "protected deal" | **None** in year one. Offer an opt-in escrow ("صفقة محمية") only if buyers ask, to avoid contradicting D6 |
| 5 | Turn on `dealReward.amounts` in the pilot? | Off / small / meaningful | **Small, capped**; data from day one is binding (D4) and the response rate is the weak link (audit B-4) |
| 6 | Treat concierge margin as a permanent service? | Keep hidden / disclose and label | **Disclose to traders in the agreement; label «خدمة مونترا»**; track separately (B-11) |
| 7 | ERP billing: gateways vs "no gateway now" | Paymob/Moyasar now / bank transfer first | **Bank transfer/invoice for the first tenants**; enable gateways when volume justifies; scope the owner's «مش دلوقتي» to the marketplace explicitly |
| 8 | ERP hosting | Same VPS / own host | **Own host before the first paying tenant** (audit B-1, B-17) |
| 9 | ERP↔marketplace integration timing | Now / after pilot | **Design now, build after the pilot read-out**; first step is phone-linked RFQ draft from ERP (§4.8) |
| 10 | Supplier agreement | Use template / rewrite | **Lawyer-reviewed rewrite before the first signature**: single margin, no COD, open-market clause, cabin 40/60, concierge, payout timing (audit B-7) |
| 11 | KSA/GCC sequencing | Marketplace first / ERP first | **ERP first** (SAR plans exist); marketplace after currency, tax, phone work (audit B-13) |
| 12 | Founding-trader programme | Free 12 months unconditional / with commitments | **With commitments** (response time, catalogue upload); cap per category not only per country. **Decided (2026-12-13):** «تاجر مؤسس» for the first 10 suppliers + 5 factories |
| 13 | Pro waivers (`pro.*`) | On early / off until data | **Off** until margin and cost-to-serve data exist; waiver reduces the only live margin line |
| 14 | Does "year one mostly free" include the store margin and cabin 4%? | Yes (exempt) / No (they stay) | **They stay** as the cost recovery for escrow and ops; state it explicitly so copy does not say "free" for orders |
| 15 | Pilot scope | Greater Cairo + store + RFQ + «اطلب فني» (MASTER_PLAN proposal) / wider | **Greater Cairo, 3 categories, those three sections**; keep tenders/used/studio quiet via `pilot.hiddenSections` |
| 16 | Receipt and ops owner and SLA | Unassigned / named | **Name an owner per queue and SLA before launch** (open item in MASTER_PLAN phase 4) |
| 17 | Intelligence/AI branding | Use in navigation / wait | **Wait** until a defined product ships (audit B-16, product audit) |
| 18 | Client logos «من عملائنا» | Keep / relabel / remove | **Per product audit PR-1: confirm relationship and permission per logo; otherwise remove**. Human approval required |

---

## 9. Assumptions and unknowns carried

- All WTP figures, targets and gates are hypotheses until the pilot.
- Whether ERP is live and whether any tenant exists: unknown.
- Competitor pricing: no data in the repo.
- Supplier counts, catalogue breadth per category, and real response rates: unknown.
- The deal-answer rate: unknown; the repo itself says it is low.


## Addendum (2026-12-14): owner decisions that supersede the text above
- **Launch free period is 6 months, not a year.** Profit switches stay locked until `monetization.earliestOpenDate` (2027-06-13); after that each opens from the readiness panel when its gates pass (docs/MONEY.md §4). Wherever this document or the financial model says "free year" / "month 13", read "6 months" for the marketplace switches.
- **Founding traders («تاجر مؤسس»):** the first 10 suppliers and 5 cabin factories.
- **ERP is sold separately** from the marketplace. It is a possible offer to platform companies, not part of the marketplace free period.
- **Contract billing, used featured listings and instant-job commission are built** on `platform_charges` and refused while their price/fee is empty.
