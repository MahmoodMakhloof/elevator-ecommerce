# Supplier Anonymity & Internal Quotations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers only ever see Montra — supplier identity is stripped at the API boundary — and Montra, not the customer, selects the supplier behind each project quotation.

**Architecture:** A shared `supplier-privacy` module strips supplier identity from every customer-bound payload in the backend, so the client apps render Montra simply because no name arrives. A new `ProjectQuote` row records the single Montra-branded quotation an admin publishes after reviewing the internal offers; the customer accepts or rejects that quote instead of picking an offer.

**Tech Stack:** NestJS 10 + Prisma (MySQL), Jest (unit: `*.spec.ts` beside source; e2e: `backend/test/e2e/*.e2e-spec.ts` against real MySQL on port 3307), Next.js App Router (`frontend-client`, `frontend-admin`), Playwright.

**Spec:** `docs/superpowers/specs/2026-09-20-supplier-anonymity-internal-quotes-design.md`

## Global Constraints

- **No supplier identity in any customer-bound payload.** Never `companyName`, supplier `id`, `logo`, `city`, `governorate`, supplier `email` or `phone`. Trust signals (`isVerified`, `rating`) may survive anonymisation; identity never does.
- **`supplierTotalPrice` / `supplierUnitPrice` are never sent to any non-admin caller.** This is existing behaviour in `stripInternalOfferCosts`; do not weaken it.
- **Arabic copy is Egyptian professional Arabic**, matching existing strings. No machine-translated phrasing, never romanise Arabic.
- **Commission stays single-margin.** Every platform accrual goes through `computePlatformDues()`. This plan adds no second margin.
- **Numeric config lives in `SystemSetting`** as a snake_case key read with `prisma.systemSetting.findUnique({ where: { key } })`, following `project_commission_rate` (`backend/src/projects/offers.service.ts:78`). *(Correction to the spec, which said "settings registry": the registry at `backend/src/settings/settings-registry.ts` only carries contact/company text settings.)*
- **Other Claude sessions edit this worktree.** Always `git add` explicit paths. Never `git add -A` or `git add .`.
- **Run backend unit tests with** `cd backend && npx jest <path>`; **e2e with** `cd backend && npm run test:db:up && npx jest --config ./test/jest-e2e.json <path>`.

---

## File Structure

**Created:**
- `backend/src/common/supplier-privacy.ts` — the single anonymity rule: `stripSupplierIdentity()`. Re-exports the project-specific helpers so the projects module's imports keep working.
- `backend/src/common/supplier-privacy.spec.ts` — unit tests for the above.
- `backend/src/projects/project-quotes.service.ts` — publish / accept / reject a `ProjectQuote`, including the four publish guardrails.
- `backend/src/projects/project-quotes.service.spec.ts` — guardrail unit tests.
- `backend/src/projects/dto/publish-quote.dto.ts`, `backend/src/projects/dto/reject-quote.dto.ts`
- `backend/test/e2e/supplier-anonymity.e2e-spec.ts` — the leak sweep.
- `backend/test/e2e/project-quotes.e2e-spec.ts` — the lifecycle.
- `frontend-client/components/projects/QuoteCard.tsx` — replaces the customer offer list.
- `frontend-admin/app/dashboard/projects/[id]/offers/page.tsx` — admin offer review + publish.

**Modified (principal):**
- `backend/src/projects/project-privacy.ts` — identity stops unlocking on award.
- `backend/src/traders/traders.controller.ts:32,115,122` — `@Public()` → `@Roles('ADMIN')`.
- `backend/src/orders/orders.service.ts:1664` — drop `trader` from the customer sub-order include.
- `backend/src/cabin/cabin-orders.service.ts:43` — drop `manufacturer` identity for customers.
- `backend/src/delivery-notes/delivery-notes.service.ts:1605,2094` — supplier block becomes Montra on the customer copy.
- `backend/src/notifications/notifications.service.ts:166` — drop the company name.
- `backend/src/reviews/reviews.service.ts` — one customer review fans out per fulfilling trader.
- `backend/prisma/schema.prisma` — `ProjectQuote` + `ProjectQuoteStatus`.
- `frontend-client`: `components/home/HomeContent.tsx`, `app/page.tsx`, `app/projects/[id]/page.tsx`, `app/orders/[id]/page.tsx`, `app/orders/[id]/review/page.tsx`, `app/project-orders/[id]/page.tsx`, `app/cabin-orders/*`, `components/projects/PrintProjectTemplate.tsx`, `lib/i18n/translations.ts`.

---

# Phase A — The anonymity boundary

Phase A is independently shippable: it stops the leaks without touching the award flow.

### Task 1: Shared `stripSupplierIdentity`

**Files:**
- Create: `backend/src/common/supplier-privacy.ts`
- Create: `backend/src/common/supplier-privacy.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `stripSupplierIdentity<T>(payload: T): T` — recursively removes supplier-identifying fields from any object or array. Also `SUPPLIER_IDENTITY_FIELDS: string[]`.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/common/supplier-privacy.spec.ts
import { stripSupplierIdentity } from "./supplier-privacy";

describe("stripSupplierIdentity", () => {
  it("removes a nested trader object entirely", () => {
    const payload = {
      id: "so-1",
      status: "SHIPPED",
      trader: { id: "t-1", companyName: "الهواري للكباين", city: "القاهرة" },
    };
    expect(stripSupplierIdentity(payload)).toEqual({ id: "so-1", status: "SHIPPED" });
  });

  it("removes supplier and manufacturer keys too", () => {
    const payload = {
      supplier: { companyName: "مورد" },
      manufacturer: { companyName: "مصنع" },
      total: 100,
    };
    expect(stripSupplierIdentity(payload)).toEqual({ total: 100 });
  });

  it("removes foreign keys that identify a supplier", () => {
    const payload = { id: "o-1", traderId: "t-1", supplierId: "t-2", manufacturerId: "t-3" };
    expect(stripSupplierIdentity(payload)).toEqual({ id: "o-1" });
  });

  it("recurses into arrays", () => {
    const payload = { subOrders: [{ id: "s1", trader: { companyName: "x" } }] };
    expect(stripSupplierIdentity(payload)).toEqual({ subOrders: [{ id: "s1" }] });
  });

  it("preserves trust signals that are not identity", () => {
    const payload = { rating: 4.5, isVerified: true, totalReviews: 12 };
    expect(stripSupplierIdentity(payload)).toEqual(payload);
  });

  it("leaves Date and Decimal values untouched", () => {
    const when = new Date("2026-09-20T00:00:00Z");
    const out = stripSupplierIdentity({ createdAt: when });
    expect(out.createdAt).toBeInstanceOf(Date);
    expect(out.createdAt.getTime()).toBe(when.getTime());
  });

  it("returns null and undefined unchanged", () => {
    expect(stripSupplierIdentity(null as any)).toBeNull();
    expect(stripSupplierIdentity(undefined as any)).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/common/supplier-privacy.spec.ts`
Expected: FAIL — "Cannot find module './supplier-privacy'".

- [ ] **Step 3: Write minimal implementation**

```typescript
// backend/src/common/supplier-privacy.ts
/**
 * The single anonymity rule: supplier identity never crosses into a
 * customer-bound payload (see
 * docs/superpowers/specs/2026-09-20-supplier-anonymity-internal-quotes-design.md).
 *
 * Trust signals — isVerified, rating, totalReviews — are NOT identity and
 * survive. Only fields that let a customer find or contact the supplier go.
 */

/** Keys dropped wholesale wherever they appear. */
export const SUPPLIER_IDENTITY_FIELDS = [
  "trader",
  "traderId",
  "traderName",
  "supplier",
  "supplierId",
  "supplierName",
  "manufacturer",
  "manufacturerId",
  "manufacturerName",
  "assignedTrader",
  "assignedTraderId",
  "vendor",
  "vendorId",
];

const IDENTITY = new Set(SUPPLIER_IDENTITY_FIELDS);

/**
 * Recursively strip supplier identity. Non-plain objects (Date, Decimal,
 * Buffer) are returned by reference — recursing into them would corrupt them.
 */
export function stripSupplierIdentity<T>(payload: T): T {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map((entry) => stripSupplierIdentity(entry)) as unknown as T;
  }
  if (typeof payload !== "object") return payload;
  // Only recurse into plain objects; Date/Decimal/Buffer must pass through.
  const proto = Object.getPrototypeOf(payload);
  if (proto !== Object.prototype && proto !== null) return payload;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (IDENTITY.has(key)) continue;
    out[key] = stripSupplierIdentity(value);
  }
  return out as T;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/common/supplier-privacy.spec.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/common/supplier-privacy.ts backend/src/common/supplier-privacy.spec.ts
git commit -m "feat(privacy): shared stripSupplierIdentity helper"
```

---

### Task 2: Close the public supplier directory

**Files:**
- Modify: `backend/src/traders/traders.controller.ts:32-33, 115-116, 122-123`
- Test: `backend/test/e2e/supplier-anonymity.e2e-spec.ts` (created here, extended in Task 7)

**Interfaces:**
- Consumes: nothing.
- Produces: `GET /traders`, `GET /traders/:id`, `GET /traders/slug/:slug` now require an ADMIN token.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/test/e2e/supplier-anonymity.e2e-spec.ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem, createListing, createTrader } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Customers only ever see Montra. The supplier directory is not public, and
 * no customer-bound payload carries a supplier name.
 */
describe('Supplier anonymity (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
  });

  describe('the supplier directory is not public', () => {
    it('rejects an anonymous listing', async () => {
      await http().get(`${P}/traders`).expect(401);
    });

    it('rejects a customer listing', async () => {
      await http().get(`${P}/traders`).set(auth(customer)).expect(403);
    });

    it('still serves admin', async () => {
      await http().get(`${P}/traders`).set(auth(admin)).expect(200);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm run test:db:up && npx jest --config ./test/jest-e2e.json supplier-anonymity`
Expected: FAIL — the anonymous listing returns 200, not 401.

- [ ] **Step 3: Write minimal implementation**

In `backend/src/traders/traders.controller.ts`, replace the `@Public()` decorator above each of the three read endpoints (`@Get()` at line 33, `@Get(":id")` at line 116, `@Get("slug/:slug")` at line 123) with `@Roles('ADMIN')`:

```typescript
  // The supplier directory is internal: customers only ever see Montra.
  @Roles('ADMIN')
  @Get()
  findAll(@Query() query: any) {
```

Remove the now-unused `Public` import if nothing else in the file uses it. Verify `RolesGuard` is applied at the controller level (`@UseGuards(JwtAuthGuard, RolesGuard)`); add `RolesGuard` to the `@UseGuards` list if it is missing.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json supplier-anonymity`
Expected: PASS, 3 tests.

- [ ] **Step 5: Check nothing else consumed the public endpoints**

Run: `grep -rn "getTraders\|getTraderById\|getTraderBySlug\|/traders" frontend-client/lib frontend-client/app --include="*.ts" --include="*.tsx"`
Expected: only `frontend-client/lib/api/client.ts:222-232` (methods with no callers) and `app/page.tsx:64` (removed in Task 16). If any live caller appears, note it and stop.

- [ ] **Step 6: Commit**

```bash
git add backend/src/traders/traders.controller.ts backend/test/e2e/supplier-anonymity.e2e-spec.ts
git commit -m "feat(privacy): supplier directory is admin-only"
```

---

### Task 3: Marketplace orders stop naming the supplier

**Files:**
- Modify: `backend/src/orders/orders.service.ts:1664-1673` (customer sub-order include)
- Modify: `backend/src/notifications/notifications.service.ts:152-167`
- Test: `backend/test/e2e/supplier-anonymity.e2e-spec.ts`

**Interfaces:**
- Consumes: `stripSupplierIdentity` from Task 1.
- Produces: `GET /orders/:id` sub-orders carry `id`, `status`, `items`, `createdAt` — no `trader`, no `traderId`.

- [ ] **Step 1: Write the failing test**

Append to `backend/test/e2e/supplier-anonymity.e2e-spec.ts`, inside the top-level `describe`:

```typescript
  describe('marketplace orders', () => {
    let orderId: string;
    let traderCompanyName: string;

    beforeEach(async () => {
      // A delivered order with one sub-order assigned to a named supplier.
      const category = await createSubCategory(prisma, (await createCategory(prisma)).id);
      const item = await createItem(prisma, category.id);
      const trader = await createTrader(prisma, { companyName: 'الهواري للكباين' });
      traderCompanyName = trader.companyName;
      await createListing(prisma, item.id, trader.id, { price: 1000, stock: 10 });

      const order = await prisma.order.create({
        data: {
          orderNumber: `TEST-${Date.now()}`,
          userId: customer.id,
          status: 'DELIVERED',
          total: 1000,
          subOrders: {
            create: [{ traderId: trader.id, status: 'DELIVERED', subtotal: 1000 }],
          },
        },
      });
      orderId = order.id;
    });

    it('does not name the fulfilling supplier to the customer', async () => {
      const res = await http()
        .get(`${P}/orders/${orderId}`)
        .set(auth(customer))
        .expect(200);

      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderCompanyName);
      expect(body).not.toContain('companyName');
      expect(res.body.subOrders?.length ?? 0).toBeGreaterThan(0);
      for (const so of res.body.subOrders) {
        expect(so.trader).toBeUndefined();
        expect(so.traderId).toBeUndefined();
      }
    });
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json supplier-anonymity`
Expected: FAIL — `so.trader` is defined.

- [ ] **Step 3: Write minimal implementation**

In `backend/src/orders/orders.service.ts`, the customer order-detail path loads sub-orders with a full `trader` include at line 1664. Remove that include and strip the result. The surrounding code assigns `(order as any).subOrders = subOrders;` — change it to:

```typescript
          if (subOrders && subOrders.length > 0) {
            // Customers only ever see Montra: the fulfilling supplier's
            // identity never reaches this payload.
            (order as any).subOrders = stripSupplierIdentity(subOrders);
          }
```

and delete the `trader: { include: { user: { select: { name: true } } } },` block from that `findMany` include so the data is never loaded in the first place.

Import at the top of the file: `import { stripSupplierIdentity } from "../common/supplier-privacy";`

In `backend/src/notifications/notifications.service.ts`, line 166, drop the name from the customer-facing message:

```typescript
        message: `تم قبول طلبك رقم #${subOrder.order.orderNumber} وجارٍ تجهيزه.`,
```

and remove the now-unused `trader: { select: { companyName: true } }` include above it (line ~156).

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json supplier-anonymity`
Expected: PASS.

- [ ] **Step 5: Run the order and notification regressions**

Run: `cd backend && npx jest --config ./test/jest-e2e.json orders notifications sub-orders`
Expected: PASS. If a trader-portal test breaks, it was reading the customer path — that is a real finding; fix the test to use the trader endpoint, not the customer one.

- [ ] **Step 6: Commit**

```bash
git add backend/src/orders/orders.service.ts backend/src/notifications/notifications.service.ts backend/test/e2e/supplier-anonymity.e2e-spec.ts
git commit -m "feat(privacy): marketplace orders and notifications drop supplier identity"
```

---

### Task 4: The customer delivery note shows Montra

**Files:**
- Modify: `backend/src/delivery-notes/delivery-notes.service.ts:1605-1619` and `:2094-2108`
- Modify: `backend/src/delivery-notes/delivery-notes.service.ts` — `generateDeliveryNoteHTML` signature
- Test: `backend/test/e2e/delivery-notes.e2e-spec.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `generateDeliveryNoteHTML(id: string, audience: 'CUSTOMER' | 'INTERNAL')`. `INTERNAL` keeps today's supplier block; `CUSTOMER` renders Montra's company settings.

This is the worst leak in the system: today a customer can fetch a delivery note printing the supplier's company name **and email address**.

- [ ] **Step 1: Write the failing test**

Append to `backend/test/e2e/delivery-notes.e2e-spec.ts` a case in the existing customer-access describe block:

```typescript
    it('does not print the supplier name or email on the customer copy', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${deliveryNoteId}/html`)
        .set(auth(customer))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).not.toContain(traderCompanyName);
      expect(html).not.toContain(traderEmail);
      expect(html).toContain('معلومات المورد');
    });

    it('still prints the supplier on the trader copy', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${deliveryNoteId}/html`)
        .set(auth(trader))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).toContain(traderCompanyName);
    });
```

Bind `traderCompanyName` and `traderEmail` from the fixture the surrounding describe already creates; if it does not expose them, capture them where the trader fixture is built.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json delivery-notes`
Expected: FAIL — the customer copy contains the supplier name.

- [ ] **Step 3: Write minimal implementation**

Change the signature and thread the audience through both HTML builders:

```typescript
  async generateDeliveryNoteHTML(
    id: string,
    audience: "CUSTOMER" | "INTERNAL" = "INTERNAL",
  ): Promise<string> {
```

At each of the two supplier blocks (lines ~1605 and ~2094), branch. Replace the block with:

```typescript
      ${this.renderSupplierBlock(subOrder.trader, audience, company)}
```

and add the helper to the service:

```typescript
  /**
   * The customer's copy names Montra, never the supplier — a delivery note
   * that carries the supplier's email is a direct disintermediation channel.
   */
  private renderSupplierBlock(
    trader: { companyName?: string | null; user?: { name?: string | null; email?: string | null } | null } | null,
    audience: "CUSTOMER" | "INTERNAL",
    company: { name: string; email?: string | null; phone?: string | null },
  ): string {
    if (audience === "CUSTOMER") {
      return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(company.name)}</strong></p>
          ${company.phone ? `<p class="info-sub"><span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(company.phone)}</span></p>` : ""}
          ${company.email ? `<p class="info-sub">${escapeHtml(company.email)}</p>` : ""}
        </div>
      </div>`;
    }
    if (!trader) {
      return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content"><p class="info-sub">غير متوفر</p></div>
      </div>`;
    }
    return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(trader.companyName || trader.user?.name || "مورد")}</strong></p>
          <p class="info-sub">${escapeHtml(trader.user?.email || "")}</p>
        </div>
      </div>`;
  }
```

Resolve `company` from the settings facade (`contact.*` / `company.*` keys in `backend/src/settings/settings-registry.ts`) at the top of `generateDeliveryNoteHTML`, falling back to `{ name: "Montra" }` when a setting is unset.

In `backend/src/delivery-notes/delivery-notes.controller.ts`, the `@Get(":id/html")` handler passes the audience from the caller's role:

```typescript
    const audience = user.role === 'CUSTOMER' ? 'CUSTOMER' : 'INTERNAL';
    return this.deliveryNotesService.generateDeliveryNoteHTML(id, audience);
```

Update the other call site in `backend/src/sub-orders/sub-orders.controller.ts:380` to pass `'INTERNAL'` explicitly.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json delivery-notes`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/delivery-notes backend/src/sub-orders/sub-orders.controller.ts backend/test/e2e/delivery-notes.e2e-spec.ts
git commit -m "fix(privacy): customer delivery note no longer prints supplier name and email"
```

---

### Task 5: Cabin orders stop naming the manufacturer

**Files:**
- Modify: `backend/src/cabin/cabin-orders.service.ts:43` and `:371`
- Test: `backend/test/e2e/cabin-client.e2e-spec.ts`

**Interfaces:**
- Consumes: `stripSupplierIdentity` from Task 1.
- Produces: customer cabin-order reads carry no `manufacturer`.

- [ ] **Step 1: Write the failing test**

Append to `backend/test/e2e/cabin-client.e2e-spec.ts`:

```typescript
  it('does not name the manufacturer to the customer', async () => {
    const res = await http()
      .get(`${P}/cabin-orders/${cabinOrderId}`)
      .set(auth(customer))
      .expect(200);

    expect(res.body.manufacturer).toBeUndefined();
    expect(res.body.manufacturerId).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(manufacturerCompanyName);
  });
```

Bind `manufacturerCompanyName` from the manufacturer fixture the file already creates.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json cabin-client`
Expected: FAIL — `res.body.manufacturer` is defined.

- [ ] **Step 3: Write minimal implementation**

`ORDER_INCLUDE` at line 43 is shared by customer, manufacturer and admin reads, so leave it alone and strip on the way out instead. In every method that returns a cabin order to a customer (the ones reached by the `CUSTOMER`-role controller routes), wrap the return:

```typescript
    return stripSupplierIdentity(order);
```

Import `stripSupplierIdentity` from `../common/supplier-privacy`. Do **not** strip in the manufacturer-portal or admin methods — they need the identity.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json cabin-client cabin-manufacturer cabin-admin`
Expected: PASS — all three, confirming only the customer view changed.

- [ ] **Step 5: Commit**

```bash
git add backend/src/cabin/cabin-orders.service.ts backend/test/e2e/cabin-client.e2e-spec.ts
git commit -m "feat(privacy): cabin orders drop manufacturer identity for customers"
```

---

### Task 6: Project award stops revealing the supplier

**Files:**
- Modify: `backend/src/projects/project-privacy.ts:36-44, 105-152`
- Modify: `backend/src/projects/projects.service.ts:140-152`
- Test: `backend/test/e2e/bom-privacy.e2e-spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `isProjectRevealed` keeps governing BOM detail and per-line prices; a new `stripAwardedSupplier(project)` removes `assignedTrader` and `projectOrders[].trader` unconditionally.

- [ ] **Step 1: Write the failing test**

In `backend/test/e2e/bom-privacy.e2e-spec.ts`, find the existing post-award assertions that expect the supplier to be revealed and replace them with the inverse:

```typescript
    it('never reveals the awarded supplier, even after award', async () => {
      const { projectId } = await setupQuotedProject();
      await acceptFirstOffer(projectId);

      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      expect(res.body.assignedTrader).toBeUndefined();
      expect(res.body.assignedTraderId).toBeUndefined();
      for (const order of res.body.projectOrders ?? []) {
        expect(order.trader).toBeUndefined();
      }
      expect(JSON.stringify(res.body)).not.toContain('Trader One');
    });

    it('still unlocks BOM detail and per-line prices after award', async () => {
      const { projectId } = await setupQuotedProject();
      await acceptFirstOffer(projectId);

      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      const line = res.body.projectOrders?.[0]?.items?.[0];
      expect(line?.unitPrice).toBeDefined();
      expect(line?.supplierUnitPrice).toBeUndefined();
    });
```

Use whatever company name the file's trader fixture actually creates in place of `'Trader One'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json bom-privacy`
Expected: FAIL — `assignedTrader` is defined post-award.

- [ ] **Step 3: Write minimal implementation**

In `backend/src/projects/project-privacy.ts`, add:

```typescript
/**
 * Remove the awarded supplier from a customer-bound project payload.
 * Unlike the pre-award masking, this applies at every stage: identity never
 * unlocks (2026-09-20 — customers only ever see Montra).
 */
export function stripAwardedSupplier(project: any) {
  if (!project) return project;
  const { assignedTrader, assignedTraderId, ...rest } = project;
  return {
    ...rest,
    projectOrders: (project.projectOrders ?? []).map((order: any) => {
      const { trader, traderId, ...orderRest } = order;
      return orderRest;
    }),
  };
}
```

Update the doc comment at the top of the file: `isProjectRevealed` now unlocks BOM detail and per-line prices only, never identity.

In `backend/src/projects/projects.service.ts`, wrap the `findOne` return:

```typescript
    const revealed = isProjectRevealed(project);
    return stripAwardedSupplier({
      ...project,
      bomItems: revealed
        ? project.bomItems
        : project.bomItems?.map(maskBomItemForClient),
      offers: project.offers?.map((offer) =>
        revealed ? stripInternalOfferCosts(offer) : anonymizeOfferForClient(offer)
      ),
    });
  }
```

Import `stripAwardedSupplier` alongside the existing privacy imports. Apply the same wrap in `projects.service.ts:786` (`getProjectOrders`) and `project-orders.service.ts` wherever a customer reads a project order.

Note: `anonymizeOfferForClient` already nulls identity pre-award, so offers need no further change here — Task 11 removes the customer offer list entirely.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json bom-privacy projects project-orders`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/projects/project-privacy.ts backend/src/projects/projects.service.ts backend/src/projects/project-orders.service.ts backend/test/e2e/bom-privacy.e2e-spec.ts
git commit -m "feat(privacy): awarded supplier is never revealed to the customer"
```

---

### Task 7: The leak sweep

**Files:**
- Modify: `backend/test/e2e/supplier-anonymity.e2e-spec.ts`

**Interfaces:**
- Consumes: Tasks 2-6.
- Produces: the regression test that catches surfaces this plan missed.

- [ ] **Step 1: Write the failing test**

Append a sweep that drives a full customer journey and asserts no seeded supplier name appears anywhere:

```typescript
  describe('full-journey leak sweep', () => {
    /**
     * Every response a customer can receive is captured and scanned for the
     * seeded suppliers' company names. This is the test that catches the
     * surface nobody thought of.
     */
    it('leaks no supplier name on any customer-reachable endpoint', async () => {
      const names = await prisma.traderProfile.findMany({ select: { companyName: true } });
      expect(names.length).toBeGreaterThan(0);

      const captured: Array<{ url: string; body: string }> = [];
      const visit = async (url: string) => {
        const res = await http().get(url).set(auth(customer));
        if (res.status === 200) {
          captured.push({ url, body: JSON.stringify(res.body) });
        }
        return res;
      };

      await visit(`${P}/orders`);
      for (const order of (await visit(`${P}/orders`)).body?.data ?? []) {
        await visit(`${P}/orders/${order.id}`);
      }
      await visit(`${P}/projects`);
      for (const project of (await visit(`${P}/projects`)).body ?? []) {
        await visit(`${P}/projects/${project.id}`);
        await visit(`${P}/projects/${project.id}/orders`);
        await visit(`${P}/projects/${project.id}/quote`);
      }
      await visit(`${P}/cabin-orders`);
      await visit(`${P}/reviews/unreviewed`);

      expect(captured.length).toBeGreaterThan(0);
      const leaks: string[] = [];
      for (const { url, body } of captured) {
        for (const { companyName } of names) {
          if (companyName && body.includes(companyName)) {
            leaks.push(`${url} leaked "${companyName}"`);
          }
        }
      }
      expect(leaks).toEqual([]);
    });
  });
```

Before this `it`, build the fixture data it walks: a customer with one delivered multi-supplier marketplace order, one awarded project, and one cabin order. Reuse the fixture factories in `backend/test/helpers/fixtures.ts` (`createTrader`, `createCategory`, `createSubCategory`, `createItem`, `createListing`) and the project setup pattern from `bom-privacy.e2e-spec.ts`.

- [ ] **Step 2: Run test to verify it fails, then passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json supplier-anonymity`
Expected: on a tree without Tasks 2-6 it lists the leaking URLs; with them applied it PASSES. If it reports a URL this plan never mentioned, that is a real find — fix the endpoint, then note it in the spec's table.

- [ ] **Step 3: Commit**

```bash
git add backend/test/e2e/supplier-anonymity.e2e-spec.ts
git commit -m "test(privacy): full-journey supplier leak sweep"
```

---

# Phase B — The quote lifecycle

### Task 8: `ProjectQuote` model and migration

**Files:**
- Modify: `backend/prisma/schema.prisma` (Project at :476, SupplierOffer at :621, User, ProjectStatus at :163)
- Create: `backend/prisma/migrations/<timestamp>_add_project_quotes/migration.sql` (generated)

**Interfaces:**
- Consumes: nothing.
- Produces: `prisma.projectQuote` with fields `id, projectId, offerId, supplierCost, customerPrice, deliveryDays, status, note, rejectionReason, publishedById, publishedAt`; enum `ProjectQuoteStatus = PUBLISHED | ACCEPTED | REJECTED | SUPERSEDED`.

- [ ] **Step 1: Add the enum and model to the schema**

Add next to `ProjectStatus` (line 163):

```prisma
enum ProjectQuoteStatus {
  PUBLISHED
  ACCEPTED
  REJECTED
  SUPERSEDED
}
```

Add the model after `SupplierOfferItem` (line 672):

```prisma
/// The single Montra-branded quotation shown to the customer. Admin picks the
/// supplier and may set a customer price that differs from the offer's
/// computed markup, so each publish is a row, not a field — re-quoting
/// supersedes rather than edits, keeping the trail.
model ProjectQuote {
  id              String             @id @default(uuid())
  projectId       String
  offerId         String
  supplierCost    Decimal            @db.Decimal(19, 4)
  customerPrice   Decimal            @db.Decimal(19, 4)
  deliveryDays    Int
  status          ProjectQuoteStatus @default(PUBLISHED)
  note            String?            @db.Text
  rejectionReason String?            @db.Text
  publishedById   String
  publishedAt     DateTime           @default(now())

  project     Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  offer       SupplierOffer @relation(fields: [offerId], references: [id])
  publishedBy User          @relation("ProjectQuotePublisher", fields: [publishedById], references: [id])

  @@index([projectId])
  @@index([offerId])
  @@index([publishedById])
  @@map("project_quotes")
}
```

- [ ] **Step 2: Add the three back-relations**

Prisma requires the opposite side of every relation. Add:

- to `model Project` (after `offers SupplierOffer[]`, line 500): `quotes ProjectQuote[]`
- to `model SupplierOffer` (after `items SupplierOfferItem[]`, line 639): `quotes ProjectQuote[]`
- to `model User`: `publishedQuotes ProjectQuote[] @relation("ProjectQuotePublisher")`

- [ ] **Step 3: Generate and apply the migration**

```bash
cd backend && npx prisma migrate dev --name add_project_quotes
```

Expected: a new folder under `backend/prisma/migrations/` and "Your database is now in sync with your schema."

- [ ] **Step 4: Verify the client typechecks**

Run: `cd backend && npx prisma generate && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations
git commit -m "feat(quotes): ProjectQuote model and migration"
```

---

### Task 9: Publish guardrails

**Files:**
- Create: `backend/src/projects/project-quotes.service.ts`
- Create: `backend/src/projects/project-quotes.service.spec.ts`
- Create: `backend/src/projects/dto/publish-quote.dto.ts`

**Interfaces:**
- Consumes: `prisma.projectQuote` from Task 8.
- Produces:
  - `ProjectQuotesService.publish(projectId: string, adminUserId: string, dto: PublishQuoteDto): Promise<ProjectQuote>`
  - `PublishQuoteDto = { offerId: string; customerPrice: number; deliveryDays: number; note?: string; confirmLowMargin?: boolean }`
  - `MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent"` (default `10`)

The publish step is the only place a human types a price, so all four guardrails are tested before any endpoint exists.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/projects/project-quotes.service.spec.ts
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { ProjectQuotesService } from "./project-quotes.service";

/** Minimal Prisma double: only the calls the service makes. */
const makePrisma = (overrides: any = {}) => ({
  project: { findUnique: jest.fn(), update: jest.fn() },
  supplierOffer: { findFirst: jest.fn() },
  projectQuote: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
  systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
  projectOrder: { count: jest.fn().mockResolvedValue(0) },
  $transaction: jest.fn(async (fn: any) => fn(prismaRef)),
  ...overrides,
});
let prismaRef: any;

const CONFIRMED_PROJECT = {
  id: "p-1",
  status: "PENDING_QUOTES",
  bomConfirmedAt: new Date("2026-09-20T00:00:00Z"),
};
const OFFER = { id: "o-1", projectId: "p-1", supplierTotalPrice: 100000, totalPrice: 115000, deliveryEstimateDays: 10 };

describe("ProjectQuotesService.publish", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    prisma.project.findUnique.mockResolvedValue(CONFIRMED_PROJECT);
    prisma.supplierOffer.findFirst.mockResolvedValue(OFFER);
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    prisma.projectQuote.create.mockImplementation(({ data }: any) => ({ id: "q-1", ...data }));
    service = new ProjectQuotesService(prisma);
  });

  it("publishes a quote above the margin floor", async () => {
    const quote = await service.publish("p-1", "admin-1", {
      offerId: "o-1",
      customerPrice: 120000,
      deliveryDays: 12,
    });
    expect(quote.customerPrice).toBe(120000);
    expect(quote.supplierCost).toBe(100000);
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "QUOTED" }) }),
    );
  });

  it("refuses a price below the supplier cost", async () => {
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 99999, deliveryDays: 12 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses a price below the margin floor without confirmation", async () => {
    // floor defaults to 10% → 100000 cost needs >= 110000
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 105000, deliveryDays: 12 }),
    ).rejects.toThrow(/الهامش/);
  });

  it("allows a below-floor price when explicitly confirmed", async () => {
    const quote = await service.publish("p-1", "admin-1", {
      offerId: "o-1",
      customerPrice: 105000,
      deliveryDays: 12,
      confirmLowMargin: true,
    });
    expect(quote.customerPrice).toBe(105000);
  });

  it("reads the margin floor from SystemSetting when present", async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({ key: "project_quote_min_margin_percent", value: "25" });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(/الهامش/);
  });

  it("refuses when the BOM is not confirmed", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, bomConfirmedAt: null });
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses once the project has been awarded", async () => {
    prisma.projectOrder.count.mockResolvedValue(1);
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(ConflictException);
  });

  it("refuses an offer belonging to another project", async () => {
    prisma.supplierOffer.findFirst.mockResolvedValue(null);
    await expect(
      service.publish("p-1", "admin-1", { offerId: "o-other", customerPrice: 120000, deliveryDays: 12 }),
    ).rejects.toThrow(NotFoundException);
  });

  it("supersedes the previous published quote", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-old", status: "PUBLISHED" });
    await service.publish("p-1", "admin-1", { offerId: "o-1", customerPrice: 120000, deliveryDays: 12 });
    expect(prisma.projectQuote.updateMany).toHaveBeenCalledWith({
      where: { projectId: "p-1", status: "PUBLISHED" },
      data: { status: "SUPERSEDED" },
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/projects/project-quotes.service.spec.ts`
Expected: FAIL — "Cannot find module './project-quotes.service'".

- [ ] **Step 3: Write minimal implementation**

```typescript
// backend/src/projects/dto/publish-quote.dto.ts
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from "class-validator";

export class PublishQuoteDto {
  @ApiProperty({ description: "The internal offer this quote fulfils" })
  @IsUUID()
  offerId: string;

  @ApiProperty({ description: "Price shown to the customer, in EGP" })
  @IsNumber()
  @Min(0)
  customerPrice: number;

  @ApiProperty({ description: "Delivery estimate shown to the customer, in days" })
  @IsInt()
  @Min(0)
  deliveryDays: number;

  @ApiPropertyOptional({ description: "Internal note, never shown to the customer" })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: "Acknowledge a margin below the configured floor" })
  @IsOptional()
  @IsBoolean()
  confirmLowMargin?: boolean;
}
```

```typescript
// backend/src/projects/project-quotes.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PublishQuoteDto } from "./dto/publish-quote.dto";

/** Minimum margin Montra will publish without an explicit override, in percent. */
export const MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent";
const DEFAULT_MIN_MARGIN_PERCENT = 10;

@Injectable()
export class ProjectQuotesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Publish the single Montra-branded quotation for a project. Admin has
   * already reviewed the internal offers; this records which supplier wins
   * and at what price the customer sees it.
   */
  async publish(projectId: string, adminUserId: string, dto: PublishQuoteDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException("Project not found");
    }
    if (!project.bomConfirmedAt) {
      throw new BadRequestException("لا يمكن إصدار عرض سعر قبل تأكيد قائمة المكونات");
    }

    const awarded = await this.prisma.projectOrder.count({ where: { projectId } });
    if (awarded > 0) {
      throw new ConflictException("المشروع تم ترسيته بالفعل ولا يمكن تعديل عرض السعر");
    }

    const offer = await this.prisma.supplierOffer.findFirst({
      where: { id: dto.offerId, projectId },
    });
    if (!offer) {
      throw new NotFoundException("Offer not found for this project");
    }

    const supplierCost = Number(offer.supplierTotalPrice ?? 0);
    if (dto.customerPrice < supplierCost) {
      throw new BadRequestException(
        "سعر العميل أقل من تكلفة المورد — المنصة هتخسر في الأوردر ده",
      );
    }

    const floor = await this.minMarginPercent();
    const marginPercent =
      supplierCost > 0 ? ((dto.customerPrice - supplierCost) / supplierCost) * 100 : 100;
    if (marginPercent < floor && !dto.confirmLowMargin) {
      throw new BadRequestException(
        `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${floor}% — أكّد لو ده مقصود`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.projectQuote.updateMany({
        where: { projectId, status: "PUBLISHED" },
        data: { status: "SUPERSEDED" },
      });
      const quote = await tx.projectQuote.create({
        data: {
          projectId,
          offerId: offer.id,
          supplierCost,
          customerPrice: dto.customerPrice,
          deliveryDays: dto.deliveryDays,
          note: dto.note ?? null,
          status: "PUBLISHED",
          publishedById: adminUserId,
        },
      });
      await tx.project.update({ where: { id: projectId }, data: { status: "QUOTED" } });
      return quote;
    });
  }

  /** Margin floor, clamped to [0, 100] so a bad setting cannot block every publish. */
  private async minMarginPercent(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: MIN_MARGIN_SETTING_KEY },
    });
    const raw = setting ? parseFloat(setting.value) : DEFAULT_MIN_MARGIN_PERCENT;
    if (!Number.isFinite(raw)) return DEFAULT_MIN_MARGIN_PERCENT;
    return Math.min(100, Math.max(0, raw));
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/projects/project-quotes.service.spec.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/projects/project-quotes.service.ts backend/src/projects/project-quotes.service.spec.ts backend/src/projects/dto/publish-quote.dto.ts
git commit -m "feat(quotes): publish guardrails for the Montra quotation"
```

---

### Task 10: Accept and reject

**Files:**
- Modify: `backend/src/projects/project-quotes.service.ts`
- Modify: `backend/src/projects/project-quotes.service.spec.ts`
- Create: `backend/src/projects/dto/reject-quote.dto.ts`

**Interfaces:**
- Consumes: `ProjectQuotesService.publish` from Task 9.
- Produces:
  - `getActiveQuote(projectId: string, installerId: string): Promise<CustomerQuoteView | null>` where `CustomerQuoteView = { id, customerPrice, deliveryDays, publishedAt, status }` — **no `supplierCost`, no `offerId`, no `note`**.
  - `reject(projectId: string, installerId: string, reason: string): Promise<ProjectQuote>`

- [ ] **Step 1: Write the failing test**

Append to `project-quotes.service.spec.ts`:

```typescript
describe("ProjectQuotesService.getActiveQuote", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    service = new ProjectQuotesService(prisma);
  });

  it("returns null while no quote has been published", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    expect(await service.getActiveQuote("p-1", "u-1")).toBeNull();
  });

  it("never exposes the supplier cost, offer id or internal note", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    prisma.projectQuote.findFirst.mockResolvedValue({
      id: "q-1",
      projectId: "p-1",
      offerId: "o-1",
      supplierCost: 100000,
      customerPrice: 120000,
      deliveryDays: 12,
      note: "internal only",
      status: "PUBLISHED",
      publishedAt: new Date("2026-09-20T00:00:00Z"),
      publishedById: "admin-1",
    });

    const view = await service.getActiveQuote("p-1", "u-1");
    expect(view).toEqual({
      id: "q-1",
      customerPrice: 120000,
      deliveryDays: 12,
      status: "PUBLISHED",
      publishedAt: new Date("2026-09-20T00:00:00Z"),
    });
  });

  it("refuses to serve another installer's project", async () => {
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "someone-else" });
    await expect(service.getActiveQuote("p-1", "u-1")).rejects.toThrow(NotFoundException);
  });
});

describe("ProjectQuotesService.reject", () => {
  let service: ProjectQuotesService;
  let prisma: any;

  beforeEach(() => {
    prisma = makePrisma();
    prismaRef = prisma;
    prisma.project.findUnique.mockResolvedValue({ ...CONFIRMED_PROJECT, installerId: "u-1" });
    prisma.projectQuote.update = jest.fn().mockImplementation(({ data }: any) => ({ id: "q-1", ...data }));
    service = new ProjectQuotesService(prisma);
  });

  it("marks the quote rejected and returns the project to PENDING_QUOTES", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue({ id: "q-1", status: "PUBLISHED" });
    const rejected = await service.reject("p-1", "u-1", "السعر مرتفع");
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejectionReason).toBe("السعر مرتفع");
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "PENDING_QUOTES" }) }),
    );
  });

  it("refuses when there is no published quote", async () => {
    prisma.projectQuote.findFirst.mockResolvedValue(null);
    await expect(service.reject("p-1", "u-1", "لا")).rejects.toThrow(NotFoundException);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/projects/project-quotes.service.spec.ts`
Expected: FAIL — `service.getActiveQuote is not a function`.

- [ ] **Step 3: Write minimal implementation**

```typescript
// backend/src/projects/dto/reject-quote.dto.ts
import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class RejectQuoteDto {
  @ApiProperty({ description: "Why the customer is turning the quote down" })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}
```

Add to `ProjectQuotesService`:

```typescript
  /** What the customer sees: a Montra price and a date. Nothing else. */
  async getActiveQuote(projectId: string, installerId: string) {
    await this.requireOwnedProject(projectId, installerId);
    const quote = await this.prisma.projectQuote.findFirst({
      where: { projectId, status: { in: ["PUBLISHED", "ACCEPTED"] } },
      orderBy: { publishedAt: "desc" },
    });
    if (!quote) return null;
    return {
      id: quote.id,
      customerPrice: Number(quote.customerPrice),
      deliveryDays: quote.deliveryDays,
      status: quote.status,
      publishedAt: quote.publishedAt,
    };
  }

  async reject(projectId: string, installerId: string, reason: string) {
    await this.requireOwnedProject(projectId, installerId);
    const quote = await this.prisma.projectQuote.findFirst({
      where: { projectId, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
    });
    if (!quote) {
      throw new NotFoundException("No published quote to reject");
    }
    return this.prisma.$transaction(async (tx) => {
      const rejected = await tx.projectQuote.update({
        where: { id: quote.id },
        data: { status: "REJECTED", rejectionReason: reason },
      });
      await tx.project.update({
        where: { id: projectId },
        data: { status: "PENDING_QUOTES" },
      });
      return rejected;
    });
  }

  private async requireOwnedProject(projectId: string, installerId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.installerId !== installerId) {
      // Same 404 either way: existence of another installer's project is not
      // something a caller gets to learn.
      throw new NotFoundException("Project not found");
    }
    return project;
  }
```

Note the `getActiveQuote` return type is the `CustomerQuoteView` named in **Interfaces** — `supplierCost`, `offerId` and `note` are deliberately absent.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/projects/project-quotes.service.spec.ts`
Expected: PASS, 14 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/projects/project-quotes.service.ts backend/src/projects/project-quotes.service.spec.ts backend/src/projects/dto/reject-quote.dto.ts
git commit -m "feat(quotes): customer quote view, accept and reject"
```

---

### Task 11: Wire the endpoints

**Files:**
- Create: `backend/src/admin/admin-project-quotes.controller.ts`
- Modify: `backend/src/projects/projects.controller.ts:88-93, 143-151`
- Modify: `backend/src/projects/projects.module.ts`, `backend/src/admin/admin.module.ts`
- Modify: `backend/src/projects/offers.service.ts:449` (admin offer list gains margin)

**Interfaces:**
- Consumes: `ProjectQuotesService` from Tasks 9-10.
- Produces:
  - `GET /admin/projects/:id/offers` → `Array<{ ...offer, supplier, supplierTotalPrice, suggestedMarginPercent }>`
  - `POST /admin/projects/:id/quote` (body `PublishQuoteDto`)
  - `GET /projects/:id/quote`, `POST /projects/:id/quote/accept`, `POST /projects/:id/quote/reject` (body `RejectQuoteDto`)
  - `GET /projects/:id/offers` → 403 for non-admin.

- [ ] **Step 1: Write the failing test**

Create `backend/test/e2e/project-quotes.e2e-spec.ts`, modelled on `bom-privacy.e2e-spec.ts` for setup:

```typescript
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Project quotations (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;
  let projectId: string;

  const http = () => request(app.getHttpServer());

  /**
   * Create a project, add two BOM lines, and confirm the BOM. Offers now
   * generate automatically on confirm (Task 12), so this is the whole setup.
   */
  const setupConfirmedProject = async (): Promise<string> => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send({
        name: 'Quote project',
        buildingsCount: 1,
        floorsPerBuilding: 6,
        elevatorsCount: 1,
        spec: {
          capacityKg: 630,
          speedMps: 1.0,
          stops: 6,
          doorType: 'AUTOMATIC',
          machineType: 'GEARLESS',
          controlType: 'MICROPROCESSOR',
        },
      })
      .expect(201);
    const id = created.body.id;

    for (const [itemId, role] of [
      [itemDoorId, 'Landing Door'],
      [itemMachineId, 'Machine'],
    ] as const) {
      await http()
        .post(`${P}/projects/${id}/bom-items`)
        .set(auth(customer))
        .send({ itemId, quantity: 2, unit: 'PCS', productRole: role })
        .expect(201);
    }

    await http().post(`${P}/projects/${id}/confirm-bom`).set(auth(customer)).expect(201);
    return id;
  };

  it('hides the internal offer list from the customer', async () => {
    await http().get(`${P}/projects/${projectId}/offers`).set(auth(customer)).expect(403);
  });

  it('serves the internal offers with cost and margin to admin', async () => {
    const res = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);

    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].supplier.companyName).toBeDefined();
    expect(res.body[0].supplierTotalPrice).toBeDefined();
    expect(res.body[0].suggestedMarginPercent).toBeDefined();
  });

  it('shows the customer nothing until admin publishes', async () => {
    const res = await http().get(`${P}/projects/${projectId}/quote`).set(auth(customer)).expect(200);
    expect(res.body).toEqual({});
  });

  it('publishes one Montra quote the customer can accept', async () => {
    const offers = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);
    const offer = offers.body[0];

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({
        offerId: offer.id,
        customerPrice: Number(offer.supplierTotalPrice) * 1.3,
        deliveryDays: 12,
      })
      .expect(201);

    const quote = await http()
      .get(`${P}/projects/${projectId}/quote`)
      .set(auth(customer))
      .expect(200);

    expect(quote.body.customerPrice).toBeDefined();
    expect(quote.body.supplierCost).toBeUndefined();
    expect(quote.body.offerId).toBeUndefined();

    await http().post(`${P}/projects/${projectId}/quote/accept`).set(auth(customer)).expect(201);

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    expect(project?.status).toBe('ORDERED');
  });

  it('lets the customer reject and admin re-quote', async () => {
    const offers = await http().get(`${P}/admin/projects/${projectId}/offers`).set(auth(admin));
    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({ offerId: offers.body[0].id, customerPrice: 999999, deliveryDays: 20 })
      .expect(201);

    await http()
      .post(`${P}/projects/${projectId}/quote/reject`)
      .set(auth(customer))
      .send({ reason: 'السعر مرتفع' })
      .expect(201);

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    expect(project?.status).toBe('PENDING_QUOTES');

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({ offerId: offers.body[0].id, customerPrice: 500000, deliveryDays: 20 })
      .expect(201);

    const quotes = await prisma.projectQuote.findMany({ where: { projectId } });
    expect(quotes.map((q) => q.status).sort()).toEqual(['PUBLISHED', 'REJECTED']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json project-quotes`
Expected: FAIL — 404 on the admin quote route.

- [ ] **Step 3: Write minimal implementation**

Create the admin controller:

```typescript
// backend/src/admin/admin-project-quotes.controller.ts
import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { OffersService } from "../projects/offers.service";
import { ProjectQuotesService } from "../projects/project-quotes.service";
import { PublishQuoteDto } from "../projects/dto/publish-quote.dto";

@ApiTags("admin/projects")
@Controller("admin/projects")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminProjectQuotesController {
  constructor(
    private readonly offersService: OffersService,
    private readonly quotesService: ProjectQuotesService,
  ) {}

  @Get(":id/offers")
  @ApiOperation({ summary: "Internal offers with supplier identity, cost and margin (admin)" })
  getOffers(@Param("id") id: string, @CurrentUser() user: any) {
    return this.offersService.getOffers(id, user.id, "ADMIN");
  }

  @Post(":id/quote")
  @ApiOperation({ summary: "Publish the Montra quotation to the customer (admin)" })
  publish(@Param("id") id: string, @CurrentUser() user: any, @Body() dto: PublishQuoteDto) {
    return this.quotesService.publish(id, user.id, dto);
  }
}
```

Register it in `backend/src/admin/admin.module.ts` (`controllers`) and import the `ProjectsModule`, exporting `OffersService` and `ProjectQuotesService` from `backend/src/projects/projects.module.ts`.

In `backend/src/projects/offers.service.ts`, the admin branch at line 449 returns offers unmasked; add the derived margin there:

```typescript
      const withMargin = offers.map((offer) => {
        const cost = Number(offer.supplierTotalPrice ?? 0);
        const price = Number(offer.totalPrice ?? 0);
        return {
          ...offer,
          suggestedMarginPercent: cost > 0 ? ((price - cost) / cost) * 100 : 0,
        };
      });
      return userRole === "ADMIN" ? withMargin : offers.map(anonymizeOfferForClient);
```

In `backend/src/projects/projects.controller.ts`, change the customer offers route (line 88) to admin-only by deleting it — admin reads via the new controller — and add the three customer quote routes:

```typescript
  @Get(':id/quote')
  @ApiOperation({ summary: 'The Montra quotation for this project, or null' })
  async getQuote(@Param('id') id: string, @CurrentUser() user: any) {
    return (await this.projectQuotesService.getActiveQuote(id, user.id)) ?? {};
  }

  @Post(':id/quote/accept')
  @ApiOperation({ summary: 'Accept the Montra quotation' })
  acceptQuote(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.acceptOffer(id, user.id);
  }

  @Post(':id/quote/reject')
  @ApiOperation({ summary: 'Reject the Montra quotation' })
  rejectQuote(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: RejectQuoteDto) {
    return this.projectQuotesService.reject(id, user.id, dto.reason);
  }
```

Inject `ProjectQuotesService` into the controller's constructor.

- [ ] **Step 4: Rewire `acceptOffer` to resolve the published quote**

`ProjectsService.acceptOffer(projectId, installerId, offerId)` becomes `acceptOffer(projectId, installerId)`. At the top of the method, replace the caller-supplied `offerId` with a lookup, keeping every downstream line and the existing transaction/race guard intact:

```typescript
  async acceptOffer(projectId: string, installerId: string) {
    // The customer accepts Montra's published quotation; which supplier sits
    // behind it was decided by admin (2026-09-20).
    const publishedQuote = await this.prisma.projectQuote.findFirst({
      where: { projectId, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
    });
    if (!publishedQuote) {
      throw new BadRequestException("لا يوجد عرض سعر منشور لهذا المشروع");
    }
    const offerId = publishedQuote.offerId;
    // ... existing body unchanged from here
```

Inside the same transaction that awards the project, mark the quote accepted:

```typescript
        await tx.projectQuote.update({
          where: { id: publishedQuote.id },
          data: { status: "ACCEPTED" },
        });
```

Delete the old `@Post(':id/accept-offer')` body parameter (`AcceptOfferDto`) from the controller and keep the route, now calling `acceptOffer(id, user.id)`.

Update `backend/src/projects/projects.accept-offer.race.spec.ts` to seed a `PUBLISHED` `ProjectQuote` in its fixture and call `acceptOffer` with two arguments. The race assertions themselves must not change — they are the point of the test.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && npx jest src/projects && npx jest --config ./test/jest-e2e.json project-quotes projects project-orders bom-privacy`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/admin/admin-project-quotes.controller.ts backend/src/admin/admin.module.ts backend/src/projects backend/test/e2e/project-quotes.e2e-spec.ts
git commit -m "feat(quotes): admin publishes, customer accepts or rejects"
```

---

### Task 12: Offers generate on BOM confirm

**Files:**
- Modify: `backend/src/projects/projects.service.ts:418-441` (`confirmBom`)
- Modify: `backend/src/projects/projects.controller.ts:81-87` (`generate-offers` becomes admin-only)
- Test: `backend/test/e2e/project-quotes.e2e-spec.ts`

**Interfaces:**
- Consumes: `OffersService.generateOffers` (existing).
- Produces: `confirmBom` sets `status: 'PENDING_QUOTES'` and generates offers internally.

- [ ] **Step 1: Write the failing test**

Append to `backend/test/e2e/project-quotes.e2e-spec.ts`:

```typescript
  it('moves to PENDING_QUOTES and generates offers internally on BOM confirm', async () => {
    const id = await setupConfirmedProject();

    const project = await prisma.project.findUnique({ where: { id } });
    expect(project?.status).toBe('PENDING_QUOTES');

    const offers = await prisma.supplierOffer.findMany({ where: { projectId: id } });
    expect(offers.length).toBeGreaterThan(0);
  });

  it('does not let a customer trigger offer generation', async () => {
    const id = await setupConfirmedProject();
    await http().post(`${P}/projects/${id}/generate-offers`).set(auth(customer)).expect(403);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json project-quotes`
Expected: FAIL — status is `DRAFT` and no offers exist.

- [ ] **Step 3: Write minimal implementation**

In `confirmBom`, replace the single `update` with:

```typescript
    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: { bomConfirmedAt: new Date(), status: "PENDING_QUOTES" },
    });

    // Offers are Montra's internal working material — generated here, never
    // shown to the customer, who waits for one published quotation instead.
    try {
      await this.offersService.generateOffers(projectId, installerId);
    } catch (err) {
      // A project with no matching supplier is a normal state: it sits in
      // PENDING_QUOTES for admin to handle by hand.
      this.logger.warn(`Offer generation failed for project ${projectId}: ${err}`);
    }

    return updated;
```

Inject `OffersService` into `ProjectsService` (watch for a circular import — if `OffersService` already imports `ProjectsService`, use `@Inject(forwardRef(() => OffersService))`). Add a `private readonly logger = new Logger(ProjectsService.name);` if the class has none.

In `projects.controller.ts`, add `@Roles('ADMIN')` to the `@Post(':id/generate-offers')` route and ensure `RolesGuard` is in the controller's `@UseGuards`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest --config ./test/jest-e2e.json project-quotes projects bom-privacy`
Expected: PASS. `bom-privacy.e2e-spec.ts` calls `generate-offers` as the customer in its setup helper — update that helper to call it as admin, or to rely on the automatic generation.

- [ ] **Step 5: Commit**

```bash
git add backend/src/projects/projects.service.ts backend/src/projects/projects.controller.ts backend/test/e2e
git commit -m "feat(quotes): confirming the BOM generates offers internally"
```

---

### Task 13: Backfill in-flight projects

**Files:**
- Create: `backend/prisma/migrations/<timestamp>_backfill_pending_quotes/migration.sql`

**Interfaces:**
- Consumes: Task 8's schema.
- Produces: no project is stranded showing an empty quote card after deploy.

- [ ] **Step 1: Write the migration**

```bash
cd backend && npx prisma migrate dev --create-only --name backfill_pending_quotes
```

Then write into the generated `migration.sql`:

```sql
-- Projects awaiting a decision were 'QUOTED' under the old model, where
-- 'QUOTED' meant "offers exist, customer picks". Under the new model 'QUOTED'
-- means "Montra published a quotation", and none of these have one — they
-- would show their owner an empty quote card. Move them back into admin's
-- queue. Projects already awarded (they have a project_order) are untouched.
UPDATE projects p
SET p.status = 'PENDING_QUOTES'
WHERE p.status = 'QUOTED'
  AND NOT EXISTS (SELECT 1 FROM project_orders po WHERE po.projectId = p.id);
```

Confirm the real column and table names first:
Run: `cd backend && grep -n "@@map" backend/prisma/schema.prisma | grep -i "project"`
and adjust `project_orders` / `projectId` to match exactly.

- [ ] **Step 2: Apply and verify**

```bash
cd backend && npx prisma migrate dev
```

Expected: applies cleanly. Then verify no stranded rows remain:

```bash
cd backend && npx prisma studio
```

or query directly: every `projects` row with `status = 'QUOTED'` must have a matching `project_quotes` row with `status IN ('PUBLISHED','ACCEPTED')`.

- [ ] **Step 3: Commit**

```bash
git add backend/prisma/migrations
git commit -m "chore(quotes): return in-flight projects to the admin queue"
```

---

### Task 14: Full lifecycle e2e

**Files:**
- Modify: `backend/test/e2e/project-quotes.e2e-spec.ts`

**Interfaces:**
- Consumes: Tasks 8-13.
- Produces: the regression test for the whole flow.

- [ ] **Step 1: Write the test**

```typescript
  it('walks the whole lifecycle: confirm → publish → reject → re-quote → accept', async () => {
    const id = await setupConfirmedProject();
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('PENDING_QUOTES');

    const offers = await http().get(`${P}/admin/projects/${id}/offers`).set(auth(admin)).expect(200);
    const offerId = offers.body[0].id;
    const cost = Number(offers.body[0].supplierTotalPrice);

    // too cheap → refused
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: cost - 1, deliveryDays: 10 })
      .expect(400);

    // below the margin floor without confirmation → refused
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: cost * 1.01, deliveryDays: 10 })
      .expect(400);

    // published
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: cost * 1.4, deliveryDays: 10 })
      .expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('QUOTED');

    // rejected → back to the queue
    await http()
      .post(`${P}/projects/${id}/quote/reject`)
      .set(auth(customer))
      .send({ reason: 'غالي' })
      .expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('PENDING_QUOTES');

    // re-quoted and accepted
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: cost * 1.2, deliveryDays: 14 })
      .expect(201);
    await http().post(`${P}/projects/${id}/quote/accept`).set(auth(customer)).expect(201);

    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('ORDERED');
    const quotes = await prisma.projectQuote.findMany({ where: { projectId: id } });
    expect(quotes.filter((q) => q.status === 'ACCEPTED')).toHaveLength(1);

    // publishing after award is refused
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: cost * 1.5, deliveryDays: 14 })
      .expect(409);
  });
```

- [ ] **Step 2: Run it**

Run: `cd backend && npx jest --config ./test/jest-e2e.json project-quotes`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add backend/test/e2e/project-quotes.e2e-spec.ts
git commit -m "test(quotes): full quotation lifecycle"
```

---

# Phase C — Reviews and the client apps

### Task 15: One Montra review per order

**Files:**
- Modify: `backend/src/reviews/reviews.service.ts:9-90, 120-170`
- Modify: `backend/src/reviews/dto/create-review.dto.ts`
- Test: `backend/test/e2e/reviews.e2e-spec.ts`

**Interfaces:**
- Consumes: `stripSupplierIdentity` from Task 1.
- Produces: `POST /reviews` accepts `{ orderId, rating, comment? }` with **no `traderId`**; the service writes one `Review` row per fulfilling trader. `GET /reviews/reviewable-orders` returns orders with no trader identity.

A customer-supplied `traderId` is itself an identity leak — the client would have to know trader ids to send one. It goes.

- [ ] **Step 1: Write the failing test**

Append to `backend/test/e2e/reviews.e2e-spec.ts`:

```typescript
  describe('Montra-branded reviews', () => {
    it('fans one submitted rating out to every fulfilling supplier', async () => {
      // deliveredOrderId has two sub-orders, with traderA and traderB
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer))
        .send({ orderId: deliveredOrderId, rating: 4, comment: 'خدمة ممتازة' })
        .expect(201);

      const reviews = await prisma.review.findMany({ where: { orderId: deliveredOrderId } });
      expect(reviews).toHaveLength(2);
      expect(reviews.map((r) => r.traderId).sort()).toEqual([traderAId, traderBId].sort());
      expect(reviews.every((r) => r.rating === 4)).toBe(true);

      const traderA = await prisma.traderProfile.findUnique({ where: { id: traderAId } });
      expect(Number(traderA?.rating)).toBeGreaterThan(0);
    });

    it('ignores a client-supplied traderId', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer))
        .send({ orderId: deliveredOrderId, rating: 5, traderId: traderAId })
        .expect(400); // already reviewed, or 201 then still 2 rows — never 1 targeted row
    });

    it('does not name any supplier in reviewable-orders', async () => {
      const res = await http()
        .get(`${P}/reviews/reviewable-orders`)
        .set(auth(customer))
        .expect(200);

      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderACompanyName);
      expect(body).not.toContain('companyName');
    });
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest --config ./test/jest-e2e.json reviews`
Expected: FAIL — only one review row is written.

- [ ] **Step 3: Write minimal implementation**

Remove the `traderId` property from `CreateReviewDto` entirely.

Rewrite the order branch of `ReviewsService.create`:

```typescript
  async create(userId: string, dto: CreateReviewDto) {
    if (dto.orderId) {
      const order = await this.prisma.order.findUnique({
        where: { id: dto.orderId },
        include: { subOrders: { select: { traderId: true } } },
      });
      if (!order) throw new NotFoundException("Order not found");
      if (order.userId !== userId) {
        throw new BadRequestException("You can only review your own orders");
      }
      if (order.status !== "DELIVERED") {
        throw new BadRequestException("You can only review delivered orders");
      }

      const existing = await this.prisma.review.findFirst({
        where: { userId, orderId: dto.orderId },
      });
      if (existing) {
        throw new BadRequestException("لقد قيّمت هذا الطلب بالفعل");
      }

      // The customer rates one Montra experience; the score lands on every
      // supplier that fulfilled part of the order, because that rating is
      // now an internal signal admin uses when awarding.
      const traderIds = Array.from(
        new Set(order.subOrders.map((so) => so.traderId).filter((id): id is string => !!id)),
      );

      const created = await this.prisma.$transaction(
        traderIds.map((traderId) =>
          this.prisma.review.create({
            data: {
              userId,
              orderId: dto.orderId,
              traderId,
              rating: dto.rating,
              comment: dto.comment ?? null,
            },
          }),
        ),
      );
      for (const traderId of traderIds) {
        await this.updateTraderRating(traderId);
      }
      return stripSupplierIdentity(created[0] ?? null);
    }

    // ... existing item-review path unchanged
  }
```

Import `stripSupplierIdentity` from `../common/supplier-privacy`.

In `getUnreviewed` (line ~130), the per-trader grouping collapses to per-order: an order is reviewable when it is `DELIVERED` and has no `Review` row for this user. Return the order with `stripSupplierIdentity` applied, and drop `unreviewedTraders` from the payload.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/reviews && npx jest --config ./test/jest-e2e.json reviews supplier-anonymity`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/reviews backend/test/e2e/reviews.e2e-spec.ts
git commit -m "feat(privacy): one Montra review per order, scored per supplier internally"
```

---

### Task 16: Delete the supplier directory from the storefront

**Files:**
- Modify: `frontend-client/components/home/HomeContent.tsx:53, 66, 688-786`
- Modify: `frontend-client/app/page.tsx:45, 64, 72, 86`
- Modify: `frontend-client/lib/i18n/translations.ts:142-146` (and the English block's matching `suppliers` key)

**Interfaces:**
- Consumes: nothing.
- Produces: `HomeContent` no longer accepts a `featuredTraders` prop.

This is the part of the request that ships as a pure deletion.

- [ ] **Step 1: Delete the section**

Remove the whole `{featuredTraders.length > 0 && ( ... )}` block — the `TRUSTED SUPPLIERS` section, `HomeContent.tsx:688-786`. Remove `featuredTraders: TraderProfile[];` from the props interface (line 53) and `featuredTraders,` from the destructured parameters (line 66). Remove the now-unused `TraderProfile` import and any icon import (`BadgeCheck`, `Star`) that no other section uses — let `tsc` tell you which.

- [ ] **Step 2: Stop fetching the directory**

In `frontend-client/app/page.tsx`, delete the `safeFetch<TraderProfile[]>("/traders?sortBy=rating&limit=6", [])` entry (line 64) from the parallel fetch, the `featuredTraders` mapping (line 72), and the `featuredTraders={data.featuredTraders}` prop (line 86). Adjust the destructuring of the `Promise.all` result so the remaining responses still line up — an off-by-one here silently swaps two sections' data.

Update the comment at line 45 that names `/traders` as an example.

- [ ] **Step 3: Remove the strings**

In `frontend-client/lib/i18n/translations.ts`, delete the `suppliers: { badge, title, description, specialized }` block at lines 142-146 and its English counterpart. Leave `home.stats.suppliers` and the generic `hero2.trustVerified` / `benefits.verified` copy alone — they advertise vetting without naming anyone, which is still true.

- [ ] **Step 4: Verify**

Run: `cd frontend-client && npx tsc --noEmit && npm run build`
Expected: no type errors; the build succeeds.

Run: `grep -rn "featuredTraders\|home.suppliers" frontend-client`
Expected: no matches.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/components/home/HomeContent.tsx frontend-client/app/page.tsx frontend-client/lib/i18n/translations.ts
git commit -m "feat(home): remove the trusted-suppliers directory"
```

---

### Task 17: The customer quote card

**Files:**
- Create: `frontend-client/components/projects/QuoteCard.tsx`
- Modify: `frontend-client/app/projects/[id]/page.tsx:63-69, 81, 388-540`
- Modify: `frontend-client/lib/i18n/translations.ts` (new `projectDetails.quote` block)
- Modify: `frontend-client/lib/api/client.ts` (quote methods)

**Interfaces:**
- Consumes: `GET /projects/:id/quote`, `POST /projects/:id/quote/accept`, `POST /projects/:id/quote/reject` from Task 11.
- Produces: `<QuoteCard project={project} quote={quote} onAccept={} onReject={} />` with three states.

- [ ] **Step 1: Add the strings**

In the Arabic block of `translations.ts`, under `projectDetails`:

```typescript
      quote: {
        preparingTitle: 'جاري تجهيز عرض السعر',
        preparingBody: 'فريق Montra بيراجع المتاح ويجهّزلك أفضل عرض. هنبعتلك إشعار أول ما يجهز.',
        offeredBadge: 'عرض سعر Montra',
        offeredTitle: 'عرض السعر جاهز',
        priceLabel: 'الإجمالي',
        deliveryLabel: 'مدة التوريد',
        deliveryDays: 'يوم',
        acceptBtn: 'قبول العرض',
        rejectBtn: 'رفض',
        rejectTitle: 'رفض عرض السعر',
        rejectPrompt: 'قولنا السبب عشان نقدر نجهّزلك عرض أنسب.',
        rejectConfirm: 'إرسال',
        acceptedTitle: 'تم قبول العرض',
        acceptedBody: 'طلبك دخل التنفيذ. تقدر تتابع حالته من صفحة الطلب.',
        viewOrderBtn: 'تفاصيل الطلب',
      },
```

Mirror it in the English block.

- [ ] **Step 2: Build the component**

```tsx
// frontend-client/components/projects/QuoteCard.tsx
"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface MontraQuote {
  id: string;
  customerPrice: number;
  deliveryDays: number;
  status: "PUBLISHED" | "ACCEPTED";
  publishedAt: string;
}

interface QuoteCardProps {
  quote: MontraQuote | null;
  /** Localised strings from t.projectDetails.quote */
  t: Record<string, string>;
  formatPrice: (value: number) => string;
  onAccept: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
  orderHref?: string;
}

/**
 * The customer's single view of pricing: one Montra quotation. Which supplier
 * sits behind it is Montra's decision and is never shown here.
 */
export function QuoteCard({ quote, t, formatPrice, onAccept, onReject, orderHref }: QuoteCardProps) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  if (!quote) {
    return (
      <Card className="p-6">
        <h3 className="text-base font-semibold">{t.preparingTitle}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t.preparingBody}</p>
      </Card>
    );
  }

  if (quote.status === "ACCEPTED") {
    return (
      <Card className="p-6">
        <h3 className="text-base font-semibold">{t.acceptedTitle}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t.acceptedBody}</p>
        {orderHref && (
          <Button className="mt-4" asChild>
            <a href={orderHref}>{t.viewOrderBtn}</a>
          </Button>
        )}
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <Badge variant="secondary">{t.offeredBadge}</Badge>
      <h3 className="mt-3 text-base font-semibold">{t.offeredTitle}</h3>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{t.priceLabel}</dt>
          <dd className="text-2xl font-bold">{formatPrice(quote.customerPrice)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t.deliveryLabel}</dt>
          <dd className="text-2xl font-bold">
            {quote.deliveryDays} {t.deliveryDays}
          </dd>
        </div>
      </dl>

      {rejecting ? (
        <div className="mt-5 space-y-3">
          <p className="text-sm text-muted-foreground">{t.rejectPrompt}</p>
          <textarea
            className="w-full rounded-lg border border-border bg-surface p-3 text-sm"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            variant="destructive"
            disabled={busy || reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              try {
                await onReject(reason.trim());
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.rejectConfirm}
          </Button>
        </div>
      ) : (
        <div className="mt-5 flex gap-3">
          <Button
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onAccept();
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.acceptBtn}
          </Button>
          <Button variant="outline" size="lg" disabled={busy} onClick={() => setRejecting(true)}>
            {t.rejectBtn}
          </Button>
        </div>
      )}
    </Card>
  );
}
```

- [ ] **Step 3: Swap it into the project page**

In `frontend-client/app/projects/[id]/page.tsx`:
- Delete the `offers` state (line 81) and the `<OfferList />` usage, plus the "Accepted Suppliers" and "Accepted Supplier" cards (lines 388-506) and the supplier lines inside "Project Order Details" (lines 531-537).
- Remove `assignedTrader`, `assignedTraderId` and `trader` from the local `Project` interface (lines 63-69) — the API no longer sends them.
- Fetch the quote alongside the project and render `<QuoteCard />`.

```tsx
  const [quote, setQuote] = useState<MontraQuote | null>(null);

  // A project with no published quote returns {} — treat it as "preparing".
  const loadQuote = useCallback(async () => {
    const res = await apiClient.getProjectQuote(projectId);
    setQuote(res && "id" in res ? (res as MontraQuote) : null);
  }, [projectId]);
```

Add to `frontend-client/lib/api/client.ts`:

```typescript
  async getProjectQuote(projectId: string) {
    const response = await this.client.get(`/projects/${projectId}/quote`);
    return response.data;
  }

  async acceptProjectQuote(projectId: string) {
    const response = await this.client.post(`/projects/${projectId}/quote/accept`);
    return response.data;
  }

  async rejectProjectQuote(projectId: string, reason: string) {
    const response = await this.client.post(`/projects/${projectId}/quote/reject`, { reason });
    return response.data;
  }
```

- [ ] **Step 4: Verify**

Run: `cd frontend-client && npx tsc --noEmit && npm run build`
Expected: clean. `OfferList.tsx` is now referenced only by admin (Task 19) — leave the file in place until then.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/components/projects/QuoteCard.tsx frontend-client/app/projects/[id]/page.tsx frontend-client/lib/api/client.ts frontend-client/lib/i18n/translations.ts
git commit -m "feat(projects): customer sees one Montra quotation"
```

---

### Task 18: Remaining client surfaces

**Files:**
- Modify: `frontend-client/app/orders/[id]/page.tsx:490-505`
- Modify: `frontend-client/app/orders/[id]/review/page.tsx:200-240`
- Modify: `frontend-client/app/project-orders/[id]/page.tsx:44-50, 315-325`
- Modify: `frontend-client/app/cabin-orders/page.tsx:120-132`, `frontend-client/app/cabin-orders/[id]/page.tsx:95-105`
- Modify: `frontend-client/components/projects/PrintProjectTemplate.tsx:640-650`
- Modify: `frontend-client/lib/i18n/translations.ts`

**Interfaces:**
- Consumes: the stripped payloads from Tasks 3, 5, 6, 15.
- Produces: no client surface reads `companyName`.

- [ ] **Step 1: Shipment labels instead of supplier names**

In `app/orders/[id]/page.tsx`, replace `{subOrder.trader.companyName || ...}` with a positional label. Add to `translations.ts` under `orders`: `shipmentLabel: 'الشحنة {n}'` (and `'Shipment {n}'`), then:

```tsx
  {t.orders.shipmentLabel.replace('{n}', String(index + 1))}
```

Remove `trader` from the local sub-order type so `tsc` catches any other read.

- [ ] **Step 2: One Montra review form**

In `app/orders/[id]/review/page.tsx`, delete the trader picker (the `selectedTrader` state and the list it renders at lines ~200-240) and submit `{ orderId, rating, comment }`. Retitle the page with a new string `reviews.montraTitle: 'قيّم تجربتك مع Montra'`.

- [ ] **Step 3: Drop the remaining vendor blocks**

- `app/project-orders/[id]/page.tsx`: delete the `trader` field from the local interface (line 47) and the card rendering it (line 321).
- `app/cabin-orders/page.tsx:127` and `app/cabin-orders/[id]/page.tsx:101`: delete the `manufacturer.companyName` displays and the `manufacturer` field from the local types.
- `components/projects/PrintProjectTemplate.tsx:646`: replace `offer.trader?.companyName || '-'` with the Montra company name from site config.

- [ ] **Step 4: Verify nothing reads an identity field**

Run: `grep -rn "companyName" frontend-client/app frontend-client/components`
Expected: no matches.

Run: `cd frontend-client && npx tsc --noEmit && npm run build`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/app frontend-client/components frontend-client/lib/i18n/translations.ts
git commit -m "feat(privacy): remove remaining supplier names from the storefront"
```

---

### Task 19: Admin offer review and publish

**Files:**
- Create: `frontend-admin/app/dashboard/projects/[id]/offers/page.tsx`
- Modify: `frontend-admin/app/dashboard/projects/[id]/page.tsx` (link to the new screen)
- Modify: `frontend-admin/lib/api` client (add the two admin calls)

**Interfaces:**
- Consumes: `GET /admin/projects/:id/offers`, `POST /admin/projects/:id/quote` from Task 11.
- Produces: the screen where Montra picks the supplier.

- [ ] **Step 1: Build the screen**

A table of the internal offers — rank, supplier company name, coverage, delivery estimate, `supplierTotalPrice` (cost), `totalPrice` (computed markup) and `suggestedMarginPercent` — with a radio to select one. Below it, inputs for **سعر العميل** (pre-filled from the selected offer's `totalPrice`) and **مدة التوريد** (pre-filled from `deliveryEstimateDays`), an optional internal note, and a **نشر عرض السعر للعميل** button.

The screen must surface the guardrails rather than letting the server 400 be the first the admin hears of it. That logic is the risky part, so it is spelled out:

```tsx
const MIN_MARGIN_PERCENT = 10; // mirrors project_quote_min_margin_percent

interface AdminOffer {
  id: string;
  rank: number;
  supplier: { id: string; companyName: string } | null;
  supplierTotalPrice: string | number;
  totalPrice: string | number;
  deliveryEstimateDays: number;
  coverageRatio: number;
  suggestedMarginPercent: number;
}

function useQuoteForm(offer: AdminOffer | null) {
  const [customerPrice, setCustomerPrice] = useState<number>(0);
  const [deliveryDays, setDeliveryDays] = useState<number>(0);
  const [confirmLowMargin, setConfirmLowMargin] = useState(false);

  // Re-prime the inputs whenever the admin selects a different offer.
  useEffect(() => {
    if (!offer) return;
    setCustomerPrice(Number(offer.totalPrice));
    setDeliveryDays(offer.deliveryEstimateDays);
    setConfirmLowMargin(false);
  }, [offer?.id]);

  const cost = offer ? Number(offer.supplierTotalPrice) : 0;
  const marginPercent = cost > 0 ? ((customerPrice - cost) / cost) * 100 : 0;
  const belowCost = offer != null && customerPrice < cost;
  const belowFloor = !belowCost && marginPercent < MIN_MARGIN_PERCENT;

  const blockedReason = belowCost
    ? 'سعر العميل أقل من تكلفة المورد'
    : belowFloor && !confirmLowMargin
      ? `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${MIN_MARGIN_PERCENT}%`
      : null;

  return {
    customerPrice, setCustomerPrice,
    deliveryDays, setDeliveryDays,
    confirmLowMargin, setConfirmLowMargin,
    marginPercent, belowCost, belowFloor,
    canPublish: offer != null && deliveryDays >= 0 && blockedReason === null,
    blockedReason,
  };
}

async function publish(projectId: string, offerId: string, form: ReturnType<typeof useQuoteForm>) {
  await adminApi.post(`/admin/projects/${projectId}/quote`, {
    offerId,
    customerPrice: form.customerPrice,
    deliveryDays: form.deliveryDays,
    // Only ever sent when the admin has explicitly ticked the box.
    ...(form.belowFloor && form.confirmLowMargin ? { confirmLowMargin: true } : {}),
  });
}
```

Render `blockedReason` inline next to a disabled publish button, and show the low-margin checkbox (label: **الهامش أقل من الحد الأدنى — أكّد النشر**) only while `belowFloor` is true.

Follow the existing admin table and form patterns in `frontend-admin/app/dashboard/orders/`.

- [ ] **Step 2: Reuse the comparison UI**

`frontend-client/components/projects/OfferList.tsx` already renders a per-line, per-supplier comparison. Port the table body into the admin screen rather than rewriting it, then **delete** `frontend-client/components/projects/OfferList.tsx` — no customer surface may render offers any more.

- [ ] **Step 3: Verify**

Run: `cd frontend-admin && npx tsc --noEmit && npm run build`
Expected: clean.

Run: `grep -rn "OfferList" frontend-client`
Expected: no matches.

- [ ] **Step 4: Commit**

```bash
git add frontend-admin/app/dashboard/projects frontend-admin/lib
git rm frontend-client/components/projects/OfferList.tsx
git commit -m "feat(admin): review internal offers and publish the Montra quotation"
```

---

### Task 20: Playwright journey and full-suite verification

**Files:**
- Create: `e2e/supplier-anonymity.spec.ts` (alongside the existing Playwright specs)

**Interfaces:**
- Consumes: everything above.
- Produces: the browser-level proof.

- [ ] **Step 1: Write the journey**

```typescript
test('a customer never sees a supplier name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('موردون موثوقون')).toHaveCount(0);

  await loginAsCustomer(page);
  await page.goto('/projects/new');
  await page.getByLabel('اسم المشروع').fill('مشروع اختبار');
  await page.getByLabel('عدد المباني').fill('1');
  await page.getByLabel('عدد الأدوار').fill('6');
  await page.getByLabel('عدد المصاعد').fill('1');
  await page.getByRole('button', { name: 'إنشاء المشروع' }).click();

  const projectId = new URL(page.url()).pathname.split('/').pop()!;

  // Two BOM lines, then confirm — offers generate internally on confirm.
  await page.getByRole('button', { name: 'إضافة بند' }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: 'تأكيد قائمة المكونات' }).click();

  await expect(page.getByText('جاري تجهيز عرض السعر')).toBeVisible();

  await publishQuoteAsAdmin(projectId); // API call with an admin token
  await page.reload();
  await expect(page.getByText('عرض سعر Montra')).toBeVisible();
  await page.getByRole('button', { name: 'قبول العرض' }).click();
  await expect(page.getByText('تم قبول العرض')).toBeVisible();
});
```

Follow the login and fixture helpers used by the existing Playwright specs. The selectors above are written from the current page structure — run the spec once and correct any label that does not match the real DOM before treating a failure as a bug in the app.

- [ ] **Step 2: Run the whole suite**

```bash
cd backend && npx jest                                   # unit
cd backend && npx jest --config ./test/jest-e2e.json     # e2e (needs test:db:up)
cd frontend-client && npx tsc --noEmit && npm run build
cd frontend-admin && npx tsc --noEmit && npm run build
cd frontend-trader && npx tsc --noEmit && npm run build
npx playwright test
```

Expected: all green. Record the actual counts — do not claim a number you have not seen printed.

- [ ] **Step 3: Commit**

```bash
git add e2e/supplier-anonymity.spec.ts
git commit -m "test(privacy): browser journey proving no supplier name reaches the customer"
```

---

## Verification checklist

Before calling this done:

- [ ] `grep -rn "companyName" frontend-client/app frontend-client/components` returns nothing.
- [ ] The leak sweep (Task 7) passes and covers orders, projects, project orders, quotes, cabin orders and reviewable orders.
- [ ] `GET /traders` returns 401 anonymously and 403 for a customer.
- [ ] A customer-fetched delivery note contains neither the supplier's name nor their email.
- [ ] Publishing below cost is refused; below the margin floor is refused without `confirmLowMargin`.
- [ ] After the backfill migration, no `projects` row has `status = 'QUOTED'` without a `PUBLISHED`/`ACCEPTED` `project_quotes` row.
- [ ] The trader portal still shows suppliers their own orders — Phase A must not have stripped their own view.

## Known follow-ups (not in this plan)

- Internal supplier performance scoring from operational metrics (on-time, cancellation, return rates) to supplement ratings as the award signal.
- Per-shipment reviews, if one score per order proves too blunt (spec, Part 3).
- `BUSINESS_OVERVIEW.html` needs updating — this changes how the business works, not just the code.
