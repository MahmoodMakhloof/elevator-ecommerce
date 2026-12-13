# Montra Marketplace — Playwright e2e (critical flows)

End-to-end tests that drive the **real** Montra frontends against a running
stack. Playwright does **not** start any servers; either point it at a stack you
already run, or let `scripts/ci/browser-stack.sh` build an isolated one.

> Status: **in CI.** The `browser` job of `.github/workflows/ci.yml` brings up
> an isolated stack (service MySQL, fresh `montra_test_browser` database,
> `prisma migrate deploy`, dev seed, backend + three `next build`/`next start`
> apps) and runs every suite. Like every CI job it gates deploys.

## Isolated stack (what CI runs)

```bash
scripts/ci/browser-stack.sh up      # fresh DB on 127.0.0.1:3307, migrate, seed, build, serve, wait
scripts/ci/browser-stack.sh test    # = playwright test, with the stack's URLs + admin gate env
scripts/ci/browser-stack.sh test --project=critical-desktop --project=critical-mobile
scripts/ci/browser-stack.sh down    # stop what `up` started
```

- Refuses any database that is not MySQL on a loopback host, port 3307, named
  `montra_test<suffix>` (default `montra_test_browser`, override with
  `BROWSER_DATABASE_URL`) — checked before anything is dropped.
- Refuses to start when 4422/3002/3003/3004 are taken; `test` refuses unless
  the servers it started are alive.
- Backend: `NODE_ENV=test`, dummy secrets, throttles and login lockout opened
  up, Redis off. Admin runs behind its basic-auth gate with dummy
  `ADMIN_BASIC_AUTH_USER`/`ADMIN_BASIC_AUTH_PASS`, which Playwright sends.
- Logs and pid files: `e2e/.stack/`. `BROWSER_STACK_SKIP_BUILD=1` reuses the
  existing `dist/` and `.next/` builds when iterating locally.
- A MySQL on 3307 is needed locally (`npm --prefix backend run test:db:up`, or
  any `mysql:8.0` container mapped to 127.0.0.1:3307 with root/`testroot`).

### Browser binary

CI runs `npx playwright install --with-deps chromium`. Where that is not
possible and a different Chromium build is on disk, point Playwright at it:

```bash
PW_CHROMIUM_EXECUTABLE=/path/to/chrome scripts/ci/browser-stack.sh test
```

## Prerequisites

The stack must be running and reachable:

| Service              | URL (default)                  | Notes                                  |
| -------------------- | ------------------------------ | -------------------------------------- |
| Backend API          | `http://localhost:4422/api/v1` | login + catalog + orders endpoints     |
| Client (customer)    | `http://localhost:3004`        | marketplace, served at root (`/`)      |
| Admin                | `http://localhost:3003`        | admin panel                            |
| Trader               | `http://localhost:3002`        | trader dashboard                       |

Against a stack you already run, the suites below (except the critical-*
projects, which exist only on the isolated stack) need these servers:

Seeded credentials used by the suites (verified against the running backend). These exist only on the isolated local/CI stack (`NODE_ENV=test`); the seeds refuse to create them when `NODE_ENV=production`, and they must never be used on a real deployment:

| Role     | Email                          | Password      |
| -------- | ------------------------------ | ------------- |
| Customer | `customer@elevatorparts.com`   | `customer123` |
| Trader   | `trader1@elevatorparts.com`    | `trader123`   |
| Admin    | `admin@elevatorparts.com`      | `admin123`    |

The catalog must have items and the `sections` (Egypt governorates) must be
seeded — both are present in the standard dev seed.

URLs and credentials are overridable via env vars: `CLIENT_URL`, `ADMIN_URL`,
`TRADER_URL`, `API_URL`.

## Install (first time)

```bash
cd e2e
npm install
npx playwright install chromium   # chromium only
```

## Run

```bash
cd e2e
npm test                  # = playwright test  (all suites, chromium)

# subsets
npm run test:client       # customer marketplace flows
npm run test:trader       # trader dashboard smoke
npm run test:admin        # admin dashboard smoke

# helpers
npm run test:headed       # watch the browser
npm run test:ui           # Playwright UI mode
npm run report            # open the last HTML report
```

The suite runs with **2 workers** by default because everything shares a single
dev stack (Next.js dev servers + one MySQL); higher concurrency starves the dev
servers and causes flakes. Override with `-j` / `--workers` if your machine can
take it. CI uses 1 worker.

### Projects

| Project            | Device                 | Runs                                                  |
| ------------------ | ---------------------- | ----------------------------------------------------- |
| `chromium`         | Desktop Chrome         | every spec except the admin and critical ones         |
| `chromium-admin`   | Desktop Chrome + gate  | `admin-smoke`, `admin-localization`                   |
| `critical-desktop` | Desktop Chrome, `ar-EG`| `critical-money-flows`, `trader-quick-edit`, `unpriced-cart`, `open-market` (isolated stack only) |
| `critical-mobile`  | Pixel 7, `ar-EG`       | the same, on a phone (isolated stack only)            |

The critical-* projects are defined only when `MONTRA_ISOLATED_STACK=1`, which
`browser-stack.sh test` sets: they write orders, receipts, settlements,
shipments, returns and platform settings, so a plain `npm test` against a
shared stack never runs them.

## Coverage

### `tests/critical-money-flows.spec.ts` — money flows (desktop + phone, Arabic RTL)

1. **Login and session** — a fresh customer signs in; a session the API no
   longer accepts on `/orders` sends them to `/login?redirect=/orders`, signing
   in returns there; logout (which revokes every session of the user, hence the
   dedicated account) brings back the sign-in link and closes `/orders`.
2. **Full transfer → fulfilment → refund** — cart → checkout (full name, phone,
   street, city, governorate) → the order page shows the platform bank account;
   real receipt upload from the order page; the admin confirms it in the
   deposits queue (UI); the customer sees a paid, confirmed order without any
   supplier name or cost (page and raw API). The assigned supplier opens the
   sub-order (address and phone, never the customer's email), ships and marks
   it delivered in the trader UI; the customer requests a refund; the
   supplier's view of the return (API and UI) shows neither phone nor email.
3. **Deposit transfer** — the 25 % deposit option, receipt upload, admin
   confirmation (API), the customer sees the order confirmed; not marked paid
   in full.
4. **Maintenance invoice receipt** (API) — the owner can open the receipt
   attached to their invoice; another customer gets 404 for the file, the
   contract and the invoice; finance can open it.
5. **Service quote revision** — the admin revises the quote while the customer
   has revision 1 on screen; accepting answers 409 `QUOTE_CHANGED`, the page
   says so and shows the new lines; accepting again sends `{ revision: 2 }`.

### `tests/open-market.spec.ts` — open market (storefront + trader portal, isolated stack only)

A fresh customer signs in with e-mail (the WhatsApp code is never sent on the
test stack), posts a part request on `/market` (delivery country pre-selected:
Egypt is the only open country), lands on `/market/requests/:id`. `trader1`
(whose market categories the test sets through the API) opens
`/dashboard/market/:id` in the trader portal and prices the request by line
(a single-part request is one line; the legacy «several prices» options are
deprecated) with a lower bundle total. The customer sees the offer (API: line
1 priced, the discounted total, full coverage, no trader phone before contact),
taps «تواصل مع التاجر» and the contact dialog opens; the reveal is recorded.
Rating is refused with `RATING_TOO_SOON` (the window opens 24 h after the
contact), so the rating form is covered by the backend e2e
(`backend/test/e2e/open-market.e2e-spec.ts`), not here.

### `tests/unpriced-cart.spec.ts` — unpriced products → open market (isolated stack only)

The manual quote request is retired (`POST /quote-requests` → 410
`QUOTE_REQUESTS_RETIRED`, docs/STORE.md). A fresh customer adds a product with
no price (created through the admin API) to the cart; the cart offers «أرسل
إلى السوق المفتوح» instead of checkout; posting lands on the new open-market
request (one `PART` line named after the item, in its category) and the item
leaves the cart.

### Customer sign-in in the specs

The storefront `/login` opens on WhatsApp-code sign-in; the specs take the
«بالبريد الإلكتروني» tab (`submitClientEmailLogin` in `tests/helpers.ts`),
since the test stack never sends a WhatsApp code.

### `tests/client-flows.spec.ts` — customer marketplace (3004)

1. **Login / logout** — a freshly registered customer signs in at `/login`,
   lands on `/items`, opens the account menu, logs out, and the logged-out CTA
   returns.
2. **Browse + search** — `/items` renders product cards; the on-page filter box
   narrows results to entries matching a seeded product term.
3. **Item detail → add to cart** — open an item, add to cart, assert the
   persisted cart store (`cart-storage`) count increments.
4. **Checkout happy path (bank transfer)** — log in, add an item, proceed from
   `/cart` to `/checkout`, fill contact/shipping (governorate via Radix
   `Select`), place the order with the default full transfer, land on the
   order page with the transfer card and receipt upload. (Cash on delivery is
   closed. A guest cart does not survive a full page load — see the note in
   the test.)
5. **My orders** — seed one order via the API for the logged-in customer, then
   assert the `/orders` list shows it.
6. **Dark-mode toggle** — flip the theme; assert the `dark` class on `<html>`
   toggles and persists across a reload.
7. **RTL / locale** — assert the app's default `dir="rtl"` (Arabic), then toggle
   the language and assert `dir` flips to `ltr`.

### `tests/trader-smoke.spec.ts` — trader app (3002)

Log in as `trader1`, reach the guarded `/dashboard`, assert the account email,
the portal navigation and the greeting headline render.

### `tests/admin-smoke.spec.ts` — admin app (3003)

Log in as admin, reach the guarded `/dashboard`, assert the "لوحة التحكم"
headline and the "المستخدمون" stat widget render.

## Notes on selectors

Tests prefer roles / labels / ids / stable Arabic UI strings and the persisted
zustand stores (`cart-storage`, `auth-storage`) over design-system CSS classes,
which churn. The client app defaults to Arabic, so several assertions match
Arabic strings (with English fallbacks in the regexes).
