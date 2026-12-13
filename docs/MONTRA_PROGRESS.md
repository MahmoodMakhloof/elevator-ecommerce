# MONTRA — Progress Log

Replaces `MONTRA_EXECUTION_PROGRESS.md` (kept for history). Last updated: 2026-12-13.

## Completed
- PR #103 merged (2026-12-13): Phase 0 product/technical/UX/SEO audits; catalogue first page server-rendered; catalogue metadata aligned with the quote-first model.
- PR #101 merged (2026-12-13): GitHub Actions bumps.
- Phase 0 complete on branch `audit/phase-0-complete` (local commit, **not pushed** — repo is public, see SEC-1):
  - New: `MONTRA_BUSINESS_AUDIT.md`, `MONTRA_BUSINESS_MODEL.md`, `MONTRA_MARKET_RESEARCH.md`, `MONTRA_GO_TO_MARKET.md`, `MONTRA_FINANCIAL_MODEL.md` + `finance/montra_financial_model.xlsx`, `MONTRA_SECURITY_AUDIT.md`, `MONTRA_BRAND_AUDIT.md`, `MONTRA_ECOSYSTEM_ARCHITECTURE.md`.
  - Corrected: `MONTRA_PRODUCT_AUDIT.md` (Montra ERP exists as a separate repo).
  - Rewritten: `MONTRA_IMPLEMENTATION_ROADMAP.md` (stage gates + consolidated owner decisions).

## Owner approval (2026-12-13)
Owner: «go with your recommendations… finish all stages… don't ask me». Image replacement (C1): AI-generated images later. Client logos (PR-1): no permission → delete.

## Stage 1 — done directly in production (2026-12-13)
- Repo `elevator-ecommerce` made **private** (`gh repo view` → PRIVATE). `montra-erp` already private.
- PR #55 (`v9/security`) closed — nothing on it that master lacks.
- Client logos: 5 `showcase_clients` rows deleted in prod (backup `~/backups/showcase_clients_20261213.sql` on the VPS); live homepage verified clean.
- **Prod super-admin `admin@montralift.com` was still on the public default password** — rotated to a 20-char random password (stored only in `~/montra-admin-credential.txt` on the owner's Mac and the VPS, mode 600), `tokenVersion` bumped. Verified via `POST /api/v1/auth/login`: new → 200, `Admin@123` → 401. The other 3 default accounts don't exist in prod.

## Current
- Stage 1 code PRs in progress: marketplace hardening (SEC-3/4/7/10/13/15/17), admin TOTP 2FA (SEC-11), ERP hardening (SEC-2/5/6/8/9/12/14), trust copy + business defaults (PR-2/4/5, «موثّق», `tenders.creationFee`=0), supplier agreement draft + stale docs (B-7, PR-3).

## Stage 3a: marketplace federation foundation (branch `stage3/integration-foundation`, 2026-12-14)
- Migration `20261214100000_integration_foundation` (additive): `Item.mpn / oemPartNumbers / partSearchKey`, `PartRequestStatus.DRAFT`, tables `integration_clients`, `external_account_links`, `integration_link_challenges`, `integration_rfq_origins`, `integration_outbox`, `integration_audit_logs`.
- `/api/v1/integration/*` (catalog match, link start/confirm/revoke, rfq-drafts), signed webhooks via outbox + worker, super-admin page `/dashboard/integrations`, customer page `/profile/linked-apps`, draft publish on the request page. Spec: `docs/INTEGRATION_API.md`.
- Not deployed. Needs `INTEGRATION_SECRET_KEY` in prod and a client created by the super-admin.
- **Stage 3b (ERP side, separate repo) must build**: store key + webhook secret; link UI (phone -> code); call `catalog/match` per part-request line and let the user pick; create the draft with `externalRef` = part-request id and show `publishUrl`; webhook receiver (raw-body signature check, dedupe on event id, 2xx fast); reconcile by polling `GET /rfq-drafts/:id` for missed events; money in minor units (ARCH-9); handle `ACCOUNT_NOT_LINKED` and `RATE_LIMITED` with backoff.

## Pending (after approval)
Stage 1 risk removal → Stage 2 money paths → Stage 3 federation foundation → Stage 4 brand consolidation → Stage 5 Egypt pilot.

## Blockers
- **GitHub Actions blocked since the repo went private**: "recent account payments have failed or your spending limit needs to be increased". CI and auto-deploy don't run until the owner fixes Billing & plans. Interim: verify locally, deploy manually.
- SEC-1: public repo with sensitive history — blocks pushing strategy/security docs.
- No traction data anywhere: every market size, KPI target and financial input is a hypothesis.
- Local disk ~9 GB free; no `node_modules` in the worktree (builds/tests not run here).

## Decisions taken in this session
- Strategy and security docs are not pushed to the public remote until the owner decides on repo visibility.

## Tests
- No code changed in this branch. Spot checks run by the reviewer: repo visibility (`gh repo view` → PUBLIC); DB dump and `wp-config.php` present in history; settings registry defaults (`providers.subscriptionPrices`, `market.subscriptionPrices` = `{}`); `Item` model has no part-number field; marketplace action colour `#0A6FD8` in `globals.css:32`.
- Financial workbook recalculated headless in LibreOffice by the modelling agent with no errors; scenario switch reproduces the documented results.
- `npm audit --omit=dev` (lockfile-based) on backend: 18 vulnerabilities (11 high).

## Known limitations
- Market research relies partly on vendor landing pages and search snippets; flagged per source.
- Security audit did no dynamic testing and no production-host inspection.
- ERP production state (live? tenants?) unknown.
