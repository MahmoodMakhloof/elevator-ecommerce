# MONTRA — Product Audit (Phase 0)

Date: 2026-12-13 · Branch: `audit/phase-0-discovery` · Scope: product positioning, trust, business-model consistency.

Method: read the repository (frontend-client, backend, docs, prior `audit-reports/`) and fetched the live site (montralift.com: `/`, `/items`, `/categories`, `/categories/doors`, `/sitemap.xml`) as HTML. No browser screenshots were taken in this phase, and nothing was built or run (see Technical Audit, T-0).

Priorities: **P0** blocks production · **P1** high business impact · **P2** important · **P3** enhancement.

---

## What the product actually is (verified in code)

The brief describes an ecosystem. Most of it exists as real routes and backend modules, so the positioning is not invented:

| Brief capability | Exists? | Evidence |
|---|---|---|
| Parts marketplace / store | Yes | `frontend-client/app/items`, `categories`, `brands`; ~1,198 public items live |
| RFQ / request for quotation | Yes (core flow) | `app/need`, `app/market/requests`, `app/l/request`, `cart/quote` |
| Supplier (trader) marketplace | Yes | `frontend-trader/`, public `app/traders/[slug]` |
| Tenders | Yes | `app/tenders`, `app/provider/tenders`, `docs/TENDERS.md` |
| Cabin Design Studio | Yes | `app/studio`, `app/design-cabin`, `docs/cabin/` |
| Technical resources | Yes | `app/guides`, `app/fault-codes`, `app/blog`, `app/answers` |
| Used equipment | Yes | `app/used`, `packages/used-market` |
| Technician / service network | Yes | `app/technicians`, `app/provider`, `app/services` |
| BOM / projects | Yes | `app/projects/tool`, `docs/BOM_TOOL.md` |
| Montra ERP | **Yes — separate repo** (correction 2026-12-13) | `github.com/MahmoodMakhloof/montra-erp`: field-service/maintenance SaaS, phases 0–7 done (NestJS + Drizzle + PostgreSQL/RLS, Flutter technician app). Not integrated with the marketplace; see `MONTRA_ECOSYSTEM_ARCHITECTURE.md` |
| AI industry intelligence | **No** (a chatbot KB script exists: `scripts/generate-chatbot-kb.ts`) | — |

**Rule for later phases:** "Montra AI / Intelligence" must not appear in navigation, copy or brand architecture until it ships. "Montra ERP" exists but is not linked from the marketplace; any cross-promotion waits for the owner's launch decision.

---

## Issues

### PR-1 · Government and institutional logos shown as "من عملائنا" (our clients) — **P0, REQUIRES HUMAN APPROVAL**

- **Description:** The homepage trust band, under the heading «يثق بنا التجار والعملاء» → «من عملائنا», shows logos of the Egyptian Armed Forces (القوات المسلحة المصرية), Ministry of Interior (وزارة الداخلية), Egyptian Tax Authority (مصلحة الضرائب المصرية), Emperor Developments and المصريين للإسكان والتنمية والتعمير.
- **Evidence:** live `https://montralift.com/` (2026-12-13). Logos come from admin-managed showcase clients (`fetchShowcaseClients()` in `frontend-client/lib/trust/server.ts`, rendered by `components/home/v11/TrustSection.tsx`); heading copy in `frontend-client/lib/i18n/home.ts` (`trust.clients`, AR line 76 / EN line 174: "Some of our clients").
- **Business impact:** On a marketplace page, "our clients" reads as "these bodies buy parts on Montra". If the relationship is elevator installation/maintenance work done by مصاعد مونترا as a contractor (not marketplace use), the claim misdescribes it. Government marks also carry legal and reputational risk if used without permission.
- **Recommended solution:** The owner confirms, per logo, (a) the real relationship and (b) permission to display. Then either relabel truthfully (e.g. «جهات نفّذنا لها مشاريع مصاعد» if that is the fact) or remove. Relabel text only after the owner confirms the wording — the audit does not guess it.
- **Files:** `frontend-client/lib/i18n/home.ts`, admin showcase-clients data, `components/home/v11/TrustSection.tsx`.
- **Verification:** every displayed logo has a recorded relationship + permission; heading wording matches that relationship in AR and EN.

### PR-2 · Catalogue meta description promises delivery the model does not provide — **P1**

- **Description:** `/items` description says «بأسعار عادلة من موردين معتمدين وشحن لكل المحافظات». The current model (SYSTEM_OVERVIEW, homepage steps) is quote-first: the buyer reveals the trader's number and agrees price and delivery directly; Montra takes no online payments. "Shipping to every governorate" is a Montra-level promise the platform does not make, and «معتمدين» (accredited) differs from the site's own term «موثّقين» (verified).
- **Evidence:** `frontend-client/app/items/page.tsx` (`DESCRIPTION`); live title/description of `/items`.
- **Impact:** the search snippet sets an expectation the transaction can't meet; inconsistent trust vocabulary.
- **Solution:** rewrite to the quote-first model, using «موثّقين». Audit every page's metadata for "shipping", "guarantee", "accredited" claims (`grep -rn "شحن\|معتمد\|ضمان" frontend-client/app`).
- **Verification:** no metadata promises Montra-run delivery/payment; one term for verification across the site.
- **Status (this branch):** `/items` and `/categories` metadata rewritten to the quote-first model with «تجار موثّقين». Still open, needs owner input:
  - `frontend-client/lib/seo/product-meta.ts:81` adds «أصلي من موردين معتمدين، مع إرجاع واستبدال خلال 14 يوم» to **every product description**. Confirm that a 14-day return/exchange is still guaranteed (and by whom — Montra or the trader) now that buyers pay traders directly; "أصلي" is also a per-item claim the platform can't guarantee for every listing.
  - `frontend-client/lib/i18n/translations.ts:184` «آلاف القطع الأصلية» — the live catalogue is ~1,198 items; "thousands" overstates it.


### PR-3 · Internal docs describe an old business model — **P2**

- **Description:** `SYSTEM_OVERVIEW.md` ("Status: Production Ready", Jan 2026) still describes Browse → Cart → **Pay** → automatic order assignment to traders, commission deduction from payments. Commit #99 just removed Paymob/Fawry; the live site says Montra takes no online payments.
- **Impact:** new team members, contractors and AI agents build against the wrong model (the brief's own §7 "business model consistency" requirement).
- **Solution:** mark `SYSTEM_OVERVIEW.md` superseded and point to a single current model doc (who supplies, who is paid, who delivers, per flow: RFQ market, store, tenders, services, cabins).
- **Verification:** one source of truth linked from `README.md`.

### PR-4 · "Apps coming soon" block on the homepage — **P2**

- **Description:** section «مونترا على هاتفك» with store badges marked «قريبًا».
- **Evidence:** live homepage.
- **Impact:** a homepage slot spent on something users can't use yet; weakens a page whose job is the RFQ conversion.
- **Solution:** hide until store links are live (feature flag), or reduce to one line in the footer.
- **Verification:** no non-functional download CTA above the footer.

### PR-5 · Headline count vs category counts — **P3**

- **Description:** homepage says 1,198 parts; category counts sum to ~1,190 (+8 home lifts on `/categories`).
- **Impact:** small, but numbers that don't add up invite doubt.
- **Solution:** confirm both use the same visibility filter (public + active); if some items have no category, fix the data.
- **Verification:** headline = sum of top-level category counts, or the difference is explained.

### Verified as already correct (no action)

- Trust numbers are real and thresholded: verified traders/providers are hidden under 10 (`TrustSection.tsx`, `MIN_VERIFIED`).
- Sample sealed offers are labelled «مثال توضيحي».
- Site-level `aggregateRating` only renders from Montra's own order reviews above a threshold (`components/seo/SiteJsonLd.tsx`, `hasPublicRating`).
- No testimonials are shown — none fabricated.
