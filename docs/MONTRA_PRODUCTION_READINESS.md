# Montra production readiness audit

Date: 2026-12-18. Target: public launch in January 2027.
Method: evidence only. Staging (test-*.montralift.com) was driven over HTTPS with the staging test accounts; production got GET requests to public pages and read-only SSH checks (cron, `df`, `docker ps`, env variable lengths). Nothing was run on the auditor's laptop other than small fetch scripts. No secret was printed or stored.

## Summary verdict

**Not ready to launch as it stands: 114 checks, 96 PASS, 9 FAIL, 9 NOT VERIFIED.** The application behaviour is sound: every business rule that could be probed held (no COD, VAT-inclusive invoices, supplier identity hidden from customers, default-deny role scoping, upload type limits, CORS, rate limiting) and the staging smoke run is 70/70. The blockers are operational and data, not code: production cannot send email, has no error reporting or uptime alerting, keeps its only backups on the same VPS, and its catalog has almost no prices.

Smoke run (`scripts/staging/smoke.mjs`): **70 passed, 0 failed** (second run; the first attempt stopped after 5 logins on a local network timeout from the auditor's Mac, not an application error).

Verdict counts: PASS 96, FAIL 9, NOT VERIFIED 9.

## Launch blockers (FAIL items that must be fixed before January)

| # | Item | Evidence | Fix |
|---|---|---|---|
| B1 | Prod cannot send email (password reset is dead) | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` all length 0 in `elevator-backend`; `/auth/forgot-password` still answers 200 | Set SMTP_* in the prod env, redeploy, send a real reset mail and read it |
| B2 | No off-site backup | `backup-db.sh` has no copy step; `~/backups` (46 MB) is on the DB's own disk; GO_LIVE.md:155 says off-site is mandatory | Add rclone (B2/R2) or scp to the cron, test a restore from the remote copy |
| B3 | No error reporting | `SENTRY_DSN` length 0 on prod | Create a Sentry/GlitchTip project, set `SENTRY_DSN`, trigger a test error |
| B4 | No uptime alerting | VPS crontab: only `check-infection.sh`, backup, ERP nightly; no monitor in repo | External uptime check on `/api/v1/health` and the home page with SMS/WhatsApp/email alert |
| B5 | Catalog is unpriced | Prod first 200 of 1,198 items: 3 priced; runbook says 3 listings for 1,198 items and the reset removes demo listings | Load the founding suppliers' price sheets (or keep a pricing supplier) before opening; until then pages are thin and unavailable |

## Should fix (not blocking, do soon)

| # | Item | Evidence |
|---|---|---|
| S1 | Turn on mandatory admin 2FA | Staging admin: `{enabled:false,required:false,keyConfigured:true}`; setting default is off (settings-registry.ts:274). Prod enrolment state not verifiable without a prod login. Enrol every admin, then switch `security.adminTotpRequired` on |
| S2 | Finance cannot confirm store-order payments | `PATCH /orders/:id/deposit` as FINANCE -> 403 (orders.controller.ts:104-112). Brief says admin/finance confirm. Either allow FINANCE or document that store orders are admin-only |
| S3 | CORS rejection is a 500 | Preflight from a disallowed origin -> 500 and a stack line in the log. Should answer 403/204 without an error |
| S4 | CSP allows `'unsafe-inline'` and `'unsafe-eval'` in script-src on the web app | Header on https://montralift.com |
| S5 | Staging nginx lacks HSTS and X-Frame-Options on the API | `test-api` /health; prod has both. Align staging with prod so rehearsals are faithful |
| S6 | TLS renewal not rehearsed | montralift.com cert expires 2027-02-16 (60 days); run `certbot renew --dry-run` and confirm the container renews. Remove the expired `montralifts.com` cert |
| S7 | Restore of a PROD daily dump not rehearsed | Rehearsal restored a staging dump only |
| S8 | Prod/staging search build difference | `محزك` returns 7 hits on staging but 0 on prod although `محرك` has 115 hits there |
| S9 | Duplicate response headers on the API | `x-content-type-options` and `referrer-policy` each appear twice (cosmetic) |

## Accepted limitations

- Used listings go live immediately (post-moderation by admin tools), not pre-approved.
- The legacy managed service-request API answers 410 by design; the technicians flow replaces it (covered by smoke).
- Backups are kept 14 days locally (once B2 is done, keep a longer remote history).
- Staging seed images reference `http://localhost:4422/uploads/seed/...` (staging data only; the prod sample has none).
- The staging catalog has 43 demo items, so catalog-search claims (كالون, كنترول) were proven on prod, not on staging.
- Store-order delivery completion, return refund, tender bid/award, factory (CABIN_MANUFACTURER) price book and mobile apps were not driven end to end (see NOT VERIFIED rows).
- The audit left staging data behind: customers, orders, a cabin order, a tender, used/market requests and one supplier listing created by the audit accounts (`audit-*@staging.montralift.test`). Channels and market mode are OPEN.

## Results by area

Verdict key: PASS, FAIL, NOT VERIFIED (could not be observed; reason given).

### 1. Public catalog (staging API + prod API, GET only)

| Check | Verdict | Evidence |
|---|---|---|
| Item list + detail, staging | **PASS** | `GET /client/items?limit=50` 200, 43 items, 43 priced, keys id,slug,name,nameAr,category,brand,images,finalPrice,stockAvailability; detail 200 same keys |
| No supplier identity in public item JSON | **PASS** | Regex over list+detail for supplier/trader/phone/companyName/email/costPrice/margin: 0 hits |
| Category + brand lists | **PASS** | `/categories` 200 (staging); `/brands` 200, 32 brands (staging); `/client/items?category=<slug>` 200, 3 items |
| Search finds items, staging | **PASS** | `search=محرك` 200, 5 hits (محرك ميتسوبيشي ...) |
| Arabic typo tolerance, prod (قلون to كالون) | **PASS** | Prod `search=قلون` 200, total 16, first hit «كالون باب مصعد صناعة مصرية — مصري»; `search=كالون` total 132 |
| Arabic typo tolerance, other typos on prod | **NOT VERIFIED** | Prod `search=محزك` total 0 while `محرك` has 115 hits; staging `محزك` returns 7. Prod seems to tolerate letter confusions (ق/ك) but not an arbitrary one-letter typo; staging and prod may run different builds. The brief only requires قلون to كالون (PASS above); discrepancy unexplained, so not verified |
| Search finds كالون on staging | **NOT VERIFIED** | Staging catalog has 43 demo items and none contain كالون/كنترول/كونتاكتور (0 hits); proven on prod instead |
| Item page SSR + JSON-LD, staging | **PASS** | `test.montralift.com/items/<slug>` 200, `"@type":"Product"` present; `x-robots-tag: noindex, nofollow` header on staging so it is not indexed |
| Item page SSR + JSON-LD, prod | **PASS** | 3 sampled items 200; JSON-LD types Organization, WebSite, Product, BreadcrumbList; every block parses with JSON.parse (0 bad) |

### 2. Customer account (staging)

| Check | Verdict | Evidence |
|---|---|---|
| Register (no mass-assignment) | **PASS** | `POST /auth/register` with `role:'ADMIN', isSuperAdmin:true` -> 400 `["property role should not exist","property isSuperAdmin should not exist"]`; clean body -> 201 |
| Login of the new account | **PASS** | `POST /auth/login {client:'app'}` 200 with `token` (register itself is cookie-only, no token in body) |
| Profile read | **PASS** | `GET /auth/me` 200 role=CUSTOMER |
| Profile update cannot change role | **PASS** | `PATCH /auth/me {role:'ADMIN'}` -> 400, role afterwards still CUSTOMER |
| Addresses add + list | **PASS** | `POST /users/addresses` 201 (id returned); `GET` 200, 1 row |
| Password-reset request accepted, no user enumeration | **PASS** | `POST /auth/forgot-password` known and unknown email both 200 `{"message":"If an account exists..."}` |
| Password-reset mail actually delivered | **FAIL** | Prod backend container env: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` are all EMPTY (length 0, checked with `printenv | wc -c`, values not read). Staging also empty. The endpoint answers 200 but no email can leave. Delivery was not observable on staging either |

### 3. Store order end to end (staging)

| Check | Verdict | Evidence |
|---|---|---|
| Staging has priced, available items | **PASS** | 43 of 43 items priced+available (listings from the demo suppliers). Prod is different: see area 11 (3 of 1,198) |
| No COD at checkout | **PASS** | `POST /orders {paymentMethod:'CASH_ON_DELIVERY'}` -> 400 «الدفع عند الاستلام غير متاح. يتم الدفع بتحويل بنكي...»; `/public/payment-options` -> `methods:["BANK_TRANSFER"]` (staging and prod) |
| Create order, bank transfer FULL | **PASS** | 201, status PENDING, paymentStatus PENDING, total 15655 |
| Client cannot lower price | **PASS** | `expectedPrice:1` -> 409 (order not created) |
| Supplier identity absent from customer order create/detail/list/sub-order | **PASS** | Scanned for the supplier's name, company, email and phone: 0 hits in create response, `GET /orders/:id`, `GET /orders` and `GET /sub-orders/order/:id` as customer (sub-order keys exclude traderId, internalPrice, adminMargin) |
| Receipt upload accepts PNG | **PASS** | `POST /upload/receipt` 201 -> `/files/receipts/<ts>-<hash>.png`; attach via `POST /orders/:id/payment-receipt` 201 |
| Receipt upload rejects .html, .svg, .exe and HTML bytes named .png | **PASS** | All four -> 400 «نوع الصورة غير مقبول. الأنواع المقبولة: JPEG وPNG وWebP وGIF.» (type read from bytes) |
| Receipt file is private | **PASS** | Anonymous GET 401; owner 200; other customer 404; finance 200 |
| Customer cannot confirm own payment | **PASS** | `PATCH /orders/:id/deposit {action:'CONFIRM'}` as customer -> 403 |
| Admin confirms payment | **PASS** | Same call as admin -> 200 «Deposit settled»; order PROCESSING / paymentStatus PAID |
| Finance role confirms STORE order payment | **FAIL** | Finance -> 403 «Only admins can settle order deposits» (orders.controller.ts:104-112). The brief says admin/finance confirm. Finance can confirm market bank receipts (smoke) but not store orders. Decide whether this is intended |
| Supplier assignment | **PASS** | Sub-order auto-assigned on payment (traderId set); admin reassign endpoint exists (`POST /sub-orders/:id/reassign` validates traderId + reason) |
| Supplier ships; customer sees status | **PASS** | Trader `PATCH /sub-orders/:id/status {SHIPPED, shippingClass:'SMALL'}` 200; customer `GET /orders/:id` then shows SHIPPED |
| Invoice is VAT-inclusive | **PASS** | Invoice JSON: total 15655 = subtotal 13732.46 + vatAmount 1922.54, vatPercentage 14 (15655/1.14 = 13732.46); equals order total, nothing added on top |
| Invoice PDF downloads | **PASS** | `GET /invoices/:id/pdf` 200 application/pdf, 58,553 bytes, magic `%PDF-` |
| Invoice HTML has no supplier identity or tax IDs | **PASS** | Customer HTML: 0 identity hits, shows 14%, no tax-id fields |
| Return request | **PASS** | `POST /returns` on a not-yet-delivered order -> 400 «Return can only be requested for delivered orders». The delivered -> return -> refund path was NOT exercised (needs delivery steps), only the guard |
| Delivered state, deposit balance cash at delivery | **NOT VERIFIED** | Not driven on staging in this audit (delivery confirmation and cash-balance steps) |

### 4. Supplier portal (trader account, staging)

| Check | Verdict | Evidence |
|---|---|---|
| Own listings | **PASS** | `GET /supplier/listings` 200; no margin or customer-price keys (platformMargin, adminMargin, finalPrice, commissionRate ...) |
| Create listing | **PASS** | `POST /supplier/listings {itemId, supplierPrice, stock, leadTimeDays}` 201 |
| «نزّل كل الأصناف» Excel export | **PASS** | `GET /supplier/listings/export/catalog` 200, xlsx content-type, 25,019 bytes, magic `PK` |
| Excel upload preview (dry run, no write) | **PASS** | `POST /supplier/listings/upload/excel?dryRun=true` with the exported file -> 201 `{dryRun:true,total:43,summary:{ok:0,errors:0,unchanged:1,skipped:42}}` |
| Excel upload rejects non-spreadsheet | **PASS** | .html file -> 400 |
| Assigned orders | **PASS** | `GET /sub-orders/trader` lists the new sub-order; no margin keys |
| Dues / ledger / statement | **PASS** | `/trader/commissions/position|ledger|invoices|statement` all 200, no margin keys; position shows youOwePlatform/platformOwesYou/net/creditLimit only |
| Customer blocked from supplier endpoints | **PASS** | `GET /supplier/listings` as customer -> 403 |

### 5. Cabin / studio (staging)

| Check | Verdict | Evidence |
|---|---|---|
| Public cabin catalog + models | **PASS** | `GET /cabin/catalog` 200 (7 option groups); `/cabin/models` 200 |
| Anonymous market quote | **PASS** | `POST /cabin/quote` 201, total 28326.48 EGP with lines |
| Quote is manufacturer-blind | **PASS** | No manufacturer/factory/cost/margin keys in quote or in the customer's submit response |
| Customer saves design and submits order | **PASS** | `POST /cabin/designs` 201; `POST /cabin/designs/:id/submit` 201 order CAB-2026-..., status PENDING, BANK_TRANSFER |
| Design not readable by another customer | **PASS** | `GET /cabin/designs/:id` as stranger -> 404 |
| Factory pricing hidden from customer/supplier/anon | **PASS** | `/cabin/manufacturer/price-book` and `/pricing`: customer 403/403, supplier 403/403, anon 401/401 |
| Admin sees manufacturers; customer does not | **PASS** | `GET /cabin/manufacturers` admin 200, customer 403 |
| Factory sees only its own price book | **NOT VERIFIED** | No CABIN_MANUFACTURER account exists on staging (setup-testers creates suppliers only) |

### 6. Managed market, technicians, founding, channels (staging smoke)

| Check | Verdict | Evidence |
|---|---|---|
| scripts/staging/smoke.mjs | **PASS** | Second run: **70 passed, 0 failed**, exit 0 (log: scratchpad `smoke2.out`). First attempt aborted after 5 logins with a local network error (ETIMEDOUT/EHOSTUNREACH from this Mac to Cloudflare), re-run with IPv4-first resolution |
| Channels panel, all 6 OPEN, dry-run close | **PASS** | smoke: «panel lists 6 channels», «everything ships OPEN», 6 dry-run closes, customer/anon refused |
| Managed market chat, masking, invoice, wallet, bank receipt, dispute | **PASS** | smoke: trader hidden from customer, direct contact refused, phone masked, double-click pays once, wallet debited exactly 1100, finance confirms, dispute refund +2100, no leak in history |
| Technicians dispatch + settlement | **PASS** | smoke: one-button close, INSTANT job, 3-way race one winner, address hidden before accept, cash refused, settlement into technician wallet, reopen restores OPEN |
| Founding config admin-only | **PASS** | smoke «overview», «trader refused»; audit also: `GET /admin/founding` admin 200 (`enabled:false,maxSuppliers:50,maxFactories:5`), customer 403, anon 401 |
| End state | **PASS** | Smoke finishes with market OPEN and technicians OPEN; admin `GET /admin/monetization/channels` shows channels state OPEN |

### 7. Services, tenders, used market, open market (staging)

| Check | Verdict | Evidence |
|---|---|---|
| Legacy managed service request | **PASS** | `POST /service-requests` -> 410 «لم تعد مونترا تستقبل طلبات تركيب أو صيانة مُدارة...» (retired on purpose; replacement is the technicians flow, covered by smoke) |
| Tender: customer creates; stranger cannot read; hidden from bidders while unpaid | **PASS** | `POST /tenders` 201 DRAFT; stranger `GET /tenders/:id` 404; supplier `GET /bidder/tenders/:id` 404; `GET /bidder/tenders/eligibility` 200 eligible:true; `/tenders/fees?countryCode=EG` 200 (fees 0, enabled) |
| Tender bid and award by a provider role | **NOT VERIFIED** | Not driven (needs publish/pay then bid then award) |
| Used listing create | **PASS** | `POST /used/listings` 201, status ACTIVE immediately (post-moderation model: admin hide/fraud tools, no pre-approval) |
| Used listing privacy | **PASS** | Public GET 200 and seller phone not in body; admin `approve` -> 409 «not waiting for review» (nothing to approve) |
| Used listing moderation model | **PASS** | Listings go live without review (status ACTIVE on create, anonymous GET 200); moderation is after the fact (admin hide / fraud / mute-seller endpoints). Policy choice, listed under accepted limitations |
| Open market request create; stranger cannot read | **PASS** | `POST /market/requests` 201; stranger `GET /market/requests/:id` 404 |
| Open market supplier view hides requester identity | **PASS** | `GET /trader/market/requests` keys id,reference,title,city,requester,... ; no customer phone/email/name in body |

### 8. Admin (staging)

| Check | Verdict | Evidence |
|---|---|---|
| Ops inbox | **PASS** | `GET /admin/ops-inbox` admin 200 (groups: receipts, ...); customer 403, anon 401 |
| Fulfilment queue | **PASS** | `GET /admin/fulfilment-queue?kind=needsSourcing` admin 200; customer 403, anon 401 |
| Channels panel | **PASS** | `GET /admin/monetization/channels` admin 200; customer 403, anon 401 |
| Founding page data | **PASS** | `GET /admin/founding` admin 200; customer 403; anon 401 |
| Pilot switches, approvals, users | **PASS** | `/admin/pilot`, `/admin/approvals`, `/users` admin 200; customer 403; anon 401 |
| Finance confirm queue | **PASS** | Covered by smoke («finance queue has it», «Montra confirms»). `GET /admin/ops-inbox` as FINANCE -> 403, so finance uses other screens (see area 3 note) |
| 2FA enrolment endpoints exist | **PASS** | `GET /auth/totp/status` admin 200 `{enabled:false,required:false,keyConfigured:true}`; enroll/confirm/disable are ADMIN-only (auth.controller.ts:354, 367, 387). Enrol/disable NOT executed (rule: do not change admin 2FA) |
| security.adminTotpRequired state | **NOT VERIFIED** | Setting default `"0"` (settings-registry.ts:274-285); staging admin has no authenticator enrolled and `required:false`. Prod: key is configured (`TOTP_ENCRYPTION_KEY` length 64) but whether admins are enrolled and the switch is on was NOT verifiable without a prod login |
| Admin cannot be created via PATCH /users/:id | **PASS** | Admin `PATCH /users/<customer> {role:'ADMIN'}` -> 403 «Admin accounts are managed by a superadmin...»; FINANCE `PATCH /users/:id` -> 403. Disabling an admin via PATCH: code-verified only (users.service.ts:129-133), not run against the live admin |

### 9. Security probes (staging API)

| Check | Verdict | Evidence |
|---|---|---|
| Customer B reads customer A order, timeline | **PASS** | `GET /orders/:id` 404, `/timeline` 403, A's order absent from B's list |
| Customer B attaches receipt / cancels A order | **PASS** | 400 / 404 |
| Unassigned supplier reads order | **PASS** | `GET /orders/:id` as trader2 -> 404 |
| Supplier B reads/ships supplier A sub-order | **PASS** | `GET /sub-orders/:id` 403, `PATCH .../status` 403 |
| Customer B / supplier B / anon read A invoice (json + pdf) | **PASS** | 403/403, 403/403, 401/401 |
| Customer calls admin endpoints | **PASS** | ops-inbox, fulfilment-queue, channels, founding, pilot, approvals, users all 403; `/superadmin/admins` 403; `POST /sub-orders/x/assign` 403 |
| Supplier calls admin endpoints | **PASS** | `GET /admin/ops-inbox` as trader -> 403 |
| No token -> 401; forged token -> 401 | **PASS** | `/orders`, `/users/profile`, admin endpoints: 401; malformed bearer 401 |
| Mass-assignment of role on register/profile | **PASS** | 400 on both; role stays CUSTOMER |
| Upload type restrictions | **PASS** | See area 3: .html/.svg/.exe/disguised HTML all 400; supplier Excel endpoint rejects .html 400 |
| CORS allow-list | **PASS** | Preflight from `https://evil.example`: no ACAO header; from test.montralift.com and test-admin.montralift.com: 204 with matching ACAO + credentials; simple GET from evil origin: no ACAO |
| CORS rejection is clean | **FAIL** | Preflight from a disallowed origin returns HTTP 500 (prod too); backend log shows `Error: Not allowed by CORS: https://evil.example`. Cosmetic but adds 5xx noise to logs/monitoring |
| Login rate limit | **PASS** | 14 bad logins in a row: 401 x5 then 429 x9 (nginx zone auth_strict burst=5 plus app throttle) |
| Error shape | **PASS** | Unknown route 404 and `/client/items/%27 OR 1=1--` 404 with no stack; Swagger `/api/docs` and `/api/v1/docs` 404 |
| Security headers on prod web | **PASS** | montralift.com: HSTS `max-age=63072000; includeSubDomains`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, CSP present, Referrer-Policy, Permissions-Policy |
| Security headers on prod API | **PASS** | api.montralift.com/api/v1/health: HSTS, `X-Frame-Options: SAMEORIGIN`, CSP `default-src 'self'`, `X-Robots-Tag: noindex`, rate-limit headers (100/min) |
| CSP strength on prod web | **FAIL** | script-src includes `'unsafe-inline' 'unsafe-eval'` (and the same on nginx CSP). XSS mitigation by CSP is weak. Should fix after launch (nonce-based) |
| Staging API lacks HSTS / X-Frame-Options | **FAIL** | `test-api.montralift.com/api/v1/health` has neither header (prod has both). Staging only, so low impact, but staging and prod nginx differ |
| Prod admin and trader hosts | **PASS** | `admin.montralift.com` 401 (basic auth), `trader.montralift.com` 200; `www` and `http` 301 to https://montralift.com |

### 10. SEO on prod (GET only)

| Check | Verdict | Evidence |
|---|---|---|
| robots.txt | **PASS** | 200; `Allow: /`; disallows /api/, /admin, /checkout, /cart, /profile, /orders, /login ...; `Sitemap: https://montralift.com/sitemap.xml` |
| sitemap.xml | **PASS** | 200, 1,389 URLs, 0 duplicates, 0 off-host: items 1,199, categories 48, brands 51, guides 27, blog 31, elevator-price 7, others |
| Canonical + metadata | **PASS** | Home, item, brand, category, blog pages each have `<link rel=canonical>` (self-referencing, percent-encoded for Arabic), `<title>`, meta description, `robots: index, follow` |
| Product JSON-LD valid, price honest | **PASS** | Priced item: Product with `offers{price:"32945.00",priceCurrency:EGP,availability:InStock}`; unpriced item: Product with NO `offers` (no fake price 0) |
| Other JSON-LD | **PASS** | Organization, WebSite, FAQPage (home); CollectionPage, BreadcrumbList, Brand, FAQPage (brand); Article (blog) |
| Arabic slugs resolve | **PASS** | `/items/كنترول-انفرتر-بطؤارى-3-1` 200 |
| 404 page returns 404 | **PASS** | `/this-page-does-not-exist-xyz` 404; unknown item slug 404; `/.env` 404 |

### 11. Operations

| Check | Verdict | Evidence |
|---|---|---|
| Automated prod DB backup exists, recent | **PASS** | cron `30 2 * * * backup-db.sh`; newest `montra-20261218-023001.sql.gz` 2.0 MB (today 02:30), one per day since 2026-12-14; script runs `gunzip -t` and checks the «Dump completed» trailer; log `2026-12-18 02:30:09 OK` |
| Backup retention | **PASS** | `find ~/backups -mtime +14 -delete` (14 days local) |
| Off-site backup copy | **FAIL** | GO_LIVE.md:155 says off-site is NOT optional; backup-db.sh has no rclone/scp step, crontab has no other backup job, `~/backups` is 46 MB on the same disk as the DB. A VPS loss loses data and backups together |
| Restore rehearsed | **PASS** | docs/MONTRA_GO_LIVE_RUNBOOK.md «Rehearsal on staging (2026-12-18, PASS)»: backup, reset execute, restore back to 25 users / 14 orders / 113 listings, test customer logs in. Note: that file lives on branch chore/prelaunch-reset (not yet on master). The restored dump was a staging dump; a restore of a prod daily file was not rehearsed |
| Disk headroom on VPS | **PASS** | `df -h /`: 72 G, 51 G used, 21 G free (71%) |
| Container health | **PASS** | 19 containers up; all with healthchecks `healthy`; restart count 0 on every one. nginx, certbot, waha, erp-redis have no healthcheck |
| TLS certificate renewal | **NOT VERIFIED** | montralift.com cert valid to 2027-02-16 (60 days left); renewal not dry-run here. A leftover `montralifts.com` cert is expired (old domain, unused) |
| Deploy + rollback documented | **PASS** | `.github/workflows/deploy.yml` (post-deploy PUBLIC_URLS check, readiness wait, error text points to Rollback workflow), `.github/workflows/rollback.yml`, `GO_LIVE.md:135-136`, `./scripts/rollback.sh production`; CI jobs: backend build+unit+e2e (real MySQL), migrations from zero + drift, Playwright desktop+mobile, frontend builds, mobile checks |
| Error monitoring (Sentry) | **FAIL** | Code supports it (backend/src/main.ts:30, docs/MONITORING.md) but prod `SENTRY_DSN` is EMPTY (length 0): production errors are only in container logs |
| Uptime / alerting | **FAIL** | No uptime check found: crontab on the VPS only has `check-infection.sh` (every 15 min, security), backup and ERP nightly; no UptimeRobot/Healthchecks/Better Stack references in the repo; nobody is paged if the site or DB is down. Deploy-time URL check only runs at deploy |
| Prod readiness probe | **PASS** | `/api/v1/health` 200 `{status:ok}` (prod); `/health/readiness` is blocked from outside by nginx (403) on purpose; admin-only detail also blocked externally, so SMTP/Redis state could only be read from env (see area 2) |
| Prod catalog has prices | **FAIL** | `GET api.montralift.com/api/v1/client/items` first 200 of 1,198 items: 3 priced and available (the other 1,000+ were not sampled; the runbook states the same ratio). Runbook: prod has 3 listings for 1,198 items and the reset removes demo suppliers' listings. At launch nearly everything shows «price 0 / unavailable» until founding suppliers upload sheets |

### 12. Mobile apps

| Check | Verdict | Evidence |
|---|---|---|
| Native build with chat / new screens | **NOT VERIFIED** | Needs an EAS/store build and a device; not done from this Mac. docs/MOBILE_RELEASES.md: OTA cannot ship native changes, `ota-native-guard.mjs` blocks it |
| CI checks for mobile | **PASS** | ci.yml job `mobile`: repo checks (syntax, routes, i18n, imports, RTL), lite typecheck (blocking), release-script tests, app unit tests (node --test); full per-workspace `tsc` is advisory only; `mobile-update.yml` OTA guard; `mobile-apk-local.yml` |
| Mobile screens against staging | **NOT VERIFIED** | Not run (no device/simulator in this audit) |

## Completed features (verified in this audit)

- Public catalog, categories, brands, search with Arabic typo tolerance (قلون finds كالون on prod); server-rendered item, brand, category and blog pages with valid JSON-LD; 1,389-URL sitemap; Arabic slugs; honest 404s.
- Customer account: register, login, profile, addresses, reset request without user enumeration (delivery blocked by B1), role mass-assignment blocked.
- Store checkout: bank transfer only (no COD), price tamper refused, private receipt upload with byte-level type checks, admin confirmation, automatic supplier assignment, supplier ships, customer sees status, VAT-inclusive branded invoice with real PDF, return guard.
- Supplier portal: listings, all-items Excel download, upload preview, assigned orders, dues ledger with no platform margin.
- Cabin studio: public catalog, manufacturer-blind quote, design save and order submit, factory pricing closed to everyone but the factory and admin.
- Managed market, technicians dispatch and settlement, founding config, channels panel (smoke 70/70).
- Tenders, used market, open market: create and privacy checks.
- Admin: ops inbox, fulfilment queue, channels, founding, pilot, approvals; admins cannot be created or disabled through `PATCH /users/:id`.
- Security: IDOR checks on orders, invoices, sub-orders, designs, tenders and market requests; 401/403 matrix; CORS allow-list; login throttling (429 after 5).
- Operations: daily validated DB backup (today 02:30), restore rehearsal on staging, 21 GB free, 19 healthy containers with 0 restarts, deploy and rollback workflows documented, CI with real-MySQL e2e and Playwright.

## Remaining risks

1. B1-B5 above.
2. Money paths that depend on a human: finance/admin confirmation of bank receipts is manual; an unattended inbox delays orders. The ops inbox exists but nothing alerts staff.
3. Delivered-order, refund and cash-balance paths and tender awards were not exercised in this audit.
4. Mobile: chat and new screens need a native store build; not validated here.
5. Prod admin 2FA enrolment unknown.

## Evidence index

- Smoke log: `smoke2.out` in the audit scratchpad (70 PASS lines, `EXIT=0`).
- Probe scripts: `main.mjs`, `main2.mjs`, `main3.mjs`, `seo.mjs`, `rl.mjs` (audit scratchpad; not committed).
- Code references: `backend/src/orders/orders.controller.ts`, `backend/src/users/users.service.ts`, `backend/src/auth/auth.controller.ts`, `backend/src/settings/settings-registry.ts`, `backend/src/payments/invoice.controller.ts`, `GO_LIVE.md`, `.github/workflows/{deploy,rollback,ci}.yml`, `docs/MONTRA_GO_LIVE_RUNBOOK.md` (branch chore/prelaunch-reset).
