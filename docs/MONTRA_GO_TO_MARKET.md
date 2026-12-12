# MONTRA — Go-To-Market Plan (Phase 0 audit)

Prepared 2026-12-13. Companion: `docs/MONTRA_MARKET_RESEARCH.md` (source IDs `S#` refer to its section 11; market facts are not repeated here).

**Binding constraints [REPO: `docs/MASTER_PLAN.md` §2, §3]**
1. Year one is mostly free. The supply side (traders/suppliers/factories) pays later; monetisation switches are locked for ~1 year, then opened one by one while watching the metrics page. No revenue targets are set in this plan for year one.
2. Egypt first; multi-country geography is designed in (`geo_countries`), but only EG is live. `'EGP'`/`formatEGP` are still hard-coded; this must be removed before any other country opens.
3. Pilot scope proposed in the master plan: Greater Cairo, with store + RFQ market + "اطلب فني" promoted; other sections run without promotion. Enforced by `pilot.hiddenSections` and `pilot.regions` [REPO: `docs/PILOT.md`]; out-of-area requests go to a waitlist.
4. No payment gateway ("مش دلوقتي"): bank transfer + wallet + deposit; no COD. Success metric chosen for the pilot: **confirmed deals per week** (growth page).
5. Customers never see supplier identity in the store flow; the open RFQ market lets the customer reveal the trader's contact after choosing an offer [REPO: memory invariants, `docs/OPEN_MARKET.md`]. Messaging must respect this.
6. Labels: `[FACT]` verified; `[HYPOTHESIS]` target to be validated; `[ASSUMPTION]` input I made; `[DECISION NEEDED]` owner call.

---

## 1. Segments and ICPs

| ID | ICP | Why they buy | Willing to pay? | Montra surfaces | Priority (EG) |
|---|---|---|---|---|---|
| ICP-1 | **Independent maintenance/installation company** (5-50 technicians) | Fast price + stock + one-stop BOM; stops losing customers while waiting for supplier quotes [REPO: Pillar 1] | Parts margin only; ERP seats later | Store, RFQ market, BOM tool, Pro pricing, ERP | **Beachhead** |
| ICP-2 | **Freelance lift technician** | Needs a part today, works from phone; wants leads | Low; lead credit | Store, RFQ, technician network | Support (referral engine) |
| ICP-3 | **Parts supplier/trader** (shop, importer) | New demand channel, RFQ leads, quotes | Commission later (tiered, set by policy [REPO: `commission-policy.ts`]) | Business app/portal, catalogue, RFQ inbox | **Must seed first (supply)** |
| ICP-4 | **Cabin/lift factory** | Orders from studio; deposit in escrow | Cabin commission 4% [REPO: FactoryDemo] | Cabin Studio, factory portal | Phase 2 |
| ICP-5 | **Building owner / property manager / developer** | Maintenance quotes, emergency repair, tenders | Pays suppliers, not Montra | RFQ, "اطلب فني", tenders | Demand source |
| ICP-6 | **Contractor / project owner** | Tender for full lift project, BOM export | Tender fee (refundable if no bids) | Tenders, BOM | Phase 2 |
| ICP-7 | **Used-equipment seller** | OLX-style listing | Free | Used market | No promotion in pilot |
| ICP-8 | **Large maintenance company or facility group** (enterprise) | Fleet maintenance, ERP, framework supply | Contract | ERP + supply agreement | Phase 3 |

**Beachhead (Egypt) = ICP-1 in Greater Cairo (Cairo, Giza, Qalyubia), supplied by 15-25 verified traders (ICP-3).** Rationale: they are the "hero" in the messaging guide [REPO: MARKETING_PILLARS], they transact repeatedly, they sit in the pilot geography, and they are the same people who would later buy the ERP. [HYPOTHESIS: market facts supporting this: large assembled/import-dependent base S3 and skills gap S3; no installed-base number found.]

---

## 2. Egypt entry plan

### 2.1 Positioning
Per the repo: "اعرف، سعّر، اكسب" and the four pillars (instant price, everything in one place, authentic parts, buy with confidence). Against egylifts [S11]: Montra's wedge is transparent price + BOM/calculator + trust blocks + RFQ with verified suppliers, not catalogue size (egylifts shows 944 visible SKUs in four categories and claims 5,000+; the repo catalogue has ~1,291 items).

### 2.2 Acquisition channels (Egypt)

| Channel | Segment | Tactic | Existing asset [REPO] | Cost/effort | Metric |
|---|---|---|---|---|---|
| Direct field sales | ICP-1, ICP-3 | 2 people visit workshops/shops (Shobra, Abdeen, Gesr El-Suez, 6th Oct clusters [ASSUMPTION: names of trade clusters to be verified]) with a phone-first demo; onboard in 10 minutes | Business app/portal, Pro pricing | Salary + transport | visits -> signups |
| Supplier partnerships | ICP-3 | Offer free year, free catalogue upload (we do the upload from their price list), RFQ leads, no fee until the lock lifts | Import tools, per-supplier pricing | Time | verified suppliers, SKUs priced |
| WhatsApp-first | ICP-1/2/3 | Montra concierge on WhatsApp (templates `montra_part_request`, `montra_offers_received`, `montra_rate_trader`); join and post in existing trade groups with value (price checks), never spam | Concierge bot, growth funnel (contact -> request -> offer -> deal) | Low | requests/week |
| SEO + content | ICP-1/5 | 30+ Arabic articles live; product pages server-rendered with JSON-LD; calculator and scenario pages (planned P1) | Sitemap, hash-guarded seeder, `/seo` Search Console page | Low | non-brand clicks, RFQ conversions |
| Referral «هات زميلك» | ICP-1/2/3 | Invite code + WhatsApp link; reward = wallet credit (not withdrawable by default); qualifies on first chosen offer or delivered order within 90 days; cap per month | Fully built (`docs/REFERRAL.md`) | Reward budget set in `referral.rewardAmounts`; [DECISION NEEDED: EG amount] | referrals qualified/active user |
| Industry associations & events | ICP-1/8 | Not identified. Egyptian lift trade bodies/chambers: **not researched**; first task is to list 3-5 and attend | - | - | [UNKNOWN] |
| Training / technician academy | ICP-2 | Short WhatsApp video lessons using "maintenance guide" content; egylifts runs an academy [S11] so this is a parity move | `docs/maintenance-guide-review-2026-09-22.md`, fault codes | Medium | learners -> signups |
| Social video | ICP-1/2 | Feature reels, studio ad, partners ad exist in `marketing/` | `marketing/feature-reels`, `partners-ad`, `studio-ad` | Low | views -> installs |
| Paid ads | ICP-1 | Only after retention proven; test Google Search in Arabic on part-name queries | Attribution capture built | Budget [DECISION NEEDED] | CAC |

### 2.3 Onboarding and customer success (Egypt)

| Step | ICP-1 (buyer firm) | ICP-3 (supplier) |
|---|---|---|
| Day 0 | OTP signup, choose "company"; verification docs optional | Concierge calls; upload tax card + commercial register; Montra uploads their first 50 SKUs from a price list |
| Day 1-3 | First RFQ or BOM sent by our guided request; first offer within target (growth metric "first valid offer in N minutes") | First priced SKU + coverage governorates + notification channel (WhatsApp) |
| Day 7 | "اشتريت؟" follow-up; request rating | First RFQ answered; see lead -> deal funnel |
| Day 30 | Pro pricing eligibility, invite 2 colleagues | Weekly stock/price refresh habit; dues and statements explained |
| Churn signal | No request in 30 days | No answer to 3 RFQs; stale prices |
| Owner | Ops inbox person (to be named; master plan lists "who reviews receipts/approvals" as a launch decision) | Same |

### 2.4 B2B sales pipeline

Stages: **Lead -> Qualified -> Demo -> Pilot -> Proposal -> Negotiation -> Contract -> Activation -> Retention.** Three separate processes because the buyer, price, and risk differ. Exit criteria are gates; if not met, the lead stays in the stage or drops.

#### 2.4.1 Marketplace process (supply onboarding + demand)

| Stage | Supply (trader/supplier/factory) exit criterion | Demand (firm/owner) exit criterion |
|---|---|---|
| Lead | Name + phone + city + category; source recorded (visit, referral, directory, WhatsApp) | Phone + city + need type; source recorded |
| Qualified | Sells lifts parts/cabins; in pilot geography or willing to ship there; has tax card or can get one; 30+ sellable SKUs or access to a price list | Buys parts/services at least monthly, or has an active project; in pilot geography |
| Demo | Saw RFQ inbox + catalogue editor on their phone; understands "free year, dues later" in writing | Saw instant price/BOM; submitted a test request |
| Pilot | Uploaded >=50 SKUs with prices; answered 3 real RFQs | Placed first real RFQ or order via platform |
| Proposal | **Marketplace stage collapses to "terms accepted":** commission policy and supply terms shown; no custom pricing | n/a (no proposal for self-serve) |
| Negotiation | Only exceptions: exclusivity, delivery zones, payment terms | Only for large baskets (deposit rules, delivery) |
| Contract | Supplier agreement + KYC checked in admin | Terms of use accepted in app |
| Activation | >=1 confirmed deal within 30 days of signup | >=2 confirmed deals within 60 days |
| Retention | Prices refreshed monthly; response rate above threshold; dues paid when the lock lifts | Repeat order within 90 days; referral sent |

#### 2.4.2 ERP SaaS process ("Montra ERP")

[ASSUMPTION: the year-one-free decision applies to ERP as a free design-partner phase. DECISION NEEDED: owner to confirm. ERP price is [UNKNOWN] until tested; anchors in the research doc section 5.3.]

| Stage | Exit criterion |
|---|---|
| Lead | Maintenance company with >=5 technicians and >=20 contracted lifts |
| Qualified | Pain confirmed (paper/Excel/WhatsApp dispatch), has a decision-maker, 1+ technicians with Android smartphone |
| Demo | Live demo in Arabic on their own data sample (assets, a work order, technician app offline mode) |
| Pilot | 30-60 day pilot with 3+ technicians and >=20 assets imported; weekly check-in; success criteria agreed in writing (e.g., work orders closed in app, reports sent to client) |
| Proposal | Seat/asset price + onboarding scope; hosting option (SaaS vs private hosting per ERP plan [REPO: montra-erp PLAN.md]) |
| Negotiation | Discount for design-partner logo/case study; data import terms; SLA |
| Contract | Signed order form; admin owner named; e-invoice/ETA handled by customer's own accountant unless Montra ERP adds it |
| Activation | All technicians logged in; first preventive-maintenance plan scheduled; first client report sent |
| Retention | Weekly active technicians >=60% of seats [HYPOTHESIS]; QBR; marketplace cross-sell: parts orders from work orders |

#### 2.4.3 Enterprise contracts (framework supply, fleet maintenance, tenders)

| Stage | Exit criterion |
|---|---|
| Lead | Developer, facility manager, hospital/mall group, or large maintenance company with 100+ lifts |
| Qualified | Named buyer, annual lift count or project pipeline, procurement process mapped (vendor registration, tender rules; for public bodies Law 182/2018 [S35]) |
| Demo | Executive demo: BOM, cabin studio, vendor panel with Montra picking supplier (customer never sees supplier), financial controls |
| Pilot | One real project/batch through platform with escrow/deposit; acceptance report |
| Proposal | Quote with supplier-agnostic price; payment terms; warranty text from published policy |
| Negotiation | Payment terms (they will ask for 60-90 days); legal review of liability limits (`docs/LEGAL_REVIEW.md`) |
| Contract | Framework agreement; vendor registration complete; PO issued |
| Activation | First PO delivered and invoiced; e-invoice per ETA/ZATCA done by the invoicing entity |
| Retention | Quarterly review; repeat PO; reference |

### 2.5 90-day Egypt launch plan (year-one-free consistent)

Assumes Phase 3/3b product work is shipped or in parallel (master plan: UX/IA, Figma, user tests precede launch). No pricing/monetisation changes in this plan.

| Weeks | Focus | Actions | Exit gate |
|---|---|---|---|
| **0 (pre-flight)** | Readiness | Set `pilot.regions` = Cairo/Giza/Qalyubia and `pilot.hiddenSections` = tenders, used, projects, studio [REPO example in PILOT.md]; name ops inbox owners and response time; publish terms/privacy (lawyer); WhatsApp templates approved; Search Console wired; agree KPI baseline on the growth page | Checklist green; staging test by 5 users per role (master plan) |
| **1-2** | Supply seeding | Build target list of 60 traders (directories S18, Facebook, egylifts seller list, field visits); visit/call 40; onboard 15; catalogue uploads done by Montra staff | >=15 verified suppliers, >=500 priced SKUs, >=3 per top-10 category |
| **3-4** | Demand seeding, closed | Invite 30 ICP-1 firms (personal contact); give them real RFQs; concierge on WhatsApp 7 days/week for first offer under N minutes; publish 4 more Arabic articles on price intent | 30 firms active; >=40 RFQs; median first offer <= 60 min [HYPOTHESIS] |
| **5-6** | Referral and trade-group presence | Switch on `referral.enabled` with a modest reward; post price-check content in trade groups; first 2 short case videos | 15 qualified referrals; WhatsApp requests/week growing |
| **7-8** | Open the beachhead, still no paid ads | Public launch to Greater Cairo; press/associations outreach (none identified yet: research first); calculator/scenario pages if shipped | 100 firms registered; weekly confirmed deals >= 20 [HYPOTHESIS] |
| **9-10** | Retention | Weekly cohort review; call every churned supplier; fix top 3 friction points from funnel | D30 buyer repeat >= 35% [HYPOTHESIS] |
| **11-12** | Prove and decide | ERP design-partner outreach to the 5 most active ICP-1 firms; decide whether to add Alexandria or open services/tenders sections; write the monetisation-readiness memo (does not switch anything on) | Go/no-go review with owner using KPI table below |

### 2.6 Egypt KPIs (all HYPOTHESIS targets, to be reset after weeks 1-4 baseline)

| KPI | Day 30 | Day 60 | Day 90 | Source of measure |
|---|---|---|---|---|
| Verified suppliers | 15 | 25 | 40 | admin |
| Priced SKUs | 500 | 1,000 | 1,300 (full catalogue incl. alternates) | admin |
| Registered firms (ICP-1) | 30 | 100 | 250 | users |
| RFQs/week | 10 | 40 | 100 | growth page |
| Median time to first valid offer | <= 120 min | <= 60 min | <= 45 min | `growth.firstOfferMinutes` |
| RFQ -> chosen offer rate | 20% | 30% | 35% | growth funnel |
| Confirmed deals/week (North Star) | 5 | 20 | 50 | metrics page |
| Month-2 repeat rate (buyers) | - | 25% | 35% | cohort |
| Organic non-brand SEO clicks/week | baseline | +30% | +100% | Search Console |
| Referral qualification rate | - | 10% of invitees | 15% | referral admin |
| ERP design partners signed | 0 | 2 | 5 | pipeline |

---

## 3. Saudi Arabia entry plan (GATED)

**Status: not ready. Do not market in KSA until every prerequisite below is met.** The product today hard-codes EGP (`'EGP'`, `formatEGP`), which breaks pricing, invoices, wallets and referral rewards for SAR [REPO: MASTER_PLAN §3 deferred items; `docs/GEOGRAPHY.md`].

### 3.1 Readiness prerequisites

| # | Prerequisite | Status | Evidence / note |
|---|---|---|---|
| P1 | Legal entity in KSA: CR; possibly MISA investment licence for a foreign-owned entity | [UNKNOWN] route; sources conflict | S45 |
| P2 | Nitaqat plan: any sales/ops staff in KSA count toward quotas; non-compliance blocks visas and **government tenders** | Needs counsel | S36 |
| P3 | E-commerce law compliance: disclose CR/tax numbers; store registration via MoC route | Needs counsel | S45 |
| P4 | ZATCA Phase 2 e-invoicing (clearance for B2B, QR, UBL 2.1) for any invoice Montra itself issues; or contractual structure where suppliers invoice | **Not implemented**; [DECISION NEEDED: merchant vs agent model] | S25, S26 |
| P5 | VAT 15% logic by country (not 14%) | `Country.vatRate` exists; invoice code must read it | S31, S32 |
| P6 | SAR currency (remove hard-coded EGP), currency-per-wallet, referral amounts in SAR | **Not done** | MASTER_PLAN |
| P7 | Payments: mada, Apple Pay, STC Pay, bank transfer (SARIE/IBAN); gateway not chosen (memory suggests Moyasar/Tap for KSA; unconfirmed) | **Not done** | S42-S44 |
| P8 | Local suppliers: >=10 Saudi-based parts sellers or a Saudi warehouse partner; shipping zones and rates | **None** | no local supply found |
| P9 | SASO compliance for parts that need conformity assessment | [UNKNOWN] | S37 |
| P10 | Arabic localisation for Gulf terms; Saudi glossary | Partial | UX_GLOSSARY planned |
| P11 | Saudi WhatsApp number/templates; Etimad/vendor registrations if pursuing tenders | None | S33 |
| P12 | Demand validation: 15 discovery interviews with Saudi independent maintenance firms (OEM captivity risk: top five ~75% [S4]) | **Not done** | |

### 3.2 When the gate opens: shape of entry
- **ICP:** independent maintenance companies and technicians in Riyadh/Jeddah/Dammam; facility managers; contractors with Etimad exposure. OEM-served buildings are out of reach.
- **Beachhead [HYPOTHESIS]:** Riyadh independent maintenance firms + 10 Riyadh parts sellers; start RFQ-only (no escrow store) to avoid ZATCA/stock complexity, with suppliers invoicing directly. Validate before committing; no KSA traction exists today.
- **Channels:** direct sales (Saudi-resident Arabic-speaking seller; Nitaqat consequences), Saudi suppliers' own networks, SEO in Gulf Arabic (content separate from Egyptian dialect), WhatsApp (Saudi number), trade fairs (not researched), classifieds sites as lead sources (Haraj, OpenSooq [S16, S17]).
- **Onboarding/CS:** same playbook as Egypt, Gulf-hours support, SAR price lists, ZATCA-compliant supplier invoices.
- **Pipeline:** same three processes; enterprise process adds Etimad vendor registration, Nitaqat certificate, Zakat/tax certificates (consultancy-listed docs [S33]).
- **KPIs (post-gate hypothesis):** 15 verified Saudi suppliers and 50 firms in first 90 days; deals/week reported separately in SAR.

---

## 4. GCC entry plan (GATED, after KSA)

| Item | Plan |
|---|---|
| Gate | KSA has at least 3 months of stable weekly deals, and Country config supports multi-currency/VAT/e-invoicing in code |
| Order of countries | UAE first [HYPOTHESIS: installed base ~120k by 2031 per S10; market regulations not researched]; Kuwait/Qatar/Oman/Bahrain not researched [UNKNOWN] |
| ICP | Same as KSA but also cross-border Egyptian exporters of parts/cabins to GCC (Egypt-supplied cabins/parts are a natural export story) [ASSUMPTION] |
| Prerequisites per country | Local entity or agent; VAT/e-invoicing; AED/QAR/KWD/OMR/BHD formatting (KWD, OMR, BHD have 3 decimals; `currencyDecimals` exists in geo table [REPO]); payments; elevator regulation research |
| Channels | Supplier partnerships first (importers in Jebel Ali / Sharjah are a likely supply [ASSUMPTION; not verified]); SEO; WhatsApp |
| KPIs | Per country: 10 suppliers, 30 firms, 10 deals/week by day 120 [HYPOTHESIS] |

---

## 5. Cross-market risks and dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| Supplier liquidity: buyers arrive, no offers | Fatal | Seed supply first (section 2.5); Montra staff answer RFQs by calling suppliers during first 8 weeks (concierge) |
| Disintermediation: customers reveal contact then deal off-platform | Weak monetisation later | Accept in year one (free); measure "اشتريت؟" outcomes; later: dues model based on policy [REPO] |
| Catalogue provenance (scraped from egylifts; image licensing open [REPO: SEO_ACTION_ITEMS.md:131]) | Legal/PR | Resolve before launch publicity; replace images with supplier-provided ones |
| WhatsApp as incumbent | Adoption | Use WhatsApp as a channel and speed benchmark |
| Counterfeit/authenticity claims | Trust | Only claim provenance where verified; no unverified "100% original" copy |
| ERP unit economics | Unknown | Design-partner phase; price after 5 partners |
| Regulation unknowns (EG Civil Defence, ETA scope for marketplaces) | Compliance | Counsel before paid phase |
| No installed-base data | Cannot size | Use bottom-up inputs (research doc section 4) as pilot deliverable |

---

## 6. What to build/decide before launch (owner list)

1. [DECISION NEEDED] Does the free-year decision cover the ERP? Which design-partner terms?
2. [DECISION NEEDED] Referral reward amount for EG (setting empty = no reward).
3. [DECISION NEEDED] Name the ops inbox owners and response-time SLA.
4. [DECISION NEEDED] Marketplace as merchant or agent for ETA/ZATCA purposes (tax adviser).
5. Resolve catalogue image licensing.
6. Commission 3 discovery sprints: 20 Egyptian firms (parts spend, offline share), 15 Saudi firms (OEM captivity), 10 suppliers (willingness to pay later).
7. Identify and approach 3-5 trade associations or chambers (none identified in this pass).
