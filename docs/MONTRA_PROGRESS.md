# MONTRA — Progress Log

Replaces `MONTRA_EXECUTION_PROGRESS.md` (kept for history). Last updated: 2026-12-14.

## Owner approval (2026-12-13)
Owner: «go with your recommendations… finish all stages… don't ask me». Image replacement (C1): AI-generated images later. Client logos (PR-1): no permission → delete.

## Completed

### Phase 0 — audits (PR #103, #104, #105)
- Audits: product, technical, UX, SEO, business, market research, go-to-market, financial model (`finance/montra_financial_model.xlsx`), security (SEC-1…17), brand (BR-1…12), ecosystem architecture (ARCH-1…9); staged `MONTRA_IMPLEMENTATION_ROADMAP.md`.
- Supplier agreement draft `legal/SUPPLIER_AGREEMENT.md` (needs a lawyer's review); stale architecture docs cut.

### Stage 1 — risk removal (production + PR #106, #107, #108; ERP PR #2)
- Prod super-admin was on the public default password → rotated (stored only in `~/montra-admin-credential.txt` on the owner's Mac and the VPS), `tokenVersion` bumped.
- Client logos: 5 `showcase_clients` rows deleted (backup `~/backups/showcase_clients_20261213.sql` on the VPS).
- Trust copy (#106): no 14-day return / «أصلي» claims; «موثّق» wording unified; app section hidden.
- Admin TOTP 2FA (#107): `TOTP_ENCRYPTION_KEY` set in prod. Enforcement (`security.adminTotpRequired`) still **off** until the super-admin enrols.
- Hardening (#108): ADMIN sessions 12 h, never renewed; password min 10 / bcrypt cost 12; seeds refuse default passwords in production; nginx owns HSTS/XFO on the API host (verified: one header each); 0 high advisories in the backend.
- Old secrets in git history: verified 2026-12-13 that prod `JWT_SECRET` and MySQL passwords differ from the leaked `.env.backup`. Paymob is not used: the owner confirmed (2026-12-18) the account is inactive and there will be no payment gateway.
- ERP (montra-erp #2, deployed): API runs as non-superuser `montra_app` (RLS enforced), migrations as a separate role, Redis password, Next/React patched.

### Stage 2 — money paths (PR #110, deployed)
- `platform_charges`, commission on service contracts, `PROFIT_SWITCH_NOT_PAYABLE` guard, KPI-gated `monetization.earliestOpenDate`, ops inbox fix (6/32 → 32/32 sources).

### Stage 3 — marketplace ↔ ERP federation (marketplace #113 + ERP #3, deployed and connected)
- Marketplace: `/api/v1/integration/*` — `mtr_` API keys with scopes, catalog match by part number/name, OTP-proven account links (never auto-merged), RFQ drafts the buyer publishes, outbox + signed webhooks. Spec `docs/INTEGRATION_API.md`.
- ERP: link UI in Settings, «اطلب من سوق مونترا» on part requests, webhook receiver (raw-body HMAC, dedupe), reconcile job. Spec `docs/MARKETPLACE_INTEGRATION.md` in montra-erp.
- Production: integration client «Montra ERP (erp.montralift.com)» created; key + webhook secret written to the ERP `.env` (never printed). Verified: ERP → marketplace `catalog/match` returns 200 with real items; unsigned webhook → 401.

### Stage 4a — design consolidation (PR #109, deployed)
- `docs/MONTRA_DESIGN_SYSTEM.md` single source; `packages/tokens` → `tokens.generated.css` in all three apps; trader portal renamed «مونترا — بوابة الشركاء». Pixel-identical screenshots.

### Founding traders, managed market, instant technicians, channels panel (all deployed default-off)
- #115 founding traders («تاجر مؤسس»); #117 and #119 managed market (anonymous offers, chat, invoice and payment through Montra); #118, #120 and #121 instant technicians (nearest-first dispatch, commission and settlement, payment through Montra).
- Channels control panel («لوحة القنوات», `/dashboard/channels`): one button per channel closes it (simple/free -> managed/paid) or reopens it, with a dry-run checklist, typed phrases before the earliest open date and `channel_closed` / `channel_reopened` activity rows. Channels: technicians, openMarket, used, tenders (entry fee only), contracts, providerSubscription; cabin and store have no paid mode yet. Everything stays open in production until an admin presses a button.

### Stage 4b — ERP re-token (ERP PR #4, deployed)
- ERP moved to the v2 colours/fonts; Arabic-Indic digit normalisation.

### Security follow-ups (production)
- Super-admin enrolled in TOTP and `security.adminTotpRequired` is on (2FA is required for admins).
- Marketplace Redis password set in production (`REDIS_PASSWORD`, 2026-12-14): Redis requires AUTH and the backend reconnected healthy.

### Follow-ups batch 1 (this PR)
- Mobile «فواتير مونترا» in the customer and business apps (list, detail with bank/InstaPay details, pay from wallet, receipt upload, status); the technician dues banner and instant-job invoice button open it in-app instead of the web page.
- Live updates for instant technician jobs: `job.updated` over the market-chat socket (web client + customer app); polling stays as the fallback, slowed to 30 s while the socket is connected.
- Admin alert + ops-inbox queues for managed-market invoice receipts (`marketPayments`) and instant-job payment receipts (`jobPayments`); `platformCharges` no longer counts them.
- Link-code message now says it is for linking an external system (Montra ERP) and not to be shared.
- `MANAGED_SERVICES_ENABLED` is now the registry setting `services.managedEnabled` (env is only the fallback; default off = unchanged).
- Docs: contract billing and used-featured are built (business audit/model/financial docs corrected); ERP is sold separately; 6-month launch free period; founding traders 10 suppliers + 5 factories.

### CI (PR #112)
- Master CI broke after #108/#109 (merged while Actions was blocked): admin sliding-session test, Playwright password length, chart-token test. Fixed; CI green; auto-deploy working again.

### Go-live readiness (2026-12-18)
- Owner decisions: real launch January 2027; founding traders switched on after the pre-launch wipe (first batch to join = «تاجر مؤسس»); **no payment gateways** — bank transfer + receipt + dashboard confirmation only; lawyer is reviewing the supplier agreement.
- Pre-launch wipe tool `backend/prisma/reset-prelaunch.ts` + `docs/MONTRA_GO_LIVE_RUNBOOK.md` (PR #129). Rehearsed on staging: dry run, execute, smoke checks, restore — PASS.
- Final independent audit `docs/MONTRA_PRODUCTION_READINESS.md` (PR #130): 114 checks — 96 PASS / 9 FAIL / 9 NOT VERIFIED; smoke 70/70.
- Audit fixes (PR #131, deployed bdaf8678): CORS rejection no longer returns 500; finance staff can confirm order deposits; uptime monitor (`uptime.yml`, every 15 min, emails on failure); staging API sends HSTS + X-Frame-Options.
- Off-site backup: R2 bucket `montra-backups` (45-day lifecycle) and an encrypted upload step in the VPS backup script; **waiting for the owner's R2 API key** to switch it on.
- UX/UI review (`docs/ux-review-2026-12/`), inside the existing identity: website 36 findings (#134, #135, #140 deployed 87e346e7; #143 round 2), mobile 32 (#137 + 1.0.1 APKs, #142 OTA), trader portal 32 (#145).
- **Privacy fix (#144, deployed 644767f6 + OTA):** supplier/factory APIs no longer return the customer total or the deposit amounts; suppliers see only «العميل دفع للمنصة» or the cash to collect.
- Staging: seed product photos restored (were `localhost` URLs); TLS renewal checked for montralift.com + erp (old montralifts.com renewal disabled).

## Repo visibility
- Both `elevator-ecommerce` and `montra-erp` are **public** again (owner, 2026-12-13) so GitHub Actions runs. Merge to `master`/`main` = CI → automatic production deploy.

## Next
- **Stage 5 — Egypt pilot is an owner decision.** Switching it on hides studio/tenders and waitlists signups outside Greater Cairo; configured at `/dashboard/pilot` (`pilot.hiddenSections`). Not switched on.
- frontend-client zod 3→4: done (zod 4.6.7, audit gate raised to high).
- `BUSINESS_OVERVIEW.html` update (Arabic business guide: prose + diagrams).
- Mobile: chat and the new «فواتير مونترا» / live job screens need a **native build** (the OTA guard refuses an OTA that adds native modules); ship via a store build, not OTA.
- Flutter changes in ERP #3 were checked by CI only, not on a device.

## Owner-only actions
- Create the R2 API token (Object Read & Write, `montra-backups` only) for off-site backups.
- Provide SMTP credentials (password reset / email) and optionally a Sentry DSN.
- Founding suppliers upload price sheets before the launch announcement (catalog is unpriced after the wipe).
- Lawyer review of `legal/SUPPLIER_AGREEMENT.md`.
- Confirm whether the free year includes the ERP.

## Known limitations
- No traction data anywhere: every market size, KPI target and financial input is a hypothesis.
- Market research relies partly on vendor landing pages and search snippets; flagged per source.
- Flutter mobile changes in ERP #3 were checked by CI only, not on a device.
