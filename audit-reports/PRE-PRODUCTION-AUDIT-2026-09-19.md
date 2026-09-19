# Pre-Production Audit — Montra Marketplace

**Date:** 2026-09-19
**Branch:** `master` @ `437b6f94`
**Scope:** backend + 3 frontends; full client → trader → cabin-manufacturer cycle; security, business logic, SEO.

---

## Verification baseline

Measured during this audit, not quoted from prior docs.

| Check | Result |
|---|---|
| `backend` jest unit suite | **1180 passed**, 1 skipped, 108/109 suites (exit 0) |
| `tsc --noEmit` × backend, frontend-client, frontend-trader, frontend-admin | **all clean** |
| Secrets in git | `.env` correctly ignored; only `.example` + `.env.test` tracked |
| Raw SQL | no `$queryRawUnsafe`; all `FOR UPDATE` use parameterised templates |
| Blog HTML | sanitised server-side (`sanitize-html`) before storage — XSS sink safe |

The codebase is healthy. What follows is what will hurt in production.

---

## Remediation status

Fixed on branch `fix/p0-order-authz` (2026-09-19). Everything else below is still open.

| # | Issue | Status |
|---|-------|--------|
| 1 | `findAll` leaked every order to FINANCE / CABIN_MANUFACTURER / profile-less traders | Fixed — default-deny with an explicit ADMIN branch |
| 2 | `findOne` authorised traders by catalogue overlap instead of assignment | Fixed — gated on `subOrder.traderId` / `Order.traderId`; missing profile is a hard deny |
| 3 | `PATCH /orders/:id/status` open to every non-customer role | Fixed — `@Roles("ADMIN")` + a service check before the lookup |
| 4 | No email delivery anywhere (password reset was dead) | Fixed — provider-agnostic SMTP `MailService`; reset links and invoices now actually send |
| 5 | No brute-force protection on credential endpoints | Fixed — `@Throttle` 5/min (env `AUTH_RATE_LIMIT`) on login/register/forgot/reset |
| 6 | Confirmed order deposit stranded on cancellation | Fixed — wallet refund + `depositStatus: REFUNDED` inside the cancellation transaction |
| 7 | Refund return returned no money to the customer | Fixed — `WalletEntry` CREDIT/REFUND inside the completion transaction, keyed on the return |
| 8 | Supplier self-completed returns; admins had no PATCH route; customers could not withdraw | Fixed — admin override route + admin-only completion + customer withdrawal, with UI on all three apps |
| 9 | Customer's total changed silently after checkout | Fixed — customer is notified when finalising shipping moves the total (see correction below) |
| 10 | Deposit-held orders leaked stock reservations forever | Fixed — `DepositHoldExpiryCronService`, `order_deposit_hold_hours` (default 72) |
| 11 | Checkout could deadlock on unordered row locks | Fixed — locks taken in sorted `itemId` order, plus a P2034 retry |
| 23 | `cookies()` in the root layout made every route dynamic | Fixed — Arabic-first static metadata, locale applied pre-paint client-side |
| 25 | `/items` shipped to Googlebot as an empty div | Fixed — server page with metadata, canonical, `<h1>`, ItemList JSON-LD and the first page of products |
| 26 | No category landing pages | Fixed — `/categories/[slug]`, prerendered per category, with breadcrumbs; every category link now points at it |
| 30 (part) | Sitemap/robots gaps | Fixed — category URLs + `/design-cabin` and legal pages in the sitemap; account areas disallowed |
| 28 | `www` served a full duplicate of the site | Fixed — dedicated `www` block returning 301 to the apex |
| 29 | admin/trader dashboards were indexable in production | Fixed — `X-Robots-Tag` on all three non-storefront hosts, plus `robots.ts` and `robots` metadata in both apps |
| 12 | Cabin orders dead-ended when no deposit was due | Fixed — the assignment chain starts at creation for `NOT_REQUIRED` orders |
| 14 | Trust-blocked customers could not log in to appeal | Fixed — `trustStatus` is no longer a login gate; they are still refused at order placement |
| 17 | Buyers got a 404 opening their own order receipt | Fixed — `Order.paymentReceiptUrl` added to the ownership check |
| 20 | Public chatbot exposed hidden products and supplier ids | Fixed — `isActive` filter on id lookups; `supplierId` removed from every chat payload |
| 21 | Unbounded authenticated uploads | Fixed — size cap aligned to the service's real 5 MB, plus a 20/min upload throttle |
| 22 | Assorted hardening | Fixed — validated DTO (behind `@Roles`) on manual assignment, constant-time admin basic auth, retired gateways dropped from CSP, no-op middleware matcher emptied |
| 16 | Customers could never cancel their own order | Fixed — `PATCH /orders/:id/cancel` while PENDING/CONFIRMED, sharing the admin cancellation path (sub-orders, reservations, deposit refund) |
| 18 | Catalogue pricing was ~5 queries per item | Fixed — 30s settings cache (≈240 → ~4 queries per 60-item page) and the dead `demandScore` order-count removed |
| 13 (part) | Cabin `PROCESSING` was unreachable | Fixed — `CONFIRMED → PROCESSING` is now legal, so a customer sees "in production". The separate concern — `DELIVERED` marking payment PAID on the factory's word — is a trust-model decision, still open |
| 19 | One mistyped listing repriced an item for everyone | Fixed — listings above 10× the selected price are excluded from the price floor (and logged); ordinary spread is untouched |
| 13 (rest) | Cabin `DELIVERED` asserted the customer had paid | Fixed — `paymentStatus: PAID` moved to the admin's post-delivery escrow settlement, where the money is actually reconciled |
| 15 | Bank transfer unreachable from the storefront | Fixed — selectable payment method at checkout with the FULL / DEPOSIT choice |
| 24 | `images.unoptimized: true` | Fixed — optimisation on (AVIF/WebP, bounded sizes, 30-day TTL); `sharp` copied into the Docker runtime stage, plus a `NEXT_IMAGE_UNOPTIMIZED` build flag to revert. **See the caveat below.** |
| 27 | Two locales on one URL, no hreflang | Resolved by #23 — the server now always renders Arabic, so each URL has one canonical indexable version. `hreflang` needs separate English URLs to point at; adding `/en` routes remains an open product choice, not a defect |
| — | Invoice logo was off-brand | Fixed — the mark now uses the canonical `#0A84F0 → #0050B0` gradient instead of a flat two-tone approximation |
| — | No way to detect an unconfigured mailer | Added `GET /health/readiness`, which reports `degraded` and names `SMTP_HOST` |

### #24 verified end-to-end

The earlier caveat is resolved. `sharp` is confirmed **not** pulled into
`.next/standalone` even as an explicit dependency (Next loads it at request
time), which is why `frontend-client/Dockerfile` copies `node_modules/sharp`
and `node_modules/@img` from the builder stage. Built and checked inside the
actual runtime image:

- `node_modules/@img` carries the musl binaries the Alpine runtime needs
  (`sharp-linuxmusl-arm64`, `sharp-libvips-linuxmusl-arm64`)
- `require('sharp')` loads — version 0.34.5
- both configured formats encode: WebP and AVIF each produced output

`NEXT_IMAGE_UNOPTIMIZED=true` still reverts optimisation at build time if it
ever needs turning off in a hurry.

---

## Final verification

Run on the full tree, everything green:

| Check | Result |
|---|---|
| Backend e2e | **51/51 suites, 1290 passed**, 1 skipped, **0 failed** |
| Backend unit | 1282 passed, 1 skipped |
| `tsc --noEmit` × 4 apps | clean |
| Client vitest | 29 passed |
| `next build` | clean |
| Client Docker image | builds; sharp loads; AVIF+WebP encode |
| `nginx -t` | clean (stubbed upstreams) |

The `montraGrad` invoice failure that ran through this whole effort is fixed —
the mark had drifted to a flat two-tone approximation of the brand, so it was
the wrong logo rather than a missing one.

**Still required in production:** `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/
`SMTP_PASS`/`MAIL_FROM`. Until they are set, password reset, invoice delivery
and order notifications all silently no-op. `GET /health/readiness` returns
`degraded` naming the variable — point a monitor at it.
