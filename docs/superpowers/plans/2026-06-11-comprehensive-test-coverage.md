# Comprehensive Test Coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Full unit + integration test coverage for the Montra backend (38 controllers / ~257 endpoints / 48 services) against a real MySQL test DB, plus Playwright critical-flow tests for the frontends; real bugs found get fixed in the same effort.

**Architecture:** Two backend layers — Jest unit tests with mocked Prisma (business-logic branches) and supertest e2e suites per controller against a dedicated MySQL 8 instance on port 3307 (truncated between suites). Playwright at repo root for ~8 client flows + trader/admin smokes. Spec: `docs/superpowers/specs/2026-06-11-comprehensive-testing-design.md`.

**Tech Stack:** Jest 29, ts-jest, @nestjs/testing, supertest 6, Prisma 5 (MySQL 8 in Docker, port 3307), Playwright, bcrypt, @nestjs/jwt.

**Established facts (verified against source — do not re-derive):**
- Global prefix: `process.env.API_PREFIX || "api/v1"` (dev .env uses `/api/v1`); all routes live under `/api/v1/...`.
- Global pipes/filters in `main.ts`: `ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true, transformOptions: { enableImplicitConversion: true } })` + `AllExceptionsFilter` from `src/common/filters/all-exceptions.filter`.
- JWT: secret from `getJwtSecret()` (`src/common/config/jwt.config.ts`, env `JWT_SECRET`); payload `{ sub, email, role }`; `JwtStrategy.validate` loads user from DB and rejects missing/inactive users → tokens only work for users that exist in the test DB.
- Auth responses: `POST /auth/register|register-trader|login` return `{ user: {...}, token }`; login is HTTP 200, registers are 201, duplicate email → 409.
- Roles: `ADMIN | TRADER | CUSTOMER | CABIN_MANUFACTURER` (RolesGuard checks `user.role` against `@Roles(...)`).
- `User` model: `id(uuid) email password name phone? role isActive` — table `users`.
- `TraderProfile`: requires `userId`, `companyName`, unique `companySlug`; flags `isVerified isActive isCabinManufacturer`.
- PrismaService is `@Global()`; unit-test convention: colocated `*.spec.ts` in `src/`, mocked Prisma object literals (see `src/orders/orders.service.spec.ts` for house style).
- Existing unit jest config lives inline in `backend/package.json` (`rootDir: src`, regex `.*\.spec\.ts$`). E2E config `backend/test/jest-e2e.json` does NOT exist yet; script `test:e2e` already points at it.

---

### Task 1: Test database infrastructure

**Files:**
- Create: `docker-compose.test.yml` (repo root)
- Create: `backend/.env.test`
- Modify: `backend/package.json` (scripts)

- [ ] **Step 1: Write `docker-compose.test.yml`**

```yaml
# Dedicated throwaway MySQL for backend integration tests (port 3307).
# Data lives on tmpfs: fast and wiped on container stop.
services:
  mysql-test:
    image: mysql:8.0
    container_name: montra-mysql-test
    ports:
      - "127.0.0.1:3307:3306"
    environment:
      MYSQL_ROOT_PASSWORD: testroot
      MYSQL_DATABASE: montra_test
    tmpfs:
      - /var/lib/mysql
    command: --innodb-flush-log-at-trx-commit=0 --skip-name-resolve
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-ptestroot"]
      interval: 2s
      timeout: 5s
      retries: 30
```

- [ ] **Step 2: Write `backend/.env.test`** (commit it — contains no real secrets)

```bash
NODE_ENV=test
DATABASE_URL="mysql://root:testroot@127.0.0.1:3307/montra_test"
JWT_SECRET=test-only-jwt-secret-not-for-production
JWT_EXPIRE=1h
API_PREFIX=/api/v1
PORT=4499
CORS_ORIGINS=*
PAYMOB_API_KEY=test-dummy
PAYMOB_HMAC_SECRET=test-dummy
PAYMOB_IFRAME_ID=0
PAYMOB_INTEGRATION_ID=0
PAYMOB_WEBHOOK_ALWAYS_OK=false
PAYMOB_ENFORCE_WEBHOOK=false
```

Also check `.gitignore` doesn't exclude `.env.test` (it excludes `.env*`? then add `!backend/.env.test`).

- [ ] **Step 3: Add npm scripts to `backend/package.json`**

```json
"test:db:up": "docker compose -f ../docker-compose.test.yml up -d --wait mysql-test",
"test:db:down": "docker compose -f ../docker-compose.test.yml down -v",
```

- [ ] **Step 4: Verify DB boots and migrations apply**

Run (from `backend/`):
```bash
npm run test:db:up
DATABASE_URL="mysql://root:testroot@127.0.0.1:3307/montra_test" npx prisma migrate deploy
```
Expected: container healthy; all migrations applied with no error. If the repo has drifted migrations (known history of schema drift), `migrate deploy` failing is a real finding — fall back to `prisma db push` in global setup and record the decision in the plan progress notes.

- [ ] **Step 5: Commit** — `test: add MySQL test database infrastructure (port 3307)`

---

### Task 2: E2E Jest config + global setup + DB hygiene helpers

**Files:**
- Create: `backend/test/jest-e2e.json`
- Create: `backend/test/setup-env.ts`
- Create: `backend/test/global-setup.ts`
- Create: `backend/test/helpers/db.helper.ts`
- Modify: `backend/package.json` (add `dotenv` devDependency)

- [ ] **Step 1: `npm install -D dotenv` (backend)**

- [ ] **Step 2: Write `backend/test/jest-e2e.json`**

```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": "..",
  "testRegex": "\\.e2e-spec\\.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" },
  "testEnvironment": "node",
  "maxWorkers": 1,
  "testTimeout": 30000,
  "globalSetup": "<rootDir>/test/global-setup.ts",
  "setupFiles": ["<rootDir>/test/setup-env.ts"]
}
```

`maxWorkers: 1` is mandatory — suites truncate shared tables.

- [ ] **Step 3: Write `backend/test/setup-env.ts`**

```ts
import * as path from 'path';
import * as dotenv from 'dotenv';

// Force test env for every e2e worker, overriding any shell/.env values.
dotenv.config({ path: path.join(__dirname, '..', '.env.test'), override: true });
process.env.NODE_ENV = 'test';
```

- [ ] **Step 4: Write `backend/test/global-setup.ts`**

```ts
import { execSync } from 'child_process';
import * as path from 'path';
import * as dotenv from 'dotenv';

export default async function globalSetup() {
  const backendDir = path.join(__dirname, '..');
  dotenv.config({ path: path.join(backendDir, '.env.test'), override: true });
  if (!process.env.DATABASE_URL?.includes('3307')) {
    throw new Error('Refusing to run e2e: DATABASE_URL is not the 3307 test database');
  }
  execSync('npx prisma migrate deploy', {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });
}
```

(The 3307 assertion is the safety rail against ever truncating the dev DB.)

- [ ] **Step 5: Write `backend/test/helpers/db.helper.ts`**

```ts
import { PrismaClient } from '@prisma/client';

/** Truncate every table except _prisma_migrations. Call in beforeAll of each e2e suite. */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<Array<{ TABLE_NAME: string }>>`
    SELECT TABLE_NAME FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  for (const { TABLE_NAME } of tables) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${TABLE_NAME}\``);
  }
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
}
```

- [ ] **Step 6: Verify** — `npm run test:e2e` → "no tests found" exit 0 with `--passWithNoTests` (add flag to script) AND global setup runs migrations successfully.

- [ ] **Step 7: Commit** — `test: add e2e jest config, global setup and db truncation helper`

---

### Task 3: App/auth/fixture helpers + pilot auth e2e suite (proves the stack)

**Files:**
- Create: `backend/test/helpers/app.factory.ts`
- Create: `backend/test/helpers/auth.helper.ts`
- Create: `backend/test/helpers/prisma.mock.ts`
- Create: `backend/test/helpers/fixtures.ts`
- Create: `backend/test/e2e/auth.e2e-spec.ts`

- [ ] **Step 1: Write `backend/test/helpers/app.factory.ts`** (mirrors `main.ts` exactly)

```ts
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../../src/prisma/prisma.service';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix(process.env.API_PREFIX || 'api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}

export function getPrisma(app: INestApplication): PrismaService {
  return app.get(PrismaService);
}
```

Note: `API_PREFIX=/api/v1` (leading slash) matches dev; Nest normalizes it. All supertest paths: `/api/v1/...`.

- [ ] **Step 2: Write `backend/test/helpers/auth.helper.ts`**

```ts
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../src/prisma/prisma.service';
import { getJwtSecret } from '../../src/common/config/jwt.config';

export type Role = 'ADMIN' | 'TRADER' | 'CUSTOMER' | 'CABIN_MANUFACTURER';

export interface TestActor {
  id: string;
  email: string;
  role: Role;
  token: string;
  traderProfileId?: string;
}

let counter = 0;

/** Creates a real user in the test DB and returns a real signed JWT for them. */
export async function createActor(
  app: INestApplication,
  role: Role,
  overrides: Record<string, any> = {},
): Promise<TestActor> {
  const prisma = app.get(PrismaService);
  counter += 1;
  const email = overrides.email ?? `${role.toLowerCase()}-${counter}-${process.pid}@test.local`;
  const user = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash('Password123!', 4),
      name: `Test ${role} ${counter}`,
      role,
      isActive: true,
      ...overrides,
    },
  });

  let traderProfileId: string | undefined;
  if (role === 'TRADER' || role === 'CABIN_MANUFACTURER') {
    const profile = await prisma.traderProfile.create({
      data: {
        userId: user.id,
        companyName: `Test Co ${counter}`,
        companySlug: `test-co-${counter}-${process.pid}`,
        isVerified: true,
        isActive: true,
        isCabinManufacturer: role === 'CABIN_MANUFACTURER',
      },
    });
    traderProfileId = profile.id;
  }

  const jwt = new JwtService({ secret: getJwtSecret() });
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    { expiresIn: '1h' },
  );
  return { id: user.id, email, role, token, traderProfileId };
}

export const auth = (t: TestActor) => ({ Authorization: `Bearer ${t.token}` });
```

- [ ] **Step 3: Write `backend/test/helpers/prisma.mock.ts`** (for unit tests)

```ts
/** Deep-mock factory: every prisma.<model>.<op> becomes a jest.fn(). */
export type MockPrisma = { [model: string]: { [op: string]: jest.Mock } } & {
  $transaction: jest.Mock;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
};

const OPS = [
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany',
  'count', 'aggregate', 'groupBy',
];

export function createMockPrisma(models: string[]): MockPrisma {
  const mock: any = {
    $transaction: jest.fn(async (arg: any) =>
      typeof arg === 'function' ? arg(mock) : Promise.all(arg),
    ),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  for (const m of models) {
    mock[m] = Object.fromEntries(OPS.map((op) => [op, jest.fn()]));
  }
  return mock;
}
```

(Existing specs hand-roll mock literals; both styles are acceptable — new specs should use this factory.)

- [ ] **Step 4: Write `backend/test/helpers/fixtures.ts`**

Factory functions with minimal required fields + overrides for: `createCategory`, `createItem`, `createSupplierListing`, `createProject`, `createOrder`, `createSection`. **Verify every field name against `backend/prisma/schema.prisma` before writing** — the schema is the source of truth (48 models). Pattern (signature shape, real fields to be confirmed from schema):

```ts
import { PrismaService } from '../../src/prisma/prisma.service';

export async function createCategory(prisma: PrismaService, overrides: any = {}) {
  return prisma.category.create({
    data: { name: `Cat ${Date.now()}-${Math.random()}`, /* required fields from schema */ ...overrides },
  });
}
// ...same shape for item, supplierListing, project, order, section
```

Add factories incrementally as batches need them — do NOT speculatively build all 48 up front (YAGNI).

- [ ] **Step 5: Write the pilot `backend/test/e2e/auth.e2e-spec.ts`** (complete)

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { createActor, auth } from '../helpers/auth.helper';

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers a customer and returns user + token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'new@test.local', password: 'Password123!', name: 'New User' })
        .expect(201);
      expect(res.body.user.email).toBe('new@test.local');
      expect(res.body.user.role).toBe('CUSTOMER');
      expect(res.body.user.password).toBeUndefined();
      expect(typeof res.body.token).toBe('string');
    });

    it('rejects duplicate email with 409', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'new@test.local', password: 'Password123!', name: 'Dup' })
        .expect(409);
    });

    it('rejects invalid payload with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'not-an-email', password: '', name: '' })
        .expect(400);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('logs in with valid credentials (200)', async () => {
      await createActor(app, 'CUSTOMER', { email: 'login@test.local' });
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'login@test.local', password: 'Password123!' })
        .expect(200);
      expect(typeof res.body.token).toBe('string');
    });

    it('rejects wrong password with 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'login@test.local', password: 'wrong' })
        .expect(401);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('returns 401 without token', async () => {
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    });

    it('returns the current user with token', async () => {
      const actor = await createActor(app, 'TRADER');
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set(auth(actor))
        .expect(200);
      expect(res.body.email).toBe(actor.email);
    });
  });

  describe('PATCH /api/v1/auth/change-password', () => {
    it('changes password and old one stops working', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      await request(app.getHttpServer())
        .patch('/api/v1/auth/change-password')
        .set(auth(actor))
        .send({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' })
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: actor.email, password: 'Password123!' })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: actor.email, password: 'NewPassword456!' })
        .expect(200);
    });
  });
});
```

Before running, read `src/auth/dto/change-password.dto.ts` to confirm field names (`currentPassword`/`newPassword` vs `oldPassword`) and adjust the test to the real DTO. Same for `GET /me` response shape (`src/auth/auth.service.ts:getCurrentUser`).

- [ ] **Step 6: Run** — `npm run test:db:up && npm run test:e2e` → auth suite PASSES. This proves: env loading, migrate deploy, app factory, JWT helper, truncation. Debug here until rock-solid; every later suite depends on it.

- [ ] **Step 7: Run existing unit tests** — `npm test` → all pre-existing specs still pass.

- [ ] **Step 8: Commit** — `test: add e2e test harness (app factory, auth helper, fixtures) + auth pilot suite`

---

## Batch tasks (4–9): per-module unit + e2e suites

**Standard procedure for EVERY controller in every batch** (this is the contract; the pilot suite in Task 3 is the exemplar):

1. Read the controller file end-to-end; list every route, its guards, `@Roles`, and DTOs. Read the service + DTOs for behavior and validation rules. The controller source is the spec — never guess routes.
2. Write `backend/test/e2e/<controller-name>.e2e-spec.ts` covering, per endpoint:
   - 401 without token (if guarded); 403 with a wrong-role actor (if `@Roles`).
   - 400 invalid payload for every POST/PATCH/PUT with a DTO.
   - Happy path: correct status + response-shape assertions on the fields the frontends actually consume.
   - 404 for nonexistent ids; IDOR check on owner-scoped resources (actor B cannot read/mutate actor A's resource).
3. Write/extend colocated unit specs for the module's services covering business-logic branches (use `createMockPrisma`).
4. Run the new e2e suite + the module's unit specs; then run the FULL e2e suite to catch cross-suite leakage.
5. **Bug policy:** a failing test that reveals a real bug → fix production code in a dedicated commit (`fix(<module>): <bug> (found by tests)`) with the test included. Never weaken an assertion to make a bug pass.
6. Commit the batch — `test(<batch>): unit + e2e coverage for <modules>`.

Status-code source of truth: the controller/service code, not assumptions — e.g. some endpoints return 200 on POST via `@HttpCode`.

### Task 4: Batch PLATFORM — health, users, traders, settings, support, notifications, activity-logs, banners, sections, upload, internal, admin

**Files (create):** `backend/test/e2e/{health,users,traders,settings,support,notifications,activity-logs,banners,sections,upload,internal,admin}.e2e-spec.ts`; colocated `*.spec.ts` for each module's services that lack one (users, traders, settings, support, notifications, activity-logs, banners, sections, admin, upload).

- [ ] Module-specific requirements beyond the standard matrix:
  - **health:** GET returns 200 with DB check — no auth.
  - **users/admin:** admin-only listing endpoints reject TRADER and CUSTOMER (403); user deactivation actually blocks login afterwards.
  - **traders:** public trader listing only returns `isActive`+`isVerified` profiles; trader can update own profile only.
  - **settings:** non-admin cannot write settings; written setting is returned on subsequent read.
  - **upload:** authenticated upload with a small fixture file; rejects unauthenticated; (Cloudinary creds are empty in test env — if upload requires them, test local-disk path or assert the documented error).
  - **notifications:** user only sees own notifications (IDOR).
  - **internal:** check what guards it — if secured by header/secret, test both sides.
- [ ] Run suites, fix bugs found (dedicated commits), full e2e green.
- [ ] Commit.

### Task 5: Batch CATALOG — categories, items, supplier-listings, client-items, reviews, favorites

**Files (create):** `backend/test/e2e/{categories,items,supplier-listings,client-items,reviews,favorites}.e2e-spec.ts`; unit specs for categories, items, supplier-listings, client-items, reviews, favorites services.

- [ ] Module-specific requirements:
  - **categories:** public read; admin-only mutations; deleting a category with items behaves as coded (cascade or 409 — read the service first, test the actual contract).
  - **items:** admin/trader item creation rules; search & filter params return correct subsets (seed 3+ items and assert exact ids).
  - **supplier-listings:** TRADER can only mutate own listings (IDOR critical); stock/price fields validated non-negative; listing visibility rules (inactive trader's listings hidden from public catalog).
  - **client-items:** public catalog endpoints return only active listings with expected price shape (commission-inclusive — cross-check one price against pricing-engine math).
  - **reviews:** only a customer who bought can review (if so coded); rating bounds 1–5 (400 outside); trader rating aggregate updates after review.
  - **favorites:** add/remove idempotency; user only sees own favorites.
- [ ] Run, fix bugs, full e2e green, commit.

### Task 6: Batch PROJECTS/BOM — projects, traders-projects, admin-projects, bom-patterns, project-orders

**Files:** e2e specs for the 5 controllers; extend existing unit specs (`project-orders.service.spec.ts` etc.) only where branches are uncovered.

- [ ] Module-specific requirements:
  - Project lifecycle: customer creates project → traders see open projects (only relevant ones) → trader submits offer → customer accepts → project-order created. Cover the full happy chain in one scenario test plus per-endpoint matrix.
  - Offers: trader cannot offer on closed project; customer cannot accept someone else's project's offer (IDOR).
  - **bom-patterns:** admin CRUD; pattern items integrity.
  - Commission application on accepted offers (existing `offers-commission.spec.ts` covers unit level; add one e2e asserting persisted commission record).
- [ ] Run, fix bugs, full e2e green, commit.

### Task 7: Batch ORDERS/FULFILLMENT — orders, sub-orders, supplier-orders, delivery-notes, shipping-cost, stock

**Files:** e2e specs for the 6 controllers; unit specs for delivery-notes, shipping, stock, supplier-orders services (orders + sub-orders have existing unit specs — extend).

- [ ] Module-specific requirements (this batch gets EXTRA depth — money/stock critical):
  - **orders:** create order decrements listing stock by exact qty; ordering more than stock → 4xx and stock unchanged; **concurrency test** — two parallel orders for the last unit: exactly one succeeds (regression for the 2026-06-09 stock-race fix). Order status transitions: only valid next-states accepted, invalid → 4xx (regression for order-status auth fix: customer cannot set arbitrary status).
  - **sub-orders:** splitting produces sub-orders whose item sums equal the parent; assignment flow (existing unit specs) gets e2e: assigned trader sees it, others don't; confirm-cash flow persists.
  - **delivery-notes:** generated note references correct sub-order items; only involved parties can read it.
  - **shipping-cost:** known section-distance fixture → assert exact computed cost.
  - **stock:** adjustments logged; negative adjustments cannot take stock below zero.
- [ ] Run, fix bugs (each its own commit), full e2e green, commit.

### Task 8: Batch MONEY — commission, trader-commission, invoice, returns, pricing-engine, payments

**Files:** e2e specs for the controllers that exist in these modules — confirmed controllers are `commission`, `trader-commission`, `invoice`, `returns`; payments and pricing-engine may be service-only or expose routes through other controllers (check `src/payments/` and `src/pricing-engine/` for controller files; if a payments webhook controller exists, it gets an e2e spec too). Unit specs for invoice, pricing-engine, payments services (commission + returns have unit specs — extend).

- [ ] Module-specific requirements (regression tests for the known-open hardening items):
  - **invoice:** invoice creation is atomic — force a failure mid-way (e.g. invalid related id) and assert no orphan rows; invoice only readable by its owner + admin (PII guard).
  - **commission/ledger:** after a commission event, ledger entries balance (sum of debits = credits for the event); trader sees only own ledger.
  - **returns:** full state machine — every legal transition succeeds, every illegal transition (e.g. straight to REFUNDED) → 4xx; return restores stock when so coded; returns IDOR regression (customer B cannot act on customer A's return).
  - **pricing-engine:** unit-test the math exhaustively (tiers, rounding, markup), e2e one read endpoint.
  - **payments (Paymob):** webhook endpoint with dummy HMAC config — valid/invalid signature paths as coded (`PAYMOB_ENFORCE_WEBHOOK=false` in test env; test both enforcement branches at unit level).
- [ ] Run, fix bugs, full e2e green, commit.

### Task 9: Batch CABIN — cabin-public, cabin-client, cabin-manufacturer, cabin-admin

**Files:** e2e specs for the 4 controllers; unit spec extension for cabin services beyond existing `cabin-pricing.service.spec.ts`.

- [ ] Module-specific requirements:
  - **cabin-public:** materials/options lists readable without auth (seed via `prisma/seed-cabin.ts` data shapes — but create minimal fixtures, don't run the full seed).
  - **cabin-client:** design CRUD owned by creator (IDOR); pricing endpoint returns the same number the unit-tested pricing service computes for a fixed config; design → order flow creates CabinOrder with correct snapshot.
  - **cabin-manufacturer:** only CABIN_MANUFACTURER role; sees only assigned orders.
  - **cabin-admin:** ADMIN only; pricing-profile mutations take effect on subsequent client pricing calls.
- [ ] Run, fix bugs, full e2e green, commit.

---

### Task 10: CI integration

**Files:**
- Modify: `.github/workflows/ci.yml`

- [ ] **Step 1:** Add MySQL 8 service to the backend job:

```yaml
services:
  mysql:
    image: mysql:8.0
    env:
      MYSQL_ROOT_PASSWORD: testroot
      MYSQL_DATABASE: montra_test
    ports: ["3307:3306"]
    options: >-
      --health-cmd "mysqladmin ping -ptestroot"
      --health-interval 5s --health-timeout 5s --health-retries 20
```

- [ ] **Step 2:** After the existing `npm test -- --ci` step add:

```yaml
- name: E2E integration tests
  working-directory: backend
  run: npm run test:e2e -- --ci
```

(`.env.test` is committed, points at 127.0.0.1:3307 — works identically in CI.)

- [ ] **Step 3:** Verify YAML with `npx yaml-lint` or `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/ci.yml'))"`. Commit — `ci: run backend e2e suite against MySQL service container`. Verify on next push that the workflow passes.

---

### Task 11: Playwright critical frontend flows

**Files:**
- Create: `e2e/package.json`, `e2e/playwright.config.ts`, `e2e/tests/client-flows.spec.ts`, `e2e/tests/trader-smoke.spec.ts`, `e2e/tests/admin-smoke.spec.ts`, `e2e/helpers/seed.ts`, `e2e/README.md`

- [ ] **Step 1:** `cd e2e && npm init -y && npm i -D @playwright/test && npx playwright install chromium`
- [ ] **Step 2:** Config: baseURLs from env (`CLIENT_URL` default `http://localhost:3001/marketplace`, trader 3002, admin 3003 — **verify actual ports from each app's package.json/dev scripts first**); `webServer` NOT managed by Playwright (stack is started manually/by CI script); retries 1; trace on-first-retry.
- [ ] **Step 3:** Seed helper: log in via backend API (`POST /api/v1/auth/login`) with seeded users from `prisma/seed.ts` (read the seed to get real emails/passwords); create any data needed via API, not UI.
- [ ] **Step 4:** Client flows (each its own test, independent): ① login/logout ② browse catalog + search returns seeded item ③ item detail → add to cart ④ checkout → order appears in my-orders ⑤ returns request on delivered order (seed one via API) ⑥ cabin designer happy path to price display ⑦ dark-mode toggle persists ⑧ RTL rendering smoke (html dir attribute + a known Arabic string visible).
- [ ] **Step 5:** Trader smoke: login → dashboard renders orders widget. Admin smoke: login → dashboard renders.
- [ ] **Step 6:** Selector policy: `getByRole`/`getByLabel`/`getByTestId` only — no CSS-class selectors (design system classes churn).
- [ ] **Step 7:** Run against the locally running stack (backend on 4422 + dev DB — NOT the 3307 test DB; flows assume seeded dev data): all green. Fix real frontend bugs found (dedicated commits).
- [ ] **Step 8:** Add root npm script or `e2e/README.md` documenting how to run. Optional CI job (boots stack via docker compose) — include only if straightforward; otherwise document local-only and note it in the PR.
- [ ] **Step 9:** Commit — `test(e2e): add Playwright critical-flow suites for client/trader/admin`

---

### Task 12: Final verification sweep

- [ ] `cd backend && npm test` → ALL unit suites pass.
- [ ] `npm run test:db:up && npm run test:e2e` → ALL ~38 e2e suites pass, sequentially, from scratch (fresh container: run `test:db:down` first to prove clean-room reproducibility).
- [ ] `npx tsc --noEmit` in backend + all three frontends → clean.
- [ ] `npm run build` in backend + the three frontends → clean.
- [ ] Playwright suite green against running stack.
- [ ] Write summary: endpoints covered count, bugs found & fixed (list with commit SHAs), anything deferred (must be empty or user-approved).
- [ ] Commit any stragglers; update `docs/superpowers/plans/2026-06-11-comprehensive-test-coverage.md` checkboxes.
