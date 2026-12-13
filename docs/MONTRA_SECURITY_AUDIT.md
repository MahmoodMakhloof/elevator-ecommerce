# MONTRA Security Audit (Phase 0, read-only)

Date: 2026-12-13. Method: static code and config review, `npm audit` against the lockfiles, `gh` repo metadata, one passive `curl -sI` against montralift.com and api.montralift.com. No code changed, nothing run against production beyond those two header fetches, no secret values reproduced here (file paths only).

Scope:
- **A. Marketplace monorepo**, worktree of master at `/Users/mahmoodmakhloof/Projects/elevator-phase0b` (master `5d9b7c70`): NestJS + Prisma + MySQL, three Next.js apps, Expo mobile, nginx, compose, CI.
- **B. Montra ERP**, `/Users/mahmoodmakhloof/Projects/montra-erp` (HEAD `5eda24e`), read only: NestJS + Drizzle + PostgreSQL with RLS, Next.js web, Flutter app.

This is an engineering review, not a penetration test, and it makes no claim of compliance or certification (see "What was NOT tested").

---

## 1. Executive summary

The marketplace backend is in good shape for a codebase of this size. The previous remediation (audit-reports/REMEDIATION_STATUS.md, security audit 2026-09-25) is visible in the code: global JWT guard, httpOnly SameSite=strict host-only session cookies, an Origin/Referer CSRF check, whitelisting validation, magic-byte upload checks with SVG refused, private receipts and verification documents, a DB-backed money ledger with idempotency keys, SHA-pinned CI actions, encrypted off-site backups, a segmented compose network. Nothing in this pass reproduced the July 2026 incident class on the marketplace: all three Next.js apps are on 16.5.1 and React 19.2.8 in package.json.

The serious problems are mostly outside the request path:

1. **The GitHub repo is PUBLIC** (confirmed with `gh repo view`) and its history contains a committed MySQL dump with user rows and bcrypt hashes (`backend/prisma/backup-2025-11-24.sql`), and a legacy WordPress `wp-config.php` with DB credentials and salts. Deleting the files (PR #95) does not remove them from history. The working tree also still carries `TEST_CREDENTIALS.md` (default admin/trader/customer logins), `SECURITY_INCIDENT_20260720.md`, `SECURITY_ROTATION.md` and `USER_ACTIONS.md`. This is the existing T-1 finding and it is still open.
2. **The ERP pins `next@16.4.0`** (`apps/web/package.json:25`, resolved in `pnpm-lock.yaml`). The marketplace was upgraded from 16.3.6 to 16.5.1 in PR #94 specifically because `npm audit` flagged critical unauthenticated RCEs (GHSA-2464-fhr4-w9xw image optimizer, GHSA-673q-mjm6-r5xr `use cache`). I could not confirm that 16.4.0 is inside the affected range, so it must be checked before anything else on the ERP side. The ERP is also internet-facing at erp.montralift.com, the same host family that was compromised in July.
3. **ERP tenant isolation relies on an RLS bypass flag the application role can set itself** (`app.bypass_rls`), used at 46 call sites, plus the owner-role connection string sits in the API container environment. RLS is real and covers every table, but it is a safety net against missed `WHERE tenant_id` filters, not a boundary against a compromised API process.
4. **Dependencies:** `npm audit --omit=dev` shows 11 high / 7 moderate in the marketplace backend (body-parser, compression, multer, ws, follow-redirects, zod, source-map-js, plus NestJS core/platform-express), all fixable only by the NestJS 12 major or by in-range bumps not yet taken. CI gates at `critical` only, so these never fail a build.

No Critical code-level vulnerability was found in the marketplace API. There are two Critical-priority items, both operational (SEC-1, SEC-2), and the rest are High or lower.

### Status of the open `v9/security` draft PR (#55)

`git log master..origin/v9/security` is **empty**. `origin/v9/security` is `915c259e`, which is an ancestor of master (merge-base equals the branch tip) and master is 225 commits ahead. The branch carries no fix that is missing from master, so there is nothing to merge from it. Its diff against master (1,422 files, mostly deletions) only shows master being ahead. Recommendation: close PR #55 without merging so nobody "catches up" master to it by accident.

### Prior findings re-verified on master

| Prior finding | Source | Status on master |
|---|---|---|
| JWT in localStorage | REMEDIATION_STATUS #3 | Fixed: httpOnly cookie, `backend/src/common/auth/session-cookie.ts:181-197`. Mobile uses Bearer in SecureStore. |
| Paymob webhook forgery | #2 | Fixed and then removed: PR #99 removed leftover Paymob/Fawry config; no payment gateway webhook remains in the marketplace (payments are bank transfer/InstaPay + deposit, docs "No COD"). |
| Hardcoded LLM key | #12 | Fixed (env only; secrets passed through GitHub Secrets in `deploy.yml:272`). |
| No .dockerignore | #13 | Fixed. |
| Mutable-tag Actions | audit 2026-09-25 | Fixed: all workflows pin full SHAs (verified in `.github/workflows/*.yml`). |
| React2Shell (CVE-2025-55182) | SECURITY_INCIDENT_20260720 | Patched: Next 16.5.1 / React 19.2.8 in all three marketplace frontends. Production runtime version NOT VERIFIED. |
| Public repo with credentials/incident notes (T-1) | MONTRA_TECHNICAL_AUDIT | STILL OPEN, see SEC-1. |
| CSP `unsafe-inline`/`unsafe-eval` (T-3) | MONTRA_TECHNICAL_AUDIT | STILL OPEN, see SEC-8. Confirmed live by header fetch. |
| Role scoping must default-deny | memory/role-scoping | Holds: `orders.service.ts:2095-2099` returns 404 for any role other than CUSTOMER/ADMIN/owning TRADER. |

---

## 2. Scorecard

| Area | Marketplace (A) | ERP (B) | Evidence |
|---|---|---|---|
| Authn: token lifetime and revocation | PARTIAL | PASS | A: 30-day session (`common/auth/session-cookie.ts:158`, `session-policy.ts:24`), but `tokenVersion` bump on password change/reset revokes all sessions (`auth/auth.service.ts:403,469`). B: 15 min access token default (`config/env.ts`, `ACCESS_TOKEN_TTL_SECONDS` 900), opaque refresh token with HMAC-only storage and reuse detection that revokes the family (`auth/auth.service.ts:215-247`). |
| Authn: cookies | PASS | PASS | A: `httpOnly`, `secure` in prod, `sameSite=strict` in prod, host-only (`session-cookie.ts:181-185`). B: refresh token in httpOnly cookie, access token in memory (`apps/web/src/lib/api.ts:5-6`); a non-secret `montra_session` hint cookie only. |
| Password policy and hashing | PARTIAL | PASS | A: bcrypt cost 10, min length 8 only (`auth.service.ts:45,94,183,463,545`; `dto/register.dto.ts:16`). B: argon2id (`auth/auth.service.ts:52`), constant-time dummy verify (`:185`). |
| Password reset / OTP | PASS | NOT VERIFIED | A: reset token hashed with SHA-256 (`auth.service.ts:483`), 60-minute expiry, throttled; OTP has per-phone and global daily caps (`env.validation.ts` `OTP_MAX_*`), nginx `otp` zone 6 r/min (`00-security.conf:55`). Review-login phones guard refuses a fixed code for staff accounts (`phone-auth.service.ts:179-192`). B: reset flow not reviewed. |
| Login brute force | PASS | PASS | A: `login-lockout.service.ts` + `@Throttle(AUTH_THROTTLE)` + nginx 10 r/min `auth_strict`. B: `@Throttle` 5/min on register, 10/min on login (`auth.controller.ts:37-50`) + nginx `montra_erp_auth` 10 r/min. |
| Authorization: guard coverage | PASS | PASS | A: `JwtAuthGuard` is `APP_GUARD` (`app.module.ts:169-176`); 89 files use `RolesGuard`; no file uses `@Roles` without importing it (the 4 hits are services/guards, not controllers). ~30 controllers carry `@Public()`, all reviewed as intentionally anonymous (catalogue, blogs, calculator, health, geo, public trader pages, open-market track links). B: `AuthGuard` is `APP_GUARD` and enforces `@RequirePermissions` (`auth/auth.guard.ts`); 18 `@Public()` handlers (register, login, health, webhooks, public work-order token, signed files, self-hosted kit/push). |
| Authorization: default-deny and IDOR | PASS | PARTIAL | A: role-scoped queries default-deny (`orders.service.ts:2082-2160`), timeline admin-only (`orders.controller.ts:160-166`), supplier identity stripped for CUSTOMER. A role-less `@UseGuards(RolesGuard)` endpoint is open to every signed-in role by design (`roles.guard.ts:23-26`): `platform/payment-details` and `me/pending-answers` rely on that. B: tenant filter is enforced by RLS even when a query forgets it; per-object permission checks within a tenant were sampled only (see "NOT tested"). |
| Tenant / data isolation | PARTIAL | PARTIAL | A: trader/factory/customer scoping by assignment, not by role list. B: all 45 tables `ENABLE ROW LEVEL SECURITY` with `tenant_isolation` policy; runtime role `montra_app` is not the owner so policies apply (`infra/postgres/init.sql:5-20`, `deploy/docker-compose.prod.yml:66-67`); but see SEC-5, SEC-6. |
| Input validation | PASS | PASS | A: global `ValidationPipe` whitelist + `forbidNonWhitelisted` + transform (`common/configure-app.ts:31-38`); zero `$queryRawUnsafe`/`$executeRawUnsafe` in `backend/src` (grep, non-test). JSON body cap 100 kB default (`main.ts` `jsonBodyLimit`). `urlencoded` parser removed. B: zod pipe on handlers; `sql.raw` only on compile-time constants (`common/sql.ts`, `jobs/sla.job.ts`, `db/schema.ts:37`); one dynamic `sql.raw(rule.column)` at `jobs/sla.job.ts:84` should be confirmed to come from a fixed enum. |
| File uploads | PASS | PARTIAL | A: 5 MB cap, `files:1`, SVG refused at filter and service, type decided from magic bytes, receipts and verification docs stored outside the static root and served only to owner/admin (`upload/upload-filters.ts`, `upload.service.ts:23-43,150-174`, `upload.controller.ts`), upload throttle 20/min. B: type check trusts client `mimetype` and ext comes from client filename (SEC-9). |
| Secrets in repo | FAIL | PASS | A: no live `.env` tracked; only `.env.example`, `.env.production.example`, `backend/.env.test` (test DB). But history holds a DB dump and a wp-config (SEC-1) and the tree holds default credentials (`TEST_CREDENTIALS.md`). Secret scan of tracked files matched only S3-signer test fixtures. B: only `.env.example`; `apps/mobile/lib/firebase_options.dart` is tracked (Firebase client config, public by design, restrict the key in the console). |
| Seeded default passwords | PARTIAL | PARTIAL | A: `prisma/seed.ts:10,27,33` skips default accounts when `NODE_ENV=production`, `seedSuperAdmin` requires `ADMIN_SEED_PASSWORD` there; whether prod was ever seeded with defaults NOT VERIFIED. B: `infra/postgres/init.sql:11` creates `montra_app` with password `montra_app`; prod deploy overwrites it (`deploy/remote-deploy.sh:78`, `selfhost/install.sh:176`). Dev compose keeps the default. |
| Rate limiting | PASS | PASS | A: Nest throttler with Redis storage as global guard (`app.module.ts:87-94,165-168`), per-route `@Throttle`, nginx zones (`00-security.conf:50-59`), `trust proxy 1` set deliberately (`configure-app.ts:20`). B: global throttler, nginx zones for auth, refresh, general (`deploy/nginx/montra-erp.conf:14-17`). |
| CORS / CSRF | PASS | PARTIAL | A: explicit allow-list, prod refuses `*` at boot (`env.validation.ts`), credentialed only with allow-list, Origin/Referer check on cookie-authenticated writes (`common/origin-check.middleware.ts`). B: `enableCors` with `WEB_ORIGIN` list + credentials (`bootstrap.ts:20`); refresh is a cookie-authenticated POST with no explicit Origin check, relies on SameSite (not verified in this pass). |
| Security headers / CSP | PARTIAL | PARTIAL | A: HSTS, nosniff, XFO, Referrer-Policy, Permissions-Policy present (live `curl -sI` and `nginx/conf.d/elevator.conf:73-83`); CSP allows `unsafe-inline` everywhere and `unsafe-eval` on the storefront (`elevator.conf:204`); API answers with duplicate CSP and HSTS headers (helmet + nginx). B: helmet on API; nginx has HSTS/nosniff/XFO/Referrer but no CSP (`montra-erp.conf:42-45`, `apps/web/next.config.ts` has none). |
| Dependency vulnerabilities | FAIL | NOT VERIFIED | A: see section 5. B: lockfile uses `next@16.4.0`; `pnpm audit` not run (see SEC-2, SEC-14). |
| Money integrity | PASS | PARTIAL | A: Decimal(19,4), single commission resolver, append-only ledger with unique `idempotencyKey` and chain invariant (`docs/MONEY.md` section 2; `commissions/ledger-invariants.ts`), `FOR UPDATE` locks on settle/accrual, reconciliation crons, wallet manual entry cap, client idempotency key on wallet pay (`orders.controller.ts:150-157`). B: Paymob webhook verifies HMAC (`billing/billing.service.ts:97-100`, `providers.ts` uses `timingSafeEqual`); replay/idempotency of the webhook and plan-activation not verified. |
| Audit logging | PASS | PASS | A: `ActivityLog` model (`schema.prisma:1488`), wallet and money mutations write it (REMEDIATION 04-9). B: `audit_logs` append-only for the runtime role (`drizzle/0002_audit_append_only.sql`). |
| Backups / DR | PASS | PASS | A: `scripts/backup-db.sh` (single-transaction dump, umask 077, age or openssl encryption, rclone off-site, no password on argv), runbook `docs/OPERATIONS.md` section 8, rollback workflow with health-gated deploy. Whether the cron and off-site remote are actually configured on the VPS and a restore has been drilled is NOT VERIFIED. B: nightly DB + files, encrypted off-site 30d/12m, `restore.sh`, pre-deploy dumps (`deploy/BACKUPS.md`). Off-site is optional and logs a nightly warning when off. |
| CI supply chain | PASS | PARTIAL | A: all actions pinned to full SHAs; `permissions: contents: read` default; deploy gated on CI success for the same SHA from the same repo (`deploy.yml:7-28`); `environment: production`; GHCR login with `GITHUB_TOKEN`; Dependabot weekly (backend, 3 frontends, e2e); mobile excluded. B: actions pinned by tag only (`@v4`, `@v6`, `@v3`, `@v2`), no Dependabot file. |
| Container / host hardening | PASS | PARTIAL | A: ports bound to 127.0.0.1 (`docker-compose.yml:229-232` and frontends), mysql/redis on an `internal: true` network, `cap_drop`, `security_opt`, pinned image tags, log rotation, Redis AUTH optional via `REDIS_PASSWORD`. B: redis without password on the compose network; not exposed to host. |
| Mobile token storage | PASS | PASS | A: Expo `expo-secure-store` for token and cached user (`mobile/packages/core/src/storage.ts`); `AsyncStorage` only in cart/market caches and analytics. B: `flutter_secure_storage` (`apps/mobile/lib/auth/session.dart`). |
| Production runtime state | NOT VERIFIED | NOT VERIFIED | Deployed versions, env values, WAF/Cloudflare rules, firewall, SSH config, OS patching, Cloudflare account security cannot be seen from code. |

---

## 3. Findings

Severity is my estimate of risk to the business, not a CVSS score. "On v9/security?" is "No" for every finding because that branch has no commits that master lacks.

### SEC-1 · Public repository exposes default credentials, incident notes, a DB dump and WordPress credentials in history · **Critical (operational)**
- **Evidence:** `gh repo view MahmoodMakhloof/elevator-ecommerce` returns `visibility: PUBLIC`. Tracked: `TEST_CREDENTIALS.md` (seeded admin/trader/customer logins), `SECURITY_INCIDENT_20260720.md`, `SECURITY_ROTATION.md`, `USER_ACTIONS.md`, `GO_LIVE.md`, nginx and deploy scripts. History (not working tree): `backend/prisma/backup-2025-11-24.sql` (added in commit around `046a5311`, contains `INSERT INTO users` with bcrypt hashes and real-looking addresses) and `frontend-wordpress-legacy-landing-page/public_html/wp-config.php` (DB user/password/host and auth salts, present in commit `a02fe573`). PR #95 removed the dump from HEAD only.
- **Exploit:** anyone reads the default admin email and password pattern and tries it on production; anyone clones the repo, recovers the dump and wp-config from history, and cracks or reuses the hashes and DB credentials.
- **Fix:** (1) make the repo private now; (2) confirm no production account still uses a seeded password; (3) rotate anything that was ever real, including the legacy WordPress DB password, the hosting account behind it, and any user whose hash was in the dump; (4) purge history with `git filter-repo` for those two paths and force-push, then have every clone re-fetch; (5) move `TEST_CREDENTIALS.md` and operational runbooks out of the repo or into a private wiki. History purge does not help if the repo was already forked or scraped, so rotation is the real fix.
- **Effort:** visibility 5 minutes; rotation 1 to 2 hours; history purge 1 hour plus coordination.
- **On v9/security?** No. Requires owner action (section 4).

### SEC-2 · ERP runs `next@16.4.0`, below the marketplace's security upgrade (16.5.1) · **High (pending verification)**
- **Evidence:** `/Users/mahmoodmakhloof/Projects/montra-erp/apps/web/package.json:25` (`"next": "^16.4.0"`), `pnpm-lock.yaml` resolves `next@16.4.0`, `react@19.3.0`. Marketplace PR #94 states that 16.3.6 was flagged critical (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr) and 16.5.1 is the fixed version. I did not run `pnpm audit` for the ERP, so whether 16.4.0 is inside those ranges is unconfirmed.
- **Exploit:** if affected, an unauthenticated request to the ERP web app's image optimizer or a `use cache` function yields remote code execution, the same class as July 2026.
- **Fix:** bump to `next@16.5.1` or newer, regenerate `pnpm-lock.yaml`, rebuild and redeploy; run `pnpm audit --prod`. Keep the caret off for Next in production apps so a rebuild cannot float.
- **Effort:** 1 hour plus deploy.
- **On v9/security?** No (different repo).

### SEC-3 · Marketplace production dependencies carry 11 high and 7 moderate advisories, and CI only fails on critical · **High**
- **Evidence:** `npm audit --omit=dev` in `backend/` (run 2026-12-13): high in `body-parser <1.20.9` (DoS via compressed body), `compression <1.8.2` (memory leak), `multer 2.0.0-2.4.0` (declared `^2.4.0` at `backend/package.json`), `follow-redirects`, `source-map-js`, `ws`, `zod <4.6.6`; moderate in `@nestjs/core <=11.1.17`, `file-type`, `nodemailer`, `qs`, `sanitize-html`. `frontend-client`: 1 high (`zod`, needs a 3 to 4 migration). `frontend-admin` and `frontend-trader`: 0. `mobile`: 3 moderate (`minimatch` via `expo`). CI gate: `.github/workflows/ci.yml:64` and `:340` use `--audit-level=critical` and say highs are left to Dependabot.
- **Exploit:** an unauthenticated client sends crafted bodies to the public API (every route parses bodies before the guard decides) and exhausts memory or CPU, taking the single-VPS API down.
- **Fix:** take the in-range patches now (`npm audit fix` without `--force` for backend, check `multer` lockfile resolution, `compression`, `ws`, `follow-redirects`); schedule NestJS 11.x latest and the zod 4 migration; lower the CI gate to `high` once the backlog is cleared.
- **Effort:** half a day for in-range fixes; 1 to 3 days for NestJS/zod majors.
- **On v9/security?** No.

### SEC-4 · Session lifetime of 30 days for every role including admin · **Medium**
- **Evidence:** `backend/src/common/auth/session-cookie.ts:158` (`DEFAULT_JWT_EXPIRE = '30d'`), `common/auth/session-policy.ts:24` (`APP_TOKEN_TTL = '30d'`), sliding renewal in `common/interceptors/session-refresh.interceptor.ts`. Mitigation present: `tokenVersion` revocation on password change/reset.
- **Exploit:** a stolen admin cookie or device keeps full admin rights for up to a month with no server-side session list to kill it, short of changing the password.
- **Fix:** short idle/absolute limits for ADMIN/FINANCE (for example 12 hours absolute, 2 hours idle) while keeping long sessions for customers and the mobile app; add an admin "sign out everywhere" button that bumps `tokenVersion` (the mechanism already exists).
- **Effort:** 0.5 to 1 day.
- **On v9/security?** No.

### SEC-5 · ERP: RLS can be switched off by the application role and the owner credential lives in the API container · **Medium (High if the API is ever exploited)**
- **Evidence:** every policy is `app_bypass_rls() OR tenant_id = app_tenant_id()` (`apps/api/src/db/schema.ts:34-38`); `app_bypass_rls()` reads a session GUC the runtime role may set itself (`drizzle/0000_rls_helpers.sql`); `DbService.system()` sets it (`db/db.service.ts:45-51`) and is called from 46 places (largest: `admin/admin.service.ts` 12, `platform/leads.service.ts` 4, `admin/admin-auth.service.ts` 4). No `FORCE ROW LEVEL SECURITY` anywhere (0 matches). `deploy/docker-compose.prod.yml:66-67` passes both `DATABASE_URL` (runtime role `montra_app`) and `DIRECT_DATABASE_URL` (owner role `montra`, which bypasses RLS as table owner) to the API container.
- **Exploit:** any SQL injection, code-execution bug or mistaken `system()` call in the API reads or writes every tenant's work orders, customers and invoices, because the same process can `SET app.bypass_rls` or connect as the owner.
- **Fix:** (a) run migrations from a one-shot job/container and remove `DIRECT_DATABASE_URL` from the long-running API; (b) replace the GUC bypass with a second Postgres role that has `BYPASSRLS` used only by `system()` through a separate pool, so the tenant-scoped pool physically cannot bypass; (c) add `FORCE ROW LEVEL SECURITY` as defense in depth; (d) add a test that connects as `montra_app`, sets `app.tenant_id` to tenant A, and asserts zero rows from tenant B on every table.
- **Effort:** 2 to 4 days for (a) to (d).
- **On v9/security?** No (different repo).

### SEC-6 · ERP: dynamic identifier in a raw SQL fragment, and wide use of `system()` for admin screens · **Low**
- **Evidence:** `apps/api/src/jobs/sla.job.ts:84` (`sql.raw(rule.column)`); admin/platform services call `system()` on query paths that take user input (`admin/admin.service.ts`).
- **Exploit:** if `rule.column` ever derives from tenant-editable settings, it becomes SQL injection with RLS bypass available.
- **Fix:** whitelist `rule.column` against a literal union at the call site; review each `system()` caller for tenant-controlled filters.
- **Effort:** 2 to 3 hours.
- **On v9/security?** No.

### SEC-7 · Default seeded credentials documented in repo and test-account risk in production · **Medium**
- **Evidence:** `TEST_CREDENTIALS.md` (whole file), `backend/prisma/seed.ts:10,27,33` (production guard exists), `backend/README.md`, `SYSTEM_OVERVIEW.md`. Whether production was ever seeded with defaults cannot be seen from code.
- **Exploit:** the account named in a public file logs in to admin if it ever existed in prod unrotated.
- **Fix:** log in to production with every documented credential (owner action) and delete the file after SEC-1; add a boot-time check that refuses to start with any user whose email appears in a denylist of seed accounts when `NODE_ENV=production`.
- **Effort:** 1 hour.
- **On v9/security?** No.

### SEC-8 · CSP allows `unsafe-inline` and `unsafe-eval`; ERP has no CSP · **Medium**
- **Evidence:** `nginx/conf.d/elevator.conf:82` (API/host block), `:204` (storefront, includes `'unsafe-eval'` for Google Tag Manager custom JS, see comment at `:194`). Live header from `curl -sI https://montralift.com` confirms `script-src 'self' 'unsafe-inline' 'unsafe-eval' ...`. Admin and trader blocks do not allow eval (`elevator.conf:274,323`). ERP: `deploy/nginx/montra-erp.conf:42-45` sets four headers, no CSP; `apps/web/next.config.ts` sets none.
- **Exploit:** any XSS bug on the storefront runs with full script power, including eval, in a page that holds the customer's session-bound API calls.
- **Fix:** nonce-based CSP through Next middleware for the client app, move GTM behind a server-side tag container or drop custom JS variables so `unsafe-eval` can go; add a baseline CSP to the ERP web (start report-only).
- **Effort:** 2 to 3 days (storefront), 0.5 day (ERP report-only).
- **On v9/security?** No.

### SEC-9 · ERP file upload trusts client MIME type and client extension · **Medium**
- **Evidence:** `apps/api/src/work-orders/work-orders.service.ts:76,607-612` checks `file.mimetype` against a regex and builds the key from `file.originalname`; `storage/storage.service.ts:48-51` keeps the extension from the client filename; `storage/files.controller.ts:25-28` sets the response type from that extension (`res.type(ext)`). Mitigations present: `nosniff`, `Content-Security-Policy: default-src 'none'`, signed URLs, tenant-prefixed keys.
- **Exploit:** an authenticated technician uploads `x.html` declared as `image/png`; the signed link is then served as `text/html` from the API origin, which is blocked from scripting by the CSP but is still content under the API origin and can mislead a viewer.
- **Fix:** detect type from magic bytes (as the marketplace does), derive the extension from the detected type, serve with `Content-Disposition: attachment` for anything not image/pdf/video, and stop using `JWT_REFRESH_SECRET` as the file-signing key (`storage.service.ts:95-97`); use a dedicated `FILE_SIGNING_SECRET`.
- **Effort:** 0.5 to 1 day.
- **On v9/security?** No.

### SEC-10 · Password policy is length-8 only, bcrypt cost 10 · **Low**
- **Evidence:** `backend/src/auth/dto/register.dto.ts:16`, `reset-password.dto.ts:8`, `auth.service.ts:45,94,183,463,545` (`bcrypt.hash(..., 10)`).
- **Exploit:** a leaked hash of a weak password is cracked cheaply; throttling and lockout limit online guessing only.
- **Fix:** require 10+ characters and check against a common-password list for ADMIN/FINANCE/TRADER; raise the cost to 12 with rehash-on-login; staff accounts should be able to enroll TOTP (not present).
- **Effort:** 1 day (policy + rehash); 2 to 3 days (TOTP for staff).
- **On v9/security?** No.

### SEC-11 · No second factor for admin and finance accounts · **Medium**
- **Evidence:** no TOTP/WebAuthn code in `backend/src/auth`; admin dashboard is additionally behind HTTP basic auth middleware (REMEDIATION 11-7, `ADMIN_BASIC_AUTH`), which is a shared secret, not a per-user factor.
- **Exploit:** a phished or reused admin password gives full control of orders, wallet credits and user data.
- **Fix:** TOTP for ADMIN/FINANCE/SUPERADMIN, enforced; keep basic auth as an outer layer or replace it with Cloudflare Access.
- **Effort:** 2 to 3 days.
- **On v9/security?** No.

### SEC-12 · CI actions in the ERP are pinned by tag, not SHA; no Dependabot there · **Low**
- **Evidence:** `/Users/mahmoodmakhloof/Projects/montra-erp/.github/workflows/*.yml` use `actions/checkout@v4`, `docker/build-push-action@v6`, `pnpm/action-setup@v4`, `subosito/flutter-action@v2`, etc.; no `.github/dependabot.yml`.
- **Exploit:** a compromised or retagged action runs inside the pipeline that builds and deploys the ERP and sees its deploy secrets.
- **Fix:** pin to full SHAs like the marketplace does and copy its Dependabot config (add `github-actions` ecosystem).
- **Effort:** 1 to 2 hours.
- **On v9/security?** No.

### SEC-13 · Roleless authenticated endpoints depend on a "no @Roles means all signed-in roles" convention · **Low**
- **Evidence:** `backend/src/common/guards/roles.guard.ts:23-26` returns true when neither `@Roles` nor a member action is set; `settings/platform-payment-details.controller.ts` and `pending-answers/pending-answers.controller.ts` have no role annotation (the first is documented as intentional, line 9 to 13 of that file). This is the exact shape of the earlier "unlisted roles saw every order" bug.
- **Exploit:** a future controller added without `@Roles` is silently open to every signed-in role, including CABIN_MANUFACTURER and FINANCE.
- **Fix:** add a startup/e2e test that enumerates all routes and fails when a non-`@Public` route has no `@Roles` and is not on an explicit allow-list of "any signed-in role" routes.
- **Effort:** 0.5 day.
- **On v9/security?** No.

### SEC-14 · ERP dependency audit not run; ERP Redis has no password · **Low**
- **Evidence:** `pnpm audit` not executed (this pass focused on code); `deploy/docker-compose.prod.yml:44` starts redis without `--requirepass`; it has no host port mapping, so exposure is limited to the compose network.
- **Exploit:** a compromised container on the compose network can read or poison job queues.
- **Fix:** run `pnpm audit --prod` in CI; set a Redis password via env.
- **Effort:** 1 hour.
- **On v9/security?** No.

### SEC-15 · Duplicate security headers on the API host · **Low**
- **Evidence:** live `curl -sI https://api.montralift.com/api/v1/health` returns two `content-security-policy`, two `strict-transport-security` (max-age 15552000 from helmet and 63072000 from nginx) and two `x-frame-options`; `main.ts` mounts helmet while `elevator.conf` adds the same headers.
- **Exploit:** none directly; browsers apply the stricter intersection of duplicate CSPs, but the weaker HSTS value can win depending on parsing and the policy is hard to reason about.
- **Fix:** disable helmet's CSP/HSTS in `main.ts` (or remove them from nginx) so one layer owns them.
- **Effort:** 30 minutes.
- **On v9/security?** No.

### SEC-16 · Backup posture depends on VPS-side configuration that is not provable from code · **Medium (NOT VERIFIED)**
- **Evidence:** marketplace `scripts/backup-db.sh` encrypts only if `BACKUP_AGE_RECIPIENT` or `BACKUP_ENCRYPTION_PASSPHRASE` is set (otherwise plaintext with a warning) and uploads off-site only if `RCLONE_REMOTE` is set; ERP `deploy/BACKUPS.md` says off-site is optional and warns nightly when off. `docs/runbooks/` contains only `ROLLBACK_CLIENT_REDESIGN.md`; the DB restore runbook is `docs/OPERATIONS.md` section 8.
- **Exploit:** a disk failure or ransomware on the single VPS destroys the commission ledger and the backups next to it.
- **Fix:** confirm both off-site targets and encryption are live, restore each into a scratch database and record the date and result; alert on missing nightly success (healthcheck URL).
- **Effort:** 2 to 3 hours for the first drill.
- **On v9/security?** No.

### SEC-17 · Mobile app dependencies are excluded from Dependabot · **Low**
- **Evidence:** `.github/dependabot.yml` comment excludes `mobile/` until a lockfile exists, but `mobile/package-lock.json` now exists; `npm audit` in `mobile/` reports 3 moderate (`minimatch` through `expo`).
- **Exploit:** none direct; stale mobile dependencies accumulate unnoticed.
- **Fix:** add `/mobile` to Dependabot now that the lockfile exists, keep Expo SDK pinned.
- **Effort:** 15 minutes.
- **On v9/security?** No.

---

## 4. Things that require the owner

These cannot be done or confirmed from code.

1. **Make `MahmoodMakhloof/elevator-ecommerce` private** (SEC-1). Check whether it has forks or stars; if yes, treat everything in history as published.
2. **Rotate** any credential that ever appeared in history or in `TEST_CREDENTIALS.md`: the legacy WordPress DB and hosting passwords, every user whose hash was in `backend/prisma/backup-2025-11-24.sql`, and anything listed in `SECURITY_ROTATION.md` not yet rotated after the July incident.
3. **Try every documented seeded login against production** (admin, trader, customer, legacy admin) and confirm each fails. Change them if they work.
4. **Confirm production runtime versions**: `docker exec` into the three Next.js containers and the ERP web container and read `next --version` and `react` versions; confirm production was rebuilt after PR #94 merged on 2026-12-11. Read the ERP's deployed `next` version before deciding SEC-2 severity.
5. **VPS state**: SSH hardening (key-only, no root, non-default port or allow-list), firewall (only 80/443 public; compose binds 127.0.0.1 but Docker can bypass UFW), unattended security updates, that no unknown cron, user or authorized key exists after the July incident (the incident write-up should record a full forensic pass; none is visible from code).
6. **GitHub settings**: branch protection on `master` (required CI, no force-push), required reviewers on the `production` environment, secret scoping per environment, 2FA on the GitHub and Cloudflare accounts, and a scan of Actions logs for leaked values. Set a Dependabot alert policy for the ERP repo.
7. **Production env values**: `SMTP_*` (password reset is dead without it), `REDIS_PASSWORD`, `WAHA_API_KEY`, `ADMIN_BASIC_AUTH`, strong `JWT_SECRET`/`ADMIN_SEED_PASSWORD`, `REVIEW_LOGIN_PHONES` unset or only on non-staff numbers (`USER_ACTIONS.md` lists these).
8. **Backups**: confirm the cron, the encryption key location (private key must not live on the VPS), the off-site remote and a dated restore drill for both the marketplace MySQL and the ERP Postgres.
9. **Cloudflare**: WAF managed rules and rate limiting on, origin locked to Cloudflare IPs, no direct-to-origin path for `erp.montralift.com`, TLS mode Full (strict), cache rules that never cache authenticated JSON.
10. **Firebase / third-party keys**: restrict the key in `apps/mobile/lib/firebase_options.dart` and the Google Maps/analytics keys by app and referrer.
11. **Decide product-side items**: staff 2FA (SEC-11), admin session length (SEC-4), whether the public docs in the repo may stay public once it is private.

---

## 5. Dependency audit detail

Run 2026-12-13 with `npm audit --omit=dev` against each lockfile (the registry endpoint was flaky from this machine; the backend and client results above are from successful retries). `node_modules` is not installed in the worktree, so results come from lockfiles only.

| Package | Prod vulnerabilities | Notes |
|---|---|---|
| `backend` | 18 total: 11 high, 7 moderate | body-parser, compression, multer, follow-redirects, source-map-js, ws, zod (high); @nestjs/core, file-type, nodemailer, qs, sanitize-html (moderate). Several need NestJS 12. |
| `frontend-client` | 1 high | `zod <4.6.6`, needs v3 to v4 migration. next 16.5.1 clean. |
| `frontend-admin` | 0 | next 16.5.1, react 19.2.8 |
| `frontend-trader` | 0 | next 16.5.1, react 19.2.8 |
| `mobile` | 3 moderate | `minimatch` via `@expo/fingerprint` via `expo`. |
| `montra-erp` (all) | NOT RUN | pnpm workspace; `next@16.4.0` flagged by comparison only (SEC-2). |

---

## 6. What was NOT tested

- **Anything on production or staging.** Only `curl -sI` on `https://montralift.com` and `https://api.montralift.com/api/v1/health`. No logins, no scans, no fuzzing, no SSH, no DNS or certificate review, nothing against `erp.montralift.com`.
- **Dynamic testing of any kind.** No running the apps, no Burp/ZAP, no authenticated crawl, no race-condition tests on money flows. Money integrity conclusions come from reading code and `docs/MONEY.md`, not from executing the 1,000+ e2e tests (not run).
- **IDOR coverage is a sample.** I fully traced `orders` (`findOne`, timeline) and the upload/receipt path; I did not walk every `:id` route in ~90 controllers. Recommend an automated role-by-route matrix test (SEC-13).
- **ERP in depth:** per-permission checks inside each module, the password-reset and email flows, the public work-order token entropy/expiry (`insights.controller.ts:33`), the self-hosted license verification and push relay, Paymob/Moyasar webhook replay and idempotency, the Flutter app's certificate handling, and the web app's XSS surface.
- **Marketplace areas skimmed rather than audited:** WhatsApp webhook signature handling (`META_WA_APP_SECRET`), chatbot prompt-injection and cost abuse (the chatbot is public by design), Cabin Studio and BOM tools, `frontend-*` `dangerouslySetInnerHTML` usage (no hits outside JSON-LD in a quick grep), mobile deep links and Android/iOS manifest settings (`allowBackup`, cleartext), OTA update signing for Expo.
- **Git history beyond targeted searches.** I searched history for private keys, `.env`, SQL dumps and `wp-config.php`; a full-history secret scan (gitleaks/trufflehog) was not run and should be.
- **Infrastructure:** Docker image CVE scans, nginx on the actual host (only the repo config was read), OS patch level, TLS grade, Cloudflare configuration, DNS/email (SPF/DKIM/DMARC).
- **Legal or compliance review:** this document does not assess, and makes no claim about, any compliance regime or certification (PDPL, PCI, ISO 27001, SOC 2 or otherwise).
- **`v9/security` branch contents:** verified to contain no commits ahead of master; its stale tree was not reviewed.
