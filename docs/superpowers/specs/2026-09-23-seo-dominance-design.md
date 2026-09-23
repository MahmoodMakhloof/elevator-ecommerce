# SEO Dominance Program — Design

**Date:** 2026-09-23
**Status:** Approved (Approach A + parallel GBP)
**Owner:** Mahmoud Makhloof
**Target:** montralift.com — #1 for Egyptian elevator parts, maintenance, and B2B project supply

---

## 1. Goal

Make montralift.com the default destination for elevator parts and elevator
maintenance information in Egypt, across four audiences:

1. **Parts buyers** — transactional queries (`قطع غيار مصاعد`, part names, brand names)
2. **Maintenance/repair searchers** — fault and symptom queries (`المصعد لا يتحرك`)
3. **Local buyers** — governorate and city intent across the 27 governorates
4. **B2B** — contractors and maintenance companies with BOM/quotation/tender intent

"Number one" is defined here as a **ranking goal with a revenue floor**: top-3
Arabic SERP positions on the priority query set, with organic-sourced RFQ volume
as the guardrail metric that proves rankings are the right ones.

---

## 2. Diagnosis (evidence-based, 2026-09-23)

### What is already done and does not need rework

Verified by reading the codebase, not assumed:

| Area | Evidence |
|---|---|
| Canonical URLs | `app/{page,items,categories,guides,blog}` all set `alternates.canonical` |
| Dynamic sitemap | `app/sitemap.ts` — statics + categories + 26 guides + blog + all products |
| robots.txt | `app/robots.ts` — 18 account paths disallowed, crawl budget protected |
| Arabic-first rendering | Static `ar_EG` metadata in root layout; cookie-locale removal restored ISR on all 1,291 product pages |
| Site structured data | `SiteJsonLd` — Organization + WebSite + SearchAction + `areaServed: EG` |
| Guide structured data | `GuideJsonLd` — TechArticle + FAQPage + BreadcrumbList |
| Product structured data | `ProductJsonLd` — Product + Offer + BreadcrumbList, offer suppressed when unpriced |
| Arabic SEO slugs | `productCanonical()` / `categoryPath()`, 1,291 backfilled |

**Conclusion: there is no meaningful technical SEO debt.** Any plan that opens
with a technical audit is selling work that is already finished.

### The two real problems

**Problem 1 — Product pages carry no content.**

Measured against the dev database (43 items, a 3% sample):

- 43/43 product descriptions are **under 80 characters**
- The longest description in the sample is **76 characters**
- 8/43 (19%) consist of the product name plus a few words
- 0/43 are empty — so this is a *templated thin* pattern, not missing data

Combined with the catalog's provenance (scraped from EgyLifts, 1,282 EgyLifts
images), Google sees ~1,291 pages that are thin *and* derivative of a site that
published first. Google gives the ranking to the original source.

**This is the ceiling on the entire program.** No schema, no backlinks, and no
local pages lift a page whose unique content is one sentence. Every other
workstream is gated on fixing this.

**Problem 2 — No on-site measurement.**

No GA4, no GTM, no Microsoft Clarity, no conversion events anywhere in
`frontend-client`. Search Console exists (so query data is available to mine),
but there is no way to connect a ranking to an RFQ or an order. Optimising
without this is guessing.

### Corrections to common advice (do not do these)

- **HowTo schema** — Google removed HowTo rich results in 2023. The guides'
  5-step structure should NOT be marked up as HowTo. No benefit.
- **FAQPage rich results** — restricted to government and health sites since
  August 2023. Already emitted on guides; harmless, but expect no rich result.
- **hreflang** — deliberately not used. Arabic is the single canonical version;
  the English toggle is client-side. Adding hreflang would reintroduce the
  duplicate-content problem that the cookie-locale removal solved.

---

## 3. Strategy: Approach A + parallel GBP

**Rejected — Approach B (programmatic scale-first):** shipping 27 governorates
x 52 categories onto an already-thin catalog is the exact fingerprint of
Google's scaled-content-abuse and doorway-page policies. Fast impressions,
real risk of a sitewide quality demotion costing a year to recover.

**Rejected as primary — Approach C (local/conversion-first):** fastest revenue,
lowest risk, but wins Maps and branded search rather than the category.

**Selected — Approach A:** differentiate the catalog, then build topical
authority on it, then scale location and B2B pages onto that foundation.
Slowest to show impression growth (~3 quiet months) but the only sequence where
month-4 scaled pages rank instead of being classified as bulk.

**Google Business Profile runs in parallel from week 1** — it is independent of
the catalog work, carries zero quality risk, and compounds slowly, so it should
start immediately rather than wait for Phase 3.

### Sequencing and gates

```
Phase 0  Measurement          [HARD GATE — nothing downstream ships until green]
Phase 1  Differentiate        catalog content + merchant-listing schema
Phase 2  Authority            topical map, guide expansion, competitor gaps
Phase 3  Reach                GBP (from wk1), citations, GATED governorate pages
Phase 4  Convert              organic -> RFQ funnel, B2B landing pages
```

Phases 1 and 2 run in parallel after the Phase 0 gate. Phase 3's programmatic
pages are gated on the Phase 1 quality bar (below). Phase 4 follows.

### The quality gate (keeps Phase 3 out of penalty territory)

A generated page (governorate, brand, comparison) may ship **only if** it meets
all of:

1. >= 300 words of Arabic content unique to that page (not templated boilerplate)
2. >= 5 real catalog items actually available for that intersection
3. Genuine local information — real coverage terms, delivery times, pricing
4. No duplicate H1/title across the generated set
5. Manual spot-check of a 10% sample before the batch is indexed

Intersections that fail the gate are **not published** — not published thin.

---

## 4. Subagent team

Nine specialists in five squads.

| Squad | Agent | Brief |
|---|---|---|
| **0 · Measure** | `seo-analytics-engineer` | GA4 + GTM + Clarity wiring, conversion events, organic->RFQ attribution, KPI dashboard |
| | `seo-data-analyst` | Mine existing GSC data for real queries; build the baseline; weekly rank tracking |
| **1 · Differentiate** | `catalog-content-architect` | Author the long-tail layer that does not exist: specs, compatibility data, fault-symptom cross-links, at 1,291-item scale |
| | `schema-engineer` | Merchant-listing completeness: `priceValidUntil`, `hasMerchantReturnPolicy`, `shippingDetails`, `aggregateRating`, `itemCondition` |
| **2 · Authority** | `arabic-content-strategist` | Topical entity map; Egyptian professional Arabic briefs; guide + blog expansion |
| | `competitor-intel-analyst` | EgyLifts and others — SERP, content, and link gaps; what they cannot copy back |
| **3 · Reach** | `local-seo-specialist` | GBP, NAP consistency, Egyptian citations, gated governorate pages |
| | `offpage-outreach-strategist` | Link prospecting: trade bodies, contractors, suppliers, Egyptian industry press |
| **4 · Convert** | `cro-sales-engineer` | Organic->RFQ conversion, B2B landing pages, sales enablement off search intent |

---

## 5. Phase detail

### Phase 0 — Measurement (hard gate)

- GA4 property + GTM container wired into `frontend-client`, env-gated
- Microsoft Clarity for session replay on high-intent pages
- Conversion events: `rfq_submitted`, `add_to_cart`, `checkout_completed`,
  `bom_uploaded`, `whatsapp_click`, `quote_requested`
- GSC verification via env-configurable meta tag
- Baseline snapshot: current impressions, clicks, avg position, indexed pages
- **Production re-run of the thin-content measurement against all 1,291 items**

**Exit criteria:** GA4 receiving events, GSC baseline exported, production
content audit complete.

### Phase 1 — Differentiate

- Extend the `Item` model with structured spec fields (load, voltage, dimensions,
  compatibility) — real data only, never invented
- Author unique Arabic content per item, prioritised by GSC impression data
  (highest-impression thin pages first, not alphabetically)
- Cross-link every product to the relevant guides in the existing 26-guide set
  and vice versa (`relatedPartCategories` / `relatedPartKeywords` already exist)
- Complete merchant-listing schema (Squad 1 `schema-engineer` brief above)
- Google Merchant Center product feed — free Shopping listings

**Exit criteria:** priority-tier items >= 300 words unique Arabic; merchant
listing schema validating in Rich Results Test.

### Phase 2 — Authority

- Topical entity map covering the full elevator domain, mapped against the
  existing 26 guides to find gaps
- Expand guides and blog against that map, in Egyptian professional Arabic
- Competitor gap analysis driving the content backlog priority

### Phase 3 — Reach

- **Week 1, parallel:** Google Business Profile created, verified, categorised,
  populated; NAP consistent with `SiteJsonLd` contact data
- Egyptian citations and directories
- Governorate pages — **only those passing the Section 3 quality gate**

### Phase 4 — Convert

- Organic->RFQ funnel instrumentation and optimisation
- B2B landing pages for BOM/tender/project-supply intent
- Sales enablement driven by real search intent data

---

## 6. KPIs

| Metric | Baseline | 3 mo | 6 mo | 12 mo |
|---|---|---|---|---|
| Indexed pages (GSC) | TBD Phase 0 | stable | +30% | +60% |
| Non-brand organic clicks | TBD Phase 0 | +20% | +150% | +400% |
| Top-3 priority keywords | TBD Phase 0 | 5 | 25 | 60 |
| Products >= 300 words unique AR | ~0 / 1,291 | 300 | 800 | 1,291 |
| Organic-sourced RFQs | 0 (unmeasured) | measured | +50% | +200% |
| Referring domains | TBD Phase 0 | +10 | +40 | +100 |

Months 1-3 are deliberately quiet on traffic. Judge Phase 1 on content
coverage, not clicks.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Thin/derivative catalog caps all rankings | Phase 1 is the gate on everything; nothing scales before it |
| Programmatic pages trigger quality demotion | Section 3 quality gate; unpublished beats thin |
| Invented product specs damage trust and rankings | Real engineering data only; refuse to fabricate |
| Content work outpaces measurement | Phase 0 is a hard gate |
| Supplier anonymity constraints | Content must never expose supplier identity (existing invariant) |

---

## 8. Scope boundaries

**Explicitly out of scope:** hreflang, HowTo schema, paid search, social media
management, and any bulk page generation that fails the quality gate.
