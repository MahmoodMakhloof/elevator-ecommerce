# MONTRA — Implementation Roadmap

Date: 2026-12-13 (rev. 2, Phase 0 complete) · Branch: `audit/phase-0-complete`

Sources: `MONTRA_PRODUCT_AUDIT.md`, `MONTRA_TECHNICAL_AUDIT.md`, `MONTRA_UX_AUDIT.md`, `MONTRA_SEO_AUDIT.md`, `MONTRA_SECURITY_AUDIT.md`, `MONTRA_BRAND_AUDIT.md`, `MONTRA_BUSINESS_AUDIT.md`, `MONTRA_BUSINESS_MODEL.md`, `MONTRA_MARKET_RESEARCH.md`, `MONTRA_GO_TO_MARKET.md`, `MONTRA_FINANCIAL_MODEL.md` (+ `finance/montra_financial_model.xlsx`), `MONTRA_ECOSYSTEM_ARCHITECTURE.md`.

Status legend: PASS · FAIL · NOT VERIFIED · REQUIRES HUMAN APPROVAL · DONE · TODO

## What Phase 0 established

1. **Montra is two working systems, not one.** Marketplace monorepo (NestJS + Prisma + MySQL, 3 Next.js sites, 2 Expo apps) and Montra ERP (separate repo, NestJS + Drizzle + PostgreSQL/RLS, Flutter app, phases 0–7 built). They share a logo and nothing else: no identity, no catalogue link, no data flow. Recommended target: **federate** (SSO + catalogue API + event integration), not merge — `MONTRA_ECOSYSTEM_ARCHITECTURE.md` §3.
2. **The marketplace cannot yet earn what the plan assumes.** Of 7 locked profit switches only the two tender fees have a complete money path; subscription price maps are empty (`settings-registry.ts:798,1320` default `{}`). Live revenue = store margin + cabin 4%.
3. **The ERP carries the financial model.** Base case: ERP = 61% of Year-3 revenue; operating break-even month 42; peak funding ≈ EGP 15.7M. All inputs are hypotheses — there is no traction data.
4. **The repo is public and its history leaks data** (SEC-1, verified 2026-12-13): DB dump with user rows + bcrypt hashes and a `wp-config.php` with credentials in history; `TEST_CREDENTIALS.md` in the tree.
5. **The catalogue was scraped from the main Egyptian competitor (egylifts)**, images included; licensing is open.
6. KSA is gated (EGP hard-coded ~140 places, no ZATCA Phase 2, no local suppliers, entity/Nitaqat counsel needed).

## Stage gates

### Gate 0 — Owner decisions (blocking; see list below)

### Stage 1 — Risk removal (Now, P0/P1; eng work small once approved)

| ID | Item | Status |
|---|---|---|
| SEC-1 / T-1 | Make repo private **or** purge history (git filter-repo + force-push) and rotate every credential ever committed; delete `TEST_CREDENTIALS.md` | REQUIRES HUMAN APPROVAL |
| SEC-2 | Confirm ERP `next@16.4.0` against current advisories; upgrade if affected | TODO (verify first) |
| SEC-3 | Patch 11 high backend deps; raise CI audit gate to `high` | TODO |
| SEC-4/11 | Admin/finance: shorter sessions + 2FA | TODO |
| SEC-5 | ERP: remove app-role ability to set `app.bypass_rls`; owner DB creds out of API env | TODO |
| PR-1 | Client logos «من عملائنا» — confirm relationship + permission | REQUIRES HUMAN APPROVAL |
| CAT-1 | Scraped catalogue/images provenance — license, replace, or rewrite | REQUIRES HUMAN APPROVAL |
| B-7 | Supplier agreement rewrite (single margin, no COD, open-market clause, cabin 40/60) — lawyer | REQUIRES HUMAN APPROVAL |
| B-8 | Name an owner + SLA per ops queue (receipts, verification, disputes) | REQUIRES HUMAN APPROVAL |
| PR #55 | `v9/security` has nothing master lacks — close | REQUIRES HUMAN APPROVAL |

### Stage 2 — Make the money paths real (before any switch opens)

- Payment flows for `providers.contractBilling`, `usedMarket.featuredEnabled`; fill subscription price maps; KPI-gated switch opening (Business Model decisions 1–2).
- Deal-confirmation signal: small capped `dealReward`, inferred-deal reporting (B-4).
- Retire stale model docs: `SYSTEM_OVERVIEW.md`, `BUSINESS_OVERVIEW.html` (COD/old model), `docs/ARCHITECTURE.md` (Next 14/Cloudinary).

### Stage 3 — Ecosystem foundation (after D0 approval)

Federated integration epics, in order (`MONTRA_ECOSYSTEM_ARCHITECTURE.md` §5): E1 identity (OIDC, OTP-proofed linking — never auto-merge), E2 buyer Organization ↔ ERP tenant, E3 `PartIdentity` (adds part-number fields to `Item`; matching accuracy unknown until real ERP part lists exist), E4 M2M API + outbox + signed webhooks, E5 money units/currency (remove EGP hard-coding), E6 entitlements. First shipped journey: **ERP part request → marketplace RFQ draft**, then ERP purchase → automatic deal confirmation.

### Stage 4 — Brand consolidation (Option A, no customer-site restyle)

One token source for all apps incl. ERP; collapse 6 conflicting design-system docs; one trust word; consistent product names. Each visible change previewed small first (owner rule after the Oct-2026 rollback).

### Stage 5 — Egypt pilot (GTM 12-week plan)

Greater Cairo, independent maintenance firms, 15–25 verified traders seeded first, store + RFQ + «اطلب فني»; tenders/used/studio quiet via `pilot.hiddenSections`.

### Later — KSA/GCC (ERP first), cabin "project mode", intelligence layer
Each gated on its prerequisites in the GTM and architecture docs. No "Montra Intelligence" in UI until a product ships.

## Owner decisions — consolidated (each has a recommendation in its source doc)

| # | Decision | Recommendation | Source |
|---|---|---|---|
| D0 | Target architecture: federate vs merge | Federate | Architecture §3 |
| S1 | Repo: make private vs purge history | Private now + rotate credentials; purge later | Security SEC-1 |
| C1 | Scraped catalogue/images | Get license or replace images before publicity | Market research |
| 1–2 | What opens a profit switch, and order | Earliest date + KPI gates; opt-in switches first | Business Model §8 |
| 3 | `tenders.creationFee` (charges the customer) | Set to 0 | Business Model §8 |
| 5 | `dealReward` in pilot | Small, capped | Business Model §8 |
| 7–8 | ERP billing + hosting | Bank transfer first; own host before first paying tenant | Business Model §8 |
| 9 | ERP↔market integration timing | Design now, build after pilot read-out | Business Model §8 |
| 11 | KSA order | ERP first | Business Model §8 |
| 14 | Free year includes store margin + cabin 4%? | No — they stay; copy must not say "free" for orders | Business Model §8 |
| A3 | Binding PO in open market vs contact reveal | Keep reveal; add opt-in "protected deal" later | Architecture ARCH-3 |
| A5 | Cabin: fixed-price chain vs tender bids | Keep fixed-price; add "project mode" for non-standard | Architecture D5 |
| BR | Trust word «موثّق» vs «معتمد»; «تاجر» vs «مورّد»; trader-portal name | «موثّق»; decide terms once in UX glossary | Brand audit |
| G1 | Does the free year include the ERP? | Owner to confirm | GTM |

Full lists: Business Model §8 (18 items), Architecture §7 (D0–D6), Brand audit §6, Security "Things that require the owner".

## Never without authorization
Production deploys · destructive migrations · data changes · history rewrites / force-push · repo visibility changes · removing client logos · activating payments · pushing these strategy/security docs to a public remote.
