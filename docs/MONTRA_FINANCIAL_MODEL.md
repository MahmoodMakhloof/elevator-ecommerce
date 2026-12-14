# MONTRA Financial Model (Phase-0 audit)

Companion workbook: `docs/finance/montra_financial_model.xlsx` (live formulas, scenario switch on `Scenarios!C3`).
All money is EGP, **ex-VAT** (Egypt 14% is backed out of VAT-inclusive prices, never added on top). Month 1 = public launch. The workbook runs 60 months: months 1-36 are the required view, months 37-60 exist only to locate break-even.

## 0. Read this first

- **There is no revenue, traffic or conversion data.** The production DB is pre-launch. Every number is tagged `[FROM CODE]` (a default or rule read from the repo), `[ASSUMPTION]` (general economics) or `[HYPOTHESIS]` (a guess the owner or the market must validate). The full tagged list is `Assumptions` (col G and H), 150+ inputs. Nothing here is an actual.
- The model is a **structure for decisions**, not a forecast. Its most useful outputs are the shape of the economics (what is thin, what carries the company) and the sensitivity ranking, not the absolute month numbers.
- Revenue is Montra's **net take** (store margin, cabin 4%, fees, subscriptions, ERP MRR), never GMV. GMV is shown as a memo.

## 1. What is actually charging today (verified in code)

| Stream | Monetization in code today | Source | Model treatment |
|---|---|---|---|
| Store (priced catalogue) | LIVE. `R = ceil(max(S+C, S(1+m), Smax(1+m)))`; C banded 5% up to 25k, 3% to 100k, 1.5% above, marginal; `m` = 1% | `backend/src/pricing-engine/commission-bands.ts:25-28`, `commission-policy.ts` (`MINIMUM_MARGIN_RATE = 0.01`), `docs/PRO_PRICING.md` | Charging from month 1 (`m_store`) |
| Pro waiver | Switch exists, **default 0%** (technician/company waiver, `pro.minMarginPct` 0, `pro.maxCombinedDiscountPct` 0) | `settings-registry.ts:865,881,896,912` | HYPOTHESIS 20% waiver, 15% of orders pro, bounded by the 1% floor |
| Cabin | LIVE. Worst cost in chain + 4%; 40% deposit escrow (float, not revenue) | `commission-policy.ts:154` `CABIN_COMMISSION_DEFAULT_PERCENT = 4`; `MASTER_PLAN.md` s2 | 4%/(1+4%) of ex-VAT price from month 1 |
| Open market (RFQ) | **Locked.** `market.phase` OPEN (free, unlimited); `market.freeOffersPerMonth` 20; `market.featuredEnabled` 0; subscription/featured prices `{}` | `settings-registry.ts:1289,1307,1320,2138,2164` | Zero revenue until month 13 (base), then subscriptions + featured. **No take rate on RFQ deals** (money is off-platform) |
| Services providers | **Locked.** `providers.phase` OPEN; `providers.freeJobsPerMonth` 5; `subscriptionPrices` `{}` | `settings-registry.ts:768,785,798` | Subscription from month 13 |
| Maintenance contracts | **Locked, built.** `providers.contractBilling` 0; commission default 5%; commission invoices exist on `platform_charges` (Stage 2) | `settings-registry.ts:823,835`, `docs/SERVICES.md` | In-app billing from month 19 (base) |
| Used market | **Locked, built.** `usedMarket.featuredEnabled` 0, `featuredPrice` 0, 7 days; a `USED_FEATURED` invoice on `platform_charges` (Stage 2) | `settings-registry.ts:2308,2321,2336` | Featured listings from month 19 |
| Tenders | **Locked.** `tenders.creationFee` 0, `tenders.entryFee` 0 (free) | `settings-registry.ts:2548,2564`, `docs/TENDERS.md` | Fees from month 13, with a demand-elasticity haircut |
| Payments | No gateway ("not now"); bank transfer + receipts | `MASTER_PLAN.md` s2 | No card fees on marketplace; collection cost 1% on subscriptions |
| ERP SaaS | Plans exist: Starter 1,250 / Growth 2,950 / Business 5,950 EGP per month (SAR 299 / 699 / 1,399); yearly = 10 months; trial gets Growth limits; Paymob + Moyasar rails | `montra-erp/packages/shared/src/plans.ts`, `billing.ts` | Prices FROM CODE; volumes HYPOTHESIS; billing start month 4 (base) |

**Consequence:** in the free year only the **store margin and the cabin 4%** are marketplace revenue. Everything the owner calls "supply side pays later" is zero by design until months 13-25. Year-1 revenue in the base case is therefore small and ERP-heavy (see 3).

Not verified from code and flagged: whether ERP list prices include VAT (plans.ts is silent; model assumes yes and backs 14% out, a conservative reading), Saudi VAT 15%, Paymob/Moyasar fee rates (2.75% + 3 EGP assumed).

## 2. Model structure and driver logic

Per stream the workbook computes drivers, GMV (memo), net revenue, direct variable cost, CAC spend, contribution, and a unit-economics block (month-36 column: take rate, gross margin, contribution margin after CAC, CAC, LTV, LTV/CAC).

| Stream (sheet) | Volume driver | Money mechanic | Key hypotheses (base) |
|---|---|---|---|
| Store | sessions (5,000, +9%/mo, cap 120k) x conversion 0.8% | margin = price - S, where S solved from the real band formula + 0.5% Smax uplift; minus pro waiver | AOV 6,000 incl. VAT; handling 35 EGP/order; loss 0.6% of GMV; CAC 250; 4 orders/buyer |
| Cabin | leads 12/mo (+8%, cap 250) x close 12% | revenue = price x 4%/104%; deposit 40% is float; reserve 0.6%; cost to serve 1,800 | value 90,000 incl. VAT |
| Marketplace | RFQ requests 100/mo (+8%) ; 60 traders (+12/mo) | after switch (m13) 12% of traders pay 400/mo, 6% buy featured at 800; used featured 4% x 150 | RFQ deal GMV is memo only |
| Services + Tenders | 80 providers (+15/mo); 30 contracts; 8 tenders/mo (+7%) | provider sub 300/mo at 10% paying; 5% commission on 50% of contract value; tender 200 creation (20% refunded) + 5 bidders x 150 entry; 70% volume retained | all fees are 0 in code, so these are pure hypotheses |
| ERP | 15 trials/mo (+7%, cap 150) x 18% conversion from month 4 | blended ARPA 2,615 net/mo from the real plan prices and a 55/33/12 plan mix, 15% SAR, 30% yearly | churn 2.5%/mo; CAC 5,000; gateway 2.75% |
| Opex | 9 roles x heads by year (8.5 / 11 / 17 at Y1 / Y2 / Y3 end of base) | salary x 1.20 on-cost x 1.15^(year-1) | founder 50k, engineers 45-55k, support 15k; hosting USD 150/mo; AI USD 0.04/conversation; WhatsApp USD 0.015/message |

FX: 50 EGP/USD, 13.3 EGP/SAR (conservative case 55 / 14.7) are inputs. WhatsApp, SMS and AI cost are in EGP via the FX input.

## 3. Base case, 36 months (EGP)

| | Year 1 | Year 2 | Year 3 | Year 4 (ext.) | Year 5 (ext.) |
|---|---:|---:|---:|---:|---:|
| Store margin | 228,769 | 720,665 | 2,270,227 | 4,526,200 | 5,098,722 |
| Cabin 4% | 88,195 | 248,741 | 701,538 | 1,547,994 | 1,812,708 |
| Open market + used | 0 | 250,047 | 561,627 | 850,798 | 1,025,179 |
| Services + tenders | 0 | 315,565 | 724,609 | 1,290,622 | 1,549,632 |
| ERP SaaS | 443,336 | 2,462,956 | 6,663,847 | 13,255,007 | 18,660,966 |
| **Net revenue** | **760,300** | **3,997,974** | **10,921,847** | 21,470,621 | 28,147,207 |
| Direct variable cost | 194,171 | 618,618 | 1,667,520 | 3,352,937 | 4,263,206 |
| CAC spend | 505,930 | 1,057,040 | 2,399,992 | 3,831,895 | 4,485,567 |
| Contribution after CAC | 60,198 | 2,322,316 | 6,854,335 | 14,285,789 | 19,398,433 |
| Payroll | 4,312,800 | 5,779,440 | 10,169,496 | 11,694,920 | 13,449,158 |
| Total opex | 5,331,914 | 7,047,796 | 11,911,385 | 14,007,365 | 16,546,427 |
| **EBITDA** | **-5,271,716** | **-4,725,481** | **-5,057,050** | 278,424 | 2,852,006 |
| Memo: store GMV incl. VAT | 5.1M | 16.2M | 51.0M | 101.8M | 114.6M |
| Memo: ERP paying customers (year end) | 36 | 124 | 308 | 510 | 659 |
| Memo: cabin escrow float created | 1.0M | 2.9M | 8.3M | 18.4M | 21.5M |

**Base-case break-even: month 42** (first month of three consecutive EBITDA > 0, months 37-60 are the extension). Month-36 run-rate EBITDA is -151k/month; cumulative payback does not happen within 60 months. Peak funding need (cumulative EBITDA trough) is about **EGP 15.7M** (about USD 315k at 50/USD); against an assumed opening cash of 3.0M that is a 12.7M gap. Tax is nil until cumulative profit turns positive.

What the base case says about the business:
1. **Year-3 revenue is 61% ERP** (6.7M of 10.9M). The marketplace streams combined are 4.3M and cover about 40% of Y3 payroll (10.2M). Without ERP the base case does not break even inside 60 months.
2. The store carries thin unit economics: 5.1% take on ex-VAT GMV, 76% gross margin after loss/handling/messaging, about **282 EGP gross contribution per order**; CAC recovers in under one order only if CAC stays near 250 EGP (organic/WhatsApp-led).
3. **Cabin is a low-margin pass-through.** The 4% over worst cost yields about 4,226 EGP per project at a 90k cabin; after a 0.6% reserve and 1,800 EGP cost to serve, gross margin is 42% and LTV/CAC about 2.4. The 40% deposit is escrow float, not revenue.
4. **The "supply side pays later" switches are small.** Trader subscriptions, featured, provider subs, tender fees and in-app contract commission together reach about 1.3M EGP/year in Y3 (base) and moving them six months earlier or later changes Y5 EBITDA by roughly nothing (see tornado).

## 4. Scenarios (switch `Scenarios!C3`)

| | Conservative | Base | Optimistic |
|---|---:|---:|---:|
| Store sessions M1 / conversion / AOV | 3,000 / 0.4% / 3,500 | 5,000 / 0.8% / 6,000 | 8,000 / 1.2% / 9,000 |
| Paid switches open (months) | 19-25 | 13-19 | 13 |
| ERP: trial-to-paid / churn / start | 10% / 4.0% / M7 | 18% / 2.5% / M4 | 25% / 1.5% / M1 |
| FX EGP/USD | 55 | 50 | 50 |
| Net revenue Y1 | 100,745 | 760,300 | 3,511,833 |
| Net revenue Y3 | 1,337,931 | 10,921,847 | 58,936,312 |
| EBITDA Y1 / Y2 / Y3 | -5.6M / -6.4M / -8.0M | -5.3M / -4.7M / -5.1M | -3.9M / +4.0M / +26.9M |
| EBITDA month 36 | -653,410 | -150,660 | +4,225,229 |
| **Break-even month** | none within 60 (still -904k/mo at M60) | **42** | **16** |
| Cumulative payback month | none | none within 60 | 24 |
| Peak funding need (60m) | 40.2M | 15.7M | 4.6M |
| ERP customers at M36 | 48 | 308 | 1,238 |
| Headcount at M36 | 10 | 17 | 33 |

The optimistic case is deliberately generous and should be read as "what a strong breakout looks like", not a plan. The conservative case burns about 40M EGP in 60 months: the fixed team cost dwarfs the revenue, so in practice the owner would cut headcount; the model does not auto-resize the team.

## 5. Unit economics (base, month-36 column)

| Stream | Take rate | Gross margin | Contribution after CAC | CAC | LTV | LTV/CAC |
|---|---:|---:|---:|---:|---:|---:|
| Store | 5.07% of ex-VAT GMV | 75.9% | 45.6% | 250 EGP per new buyer | 1,128 EGP (4 orders x 282) | 4.5 |
| Cabin | 3.85% of ex-VAT GMV | 41.8% | 24.1% | 750 EGP per project | 1,767 EGP (one-off) | 2.4 |
| Open market | 1.4% of memo deal GMV (subs+featured) | 73.2% | 18.3% | 400 EGP/trader, 3,333 grossed up by paying share | 13,474 EGP (ARPU 702 x 80% x 24 mo) | 4.0 |
| Services + tenders | 5% on in-app contracts; 798 EGP/tender | 86.6% | 79.9% | 350 EGP/provider, 3,500 grossed up | 4,263 EGP (18 mo) | 1.2 |
| ERP | n/a (ARPA 2,615 EGP/mo net) | 92.9% | 76.2% | 5,000 EGP | 97,197 EGP (ARPA x GM / churn) | 19.4 |

ERP retention: 2.5% monthly churn = **73.8% 12-month logo retention**, expected lifetime 40 months, CAC payback 2.1 months, ARR at month 36 EGP 9.7M (MRR 0.80M x 12, 308 customers). The 19x LTV/CAC is the least trustworthy number in the model: it multiplies a hypothesised churn by a hypothesised CAC. Treat it as an upper bound until the first 20 paying tenants exist.

## 6. Sensitivity (full tables in `Sensitivity` sheet)

Live grids on the sheet show store monthly contribution at month-36 traffic against conversion x AOV and take-rate x volume (formulas). The static tables below come from full-model recalculation runs on the base scenario.

**Lever sweep, break-even month (60-month horizon; Y3 EBITDA in brackets)**

| Multiplier | GMV volume | Store conversion | AOV | Take rate |
|---|---|---|---|---|
| 0.5x | 45 (-5.7M) | 44 (-5.6M) | 56 (-6.4M) | 57 (-6.5M) |
| 0.75x | 43 (-5.4M) | 43 (-5.3M) | 45 (-5.7M) | 45 (-5.8M) |
| 1.0x (base) | 42 (-5.1M) | 42 | 42 | 42 |
| 1.5x | 40 (-4.4M) | 40 (-4.6M) | 38 (-3.8M) | 38 (-3.7M) |
| 2.0x | 38 (-3.8M) | 39 (-4.1M) | 34 (-2.5M) | 34 (-2.4M) |

Doubling GMV volume buys only 4 months; doubling AOV or the take rate buys 8. Each extra order earns only about 280 EGP of contribution, whereas a higher ticket or margin improves every order already in the funnel.

**2D: break-even month, conversion multiplier (rows) x AOV multiplier (columns 0.5 / 0.75 / 1.0 / 1.5 / 2.0)**

| conv | 0.5 | 0.75 | 1.0 | 1.5 | 2.0 |
|---|---:|---:|---:|---:|---:|
| 0.5x | 56 | 46 | 44 | 41 | 39 |
| 1.0x | 56 | 45 | 42 | 38 | 34 |
| 2.0x | 55 | 42 | 39 | 33 | 31 |

**Take rate (rows) x GMV volume (columns 0.5 / 0.75 / 1.0 / 1.5 / 2.0): break-even month**

| take | 0.5 | 0.75 | 1.0 | 1.5 | 2.0 |
|---|---:|---:|---:|---:|---:|
| 0.5x | 55 | 56 | 57 | 58 | 60 |
| 1.0x | 45 | 43 | 42 | 40 | 38 |
| 1.5x | 42 | 40 | 38 | 34 | 33 |

At 0.5x take rate, more volume makes break-even **later** (each extra order loses money after handling and CAC). The take rate must stay above the cost to serve.

**Tornado (each input -25% / +25%, ranked by swing in Year-5 EBITDA)**

| Input | Y5 EBITDA low case | Y5 EBITDA high case | Break-even month (low / high) |
|---|---:|---:|---|
| ERP trial-to-paid conversion | -1.1M | +6.8M | 59 / 39 |
| Payroll (salaries or headcount, equivalent) | +6.3M | -0.6M | 38 / 57 |
| ERP trial ceiling | -0.1M | +5.3M | 46 / 41 |
| ERP trial growth | -0.2M | +4.4M | 56 / 38 |
| ERP monthly churn (-25% = better) | +4.6M | +1.4M | 41 / 44 |
| Store AOV | +1.7M | +4.0M | 44 / 41 |
| ERP SAR share | +1.8M | +4.0M | 44 / 41 |
| Store conversion | +2.2M | +3.5M | 43 / 41 |
| Everything else (store session ceiling/growth, cabin, store/ERP CAC, FX, trader/provider/tender fees, pro waiver, ERP start month) | 2.2M to 3.5M | | 41 - 44 |

The base Y5 EBITDA is +2.85M. Marketplace monetization timing (+/-6 months on all five monetization switches) moves nothing material.

### The three assumptions the base-case break-even is most sensitive to

1. **ERP funnel: trial-to-paid conversion (and trial volume/growth).** A 25% relative swing in conversion moves break-even from month 39 to 59; trial growth swings 38 to 56. ERP is 61% of Y3 revenue and has no real funnel data yet.
2. **Payroll size (headcount x salary).** A 25% swing moves break-even from month 38 to 57 and the Y5 EBITDA by 7M EGP. The team plan (8.5 heads in Y1 rising to 17 in Y3) is the largest controllable lever.
3. **Order value times take rate on the store (AOV and the effective margin per order).** Halving either pushes break-even to month 56-57; doubling brings it to 34. Marketplace volume and conversion matter much less.

## 7. What would have to be true (base case, break-even around month 42)

1. **ERP becomes the engine.** About 300 paying ERP tenants at month 36 and 660 at month 60 (monthly logo churn at or below 2.5%, 18% trial-to-paid, about 15 trials/mo growing 7%/mo to a 150/mo ceiling), blended ARPA near 2,600 EGP/mo net, and CAC at or below 5,000 EGP. If conversion is 10% or churn 4%, break-even moves out of 60 months (see conservative).
2. **The store earns a real margin on real orders.** About 100k sessions/month by month 36 at 0.8% conversion, 6,000 EGP average ticket (so mostly mid-value parts, not 500 EGP consumables), a 5% net take after pro waivers and 0.6% leakage. This needs the SEO program (docs/seo) to reach scale, plus WhatsApp ordering.
3. **Paid CAC stays under about 250 EGP per buyer.** Growth must be mostly organic/referral. If the store needs 450 EGP per buyer, store contribution after CAC roughly halves.
4. **Cabin sells on volume, not margin.** 12 leads/month rising to about 250, 12% close, 90k EGP tickets; the 4% rate is kept (no deposit exemptions, no discount below worst cost). Cost to serve must stay near 1,800 EGP per project.
5. **Supply-side switches open on schedule and do not kill liquidity.** Switches opening at month 13-19 are expected to add only 1.3M EGP per year by Y3, so they are not the case's driver; what must be true is that they cause no exodus (tender volume retains 70% when fees start, 12% of traders accept 400 EGP/mo).
6. **The team stays at about 8.5 heads in year 1 and 17 by year 3 with average gross pay 15-55k EGP/month.** Hiring ahead of revenue is the most controllable way to push break-even out (payroll tornado above).
7. **Funding of about 16M EGP (USD 315k) is available** to carry 42 months of losses; the assumed opening cash is only 3M, so a 12.7M raise or owner funding is implicit.
8. **No COD / no deposit exemptions / bank-transfer-only** keeps bad debt near 0.6% of GMV. A payment gateway (decision: "not now") would add fees of roughly 2-3% of GMV if ever required [ASSUMPTION, not modelled].

## 8. Risks to the model itself

- Principal vs agent: the store books margin as net revenue (supplier fulfils). If a regulator or accountant treats Montra as principal, revenue and COGS gross up with no EBITDA change, so margin percentages in this file would look 20x smaller.
- Prices of the locked switches are all hypotheses (code defaults are 0 or `{}`); the model uses doc examples (300 EGP provider/trader subscription, 100/200 tender fees from `docs/TENDERS.md` and `docs/SERVICES.md`) as anchors, not evidence.
- The model holds the team flat after Year 3, applies 15% annual wage growth but holds fees flat while order values inflate 12%/yr.
- Cash row ignores working capital, escrow float (deposits are held, not earned) and VAT remittance timing.
- Corporate tax is 22.5% on cumulative positive profit; it ignores incentives and the five-year loss expiry.
- SaaS and marketplace are in one P&L; if ERP is spun into its own entity, the marketplace alone needs a materially different cost base.

## 9. How to use and re-run

1. Change `Scenarios!C3` (1 conservative, 2 base, 3 optimistic). All sheets recompute.
2. Edit yellow cells on `Assumptions` (columns D-F per scenario; column C is the live pick). Sensitivity levers `x_volume`, `x_conv`, `x_aov`, `x_take` default to 1.00 and scale the whole model.
3. The snapshot table on `Scenarios` and the static tables on `Sensitivity` are pasted values from recalculation runs (LibreOffice headless); re-run after changing inputs. Everything else is formulas (9,600+ formula cells).
4. Sheets: `Scenarios`, `Assumptions`, `Marketplace`, `Store`, `Cabin`, `Services_Tenders`, `ERP_SaaS`, `Opex`, `P&L`, `Sensitivity`, `ReadMe`.


> **Owner update (2026-12-14):** the launch free period is **6 months** (`monetization.earliestOpenDate` 2027-06-13), not 12; the ERP is sold separately. The month-13 / month-19 timings above are the original base case; re-run the model with the 6-month period before relying on them.
