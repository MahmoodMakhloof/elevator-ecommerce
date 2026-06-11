# Montra Marketplace — Playwright e2e (critical flows)

End-to-end tests that drive the **real** Montra frontends against a **locally
running** stack. These are integration smoke/critical-flow tests — they assume
the apps, the backend API, and the seeded dev database are already up. Playwright
does **not** start any servers.

> Status: **local-only.** There is intentionally no CI job — these need a full
> running stack (3 Next.js apps + backend + seeded MySQL), which CI does not
> provision. Run them locally before/after frontend changes.

## Prerequisites

The stack must be running and reachable:

| Service              | URL (default)                  | Notes                                  |
| -------------------- | ------------------------------ | -------------------------------------- |
| Backend API          | `http://localhost:4422/api/v1` | login + catalog + orders endpoints     |
| Client (customer)    | `http://localhost:3004`        | marketplace, served at root (`/`)      |
| Admin                | `http://localhost:3003`        | admin panel                            |
| Trader               | `http://localhost:3002`        | trader dashboard                       |

Seeded credentials used by the suites (verified against the running backend):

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
take it.

## Coverage

### `tests/client-flows.spec.ts` — customer marketplace (3004)

1. **Login / logout** — sign in at `/login`, land on `/items`, open the account
   menu, log out, assert the logged-out CTA returns.
2. **Browse + search** — `/items` renders product cards; the on-page filter box
   narrows results to entries matching a seeded product term.
3. **Item detail → add to cart** — open an item, add to cart, assert the
   persisted cart store (`cart-storage`) count increments.
4. **Checkout happy path (COD)** — add an item, log in, proceed from `/cart` to
   `/checkout`, fill contact/shipping (governorate via Radix `Select`), place a
   cash-on-delivery order, land on `/orders` with the order listed.
5. **My orders** — seed one order via the API for the logged-in customer, then
   assert the `/orders` list shows it.
6. **Dark-mode toggle** — flip the theme; assert the `dark` class on `<html>`
   toggles and persists across a reload.
7. **RTL / locale** — assert the app's default `dir="rtl"` (Arabic), then toggle
   the language and assert `dir` flips to `ltr`.

### `tests/trader-smoke.spec.ts` — trader app (3002)

Log in as `trader1`, reach the guarded `/dashboard`, assert the brand mark, the
trader's account email, and the dashboard headline render.

### `tests/admin-smoke.spec.ts` — admin app (3003)

Log in as admin, reach the guarded `/dashboard`, assert the "Admin Dashboard"
headline and the "Total Users" stat widget render.

## Notes on selectors

Tests prefer roles / labels / ids / stable Arabic UI strings and the persisted
zustand stores (`cart-storage`, `auth-storage`) over design-system CSS classes,
which churn. The client app defaults to Arabic, so several assertions match
Arabic strings (with English fallbacks in the regexes).
