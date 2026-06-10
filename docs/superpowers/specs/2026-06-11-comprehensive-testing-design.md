# Comprehensive Test Coverage — Design

**Date:** 2026-06-11
**Status:** Approved
**Scope decisions (user-confirmed):** Backend + critical frontend flows · Real MySQL test DB · Fix bugs as found · Layered architecture (unit + API integration)

## Goal

Bring the Montra platform from ~4% endpoint test coverage to full coverage: unit tests for all 48 backend services, integration (supertest) tests for all 38 controllers (~257 endpoints) against a real MySQL test database, and Playwright tests for critical frontend flows. Any real bug surfaced by a test is fixed in the same effort. End state: all suites green, builds clean.

## Current state (baseline)

- Backend: NestJS 10.3, 35 modules, 38 controllers, ~257 endpoints (151 GET / 58 POST / 32 PATCH / 14 DELETE / 2 PUT), 48 Prisma models.
- Existing tests: 11 spec files (projects, orders, returns, commissions, sub-orders, cabin services) — all mocked-Prisma unit tests.
- Jest + @nestjs/testing + supertest already installed. `test:e2e` script references `test/jest-e2e.json`, which does not exist.
- No test DB, no `.env.test`, no fixtures/factories. Frontends have zero test tooling.
- Auth: JwtAuthGuard + RolesGuard; roles ADMIN / TRADER / CUSTOMER / CABIN_MANUFACTURER; 76 `@UseGuards` usages.

## 1. Test infrastructure

| Piece | Decision |
|---|---|
| Test DB | `docker-compose.test.yml`, MySQL 8 on port **3307** (dev DB on 3306 untouched), database `montra_test` |
| Env | `backend/.env.test` — `DATABASE_URL` → 3307, dedicated `JWT_SECRET` for tests |
| E2E config | `backend/test/jest-e2e.json` — `*.e2e-spec.ts`, `globalSetup` runs `prisma migrate deploy`, sequential per-file execution (`maxWorkers: 1`) to avoid cross-suite DB races |
| DB hygiene | `test/helpers/db.helper.ts` — truncates all tables between test files (suites fully independent, build their own data) |
| App factory | `test/helpers/app.factory.ts` — boots the real Nest app with the same global pipes/guards/filters/prefix as `main.ts` |
| Auth helper | `test/helpers/auth.helper.ts` — creates a user per role and returns real signed JWTs |
| Fixtures | `test/helpers/fixtures.ts` — factory functions for core entities (user, category, item, supplier listing, project, order, sub-order, return, cabin design…), minimal required fields with overrides |

## 2. Unit test layer (services, mocked Prisma)

- Target: all 48 services. Prisma mocked via a typed deep-mock helper (`test/helpers/prisma.mock.ts`).
- Focus on business-logic branches: pricing-engine math, commission tiers and ledger math, order splitting, returns state transitions, stock decrement rules, cabin pricing, settings/shipping cost calculations.
- Existing 11 spec files are kept and extended where thin.
- Convention: colocated `*.spec.ts` next to the service (matches existing pattern).

## 3. Integration test layer (supertest + real MySQL)

One `<controller>.e2e-spec.ts` per controller under `backend/test/e2e/`. Per-endpoint minimum:

1. **Auth matrix** — 401 without token; 403 with wrong role where `@Roles` applies.
2. **Validation** — 400 on invalid payload for every POST/PATCH/PUT.
3. **Happy path** — correct status code and response shape against real seeded data.
4. **Not-found / ownership** — 404 for missing ids; IDOR checks (user A cannot access user B's resources) on owner-scoped endpoints.

Extra depth for money/stock-critical modules (orders, sub-orders, returns, commissions, payments, stock, invoices, delivery-notes):

- Stock actually decrements and cannot go negative (including concurrent order attempts).
- Ledger entries balance after commission events.
- Order/return status transitions persist and illegal transitions are rejected.
- Invoice creation atomicity (known-open hardening item becomes a regression test).

## 4. Frontend critical flows (Playwright)

New `e2e/` Playwright project at repo root, run against the locally running stack:

- Client app (~6–8 flows): login/logout · browse catalog + search · item detail → add to cart · checkout → order placed · my-orders view · returns request · cabin designer happy path · dark-mode/RTL smoke.
- Trader app: login + dashboard-loads smoke.
- Admin app: login + dashboard-loads smoke.

## 5. Bug policy

Tests must pass at the end. A real bug found by a test is fixed in production code in the same effort; the fix and the demonstrating test are committed together as a dedicated commit. Architectural findings too large to fix safely are escalated to the user before deciding — none are expected to be deferred silently.

## 6. CI

- `ci.yml`: add MySQL 8 service container; backend job runs `npm test` then `npm run test:e2e` (with migrate deploy against the service DB).
- Playwright: separate CI job that boots the stack and runs the flow suite.

## Execution shape

1. Infrastructure first (everything depends on it), verified with one pilot module (auth) green end-to-end.
2. Backend modules in parallel batches by domain: **catalog** (categories, items, supplier-listings, client-items, sections, banners, reviews, favorites) · **orders/fulfillment** (orders, project-orders, sub-orders, supplier-orders, delivery-notes, shipping, stock) · **money** (commissions, payments, invoices, returns, pricing-engine) · **cabin** (4 controllers) · **platform** (auth, users, traders, projects, admin, settings, support, notifications, activity-logs, upload, excel, internal, health).
3. Each batch must be green before the next merges; bug fixes interleaved as found.
4. Frontend Playwright layer last, against the fully tested backend.
5. Final verification: full unit + e2e + Playwright runs, `tsc`, and all app builds clean.

## Out of scope

- Frontend component/unit tests for the three Next.js apps (beyond the Playwright flows above).
- Load/performance testing.
- Coverage-threshold enforcement in CI (can be added later once the baseline lands).
