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

### Caveat on #24 — must be checked on staging

The image change could **not** be exercised end-to-end: the machine it was
written on had no container runtime available (Docker/colima down, memory
exhausted), so neither the client image build nor the e2e suite could run at
that point.

What was established: `sharp` is *not* pulled into `.next/standalone` even as
an explicit dependency (verified directly — Next loads it dynamically at
request time), which is precisely why the Dockerfile now copies
`node_modules/sharp` and `node_modules/@img` from the builder stage. If those
paths were wrong the **image build fails loudly**, so the failure mode is a red
CI job rather than silently broken images in production. Still: build the
client image and load one catalogue page on staging before promoting, and if
anything looks wrong, rebuild with `NEXT_IMAGE_UNOPTIMIZED=true`.

Verified by `next build`: `/` went from `ƒ force-dynamic` to `○ Static (1m)`,
`/items` from a bare client page to `○ Static (5m)`, and `/categories/[slug]`
is `● SSG` (prerendered per category). `/blog` stays dynamic because it reads
`searchParams`, which is legitimate. `/items/[slug]` remains on-demand — it has
no `generateStaticParams`, so its 1,291 paths render on first request and are
then revalidate-cached; prerendering them all is a build-time trade worth
considering separately.

Verification at the time of the fix: backend unit **1231 passed**, e2e **1283 passed**,
`tsc` clean across all four apps. One e2e failure — `invoice.e2e-spec.ts`
"renders the Montra brand" (`montraGrad` missing from the logo SVG) — was
confirmed to fail on a clean tree too and is unrelated; it is worth a separate
look before launch.

---

## P0 — Do not ship without fixing

### 1. Any non-customer, non-trader role reads every order in the system

`backend/src/orders/orders.service.ts:1445`

```ts
if (userRole === "CUSTOMER")      where.userId = userId;
else if (userRole === "TRADER")   { ...where.traderId = trader.id }
// ADMIN sees all   <-- and so does everyone else
```

`where` stays `{}` for **`CABIN_MANUFACTURER`** and **`FINANCE`**. `GET /api/v1/orders` returns every order in the platform with customer name + email, every line item, every supplier listing and supplier company name. It also falls through for a `TRADER` whose `traderProfile` row is missing. The response is unpaginated with deep includes — also a memory/DoS vector.

**Fix:** default-deny; add an explicit `ADMIN` branch.

### 2. Trader authorisation on an order is "do you sell this part", not "were you assigned"

`backend/src/orders/orders.service.ts:1576`

```ts
if (userRole === "TRADER") {
  const trader = await ...findUnique({ where: { userId } });
  if (trader) {                                   // <-- silently skipped if no profile
    const hasItem = order.orderItems.some(i =>
      i.item?.supplierListings?.some(l => l.supplierId === trader.id));
```

Any supplier who lists a commonly stocked part (a cable, a limit switch) can `GET /orders/:id` for **every order in the platform containing that part** — customer name, email, phone, full shipping address, and every competing supplier's sub-order and prices. Defeats the BOM-privacy / disintermediation model the item-token system exists for.

**Fix:** authorise off `subOrder.traderId`, not off listings. A missing `traderProfile` must be a hard deny.

### 3. Same trader can then drive the parent order's status

`backend/src/orders/orders.controller.ts:127` — no `@Roles`; class carries `@UseGuards(JwtAuthGuard)` only.
`backend/src/orders/orders.service.ts:1681` — only `CUSTOMER` is blocked.

Combined with #1/#2, a `CABIN_MANUFACTURER`, `FINANCE` user, or an unrelated supplier can `PATCH /orders/:id/status` to `CANCELLED` — cancelling **every other supplier's** sub-orders and releasing their stock — or to `DELIVERED`, flipping the order paid and accruing commission for goods never shipped.

**Fix:** `@Roles("ADMIN")` on that route. Traders already act through `/sub-orders/:id/status`.

### 4. Password reset is dead — there is no email delivery anywhere

`backend/src/auth/auth.service.ts:361`

The token is generated, hashed, stored, and then nothing. The only sender reference in the backend is `// TODO: Implement email service` at `src/payments/invoice.service.ts:132`. No nodemailer, SendGrid, SMTP config, SMS or OTP.

Day-one consequences:

- A customer who forgets their password can never recover the account.
- Registration email is never verified — anyone can sign up with a fake or someone else's address.
- `POST /invoices/:id/send` returns success and does nothing (silent no-op).
- No order-confirmation or status email; everything depends on the in-app bell.

**Fix:** wire one transactional provider before launch. Single biggest functional blocker.

### 5. Login and password-reset have no brute-force protection

`backend/src/auth/auth.controller.ts:85` (`login`), `:160` (`forgot-password`), `:38` (`register`)

Only two routes in the entire API carry `@Throttle` (chat 10/min, order-create 5/min). Everything else shares the global **100 req/min per IP**. No account lockout, no failed-attempt counter, no CAPTCHA — 6,000 credential-stuffing attempts/hour/IP against a marketplace holding supplier bank and pricing data.

**Fix:** `@Throttle({ default: { limit: 5, ttl: 60000 } })` on `login` / `forgot-password` / `register`, plus a per-account failed-attempt counter.

---

## P1 — Money and state can go wrong

### 6. A confirmed order deposit has no refund path

`backend/src/orders/orders.service.ts:798` — `settleDeposit` only moves to `CONFIRMED` / `WAIVED` / back to `PENDING`. `updateStatus → CANCELLED` (`:1705`) never touches `depositStatus`.

`DepositStatus.REFUNDED` exists but is only written by `cabin/deposit-escrow.service.ts`. For a marketplace order: customer transfers 100% → admin confirms → order cancelled → money sits in the platform account with `paymentStatus: PAID`, no ledger entry, no refund endpoint, no audit trail. Same for a partial tiered deposit.

### 7. A completed refund return gives the customer nothing back

`backend/src/returns/returns.service.ts:944-1010`

`REFUND_ONLY` completion reverses the platform commission and restores supplier stock — correctly and atomically. But there is **no customer-side money movement**: no `WalletEntry` with reason `REFUND`, no `Order.paymentStatus = REFUNDED`, no refund record. `WalletEntryReason.REFUND` is only reachable via an admin manual credit. The customer-facing return promise has no financial completion.

### 8. Return completion is supplier-only, with no admin override

`backend/src/returns/returns.controller.ts:115` → `@Roles("TRADER")`.

The supplier self-executes the one financially-impactful transition (commission reversal + stock restore). There is **no admin PATCH endpoint for returns at all** — admins only have `GET admin/all` and `GET admin/analytics`. A stalled return is unresolvable. The customer also cannot cancel their own return request.

Contradicts the 2026-09-16 decision recorded as "admin-only return completion" — that agent run didn't land.

### 9. The customer's total silently changes after checkout

`backend/src/sub-orders/sub-orders.service.ts:2889-2905`

When a trader ships and picks a shipping class, the parent `Order.total` is recomputed and the **issued invoice is rewritten in place** (total, subtotal, VAT, and the `الشحن` line). No notification, no customer consent, no cap. For a COD marketplace the buyer agreed to X and is asked for Y at the door.

One follow-on issue in the same block:

- The COD-cap / deposit decision is not re-evaluated against the new higher total, so an order can cross the cap after the fact with no hold. Deliberately left as-is when #9 was fixed: the goods are already shipping by then, and holding them would be worse than collecting a slightly over-cap amount. The right control is a ceiling on how much shipping may add, not a retroactive hold.

**Correction (2026-09-19):** an earlier draft of this report also claimed
`Order.adminMargin` goes stale here. It does not. `adminMargin` is
`total − shippingCost − internalSupplierPrice`, and finalisation moves `total`
and `shippingCost` by the same delta, so it is invariant. The existing test
`shipping-finalization.spec.ts` pins that on purpose.

### 10. Deposit-held orders reserve stock forever

`orders.service.ts:434` increments `reservedStock` at checkout. The only release is `updateStatus → CANCELLED` (`:1736`). There is **no cron expiring unpaid `PENDING` deposit orders** — the five scheduled jobs are commission, accrual reconciliation, fulfilment reconciliation, cabin assignment timeouts, and score recalc.

A customer who never transfers the money parks a supplier's inventory indefinitely, invisible to everyone. Given the fake-order threat model this feature exists for, that's the wrong failure mode.

### 11. Lock-ordering deadlock in checkout

`orders.service.ts:335`

```ts
for (const [itemId, supplierId] of chosenSupplierByItem.entries()) {
  await tx.$queryRaw`SELECT id FROM supplier_listings WHERE itemId = ${itemId} ... FOR UPDATE`;
}
```

Locks are taken in cart order. Two concurrent checkouts with carts `[A,B]` and `[B,A]` deadlock; InnoDB kills one. The retry loop only catches `P2002` on `orderNumber`, so the victim gets a raw 500 instead of a retry.

**Fix:** sort by `itemId` before locking; add the deadlock error code to the retry.

### 12. Cabin orders dead-end if the deposit percent is ever set to 0

`backend/src/cabin/cabin-orders.service.ts:137` sets `depositStatus: 'NOT_REQUIRED'` when the amount is 0, and `startAssignmentChain` is only called from `deposit-escrow.service.ts:145/190` (confirm / waive).

Default is 0.4 so it works today — but `cabin_deposit_percent` is an admin-editable `SystemSetting`. Set it to 0 and every subsequent cabin order sits at `PENDING` / `NOT_STARTED` forever, no manufacturer ever offered the job, no alert.

### 13. Cabin `PROCESSING` state is unreachable

`cabin-orders.service.ts:23` — nothing transitions into `PROCESSING`; the chain is `PENDING → CONFIRMED → SHIPPED → DELIVERED`. A custom cabin takes weeks to build and the customer has no "in production" visibility between confirmation and shipment. `DELIVERED` also sets `paymentStatus = PAID` on the manufacturer's word alone, with no customer acknowledgement.

---

## P2 — Logic gaps, performance, hygiene

### 14. Blocked customers can't log in to appeal — and get a misleading error

`auth.service.ts:248` treats `trustStatus === 'BLOCKED'` as `isDisabled` and returns "Invalid credentials". But `jwt.strategy.ts:36` documents the opposite intent:

> "trustStatus BLOCKED is NOT checked here: trust-blocked customers keep account access (orders history, support, appeals) and are rejected with a 403 + guidance message at order placement instead."

`orders.service.ts:77` does exactly that. The design is right in two places and contradicted at the login gate — and the message tells the user their password is wrong.

### 15. Bank transfer is unreachable from the storefront

`frontend-client/app/checkout/page.tsx:54` — `const paymentMethod: PaymentMethod = "CASH_ON_DELIVERY";` hardcoded, never settable.

The entire backend `BANK_TRANSFER` + `bankTransferAmount: "FULL" | "DEPOSIT"` + receipt-upload + admin-settlement path is dead code from the customer's side. It only fires when the tiered COD cap forces a deposit.

`shippingCost` is also still in `CreateOrderDto` and sent by the client but ignored server-side — a misleading dead field on a money DTO.

### 16. Customers can never cancel their own order

`orders.service.ts:1681` blocks all `CUSTOMER` status changes, including `PENDING → CANCELLED`. Every cancellation is a support ticket. For a COD marketplace this drives failed deliveries — which then feed the trust-blocking system and penalise the customer for a cancel they couldn't perform.

### 17. Customers can't view the receipt they uploaded

`backend/src/upload/files.controller.ts:78` — `mayViewReceipt` checks `WalletTopup.proofImageUrl` and `CabinOrder.depositReceiptUrl` but **not** `Order.paymentReceiptUrl` (written at `orders.service.ts:756`). A customer who uploads a transfer receipt for a held marketplace order gets a 404 re-opening it.

### 18. Catalog pricing is ~5 DB round-trips per item, per request

`pricing-engine.service.ts:320` — `getItemPrice` runs 4 `systemSetting.findUnique` + 1 listings `findMany` per item, called in `Promise.all` over the page (`client-items.service.ts:118`). A 60-item catalog page is **~300 queries**, every request, zero caching. This is the highest-traffic, SEO-critical endpoint.

Also in that file:

- `demandScore` (`:360-371`) and `timeOfDay` (`:385`) are computed, passed into `PricingContext`, and never read by `calculatePrice`. For a signed-in shopper that is an extra `order.count` per item that changes nothing.
- `calculatePrice` filters `stock > 0` but ignores `reservedStock`, while `totalStock` subtracts it — a fully-reserved item can display a price with zero availability.
- `getItemPrice` returns `finalPrice: 0` when every supplier is unverified/inactive. `isUnpriced()` exists client-side; verify nothing renders "0 ج".

### 19. One bad listing poisons an item's price for everyone

`pricing-engine.service.ts:182-193` forces `finalPrice >= maxSupplierPrice × (1 + minMargin)` — the floor is the **most expensive** supplier, not the selected one. A single typo'd listing (10,000 instead of 100) reprices the item marketplace-wide. The `LISTING_PRICE_FLAGGED` guard mitigates edits, but the first listing on an item has no reference price to deviate from.

### 20. Chatbot leaks hidden products and supplier identity

`backend/src/chat/tools/chat-tools.service.ts`

- `searchParts` correctly filters `isActive: true` — but `getPartDetails` (`:87`) uses a bare `findUnique` with **no `isActive`**, so an anonymous caller can read a deactivated product by id.
- Both return `supplierId` to unauthenticated users — an internal identifier that lets anyone map supplier → catalogue, the disintermediation risk the item-token system exists to prevent.

### 21. Unbounded authenticated uploads

`POST /upload/image` — 10 MB × 100 req/min per authenticated user, written straight to disk, no per-user quota, no cleanup of orphaned files. A production outage already occurred from a full disk (64 GB of images, 100% → 33%). Add a per-user daily cap.

### 22. Smaller items

- `POST /orders/:id/assignments/manual` takes an inline `{ itemId, traderId }` object — no DTO, so the global `ValidationPipe` has no metadata to validate against.
- Admin basic auth (`frontend-admin/middleware.ts:41`) compares credentials with `===`, not constant-time.
- `JWT_EXPIRE` defaults to **30 days** with no refresh rotation; `tokenVersion` revocation exists but only fires on password change.
- CSP still allow-lists `js.stripe.com`, `paymob.com`, `accept.paymob.com` (`nginx/conf.d/elevator.conf:78`) — the gateway is retired per the schema's own comments.
- `frontend-client/middleware.ts` is an intentional no-op but its `matcher` still runs on every non-static request.

---

## SEO

### 23. Root layout makes the entire storefront dynamic

`frontend-client/app/layout.tsx:22` calls `cookies()` in `getServerLocale()`. In Next 16 that opts **every route** out of static rendering — so `export const revalidate = 300` on `/items/[slug]` (`:15`) and `/categories` (`:7`) never takes effect. The homepage additionally declares `export const dynamic = "force-dynamic"` (`app/page.tsx:1`).

Every page, including 1,291 product pages, is SSR'd on every crawl and every visit with no CDN cache. Largest TTFB / LCP / crawl-budget problem, and roughly a 10-line fix (read locale from a path segment or `Accept-Language`, or push `cookies()` into a client boundary).

### 24. Image optimisation is off

`frontend-client/next.config.ts` — `images.unoptimized: true`.

**Still open, deliberately.** The fix is to drop `unoptimized` and add
`formats: ['image/avif', 'image/webp']` with a long `minimumCacheTTL`. It was
not applied blind: the runtime image copies only `.next/standalone`, so `sharp`
availability in production is unverified, and on-the-fly optimisation adds CPU
and disk to a VPS that has already hit 100% disk once. Flip it on staging,
confirm images still render and watch the cache directory, then ship. No AVIF/WebP conversion, no responsive `srcset`, no automatic sizing, on a catalog of 1,282 supplier-scraped photos. With #23 this will not pass Core Web Vitals.

### 25. The catalog page has no SEO surface at all

`frontend-client/app/items/page.tsx:1` is `"use client"` with no `generateMetadata` and no server shell. The second-most-important page ships to Googlebot as an empty div with the site-wide default title and description.

Same for `/about`, `/how-it-works`, and all three `/design-cabin` pages — the cabin designer is a flagship commercial offering with zero indexable content.

### 26. No category landing pages — 52 missing keyword targets

`app/categories/` has no `[slug]` route. Filtering happens via `/items?categoryId=<uuid>` — not indexable, not linkable, no canonical, no per-category `<h1>`, no title. `/categories` itself is only a tile grid. Every high-intent Arabic query ("ماكينات مصاعد", "أبواب أسانسير أوتوماتيك") has nowhere to land. Largest organic-traffic opportunity in the project.

### 27. Two locales on one URL, no `hreflang`

Language is a cookie (`preferred-locale`). Arabic and English render at the same URL with no `alternates.languages`, no `/en` prefix, no `x-default`. Google only ever sees Arabic; the English site is unindexable; cookie-varied content on one URL reads as cloaking. Either drop English from the public surface or move it to a path prefix.

### 28. `www` is not canonicalised

`nginx/conf.d/elevator.conf:117` — `server_name montralift.com www.montralift.com;` with no HTTPS-level redirect. `https://www.montralift.com` serves a full duplicate. HTTP → HTTPS works (`$server_name` resolves to the first name), but HTTPS www does not fold. Add a dedicated `www` server block returning 301.

### 29. Admin and trader dashboards are indexable in production

Staging sets `add_header X-Robots-Tag "noindex, nofollow"` (`staging.conf:52/85/119`). **Production sets none** — and neither `frontend-admin` nor `frontend-trader` ships a `robots.ts` or `noindex` metadata. `admin.montralift.com` and `trader.montralift.com` are crawlable.

### 30. Sitemap and robots gaps

- `app/sitemap.ts` omits `/design-cabin`, `/privacy`, `/terms`, and all category URLs; `fetchBlogPosts({ limit: 100 })` silently truncates past 100 posts.
- `app/robots.ts` disallows `/cart`, `/checkout`, `/profile`, `/wallet` but not `/orders`, `/returns`, `/support`, `/invoice`, `/favorites`, `/rewards`, `/projects`, `/cabin-orders`.

---

## Cycle walk-through — where each actor gets stuck

**Customer.** Browse (no category pages, all SSR) → cart → checkout (COD only; bank transfer unreachable) → order placed, stock reserved, invoice issued → cannot cancel; if a deposit is required and never paid, the reservation never expires → supplier ships, total silently changes, invoice rewritten → delivered, trader self-confirms → return: can request, cannot cancel, and completion returns no money. Forgotten password means a lost account.

**Trader / supplier.** Admin-created only (correct) → sub-order auto-assigned → accept / ship / deliver → self-marks `DELIVERED`, accruing commission and logging COD payment with no counter-signature → commission invoiced monthly. Can read and mutate orders never assigned to them (#1–#3). Self-completes returns that reverse their own commission (#8).

**Cabin manufacturer.** Customer designs → server re-quotes authoritatively (good) → order `PENDING`, deposit `PENDING` → customer transfers, admin verifies → escrow confirmed → assignment chain offers to manufacturers in ranked order with timeouts and escalation (genuinely well built) → accepted → `CONFIRMED` → `SHIPPED` → `DELIVERED` (no in-production state, no customer ack) → commission accrues → admin settles escrow. Breaks entirely if `cabin_deposit_percent` is ever 0 (#12).

---

## Suggested order of work

1. **#1–#3** authorisation on orders — highest risk, roughly one afternoon.
2. **#4** transactional email — everything else assumes it exists.
3. **#5** auth rate limiting.
4. **#6, #7, #8** the refund / return money path — decide policy, then build the ledger entries.
5. **#23, #25, #26** the SEO trio — locale out of the root layout, server shell + metadata on `/items`, category landing pages.
6. **#10, #11, #18** stock-reservation expiry, lock ordering, pricing cache.

Nothing here requires re-architecture. The hard parts — money as `Decimal`, the escrow state machine, single-margin commission, stock reservations, the assignment chain — are solid. Risk is concentrated in authorisation defaults and in flows built on one side only.
