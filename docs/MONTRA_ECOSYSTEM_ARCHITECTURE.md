# MONTRA Ecosystem Architecture — Phase 0 audit (Marketplace + ERP)

Status: PROPOSAL for owner review. Date: 2026-12-13. Author: architecture audit (docs only, no code changed).
This document proposes; it does not decide. Every item marked **[OWNER DECISION]** needs explicit approval from the owner (Mahmoud Makhloof) before any work starts.

Conventions: `path:line` evidence is relative to the marketplace repo (`/Users/mahmoodmakhloof/Projects/elevator-phase0b`, "MKT") or the ERP repo (`/Users/mahmoodmakhloof/Projects/montra-erp`, "ERP", read-only). Anything not confirmed in code is labelled **[UNVERIFIED]**. `exists / partial / missing` are judged against the capability's meaning in a shared platform, not against the system's own needs.

Binding owner decisions this document respects (`docs/MASTER_PLAN.md:23-57`): keep NestJS + MySQL/Prisma + Next.js + Expo; two apps and three websites with shared components; one geography (countries then regions, per-country currency/tax/payment methods); "no rewrite of working systems" (owner working rule, this brief).

---

## 0. Executive summary

1. MKT and ERP are two healthy, tested, deployed-shape products with **different tenancy models** (MKT: one global multi-sided marketplace, no tenant column; ERP: strict per-company tenants with Postgres RLS), **different identity stores** (both key people by phone, both HS256 JWT, separate secrets and tables), and **different data stacks** (MySQL 8 + Prisma 5 vs PostgreSQL 16/PostGIS + Drizzle).
2. They have **no integration surface today**: neither has API keys, machine-to-machine auth, outbound webhooks, or an OIDC provider (verified by grep, section 2.6). The only shared concept is "a spare part", and the two catalogues cannot be joined because MKT `Item` has no SKU/OEM/barcode column at all (`backend/prisma/schema.prisma:1551-1604`) while ERP `parts` is per-tenant free-coded (`apps/api/src/db/schema.ts:725-757` in ERP).
3. The flagship journey (a) (ERP work order to supplier PO) is blocked less by technology than by **two MKT product rules**: the open market deliberately ends at a contact reveal ("Montra stays out of the deal", `docs/OPEN_MARKET.md:3-8`, `backend/src/open-market/market-complete.controller.ts:55`) and customers never see supplier identity (`common/supplier-privacy.ts`). A PO needs a binding acceptance object that does not exist. This is an owner product decision, not an engineering detail.
4. Journey (b) (Studio to factory) is **about 70% built** in MKT but as a different model from the one in the brief: a fixed-price, auto-assigned factory chain with 40% escrow (`CabinOrder`, `CabinOrderAssignment`, `DepositTransaction`), plus a thin side door that turns a design into a tender draft with prose only (`backend/src/cabin/cabin-commerce.service.ts:394-422`). There is no cabin BOM and no structured spec handed to factories.
5. **Recommendation: Option 1 (Federated), staged**, with an Organization-link and a catalogue/RFQ integration API owned by MKT. Details and the decisions it needs are in sections 3 and 7.

---

## 1. Current-state map

### 1.1 Side by side

| Dimension | Marketplace (MKT) | ERP |
|---|---|---|
| Product | Open RFQ market, store, services/technicians, tenders, used market, BOM tool, Cabin Studio, Pro pricing, trader dues ledger, chatbot, WhatsApp | Field-service maintenance SaaS: faults/work orders, dispatch, PM plans, contracts, spare parts + warehouses + vans, custody, reports (`README.md:1-12`, `docs/PLAN.md`) |
| Backend | NestJS 10, Prisma 5, MySQL 8 (`backend/package.json:53,107`; `schema.prisma:10`) | NestJS 11, Drizzle, PostgreSQL 16 + PostGIS (`README.md` Stack table) |
| Model count | 170 Prisma models (`grep -c '^model '` on `schema.prisma`, 6172 lines) | about 50 tables in a single file `apps/api/src/db/schema.ts` (about 1,400 lines) |
| Web | `frontend-client` (Next 16.5.1), `frontend-trader`, `frontend-admin` (3 separate Next apps, per-app lockfile and Docker context, `docs/SHARED_PACKAGES.md:11-17`) | One Next 16 admin panel `apps/web` (Tailwind 4, next-intl, TanStack Query) |
| Mobile | Expo ~58 (`mobile/apps/customer/package.json:16`): customer app + business app, shared `mobile/packages/core` | Flutter technician app `apps/mobile` (offline-capable) |
| Repo shape | Per-app npm projects, `packages/` copied by `scripts/sync-shared.mjs` (approach C, `docs/SHARED_PACKAGES.md:60-70`) | pnpm + turbo workspace, `packages/shared` (`@montra/shared`: permissions, zod schemas) |
| Auth | Phone-OTP (WhatsApp) + email/password; HS256 JWT `{sub,email,role,tokenVersion,oiat,cls}` (`backend/src/auth/auth.service.ts:665-673`); cookie or Bearer (`strategies/jwt.strategy.ts:13-19`); scoped "studio" token exchange (`cabin/studio-session.controller.ts:60,103`) | Email/phone + password; 15-min HS256 access token + rotating refresh families, reuse revokes family (`apps/api/src/auth/tokens.service.ts:22-33`, README Security model) |
| Tenancy | **None.** Global multi-sided; isolation by role + owner checks in services | **Row-Level Security** per tenant; `set_config('app.tenant_id')` per transaction (`apps/api/src/db/db.service.ts:42`); every table `tenantIsolation()` |
| Orgs | `TraderProfile` 1:1 with a User (`schema.prisma:505` `userId @unique`) + `BusinessMember` OWNER/SALES/ACCOUNTS (`:651-696`); buyers are individual Users (+ `CustomerVerification` for pro company type, `:4395`) | `tenants` > `branches` > `users` (`schema.ts:52-160`) |
| Roles | Enum `UserRole` ADMIN/TRADER/CUSTOMER/CABIN_MANUFACTURER/FINANCE (`schema.prisma:14-20`) + business-permissions matrix for team members | Per-tenant `roles` rows, `resource.action` permission strings, data scope TENANT/BRANCH/SELF (`packages/shared/src/permissions.ts:2,41,80`) |
| Money | `Decimal(19,4)` major units, currency column (default `"EGP"` in 9 places), offers `Decimal(15,3)` (`schema.prisma:4131-4160`) | `integer` minor units (`parts.averageCost`, `externalPurchases.unitPrice`, `schema.ts:725-757,890-926`) |
| Async | `@nestjs/schedule` crons with DB/Redis cron lock (`common/cron-lock.service.ts`), Redis optional (`common/redis-link.ts`), WhatsApp outbox | Redis + BullMQ (`cron` + `delivery` queues), Postgres advisory locks, SSE live events (`events/events.service.ts:12-40`) |
| Storage | `UploadedAsset` + local/volume storage (`docs/STORAGE.md`) | MinIO (S3) |
| Deploy | One VPS, Docker Compose, GHCR images, `deploy.yml` + `scripts/deploy/{plan,gate,deploy-release}.sh`, rollback workflow | Docker Compose SaaS + self-hosted license build; `deploy/remote-deploy.sh`, `.github/workflows/{deploy,selfhosted-release,e2e}.yml` |
| Payments | Manual bank transfer + receipts, wallet, cabin deposit escrow; `PaymentProvider` interface ready but gateway "not now" (`MASTER_PLAN.md:41`, `payments/payment-provider.spec.ts`) | Paymob (EGP) / Moyasar (SAR) for **SaaS subscription billing only** (`billing/providers.ts`, `schema.ts:1278`) |
| Localisation | Arabic-first, `Country`/`Region` with `currency`, `vatRate`, `mobilePattern`, `paymentMethods` (`schema.prisma:4221-4268`, `docs/GEOGRAPHY.md`) but EGP hard-coded widely (section 5, E10) | `tenants.country/currency/timezone/defaultLocale` (`schema.ts:52-76`); `COUNTRIES` EG + SA (`packages/shared/src/locale.ts:7-22`) |
| Docs staleness | `docs/ARCHITECTURE.md` (376 lines, last touched 2025-12-08) still describes Next 14, Cloudinary, Railway; do not rely on it. Truth lives in `docs/MASTER_PLAN.md`, `docs/GEOGRAPHY.md`, `docs/SHARED_PACKAGES.md`, per-feature docs | `docs/PLAN.md` (Arabic, 292 lines) is current; README current |

### 1.2 Module inventory

MKT backend modules (`backend/src/`, 70 directories): auth, users, traders, business, items, client-items, categories, brands, orders, sub-orders, stock, supplier-listings, supplier-selection, pricing-engine, commissions, payments, wallet, financial-dispositions, delivery-notes, returns, shipping, open-market, tenders, projects (BOM tool), cabin, services, service-jobs, providers, used-market, reviews, trust, verification, notifications, whatsapp, chat (chatbot), activity-logs, settings, geo, i18n, upload, storage, analytics, monitoring, ops, growth, referral, blogs, sections, home, internal, superadmin, support.

ERP API modules (`apps/api/src/`): auth, users, roles, branches, company, customers, sites, work-orders, dispatch, tracking, pm (preventive maintenance + contracts), inventory (parts, warehouses, vans, part requests, outside purchases, custody, approvals), catalog (sector templates), reports, insights, imports, notifications, events, audit, billing, license, platform, admin, ai, mail, storage, jobs, health, selfhosted.

### 1.3 Capability matrix (the "core platform" test)

Legend: **E** exists, **P** partial, **M** missing. "Shared-ready" asks: could the other system call it today?

| # | Capability | MKT | ERP | Evidence (MKT / ERP) | Shared-ready today |
|---|---|---|---|---|---|
| 1 | Unified auth / SSO | **P** — full auth, but it is the marketplace's own IdP-less JWT; no OIDC/JWKS, HS256 shared-secret only | **P** — same: own HS256, separate secret | `auth/auth.service.ts:665`, `strategies/jwt.strategy.ts:25-50` / `auth/tokens.service.ts:22-39` | No. Two HS256 secrets; no token a third party can verify without the secret |
| 2 | Organizations and memberships | **P** — supplier/factory orgs only (`TraderProfile`+`BusinessMember`); buyer companies are not organizations | **E** — `tenants`, `branches`, `userBranches` | `schema.prisma:503,666` / `schema.ts:52,78,157` | No common org entity; MKT has no "buyer organization" |
| 3 | Multi-tenancy | **M** (by design: single global tenant) | **E** — RLS per tenant, app role without table ownership | `schema.prisma` (no tenant column) / `db/db.service.ts:42`, `drizzle/0001_init.sql:17-79` | Incompatible by construction; must stay federated or MKT must adopt a tenant concept |
| 4 | RBAC / permissions | **P** — fixed role enum + business-permissions matrix for team (`@MemberAccess`) | **E** — per-tenant custom roles, `resource.action`, scopes, "cannot grant above own role" | `schema.prisma:14`, `commissions/trader-commission.controller.ts` (`@MemberAccess`) / `packages/shared/src/permissions.ts` | No shared permission vocabulary |
| 5 | Shared product catalogue / identity | **P** — rich storefront `Item` (Arabic slugs, SEO, brand, specs JSON, 1,291 curated items in prod per owner notes) but **no SKU/OEM/MPN/GTIN column** | **P** — per-tenant `parts` with `code`, `barcode`, `compatibleAssetTypeIds`, no brand/OEM | `schema.prisma:1551-1604`; only free-text `partNumber` inside `PartRequest.lines` JSON (`:3959`) / `schema.ts:725-757` | **No**: nothing to join on (ARCH-4) |
| 6 | Suppliers | **E** — `TraderProfile`, `SupplierListing` (price/stock/lead time/score), supplier selection, dues ledger | **M** — no supplier table; only free text `externalPurchases.supplierName` | `schema.prisma:1604`, `supplier-selection/` / `schema.ts:906` | MKT side only |
| 7 | Customers | **E** — `User` CUSTOMER, `CustomerVerification` (pro tech/company) | **E** — `customers` per tenant (building owners; they never log in) | `schema.prisma:384,4395` / `schema.ts:269`, `docs/PLAN.md:23` | Different meaning (buyer vs served client) |
| 8 | Orders | **E** — store `Order`/`SubOrder`/`OrderItem`, `CabinOrder`, supplier assignment, delivery notes, returns, price lock | **P** — work orders (service), `externalPurchases` (spend), no sales/purchase orders | `schema.prisma:1016,1735,2727`; `orders/orders.controller.ts:48` / `schema.ts:403,890` | MKT `POST /orders` is the only PO-like endpoint (store items only) |
| 9 | RFQs | **E** — open market multi-line RFQ (1-30 lines), partial offers, per-line prices, PRO flag, files; tenders (sealed bids, award) | **M** | `schema.prisma:3893,4131,4950`; `open-market/open-market.controller.ts:187-280`; `docs/OPEN_MARKET.md` / — | MKT only; but ends at contact reveal, no PO (ARCH-3) |
| 10 | Payments | **P** — bank transfer + receipts, wallet, deposit escrow with ledger invariants; no gateway | **P** — gateway only for SaaS plan billing | `schema.prisma:2872,2967`, `cabin/deposit-escrow.service.ts` / `billing/billing.service.ts`, `schema.ts:1278` | Not mergeable: different purposes |
| 11 | Notifications | **E** — in-app `Notification`, push `DeviceToken`, WhatsApp outbox + templates, quiet hours, fallback | **E** — in-app, FCM `userDevices`, e-mail, WhatsApp templates, preferences, SSE | `schema.prisma:1431,3847`, `notifications/`, `whatsapp/` / `schema.ts:559,692`, `notifications/` | Two WhatsApp template sets on (probably) different WABAs **[UNVERIFIED]** |
| 12 | Documents | **P** — `UploadedAsset`, signed private market files, branded invoice PDF via Puppeteer (`common/pdf.util.ts`, `invoice-template.ts`), delivery notes | **P** — `attachments`, MinIO, printable work order, Excel/PDF reports | `schema.prisma:3101,1974,1849` / `schema.ts:531` | No shared document store or signed-link scheme (MKT uses HMAC links, `open-market.controller.ts:136`) |
| 13 | Audit log | **P** — `ActivityLog` + `BusinessMemberAction`; immutability not enforced at DB level **[UNVERIFIED]** | **E** — append-only, runtime role has no UPDATE/DELETE | `schema.prisma:1488,697` / `schema.ts:210`, README Security model | Different schema; no common event envelope |
| 14 | Reporting | **P** — admin KPIs, market insights, financial analytics (`open-market-admin.kpis.ts`, `docs/FINANCIAL_ANALYTICS.md`) | **E** — 13 reports, Excel export, scheduled e-mail, dashboard, job costing | `reports/`, `insights/` | Separate; cross-system BI would need a warehouse (out of scope) |
| 15 | Search | **P** — Arabic typo-tolerant search on MySQL (`common/arabic-search.util.ts`), no search engine, no FULLTEXT index in schema | **P** — `ilike` only (`customers/customers.service.ts:30`) | `common/arabic-search.util.ts` | MKT search is the only one good enough for catalogue matching |
| 16 | Workflow engine | **M** — hard-coded state machines (`OrderStatus` + transition maps, offers, tenders) | **M** — hard-coded work-order/PM/approval state machines (`approvalStatus`, `partRequestStatus` enums, `schema.ts:719-722`) | `schema.prisma:22-33` / `schema.ts:719` | Not needed as an engine; need a shared event/status contract instead |
| 17 | Integrations / API | **P** — REST + Swagger (`main.ts:5`), HMAC WhatsApp webhooks (`whatsapp/hmac.ts`), **no API keys, no outbound webhooks** | **P** — REST + OpenAPI docs, provider webhooks inbound (Paymob/Moyasar), **no API keys, no outbound webhooks** | grep `apiKey|ApiKey|webhook` in `schema.prisma` returns nothing / `billing/billing.controller.ts` only | **No M2M surface on either side** (ARCH-2) |
| 18 | Localisation | **P** — Arabic-first i18n, `Country` config table, but EGP hard-coded (E10 below) | **P** — `ar`/`en`, EG+SA, per-tenant currency; money in minor units | `schema.prisma:4221`, `i18n/` / `packages/shared/src/locale.ts:7` | Currency/units differ (Decimal major vs int minor) |
| 19 | Feature entitlements | **P** — `settings-registry.ts` flags (market.phase etc.), trader plans (`market-plan`), `ProviderSubscription` | **E** — `PLANS` limits, trial/grace/read-only, license key for self-hosted | `settings/settings-registry.ts:2366`, `schema.prisma:4792` / `packages/shared/src/plans.ts:5-40`, `license/` | Two unrelated entitlement models |

Summary: ERP is stronger on **platform primitives** (tenancy, RBAC, audit, plans, queues, offline mobile). MKT is stronger on **commerce primitives** (catalogue, suppliers, RFQ/offers/tenders, escrow, Arabic search, WhatsApp). The ecosystem needs both halves; neither system can absorb the other's missing half cheaply.

---

## 2. Overlaps and conflicts

### 2.1 Duplicated concepts

| Concept | MKT | ERP | Conflict / note |
|---|---|---|---|
| Person | `User` (`schema.prisma:384`), phone unique (`loginPhone`, `:403`), email nullable-unique | `users` (`schema.ts:125`), `email` and `phone` **globally unique** across tenants (`:141-146`) | Same human can exist in both; phone (E.164) is the only reliable join key. ERP phone is `varchar(20)` NOT NULL, MKT phone-only accounts have a random unusable password hash |
| Company | `TraderProfile.companyName/taxId/commercialRecord` (`:503-512`) | `tenants.name`, `customers` | No shared company id. A buyer company has no MKT entity |
| Spare part | `Item` + `SupplierListing` | `parts` + `stockLevels` + `warehouses` | Different identity (ARCH-4) |
| Supplier | `TraderProfile` (+ anonymous to customers) | free text `supplierName` | ERP has no supplier master |
| Technician | `ServiceProviderProfile`, `ServiceJob`, `ProviderSubscription` (`schema.prisma:4469-4792`) | `technicianProfiles`, `attendance`, `locationPings`, `leaves` (`schema.ts:579-690`) | Marketplace technician is an independent freelancer/company; ERP technician is an employee of a tenant. Same person may be both |
| Notification | `Notification`, `DeviceToken`, WhatsApp outbox | `notifications`, `userDevices`, SSE | Parallel stacks; no common event schema |
| Audit | `ActivityLog` (mutable table) | `auditLogs` (append-only) | Different guarantees |
| Payment/plan | Orders, wallet, deposits | SaaS plan billing | Unrelated money flows; must not be merged |
| Maintenance subscription | `MaintenanceSubscription/Invoice/Visit` (`schema.prisma:3499-3598`) | `contracts`, `pmPlans`, `pmOccurrences` (`schema.ts:1073,1152,1202`) | **Product overlap**: MKT already models maintenance contracts and visits for customers; ERP models them for the maintenance company. Positioning decision, see ARCH-12 |
| Country/currency | `Country`, `Region` | `COUNTRIES` constant | Compatible concept, different storage |

### 2.2 Different data layers

| Aspect | MKT | ERP | Consequence |
|---|---|---|---|
| Engine | MySQL 8 (`provider = "mysql"`, `schema.prisma:10`) | PostgreSQL 16 + PostGIS | No cross-DB joins, no shared transactions. Integration must be eventually consistent (outbox, idempotency keys) |
| ORM | Prisma 5 (`backend/package.json:107`) | Drizzle | Not a problem under federation; a hard blocker for Option 2/3 (shared ORM layer rewrite) |
| IDs | UUID strings (`@default(uuid())`) | `uuid().defaultRandom()` | Compatible: both UUID v4 text |
| Money | `Decimal(19,4)` major | `integer` minor | Conversion rules must be in the contract (ARCH-9) |
| Time | MySQL `DateTime` (UTC by convention) **[UNVERIFIED]** | `timestamp with time zone` | Normalise to ISO-8601 UTC at the API boundary |
| Isolation | App-level only | RLS | MKT adopting tenants would be a high-risk change to a money-handling system |

### 2.3 Different mobile stacks

Expo/React Native (customer + business apps, `mobile/packages/core`) vs Flutter (technician app). They serve **different audiences** (buyers/sellers vs a tenant's field staff), so convergence has little product value. Recommendation: keep both; integrate by deep links and a shared auth token, not by sharing code (section 3).

### 2.4 Product-rule conflicts (more important than technical ones)

| Rule (MKT) | Evidence | Conflicts with ERP journey because |
|---|---|---|
| "Montra stays out of the deal"; contact reveal is the only record of the win | `docs/OPEN_MARKET.md:3-8`; `POST /market/requests/:id/deal` records the outcome after the fact (`open-market/market-complete.controller.ts:55`) | A PO/order tracking needs a binding accept inside the platform |
| Customers never see suppliers; supplier identity stripped at the API boundary | `common/supplier-privacy.ts`, `docs/` owner invariant 2026-09-20 | ERP stock receipt, warranty, and accounting want a supplier identity |
| Contact masking in offers | `open-market/contact-mask.ts` | ERP buyer cannot attach supplier phone/WhatsApp to the PO |
| Offers private to their request's customer; no public price aggregate | `docs/BOM_TOOL.md` (estimate section) | Cross-tenant ERP buyers would each only see their own quotes (fine), but price intelligence cannot feed back to ERP |
| No COD, prepaid bank transfer FULL or dashboard DEPOSIT on store orders | `orders/orders.controller.ts:129`, `CreateOrderDto.bankTransferAmount` (`orders/dto/create-order.dto.ts:181`) | ERP PO flow must follow the same payment gating |
| Marketplace is free/low-friction for the requester in year 1; profit switches locked | `MASTER_PLAN.md:25-34` | B2B ERP buyers may expect invoicing/credit terms (not modelled) |

### 2.5 Dev-process conflicts

MKT: per-app Docker contexts and lockfiles, copy-sync of shared code (`docs/SHARED_PACKAGES.md`); ERP: pnpm workspace + turbo. Merging repos (Options 2/3) would force one of them to re-plumb CI/CD and lockfiles. Federation avoids it.

### 2.6 Verified absence of an integration surface

- MKT: `grep -i "apikey|api_key|webhookEndpoint"` in `backend/prisma/schema.prisma` returns nothing. Swagger exists (`backend/src/main.ts:5`). Auth is user JWT only; the nearest M2M-like thing is the scoped Studio token (`cabin/studio-session.controller.ts:60,103`, `studio-session.ts`), which proves the team already knows the token-exchange pattern.
- ERP: `grep -il "api-key|apiKey|webhook"` hits only `billing/*`, `ai/*`, `config/env.ts`, `admin/*` (provider keys and payment callbacks), not an inbound or outbound integration API.

---

## 3. Target architecture options

### 3.0 Target picture (all options)

One ecosystem = **one identity for a person**, **one organization notion** that can own an ERP tenant and a marketplace buyer/seller account, **one catalogue identity for a part**, and **a small event contract** for the shared journeys. The options differ in *where* those live and how much is moved.

### Option 1 — Federated (RECOMMENDED)

Keep both systems, databases, ORMs and apps. Add:

```mermaid
flowchart LR
  subgraph ERP[ERP: Postgres, RLS per tenant]
    ERPAPI[API] --- ERPDB[(PG16)]
  end
  subgraph MKT[Marketplace: MySQL]
    MKTAPI[API] --- MKTDB[(MySQL 8)]
  end
  IDP[Identity layer<br/>OIDC provider + JWKS<br/>phone = join key]
  GW[Integration API<br/>M2M credentials, scopes,<br/>idempotency, signed webhooks]
  CAT[Catalogue identity API<br/>owned by MKT]
  ERPAPI <-->|OIDC / token exchange| IDP
  MKTAPI <-->|OIDC / token exchange| IDP
  ERPAPI <-->|REST + webhooks| GW
  GW <--> MKTAPI
  MKTAPI --- CAT
  ERPAPI -->|match / suggest| CAT
```

- **Identity layer (E1)**: an OIDC provider (RS256 + JWKS), initially hosted *inside the MKT backend* (it owns the larger user base and phone-OTP) behind a clean interface so it can be extracted later. ERP keeps its own `users` and tenant roles; a link table maps `ERP user/tenant` to `identity subject`. No password migration is forced on day 1.
- **Organization link (E2)**: a new `Organization` (or `BusinessAccount`) concept in MKT for buyer companies, 1:1 linkable to an ERP `tenant.id`. Membership roles map by a documented table (e.g. ERP `purchasing.approve` to MKT `ACCOUNTS`).
- **Catalogue identity (E5)**: MKT owns a canonical `PartIdentity` (id + manufacturer part number + brand + GTIN/barcode + alt codes) and crosswalks `Item`, `SupplierListing`, and ERP `parts.id` to it. ERP stores `marketplacePartId` (nullable) on `parts`.
- **Integration API (E6)**: M2M client credentials per ERP tenant, scoped; idempotency keys; a transactional **outbox** in each system; signed outbound webhooks; versioned `/api/v1/integration/*`.
- **Journey objects**: ERP `part_requests` get `source=MARKETPLACE` and `externalRef`; MKT `PartRequest` gets `origin={system,tenantId,externalRef}`.

Pros
- No rewrite; preserves RLS, escrow/ledger invariants, and the tested money paths on both sides (owner rule: don't rewrite working systems).
- Honours the owner's stack decision verbatim: ERP is a separate product that happens to use another stack; no migration of MKT to anything.
- Smallest blast radius: each journey can ship independently behind a flag.
- Keeps ERP sellable standalone (SaaS + self-hosted license `license/`), which matters commercially. A self-hosted ERP cannot depend on MKT's DB.
- Org/tenancy mismatch is solved by a link table, not a data model merge.

Cons
- Two databases, two deploys, two sets of migrations; eventual consistency and reconciliation work is permanent.
- Identity layer is net-new security-critical code (ARCH-1) and a new availability dependency.
- Duplicate concepts stay duplicated (users, notifications, audit); UX consistency depends on shared design tokens, not shared code.
- Catalogue crosswalk is a data-quality project (manual mapping, ARCH-4).

Migration impact: additive only. MKT: new tables (Organization, PartIdentity, integration clients, outbox), new endpoints. ERP: nullable columns (`parts.marketplacePartId`, `part_requests.externalRef/source`), link tables, outbox. No destructive migration on either production DB.
Risk: **Medium** (security of the identity/M2M layer; contract drift).
Effort: **L** overall (about 3 staged releases; see section 5 sequencing). First vertical slice (account link + catalogue match + RFQ from ERP part request) is **M**.

### Option 2 — Merge the ERP into the marketplace monorepo and DB

Move ERP modules into the MKT NestJS app and MySQL schema (tenancy via a `tenantId` column + Prisma middleware).

Pros: one deploy, one identity store, one DB (transactions across journeys), one codebase.
Cons
- Rewrites a working ERP: Drizzle to Prisma, PostgreSQL to MySQL, loses PostGIS (live tracking, geofence `sites` distance, `locationPings`) and RLS (`apps/api/src/db/db.service.ts:42`); MySQL has no RLS so tenant isolation becomes application-only, a regression of ERP's headline security property (`README.md` Security model).
- Imposes B2B-tenant semantics on a system that today has none; every MKT query would need an audit for tenant leakage on a system that handles money (ARCH-5).
- Breaks the self-hosted ERP SKU (license mode `selfhosted/`, `license/`), or forces it to ship the whole marketplace.
- Flutter app and ERP web need their API contracts re-pointed; ERP test suite (e2e against real PG, `README.md` Tests) must be re-written.
- Contradicts the "don't rewrite working systems" principle. Touching the production money system for a structural preference.
Migration impact: **destructive-class** (new schema, data migration of ERP tenants into MySQL, new backups/restore, new RLS-equivalent test suite).
Risk: **High**. Effort: **XL** (rewrite of about 50 tables, 30 modules, and tests).

### Option 3 — Merge the marketplace into the ERP stack

Re-platform MKT onto NestJS 11 + Drizzle + PostgreSQL 16 with RLS tenants.

Pros: ERP's tenancy/RBAC/audit/plans become the platform base; PostGIS available to the marketplace (nearest technician, delivery zones, `region-distances.ts`).
Cons
- **Directly violates the binding owner decision** to keep NestJS + MySQL/Prisma + Next.js + Expo (`MASTER_PLAN.md:54`); requires owner reversal.
- Rewrites 170 models, about 70 modules, the money ledger invariants (`commissions/ledger-invariants.ts`), escrow, 1,000+ e2e tests (per owner notes) and the whole production dataset; marketplace is live (montralift.com).
- The marketplace has no tenant concept, so "RLS per tenant" does not even apply; the largest data (catalogue, market requests) is global.
- Mobile apps (Expo) are unaffected, but all three Next frontends' API clients (hand-typed axios, `docs/SHARED_PACKAGES.md:36-38`) would be re-verified.
Migration impact: **destructive-class**, full production data migration for a live product.
Risk: **Very high**. Effort: **XXL**.

### Comparison

| Criterion | Opt 1 Federated | Opt 2 ERP into MKT | Opt 3 MKT into ERP |
|---|---|---|---|
| Rewrites working code | No | ERP (50 tables, 30 modules) | MKT (170 models, 70 modules) |
| Respects owner stack decision (MASTER_PLAN:50) | Yes | Yes | **No** (needs reversal) |
| Data-integrity risk (money, tenancy) | Low-Med (new link layer only) | High (RLS lost, tenant leaks) | High (migrating live money data) |
| Time to first integrated journey | Weeks (slice 1) | Months | Months+ |
| Keeps ERP standalone / self-hosted | Yes | No | Yes |
| Long-run operational simplicity | Lowest | Highest | Highest |
| Reversible? | Yes (flags) | No | No |
| Effort | L, staged | XL | XXL |

### Recommendation

**Option 1, Federated, delivered in stages**, because: (1) it is the only option that does not rewrite a working system or touch live money data; (2) it honours the owner's binding stack decision; (3) the real integrity risks (tenant isolation, ledger invariants) stay where they are already tested. The cost is permanent integration plumbing, which is why the first investments are the contract (E6) and the catalogue identity (E5), not UI.

**[OWNER DECISION] required before any build**, in this order:
1. Approve Option 1 (or choose 2/3 and accept the stack-decision reversal for 3).
2. Decide the PO question (section 4a, D1): is "ERP buyer places a binding order against a marketplace quote" a new product capability that supersedes "Montra stays out of the deal" for B2B ERP buyers?
3. Decide supplier anonymity for ERP buyers (D2).
4. Decide whether ERP is positioned as a separate paid product or a bundled marketplace feature (affects entitlements E11 and the maintenance-contract overlap, ARCH-12).
5. Approve who hosts the identity provider (inside MKT backend vs a new service) (D4).

---

## 4. Flagship journeys

### 4a. ERP work order → needed parts → catalogue match → RFQ → quotes → compare → PO → tracking → ERP inventory/work-order update

Legend: **[E]** exists today (path:line); **[B]** must be built; **[D]** blocked on owner decision.

```mermaid
sequenceDiagram
  autonumber
  actor Sup as ERP supervisor
  participant ERP as ERP API (PG, RLS)
  participant ID as Identity layer [B]
  participant GW as Integration API [B]
  participant CAT as MKT catalogue [E+B]
  participant MKT as MKT open market [E]
  actor Trd as Supplier (trader app)
  actor Buy as ERP purchaser

  Sup->>ERP: POST /part-requests {workOrderId, warehouseId, items[]} [E materials.controller.ts:83]
  Note over ERP: stock check against stockLevels, issue from van/warehouse if available [E materials.controller.ts:96]
  ERP->>ERP: shortfall lines (qty needed minus stock) [B: shortfall calculator]
  ERP->>ID: link tenant ⇄ marketplace business account (once) [B E1/E2]
  ERP->>GW: POST /integration/v1/catalogue/match {lines:[{partCode, barcode, brand, mpn, name}]} [B]
  GW->>CAT: match by PartIdentity (mpn/gtin/brand) then fuzzy name [B; fuzzy exists: arabic-search.util.ts]
  CAT-->>ERP: matched Item ids + best listing price range, unmatched lines [B]
  alt matched and orderable from store
    ERP->>GW: POST /integration/v1/orders (store checkout) [B wrapper over E orders.controller.ts:48]
  else unmatched or "ask for quotes"
    ERP->>GW: POST /integration/v1/rfqs {lines≤30, countryCode, regionId, externalRef=partRequestId, expiresAt} [B wrapper over E open-market.controller.ts:187]
    GW->>MKT: create PartRequest (lines JSON, origin=ERP tenant) [E+B origin field]
    MKT-->>Trd: push/WhatsApp to matched traders by category+country [E open-market.dispatcher.ts]
    Trd->>MKT: PUT /trader/market/requests/:id/offer {lines:[{line,unitPrice,leadTimeDays}]} [E open-market.controller.ts trader/market]
    MKT-->>GW: webhook rfq.offer.created [B: no outbound webhooks exist]
    GW-->>ERP: signed webhook → notify purchaser [B]
  end
  Buy->>GW: GET /integration/v1/rfqs/:id/offers (compare per line) [B wrapper over E GET /market/requests/:id :227]
  Note over MKT: offer lineItems carry per-line unitPrice, leadTimeDays, alternative [E schema.prisma:4131-4160]
  Buy->>GW: POST /integration/v1/rfqs/:id/accept {offerId, lines[]} → creates binding PO [B; D1]
  Note over MKT: today only contact reveal + after-the-fact deal [E open-market.controller.ts:269, market-complete.controller.ts:55]
  GW->>MKT: Order/SubOrder + payment gate (transfer FULL/DEPOSIT) [E orders.controller.ts:48,129] or new RFQ-order [B]
  MKT-->>GW: webhook order.status_changed / delivered [B; status data E: orders.controller.ts:160 timeline]
  GW-->>ERP: order tracking events [B]
  ERP->>ERP: POST /inventory/receipts {supplier, items, cost} [E inventory.controller.ts:99]
  ERP->>ERP: link received stock to the work order's part request, close shortfall [B]
  ERP->>ERP: POST /part-requests/:id/receive [E materials.controller.ts:103] → workOrderParts cost updated [E schema.ts:928]
```

Step-by-step status:

| # | Step | Exists today | Must be built |
|---|---|---|---|
| 1 | Technician requests parts on a WO | `POST /part-requests` (ERP `materials.controller.ts:83`), decision `:89`, issue `:96`, receive `:103`, cancel `:110`; status enum PENDING/APPROVED/REJECTED/ISSUED/RECEIVED/CANCELLED (`schema.ts:719`) | Shortfall detection; `source=MARKETPLACE`, `externalRef` columns |
| 2 | Outside purchase today | `externalPurchases` with free-text supplier, invoice image, custody payment (`schema.ts:890-926`) | Keep for cash buys; add optional `marketplaceOrderId` |
| 3 | Link tenant to marketplace account | nothing | E1/E2: identity link, buyer `Organization`, M2M client per tenant |
| 4 | Catalogue match | `GET /client/items` (`client-items.controller.ts:48`), `POST /client/items/availability` (`:93`), `GET /client/items/slug/:slug` (`:106`), Arabic typo-tolerant search util | `PartIdentity` + crosswalk (no SKU/MPN on `Item`, ARCH-4); `POST /integration/v1/catalogue/match`; batch endpoint (the client one is paged for storefronts, and a list API caps at 50 per owner notes) |
| 5 | RFQ creation | `POST /market/requests` with `lines` (1-30, `partNumber`, `brand`, files) (`open-market.controller.ts:187`, `docs/OPEN_MARKET.md` multi-line section); batch `/requests/batch` (`:208`) | Create on behalf of an organization (today requester = a User); `origin`/`externalRef`; idempotency key |
| 6 | Supplier quotes | `PUT /trader/market/requests/:id/offer` with per-line `unitPrice`, `leadTimeDays`, `alternative`, partial offers; `validUntil`; `priceHistory` (`schema.prisma:4131-4160`) | Outbound events when an offer arrives (today only push/WhatsApp to the human customer, `market-notify.ts`) |
| 7 | Compare | `GET /market/requests/:id` returns offers (`:227`); alternatives `GET /market/requests/:id/alternatives` (`market-complete.controller.ts:63`) | Machine-readable compare view (per-line best, lead time, supplier anonymised per D2) |
| 8 | PO / acceptance | **Open market: none** (contact reveal `:269`; post-hoc `deal` `:55`). **Store**: `POST /orders` with `items[].itemId`, address, `bankTransferAmount` (`orders.controller.ts:48`, `create-order.dto.ts:164-201`); tender award `POST /tenders/:id/award` (project-level, sealed bids, companies/traders) (`docs/TENDERS.md:25`) | **[D1]** a binding "accept offer" that creates an order from RFQ lines; reuse `Order/SubOrder` if possible (supplier assignment, price lock, dues ledger already there), else a new `RfqOrder` |
| 9 | Tracking | Order timeline `GET /orders/:id/timeline` (`:160`), `SubOrderStatus`, delivery notes + delivery confirmation (`schema.prisma:1735,1849`) | Webhooks; map statuses to ERP `RECEIVED` |
| 10 | ERP inventory + WO update | `POST /inventory/receipts` (`inventory.controller.ts:99`), `stockMovements`, `workOrderParts` (`schema.ts:801,928`), `receive` | Receipt created automatically from a delivered marketplace order, with supplier (D2), price conversion (ARCH-9) |

Decisions this journey needs: **D1** binding PO inside the platform vs contact-and-agree-offline; **D2** supplier identity exposure to ERP buyers (ERP needs at least a stable pseudonymous supplier id, "Montra" as the seller of record is consistent with the 2026-09-20 invariant and with the Montra-branded offers already in `PartOffer.montraBranded`, `schema.prisma:4180`); **D3** payment terms (prepaid only today; B2B credit is out of scope until decided).

### 4b. Studio cabin design → spec + BOM → manufacturing RFQ → quote compare → factory order (40% deposit escrow) → project tracking

First, **what already exists in MKT** (checked in code and `docs/cabin/`):

| Capability | Status | Evidence |
|---|---|---|
| Studio design (dimensions, doors, COP placement, materials, layout, elevator type/load) | **E** (phases 1-2 deployed per owner notes) | `schema.prisma:2664-2726` (`CabinDesign`), `cabin/layout-check.ts`, `cop-placement.ts`, `elevator-types.ts`, `docs/cabin/3d-studio.md` |
| Server pricing/quote (admin-owned catalogue, factories only price it) | **E** | `cabin/cabin-pricing.service.ts`, `cabin-standard-catalog.service.ts`; `CabinManufacturerOptionPrice` (`schema.prisma:2624`); `GET/PUT /cabin/manufacturer/price-book` (`cabin-manufacturer.controller.ts:61,73`) |
| Immutable spec snapshot on order | **E** | `CabinOrder.configSnapshot` Json (`schema.prisma:2727-2790`) |
| Factory selection | **E but not RFQ**: assignment chain ranked by score and frozen quoted cost; sequential offers with timeouts; accept/reject | `CabinOrderAssignment` (`schema.prisma:2841-2870`), `cabin-assignment.service.ts`, `cabin-assignment-cron.service.ts`, `PATCH /cabin/manufacturer/orders/:id/accept|reject` (`cabin-manufacturer.controller.ts:94,106`) |
| Price lock = worst chain cost + 4% | **E** | `schema.prisma:2736-2749` comment; `MASTER_PLAN.md:38` |
| 40% deposit to platform escrow, settle after delivery, wallet pay, dispute | **E** | `settings-registry.ts:2366-2374` (`cabin_deposit_percent=0.4`); `DepositTransaction` (`schema.prisma:2872-2889`); `cabin/deposit-escrow.service.ts`; `POST /cabin/orders/:id/deposit-receipt|pay-from-wallet|confirm-received|dispute` (`cabin-client.controller.ts:128,144,181,187`) |
| Project tracking | **P**: order status, `shippedAt/ETA/deliveredAt`, `GET /cabin/orders/:id/delivery` (`cabin-client.controller.ts:175`), factory `PATCH orders/:id/status` (`cabin-manufacturer.controller.ts:242`) | No manufacturing milestones/photos **[UNVERIFIED: no milestone model in schema grep]** |
| BOM for a cabin | **M** | The BOM tool (`backend/src/projects/bom/*`, `docs/BOM_TOOL.md`) generates a BOM from building/elevator specs, not from a cabin design; no `cabin`+`bom` code path found by grep |
| RFQ to factories + quote compare | **P**: `POST /cabin/designs/:id/factory-offers` creates a **tender draft** (category `cabin-manufacturing`) from the design with **prose only** (`cabin-client.controller.ts:194`, `cabin-commerce.service.ts:394-422`); tenders offer sealed bids, compare, award (`docs/TENDERS.md:25`, bidder kinds COMPANY/TRADER, roles incl. CABIN_MANUFACTURER, `tenders.controller.ts:68,173`) | Structured spec attachment, qualified-factory targeting, and a bridge from a tender award to a `CabinOrder` (no code path found) |
| Qualified factories | **P**: `TraderProfile` cabin manufacturers + admin manufacturer management (`cabin-manufacturers-admin.service.ts`), `cabin-visibility.ts` | A "qualified for this spec" predicate (dimension bounds exist per factory, owner notes: W≤2500 D≤3000 **[from owner memory, not re-verified]**) |

So journey (b) as phrased contains **two competing models already in the code**: (i) *fixed-price auto-assignment* (the production path) and (ii) *tender RFQ with bids* (thin side door). The brief's flow is a hybrid. **[OWNER DECISION D5]**: keep (i) as the only consumer path and add an *optional "project mode"* where (ii) is used for large/non-standard cabins, or unify.

```mermaid
sequenceDiagram
  autonumber
  actor Cus as Customer / ERP buyer
  participant ST as Studio (web/WebView)
  participant MKT as MKT cabin module [E]
  participant TND as Tenders module [E]
  participant FAC as Factory (business app)
  actor Adm as Admin (finance)

  Cus->>ST: design cabin (dims, doors, COP, materials, layout)
  ST->>MKT: POST /cabin/designs, PATCH /cabin/designs/:id [E cabin-client.controller.ts:50,68]
  MKT-->>ST: server quote (estimatedPrice, layout check) [E cabin-pricing.service.ts]
  Note over MKT: Spec + BOM artifact: configSnapshot exists at order time [E]; cabin BOM export/structured spec [B]
  alt Path A: standard order (production path)
    Cus->>MKT: POST /cabin/designs/:id/submit [E :97]
    MKT->>MKT: CabinOrder with LOCKED total (worst chain cost + 4%), deposit = 40% [E]
    MKT->>FAC: sequential assignment offers by score, timeouts [E cabin-assignment.service.ts]
    FAC->>MKT: PATCH /cabin/manufacturer/orders/:id/accept [E :94]
  else Path B: RFQ to qualified factories (project mode)
    Cus->>MKT: POST /cabin/designs/:id/factory-offers [E :194, prose-only]
    MKT->>TND: createDraft tender (cabin-manufacturing) [E cabin-commerce.service.ts:414]
    Note over TND: [B] structured spec + BOM attachment, factory-qualified invite list, bid fields (price, lead time, warranty)
    FAC->>TND: bids (sealed) [E tenders.controller.ts bidder routes]
    Cus->>TND: POST /tenders/:id/award {bidId} [E TENDERS.md:25]
    TND-->>MKT: award → create CabinOrder at the awarded price [B: bridge missing]
  end
  Cus->>MKT: POST /cabin/orders/:id/deposit-receipt or /pay-from-wallet [E :128,:144]
  Adm->>MKT: verify transfer → depositStatus CONFIRMED, platform escrow [E deposit-escrow.service.ts]
  FAC->>MKT: PATCH /cabin/manufacturer/orders/:id/status (manufacturing, SHIPPED+ETA) [E :242]
  Cus->>MKT: GET /cabin/orders/:id, /delivery [E :114,:175]
  Cus->>MKT: POST /cabin/orders/:id/confirm-received [E :181]
  MKT->>Adm: escrow release after dispute window; dues deducted from deposit [E atomic dues-from-deposit]
  Note over MKT,FAC: remaining 60% paid in cash by customer to factory [E MASTER_PLAN.md:38]
  MKT-->>Cus: [B] milestone tracking (cut, assembled, QA photos), install scheduling
```

Gap list for (b), ranked: (1) cabin BOM/structured spec export (M); (2) tender-to-CabinOrder bridge and escrow on awarded price (M, touches money path, needs a review per owner rule `MASTER_PLAN.md:42`); (3) qualified-factory predicate and invite targeting in tenders (S/M); (4) manufacturing milestones (S); (5) ERP link: a cabin delivered to a site becomes an ERP `asset` (nice-to-have, depends on E2/E6).

---

## 5. Shared foundations backlog (Phase 2 candidate epics)

Sizing: S = 1-3 dev-days, M = 1-2 weeks, L = 3-6 weeks (one senior dev). All epics are additive under Option 1. Acceptance criteria are testable statements. "Dep" lists epics that must land first.

| Epic | Title | Size | Dep |
|---|---|---|---|
| E0 | Contracts and ADRs (no code) | S | owner approval |
| E1 | Identity layer (OIDC provider, account link) | L | E0 |
| E2 | Organizations and memberships | L | E1 |
| E3 | Tenancy bridge (tenant ⇄ organization link, data-scope rules) | M | E2 |
| E4 | Permissions vocabulary and mapping | M | E2 |
| E5 | Catalogue identity and normalisation (`PartIdentity`) | L | E0 |
| E6 | Integration API (M2M, idempotency, outbox, signed webhooks) | L | E1 |
| E7 | Notifications bridge | M | E6 |
| E8 | Documents bridge | M | E6 |
| E9 | Audit trail bridge | M | E6 |
| E10 | Localisation and currency de-hardcoding | M (L if UI-wide) | none (can start now) |
| E11 | Feature entitlements | M | E2 |
| E12 | Search and reporting contract | S | E5 |

### E0 — Contracts and ADRs (S)
Deliver: ADR set (identity, tenancy link, catalogue identity, money units, event envelope, supplier anonymity), plus OpenAPI/JSON-schema stubs for the integration API.
Acceptance: owner signs D1-D5; one-page glossary fixes "organization", "tenant", "business", "buyer"; money contract states unit (ARCH-9).

### E1 — Identity layer (L)
Scope: OIDC authorization-code + PKCE, RS256 with JWKS, refresh with rotation; `sub` = global identity id; phone E.164 and email as identifiers; account-link flow ("sign in with Montra" from ERP admin and Flutter app); token exchange (RFC 8693 style) for services, generalising the existing studio token exchange (`cabin/studio-session.controller.ts:103`).
Acceptance:
1. A user with the same verified phone in both systems links accounts once, with OTP proof; never auto-merged by phone alone (ARCH-1).
2. ERP and MKT accept tokens by JWKS only; HS256 secrets are not shared.
3. Revocation: MKT `tokenVersion` bump (`auth.service.ts:665`) invalidates linked sessions within 60 s.
4. ERP refresh-family reuse detection still works (`tokens.service.ts`).
5. Pen-test checklist passes (open redirect, PKCE downgrade, token substitution).
Dep: E0. Sequencing: after E6's credential model is designed, but can ship first.

### E2 — Organizations and memberships (L)
Scope: MKT `Organization` (buyer companies, optionally supplier/factory orgs later), `OrganizationMember(role)`, `OrganizationLink{system:'ERP', externalId: tenantId}`. Reconcile with `TraderProfile`/`BusinessMember` (`schema.prisma:503,666`) without migrating them in v1 (read-through mapping).
Acceptance: an ERP tenant owner can create/link exactly one organization; membership changes in ERP (user added with `purchasing` scope) are reflected via event within the SLA; a supplier `BusinessMember` is unaffected.
Dep: E1.

### E3 — Tenancy bridge (M)
Scope: every integration call carries `(organizationId, tenantId)`; MKT enforces "buyer sees only its own RFQs/offers/orders" with tests mirroring ERP's RLS tests; ERP enforces `tenant_id` from the token, never from the body.
Acceptance: negative tests: tenant A cannot read tenant B's RFQ via ID guessing; e2e on both sides; no MKT table gains a tenant column unless required by the journey (RFQ `originOrganizationId` only).
Dep: E2.

### E4 — Permissions vocabulary (M)
Scope: define 8-12 cross-system permissions (`rfq.create`, `rfq.accept`, `order.pay`, `catalogue.read`, `stock.receive`...), a mapping table from ERP `resource.action` strings (`packages/shared/src/permissions.ts`) and MKT business roles (OWNER/SALES/ACCOUNTS, `schema.prisma:651`).
Acceptance: accepting an offer requires `rfq.accept`; ERP role "storekeeper" cannot accept; "cannot grant above own role" preserved.
Dep: E2.

### E5 — Catalogue identity and normalisation (L)
Scope: `PartIdentity{id, brand, mpn, gtin?, altCodes[], category, canonicalNameAr/En}`; crosswalk tables `Item⇄PartIdentity`, `SupplierListing⇄PartIdentity`, ERP `parts.marketplacePartId`; backfill by brand+name+spec heuristics with an admin review queue (the catalogue curation pipeline `scripts/catalog-import/*` and lexicon already exist, `catalog:*` scripts in `package.json`); match API with confidence score.
Acceptance:
1. 100% of the 1,291 curated items have a `PartIdentity` row (prod count per owner notes; verify against prod, not localhost, since local dev has 43).
2. Match API returns top-3 with scores; precision on a 200-line labelled ERP sample at least 85% at threshold, recall reported **[target to be confirmed with real ERP part lists, none available in this audit]**.
3. Unmatched lines are never silently dropped; they become RFQ lines.
4. Arabic normalisation reuses `common/arabic-search.util.ts`.
Dep: E0. Risk: ARCH-4.

### E6 — Integration API (L)
Scope: `/api/v1/integration/*` on MKT; M2M client credentials (client-id/secret, scopes, rotation, per-tenant rate limit); idempotency-key header; transactional outbox table in both systems; HMAC-signed outbound webhooks with retry and dead-letter; event envelope `{id,type,version,occurredAt,tenantId,organizationId,subject,data}`; OpenAPI published; contract tests in both CI pipelines.
Acceptance: replaying a webhook is idempotent; a 24 h outage of the receiver loses no events; all calls audited (E9); schema changes require a version bump caught by contract tests.
Dep: E1 (credentials) and E0.

### E7 — Notifications bridge (M)
Scope: map integration events to existing channels; for ERP-originated RFQs deliver the customer-side alerts into ERP (SSE `events.service.ts`, push FCM), not only MKT push/WhatsApp; respect quiet hours (`common/quiet-hours.ts`) and ERP `notificationPrefs` (`schema.ts:141`).
Acceptance: a new offer on an ERP-originated RFQ appears in ERP in under 30 s; the human is not double-notified (dedupe key).
Dep: E6. **[UNVERIFIED]** whether the two WhatsApp deployments share a WABA/phone number; check before choosing the bridge.

### E8 — Documents bridge (M)
Scope: signed short-lived links for cross-system file access (generalise the market HMAC link, `open-market.controller.ts:136`); invoice/delivery-note PDF fetch by the ERP; attach to work order (`attachments`, `schema.ts:531`).
Acceptance: ERP user can open the supplier's invoice PDF for an accepted order without a marketplace login; link expires in 5 min; cross-tenant access impossible.
Dep: E6.

### E9 — Audit bridge (M)
Scope: shared audit event shape; MKT writes integration actions to a new append-only table (do not retrofit `ActivityLog` first), ERP writes to `audit_logs`; correlation id `x-request-id` passed on every call (ERP already logs `requestId`, README Logs).
Acceptance: given an ERP work order, an auditor can list every marketplace action tied to it, in order, on both sides.
Dep: E6.

### E10 — Localisation and currency de-hardcoding (M, can start immediately)
Evidence (this audit, grep on MKT, excluding specs/tests/dist): `'EGP'`/`"EGP"` literal in **142 places** (backend 68 incl. about 17 in `backend/test`, frontend-client 30, frontend-admin 24, mobile 14, frontend-trader 6) across about 20 backend source files; `"ج.م"` in 107 places; `formatEGP` 43 references in 7 files (invoice, commission invoice, order details, admin order page, `common/invoice-template.ts`); `@default("EGP")` in 9 schema columns (`schema.prisma`); 145 ad-hoc `Intl.NumberFormat/toLocaleString` calls in frontends and mobile. Meanwhile the data model already carries `Country.currency/currencyDecimals/vatRate` (`schema.prisma:4221-4250`) and offers are already per-request-country currency (`PartOffer.currency`, `:4140`).
Scope: one `formatMoney(amount, currency, locale)` per runtime (backend, web, mobile), currency always from the document's own currency column; replace `formatEGP`; invoices take currency/VAT from `Country`; decide minor-unit vs Decimal rule at the API boundary for the integration contract (ARCH-9). ERP already supports EGP+SAR per tenant.
Acceptance: grep for `'EGP'` outside seed data, tests and the Egypt default config returns 0 in `backend/src`; an invoice in SAR renders with SAR/15% VAT in a test; no regression on EGP golden files (`common/invoice-template.spec.ts`).
Dep: none. Note: aligns with the owner's "one geography, per-country currency/tax" decision (`MASTER_PLAN.md:53`).

### E11 — Feature entitlements (M)
Scope: one entitlement vocabulary (`erp.technicians<=N`, `market.rfq.perMonth`, `integration.enabled`) resolved from ERP `PLANS` (`packages/shared/src/plans.ts`) and MKT settings/plans (`settings-registry.ts`); the integration API checks the entitlement of the calling tenant (so a self-hosted/evaluation ERP cannot hammer MKT).
Acceptance: ERP trial gets N RFQs/month via a documented plan table; expired subscription makes ERP read-only (existing) and disables write integration calls; every limit has a visible message.
Dep: E2. **[OWNER DECISION]** commercial packaging (D4).

### E12 — Search and reporting contract (S)
Scope: expose the Arabic-fuzzy catalogue search as a documented integration endpoint with rate limits; define 5 cross-system KPIs (RFQ cycle time, quote coverage, spend by supplier category, lead-time accuracy, escrow/deposit status) computed from events, not by joining databases.
Acceptance: KPIs recomputable from the outbox; no cross-DB query exists.
Dep: E5, E6.

### Sequencing

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title Phase 2 sequencing (relative; calendar dates illustrative)
  axisFormat  W%W
  section Decide
  E0 Contracts/ADRs + owner decisions      :a0, 2026-12-14, 10d
  section Start now (independent)
  E10 Currency de-hardcoding               :a10, 2026-12-14, 30d
  section Foundations
  E6 Integration API (credentials, outbox) :a6, after a0, 30d
  E5 Catalogue identity (PartIdentity)     :a5, after a0, 35d
  E1 Identity layer / account link         :a1, after a0, 35d
  E2 Organizations & memberships           :a2, after a1, 25d
  E3 Tenancy bridge + E4 permissions       :a3, after a2, 15d
  section Journeys
  Slice 1: ERP part request → match → RFQ  :s1, after a5, 20d
  Slice 2: accept offer → PO → receipt     :s2, after s1, 25d
  Slice 3: cabin spec/BOM + tender bridge  :s3, after a6, 25d
  section Hardening
  E7/E8/E9 bridges, E11 entitlements       :a7, after a3, 25d
```

Rule: ship **slice 1 behind a feature flag per tenant** before building the PO (D1), so the owner sees real ERP-originated demand before committing the product rule change.

---

## 6. Technical risks

Severity: Critical (data loss/security/money), High, Medium, Low.

| ID | Risk | Sev | Evidence | Mitigation |
|---|---|---|---|---|
| ARCH-1 | New identity/M2M layer is security-critical new code; account takeover via phone-based auto-linking (phone is a login identifier in both systems; MKT already had phone-OTP abuse work, `auth/phone-auth.otp-abuse.spec.ts`; recycled numbers) | Critical | `schema.prisma:403`; ERP `schema.ts:141-146`; `auth/phone-auth.*.spec.ts` | Explicit OTP-proofed link, never auto-merge; RS256+JWKS; short-lived tokens; scopes per client; security review + pen-test gate before launch (owner rule: money paths get a second reviewer, `MASTER_PLAN.md:42`) |
| ARCH-2 | No M2M/API-key/webhook infrastructure exists on either side; ad-hoc integration invites shared-secret reuse (both use HS256 + env secrets) | High | grep results, section 2.6; `strategies/jwt.strategy.ts:25`; `tokens.service.ts:33` | Build E6 first-class; forbid sharing `JWT_*` secrets between systems; secrets rotation runbook |
| ARCH-3 | Journey (a) conflicts with "Montra stays out of the deal" and supplier anonymity; building a PO silently reverses a binding owner product rule and may change dues/commission logic (single margin invariant) | High | `docs/OPEN_MARKET.md:3-8`; `market-complete.controller.ts:55`; `common/supplier-privacy.ts`; commission single-margin rule | Owner decisions D1/D2 before design; if approved reuse `Order/SubOrder` + `computePlatformDues()` path instead of a parallel ledger |
| ARCH-4 | No joinable part identity: `Item` has no SKU/MPN/GTIN/OEM column; ERP `parts.code` is per-tenant free text; matching accuracy unknown | High | `schema.prisma:1551-1604`; `schema.ts:725-757`; `PartRequest.lines.partNumber` only in JSON (`:3959`) | E5 `PartIdentity`; human-in-the-loop mapping queue; unmatched lines become RFQ lines; measure precision on real ERP data (none was available) |
| ARCH-5 | Tenant leakage: MKT has no tenant concept; adding org-scoped RFQs/orders adds a new isolation dimension on a system whose isolation is application-level only | Critical | `schema.prisma` (no tenant column); ERP RLS `db/db.service.ts:42` | Federation keeps ERP's RLS; MKT adds `originOrganizationId` + mandatory service-layer filter + negative e2e tests; never share DB credentials across systems |
| ARCH-6 | Money-path integrity across two DBs: no shared transaction; double-submit of an accept/PO could double-charge or double-reserve stock (MKT already hardened this: idempotent escrow, price lock) | Critical | `cabin/deposit-escrow.idempotent.spec.ts`; `MASTER_PLAN.md:42` ("every money movement has an idempotency key") | Idempotency-Key required on all write integration calls; outbox pattern; reconciliation job; reuse existing keyed ledger patterns |
| ARCH-7 | Eventual consistency and webhook loss: ERP says RECEIVED, MKT says SHIPPED | High | no event bus today | Outbox + retry + dead-letter + daily reconciliation report per organization |
| ARCH-8 | Cabin: two competing procurement models (auto-assignment vs tender) and no tender→CabinOrder bridge; escrow today is tied to the locked-price order | High | `cabin-commerce.service.ts:394-422`; `schema.prisma:2727-2790` | Decision D5; any awarded-price order must go through the same escrow/dues code with review; do not clone escrow logic |
| ARCH-9 | Money representation mismatch (ERP integer minor units vs MKT `Decimal(19,4)`/`(15,3)`; BHD/KWD/OMR have 3 decimals) and EGP hard-coding (142 literals) | High | `schema.ts:725-757` vs `schema.prisma:4131-4160`; E10 grep | Contract: amounts as decimal strings + ISO currency + `minorUnits` from `Country.currencyDecimals`; never floats; conversion in one shared helper tested with 3-decimal currencies |
| ARCH-10 | Different sovereignty/deploy: ERP has a self-hosted license SKU that cannot assume reachability to MKT; MKT runs on **one VPS** (single point of failure) and now becomes a dependency of ERP buyers | High | `.github/workflows/deploy.yml`, `scripts/deploy/*` (the one-VPS fact comes from owner notes, not repo files); ERP `selfhosted/`, `license/` | Integration optional and feature-flagged; ERP degrades gracefully (local purchase flow stays); health/SLO for integration endpoints; capacity test before launch |
| ARCH-11 | Two WhatsApp stacks and template sets (Meta approval per template, limited templates) | Medium | `whatsapp/business-templates.ts`; ERP README templates `montra_job_*` | One owner for WABA; check whether numbers are shared **[UNVERIFIED]**; route integration alerts through one outbox |
| ARCH-12 | Product overlap: MKT `MaintenanceSubscription/Visit` and Services marketplace vs ERP contracts/PM; two "maintenance" products confuse positioning and users who are technicians in both | Medium | `schema.prisma:3499-3598,4469-4792`; ERP `schema.ts:1073-1244` | Owner positioning decision (D4); technician identity link (E1) so one person sees one profile; no data duplication of contracts in v1 |
| ARCH-13 | Audit guarantee mismatch: ERP append-only at DB-role level, MKT `ActivityLog` is an ordinary table | Medium | ERP `schema.ts:209-210`; `schema.prisma:1488` | New integration audit table append-only from day 1 (E9); optional later hardening of MKT's |
| ARCH-14 | Documentation drift: `docs/ARCHITECTURE.md` is stale (Next 14, Cloudinary), no single current architecture doc; new devs may build against wrong assumptions | Low | `docs/ARCHITECTURE.md` (2025-12-08) | Replace/mark ARCHIVED; adopt this doc + ADRs as living reference |
| ARCH-15 | Team capacity: owner works with delegated implementation and tight dev machines (8GB Mac); two stacks (Prisma/MySQL, Drizzle/PG, Expo, Flutter) in one CI | Medium | owner notes (local dev setup), `docs/SHARED_PACKAGES.md:19` | Keep integration code in each repo's native stack; contract tests via OpenAPI; avoid new toolchains |
| ARCH-16 | Catalogue and price data trust: offers are private per request and marketplace pricing is "Montra-branded" in places; leaking supplier price/cost via an integration endpoint would break the margin model | High | `PartOffer.costAmount/sellAmount/marginAmount` admin-only (`schema.prisma:4180-4190`); `docs/BOM_TOOL.md` (no public price aggregate) | Integration DTOs are allow-lists (no cost/margin fields); security tests assert absence; response-shape snapshot tests |
| ARCH-17 | Stale/unclear production state: this audit could not verify ERP production deployment, data volume, or whether the ERP mobile app has had device tests (README says "awaiting device test") | Medium | `README.md` status table | **[UNVERIFIED]** confirm before committing to a launch date for integrated flows |

---

## 7. Open questions for the owner (decisions list)

| ID | Decision | Needed by | Recommended default (proposal only) |
|---|---|---|---|
| D0 | Approve Option 1 Federated as the target architecture | Before E0 | Yes |
| D1 | May ERP-originated RFQs end in a binding in-platform PO (reversing "Montra stays out of the deal" for this segment)? | Before slice 2 | Yes, as a flagged B2B mode reusing `Order/SubOrder` and the existing dues code |
| D2 | Supplier identity exposure to ERP buyers | Before slice 2 | Montra remains seller of record; stable pseudonymous supplier id for ERP records |
| D3 | Payment terms for ERP buyers (prepaid only vs credit/net terms) | Before slice 2 | Prepaid only in v1 |
| D4 | ERP commercial position: separate SaaS vs bundled; identity provider hosting | Before E1/E11 | Separate product, shared identity, hosted inside MKT API first |
| D5 | Cabin procurement: keep auto-assignment as the only path, or add tender "project mode" with award→order bridge | Before slice 3 | Keep auto-assignment; add project mode only for custom/large cabins |
| D6 | Priority of E10 (currency de-hardcoding): do it now even before integration | Now | Yes, it is independent and de-risks multi-country |

---

## 8. Evidence index and limits of this audit

Verified in code (this audit): MKT schema models and enums cited above; `auth.service.ts:665`; open-market/cabin/tender controllers; `settings-registry.ts:2366`; grep counts for EGP/formatEGP/ج.م/apiKey; ERP schema tables, auth/tokens, DB tenancy, controllers, plans, locale.
Read from docs only (not re-verified against runtime): production state of either system, deployed versions, prod catalogue counts (1,291 items, from project notes), cabin factory dimension bounds, WhatsApp account topology, whether MKT `ActivityLog` has DB-level protections, ERP mobile device-test status, performance characteristics of either system.
Not done (out of scope for Phase 0): load testing, security testing, data-quality sampling of real ERP part lists against the MKT catalogue (the single biggest unknown for E5).
