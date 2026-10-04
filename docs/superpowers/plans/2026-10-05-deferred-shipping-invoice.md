# Deferred Shipping + Separate Shipping Invoice — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Checkout charges products only. At «تم الشحن» the supplier picks a shipment size, and the platform's rate table prices it. The fee is paid to the courier at delivery against a separate, Montra-branded shipping invoice (one per sub-order) that turns PAID on delivery. Bundled with this: a confirmed FULL transfer flips the order invoice to PAID.

**Architecture:**
- `Order.shippingCost` and `SubOrder.shippingCost` stay 0 for new orders, so every existing "customer total" calculation keeps working without shipping.
- The supplier-set fee lives in a new `SubOrder.deliveryFee`. It is added only to `amountToCollectFromCustomer` and to a new `invoiceType = "SHIPPING"` invoice linked by `subOrderId` (with `orderId = null`).
- The shipping cap, its escalation, and order repricing are deleted.

**Tech Stack:** NestJS + Prisma (MySQL) backend, Jest unit + e2e (real MySQL on 3307), Next.js 15 frontends (`frontend-client`, `frontend-trader`, `frontend-admin`).

**Spec:** `docs/superpowers/specs/2026-10-05-deferred-shipping-invoice-design.md`

## Global Constraints

- Shipping money is pass-through: `deliveryFee` must never enter `Order.total`, `adminMargin`, commission records, trader ledger, or platform dues.
- The fee is computed only by `ShippingCostService.calculateClassShippingCost({ destinationSectionId, sourceSectionId, items }, shippingClass)`, using the existing `shipping_class_rates` table. Add no new settings.
- Shipping classes: `"SMALL" | "MEDIUM" | "LARGE" | "VERY_LARGE"`.
- Invoices are VAT-inclusive: back 14% out with `splitVatInclusive`; never add VAT on top.
- Customers never see the supplier: shipping invoices and customer payloads carry no trader identity (`stripSupplierIdentity` applies).
- Customer-facing copy is Egyptian/professional Arabic, with English equivalents where the page is bilingual.
- Old orders are not migrated (pre-launch data is disposable).
- Other Claude sessions edit this repo. Work in a worktree. Stage explicit paths only (never `git add -A`) and check `git diff --cached --name-only` before every commit.
- Backend commands run from `backend/`:
  - unit: `npx jest <path>`
  - e2e: `npm run test:db:up` once, then `npm run test:e2e -- <file>` while iterating. The final run is the full serial `npm run test:e2e`.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Admin ships on the supplier's behalf without a size** (the `admin-status` route, used by ~60 existing tests): the auto-suggested class (weight/volume) is used, a fee is still set and the shipping invoice is still issued. Test is in Task 4.
2. **Supplier re-picks the size after shipping:** the fee and the ISSUED invoice update in place, with no duplicate invoice and the same invoice number. Once DELIVERED, both the re-pick and the admin override are refused. Tests are in Task 6.
3. **Fully prepaid FULL order:** `amountToCollectFromCustomer === deliveryFee`, not 0. A courier who collects nothing is the costliest bug. Test is in Task 5.
4. **Another customer requests someone's shipping invoice** (`orderId = null`, so ownership rests on `invoice.userId`): 403. Test is in Task 7.
5. **Delivery note confirmation path** (`delivery-notes.service.ts` → `updateSubOrderStatus(..., "DELIVERED")`): the shipping invoice also becomes PAID, because it goes through the same method. Test is in Task 5.

---

## File Structure

**Backend — modify**
- `prisma/schema.prisma` — `SubOrder.deliveryFee`, `SubOrder.deliveryFeeSetAt`; `Invoice @@unique([subOrderId, invoiceType])`.
- `src/orders/orders.service.ts`
  - Order creation without shipping; drop `estimateShippingCost`.
  - `releasePaidOrder` syncs invoice status.
  - `findOne` includes the shipping invoice per sub-order.
- `src/orders/orders.controller.ts` — remove `POST /orders/shipping-cost`.
- `src/sub-orders/sub-orders.service.ts`
  - Remove assignment shipping, repricing, the cap, escalation and the total-change notification.
  - Add the fee at SHIPPED, re-pick, admin override, quotes, and invoice PAID on DELIVERED.
- `src/sub-orders/sub-orders.controller.ts` — endpoints for quotes, re-pick, admin override.
- `src/sub-orders/dto/update-suborder-status.dto.ts` — size required when SHIPPED.
- `src/sub-orders/supplier-view.util.ts` — `deliveryFee` in input and view.
- `src/payments/invoice-data.util.ts` — `buildShippingInvoiceData`.
- `src/payments/invoice.service.ts`
  - `upsertShippingInvoice`, `markShippingInvoicePaid`.
  - Render SHIPPING invoices.
  - `getInvoice` includes `subOrder.order.orderNumber`.

**Backend — create**
- `prisma/migrations/20261005120000_deferred_shipping_fee/migration.sql`
- `src/sub-orders/dto/delivery-fee.dto.ts`
- `test/e2e/deferred-shipping.e2e-spec.ts`

**Frontends — modify**
- `frontend-client/app/checkout/page.tsx`, `frontend-client/lib/api/client.ts`, `frontend-client/lib/i18n/translations.ts`
- `frontend-client/app/orders/[id]/page.tsx`, `frontend-client/app/invoice/[id]/page.tsx`, `frontend-client/lib/types/index.ts`
- `frontend-trader/app/dashboard/orders/[id]/page.tsx`, `frontend-trader/lib/api/client.ts`, `frontend-trader/lib/types/*` (wherever `SupplierView`/`ShippingClass` live), `frontend-trader/lib/i18n/*`
- `frontend-admin/app/dashboard/orders/[id]/page.tsx`, `frontend-admin/lib/api/*`

---

### Task 0: Worktree

- [ ] **Step 1:** Use `superpowers:using-git-worktrees` to create branch `feature/deferred-shipping` from `master` in a sibling worktree (e.g. `../elevator-ecommerce-shipping`).
  - Run `npm ci` in `backend/` (and in each frontend before its task).
  - Copy `backend/.env.test` if it isn't tracked.
- [ ] **Step 2:** Baseline from `backend/`:
  - `npx prisma generate && npx tsc --noEmit -p tsconfig.json`
  - `npm run test:db:up`
  - `npm run test:e2e -- test/e2e/prepaid-orders.e2e-spec.ts`
  - Expected: both PASS. Record any pre-existing failures before changing anything.

---

### Task 1: Confirmed FULL transfer marks the order invoice PAID (bug fix)

**Files:**
- Modify: `backend/src/orders/orders.service.ts` (`releasePaidOrder`, ~L1117-1122)
- Test: `backend/test/e2e/prepaid-orders.e2e-spec.ts`

**Interfaces:**
- Consumes: `InvoiceService.updateInvoiceStatusByOrder(orderId)` (existing, `invoice.service.ts:303`).

- [ ] **Step 1: Write the failing test.** Add it inside `describe('Prepaid orders (e2e)')`, after the DEPOSIT test:

```ts
  it('FULL: confirming the transfer flips the customer invoice to PAID with a paid date', async () => {
    const item = await listed(5000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
    expect(placed.status).toBe(201);
    const orderId = placed.body.order.id;

    const before = await prisma.invoice.findFirstOrThrow({ where: { orderId, invoiceType: 'CLIENT' } });
    expect(before.status).toBe('ISSUED');

    await confirmOrderPayment(app, admin, orderId);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.paymentStatus).toBe('PAID');
    const after = await prisma.invoice.findFirstOrThrow({ where: { orderId, invoiceType: 'CLIENT' } });
    expect(after.id).toBe(before.id);
    expect(after.status).toBe('PAID');
    expect(after.paidAt).not.toBeNull();

    const html = await http().get(`${P}/invoices/${after.id}/html`).set(auth(customer)).expect(200);
    expect(html.text).toContain('مدفوعة');
    expect(html.text).not.toContain('غير مدفوعة');
  });

  it('DEPOSIT: confirming only the deposit leaves the invoice unpaid', async () => {
    const item = await listed(5000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
    await confirmOrderPayment(app, admin, placed.body.order.id);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { orderId: placed.body.order.id, invoiceType: 'CLIENT' } });
    expect(inv.status).toBe('ISSUED');
  });
```

Check the HTML route path against `src/payments/invoice.controller.ts`. If the controller differs from `GET /invoices/:id/html`, use the real route.

- [ ] **Step 2: Run it.** `npm run test:e2e -- test/e2e/prepaid-orders.e2e-spec.ts`. Expected: the FULL test FAILS with `expect(after.status).toBe('PAID')` → `"ISSUED"`.

- [ ] **Step 3: Implement.** In `releasePaidOrder`, replace the invoice block with:

```ts
    // Ensure a customer invoice exists, then bring its status in line with the
    // order: the invoice was issued unpaid at checkout, and createInvoiceForOrder
    // returns that existing row untouched.
    try {
      await this.invoiceService.createInvoiceForOrder(orderId);
      await this.invoiceService.updateInvoiceStatusByOrder(orderId);
    } catch (err) {
      this.logger.error(`Failed to issue/sync invoice for paid order ${orderId}:`, err);
    }
```

- [ ] **Step 4: Run it.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.**

```bash
git add backend/src/orders/orders.service.ts backend/test/e2e/prepaid-orders.e2e-spec.ts
git commit -m "fix(invoice): confirmed full transfer marks the customer invoice PAID"
```

---

### Task 2: Schema — delivery fee fields and shipping-invoice uniqueness

**Files:**
- Modify: `backend/prisma/schema.prisma` (model `SubOrder` near `shippingClass`; model `Invoice` uniques)
- Create: `backend/prisma/migrations/20261005120000_deferred_shipping_fee/migration.sql`

**Interfaces:**
- Produces:
  - `SubOrder.deliveryFee: Decimal | null`
  - `SubOrder.deliveryFeeSetAt: Date | null`
  - Prisma compound unique `subOrderId_invoiceType` on `Invoice`.

- [ ] **Step 1: Edit the schema.** In `model SubOrder`, directly under `shippingClass`:

```prisma
  // Supplier-collected shipping fee, priced from the platform rate table when
  // the supplier picks a shipment size. Paid to the courier at delivery on a
  // separate SHIPPING invoice; never part of the order total or platform dues.
  deliveryFee      Decimal?  @db.Decimal(19, 4)
  deliveryFeeSetAt DateTime?
```

In `model Invoice`:
- Change the `invoiceType` comment to `// CLIENT, SUPPLIER_INTERNAL, COMMISSION, SHIPPING`.
- Below `@@unique([orderId, invoiceType])` add:

```prisma
  @@unique([subOrderId, invoiceType])
```

- [ ] **Step 2: Write the migration SQL.**

```sql
-- AlterTable
ALTER TABLE `sub_orders` ADD COLUMN `deliveryFee` DECIMAL(19, 4) NULL,
    ADD COLUMN `deliveryFeeSetAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `invoices_subOrderId_invoiceType_key` ON `invoices`(`subOrderId`, `invoiceType`);
```

Confirm the table names with `grep -n '@@map' prisma/schema.prisma | grep -i "sub_orders\|invoices"`.

- [ ] **Step 3: Verify.** Run `npx prisma validate && npx prisma generate && npx tsc --noEmit -p tsconfig.json`. Expected: no errors.
  - Then check for duplicates. Run against the dev DB, or prod before deploy:

    ```sql
    SELECT subOrderId, invoiceType, COUNT(*) FROM invoices WHERE subOrderId IS NOT NULL GROUP BY 1,2 HAVING COUNT(*)>1;
    ```

  - Expected: 0 rows.
- [ ] **Step 4: Commit.**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/20261005120000_deferred_shipping_fee
git commit -m "feat(db): sub-order delivery fee + one shipping invoice per sub-order"
```

---

### Task 3: Checkout charges products only (backend)

**Files:**
- Modify: `backend/src/orders/orders.service.ts`:
  - L344-383: shipping calc, total, `adminMargin`
  - L502: `shippingCost`
  - L2500-2517: delete `estimateShippingCost`
- Modify: `backend/src/orders/orders.controller.ts` (L216-220: delete the route; drop the now-unused `CalculateShippingCostDto` import)
- Modify: `backend/src/orders/dto/create-order.dto.ts` (L67-70: keep the field so old clients don't 400. Comment: `// Ignored: shipping is priced per shipment after checkout.`)
- Test: `backend/test/e2e/orders.e2e-spec.ts` (~L190-200), `backend/test/e2e/order-total-consistency.e2e-spec.ts`

**Interfaces:**
- Produces: new orders have `shippingCost = 0` and `total = items − loyalty discount`.

- [ ] **Step 1: Rewrite the failing test.** In `orders.e2e-spec.ts`, replace the assertions at ~L195-197 with:

```ts
      // Shipping is no longer charged at checkout: it is priced per shipment
      // when the supplier ships and paid at the door on a separate invoice.
      expect(toNumber(dbOrder.shippingCost)).toBe(0);
      expect(res.body.order.total).toBe(210);
      expect(toNumber(dbOrder.total)).toBe(210);
```

Add a new `it` in the same `describe`:

```ts
    it('POST /orders/shipping-cost is gone (checkout no longer estimates shipping)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/orders/shipping-cost')
        .set(auth(customer))
        .send({ items: [], destinationSectionId: 'x' })
        .expect(404);
    });
```

Use the file's own `customer` actor name and `P` prefix constant.

- [ ] **Step 2: Run it.** `npm run test:e2e -- test/e2e/orders.e2e-spec.ts`. Expected: FAIL (`shippingCost` > 0; the route returns 201/400 instead of 404).

- [ ] **Step 3: Implement in `orders.service.ts`.**
  1. Delete the whole block from `// SECURITY: Never trust a client-supplied shipping cost` through the `catch` that throws «تعذر حساب الشحن». Replace it with:

  ```ts
    // Shipping is not charged at checkout. The supplier picks a shipment size
    // when shipping, the platform rate table prices it, and the customer pays
    // it to the courier on a separate shipping invoice (SubOrder.deliveryFee).
  ```

  2. Change `total = round2(total.plus(calculatedShippingCost));` to `total = round2(total);`.
  3. Change `adminMargin` to `round2(total.minus(totalInternalSupplierPrice))`.
  4. In `tx.order.create`, set `shippingCost: 0,`.
  5. Delete `estimateShippingCost`.
  6. Remove `ShippingCostService` from the constructor/imports only if `tsc` reports it unused.
  7. Run `grep -n "calculatedShippingCost" src/orders/orders.service.ts` and fix any remaining reference, e.g. a response field → `0`.

- [ ] **Step 4: Fix `order-total-consistency.e2e-spec.ts`.** That suite asserts behaviour this plan deletes (repricing at assignment, invoice drag-along, total-change notification).
  - Delete the four `it`s at ~L139, L156, L175 and L202.
  - Keep the two supplier-notification tests (~L222, L237).
  - Add:

```ts
  it('assignment never changes the customer total (shipping is billed separately)', async () => {
    const { order } = await seedOrder({ shippingCost: 0, total: 12700 });
    // assign exactly like the deleted re-pricing test did (reuse its assign call)
    const reloaded = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(toNumber(reloaded.total)).toBe(12700);
    expect(toNumber(reloaded.shippingCost)).toBe(0);
  });
```

  - Copy the assignment call from the deleted L139 test body before deleting it, and keep `seedOrder`'s signature. If `seedOrder` returns the order directly rather than `{ order }`, adjust the destructuring.

- [ ] **Step 5: Run.** `npm run test:e2e -- test/e2e/orders.e2e-spec.ts` then `npm run test:e2e -- test/e2e/order-total-consistency.e2e-spec.ts`. Expected: PASS. (Assignment-time repricing is still in the code until Task 4; the new test passes once Task 4 lands. If it fails here because the old repricing adds shipping, leave it red and note that Task 4 turns it green.)
- [ ] **Step 6: Commit.**

```bash
git add backend/src/orders/orders.service.ts backend/src/orders/orders.controller.ts backend/src/orders/dto/create-order.dto.ts backend/test/e2e/orders.e2e-spec.ts backend/test/e2e/order-total-consistency.e2e-spec.ts
git commit -m "feat(orders): checkout charges products only; drop shipping estimate endpoint"
```

---

### Task 4: Shipping fee at «تم الشحن» + shipping invoice; remove repricing and the cap

**Files:**
- Modify: `backend/src/payments/invoice-data.util.ts` (add `buildShippingInvoiceData`)
- Modify: `backend/src/payments/invoice.service.ts` (add `upsertShippingInvoice`)
- Modify: `backend/src/sub-orders/sub-orders.service.ts`:
  - Assignment ~L1894-1993
  - `updateSubOrderStatus` ~L2889-3055
  - Delete `notifyCustomerOfTotalChange` (~L3165-3200), `capSupplierShippingInTx`, `escalateCappedShippingClass`, `repriceOrderFromSubOrders`, `orderFullyCoveredBySubOrders`, and the `ShippingClassCap` type.
- Modify: `backend/src/sub-orders/dto/update-suborder-status.dto.ts`
- Create test: `backend/test/e2e/deferred-shipping.e2e-spec.ts`
- Unit: `backend/src/payments/invoice-data.util.spec.ts` (create if absent)

**Interfaces:**
- Produces:
  - `buildShippingInvoiceData(input: ShippingInvoiceInput, invoiceNumber: string): ShippingInvoiceData`
  - `InvoiceService.upsertShippingInvoice(subOrderId: string): Promise<Invoice>` — creates, or updates an ISSUED one in place. Throws `BadRequestException` if it is already PAID with a different total.
  - `SubOrdersService.computeDeliveryFee(subOrderId: string, shippingClass?: string): Promise<{ shippingClass: string; deliveryFee: Decimal }>`
  - `SubOrdersService.notifyDeliveryFee(subOrderId: string, invoiceId: string | null): Promise<void>` (best-effort)

- [ ] **Step 1: Unit test for the invoice builder.** Create `src/payments/invoice-data.util.spec.ts`, or append to it if it exists:

```ts
import { buildShippingInvoiceData } from './invoice-data.util';

describe('buildShippingInvoiceData', () => {
  const input = {
    subOrderId: 'so-1',
    userId: 'u-1',
    orderNumber: 'ORD-1',
    deliveryFee: 228,
    shippingAddress: { street: '1 St', city: 'Nasr City', governorate: 'Cairo' },
    user: { id: 'u-1', name: 'Buyer', email: 'b@x.com', phone: '0100' },
  };

  it('is a VAT-inclusive SHIPPING invoice linked by sub-order, not order', () => {
    const d = buildShippingInvoiceData(input, 'INV-2026-000009');
    expect(d).toMatchObject({
      invoiceNumber: 'INV-2026-000009',
      invoiceType: 'SHIPPING',
      orderId: null,
      subOrderId: 'so-1',
      userId: 'u-1',
      total: 228,
      vatPercentage: 14,
      status: 'ISSUED',
      paidAt: null,
      clientName: 'Buyer',
      clientAddress: '1 St, Nasr City, Cairo',
    });
    expect(d.subtotal + d.vatAmount).toBeCloseTo(228, 2);
    expect(d.items).toEqual([{ name: 'مصاريف الشحن', quantity: 1, unitPrice: 228, lineTotal: 228 }]);
    expect(d.notes).toContain('ORD-1');
  });
});
```

- [ ] **Step 2: Run it.** `npx jest src/payments/invoice-data.util.spec.ts`. Expected: FAIL (`buildShippingInvoiceData` is not exported).

- [ ] **Step 3: Implement the builder.** Append to `invoice-data.util.ts`:

```ts
/** What a shipping invoice needs from its sub-order. */
export interface ShippingInvoiceInput {
  subOrderId: string;
  userId: string | null;
  orderNumber: string;
  deliveryFee: number;
  shippingAddress: any;
  user: { id: string; name: string | null; email: string | null; phone: string | null } | null;
}

export interface ShippingInvoiceData {
  invoiceNumber: string;
  invoiceType: "SHIPPING";
  orderId: null;
  subOrderId: string;
  userId: string | null;
  subtotal: number;
  platformFee: number;
  vatAmount: number;
  vatPercentage: number;
  total: number;
  items: InvoiceLineItem[];
  clientName: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  status: "ISSUED";
  issuedAt: Date;
  paidAt: null;
  notes: string;
}

/**
 * Build the separate shipping invoice for one shipment. The fee is paid to the
 * courier at delivery; it is linked by sub-order (orderId stays null so an
 * order can carry one per shipment next to its single CLIENT invoice).
 */
export function buildShippingInvoiceData(
  input: ShippingInvoiceInput,
  invoiceNumber: string
): ShippingInvoiceData {
  const { subtotal, vatAmount, total } = splitVatInclusive(input.deliveryFee, VAT_PERCENTAGE);
  const fee = total.toNumber();
  return {
    invoiceNumber,
    invoiceType: "SHIPPING",
    orderId: null,
    subOrderId: input.subOrderId,
    userId: input.userId,
    subtotal: subtotal.toNumber(),
    platformFee: 0,
    vatAmount: vatAmount.toNumber(),
    vatPercentage: VAT_PERCENTAGE,
    total: fee,
    items: [{ name: "مصاريف الشحن", quantity: 1, unitPrice: fee, lineTotal: fee }],
    clientName: input.user?.name ?? null,
    clientPhone: input.user?.phone ?? null,
    clientAddress: formatAddress(input.shippingAddress),
    status: "ISSUED",
    issuedAt: new Date(),
    paidAt: null,
    notes: `مصاريف شحن الطلب رقم ${input.orderNumber} — تُدفع للمندوب عند الاستلام.`,
  };
}
```

Run the unit test again. Expected: PASS.

- [ ] **Step 4: Write the failing e2e.** Create `test/e2e/deferred-shipping.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { placeConfirmedOrder } from '../helpers/orders.helper';

const P = '/api/v1';

/**
 * Shipping is billed per shipment after checkout (2026-10-05): the supplier
 * picks a size, the platform rate table prices it, and a separate SHIPPING
 * invoice is paid to the courier at delivery. All of it belongs to the
 * supplier — never in the order total, commission or platform dues.
 */
describe('Deferred shipping (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let otherCustomer: TestActor;
  let trader: TestActor;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    otherCustomer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });
  afterAll(async () => { await app.close(); });

  const listed = async (supplierPrice = 3000) => {
    const item = await createItem(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
    return item;
  };
  const placeAndAssign = async (opts = {}) => {
    const item = await listed();
    const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }], opts);
    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
    return { order, sub };
  };
  const shipAsTrader = (subId: string, body: Record<string, unknown>) =>
    http().patch(`${P}/sub-orders/${subId}/status`).set(auth(trader)).send(body);

  it('the supplier must pick a shipment size to ship', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED' }).expect(400);
  });

  it('shipping prices the shipment from the rate table and issues an unpaid shipping invoice', async () => {
    const { order, sub } = await placeAndAssign();
    const totalBefore = Number((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).total);

    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'MEDIUM' }).expect(200);

    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(shipped.shippingClass).toBe('MEDIUM');
    // MEDIUM default range is [500, 1000]; the distance fraction keeps it inside.
    expect(Number(shipped.deliveryFee)).toBeGreaterThanOrEqual(500);
    expect(Number(shipped.deliveryFee)).toBeLessThanOrEqual(1000);
    expect(shipped.deliveryFeeSetAt).not.toBeNull();
    expect(Number(shipped.shippingCost)).toBe(0);

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(after.total)).toBe(totalBefore);
    expect(Number(after.shippingCost)).toBe(0);

    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.orderId).toBeNull();
    expect(inv.userId).toBe(customer.id);
    expect(inv.status).toBe('ISSUED');
    expect(Number(inv.total)).toBe(Number(shipped.deliveryFee));

    const note = await prisma.notification.findFirst({
      where: { userId: customer.id, metadata: { path: '$.reason', equals: 'DELIVERY_FEE_SET' } },
      orderBy: { createdAt: 'desc' },
    });
    expect(note?.message).toContain(String(Number(shipped.deliveryFee)));
  });

  it('admin shipping without a size falls back to the suggested size and still bills shipping', async () => {
    const { sub } = await placeAndAssign();
    await http().post(`${P}/sub-orders/${sub.id}/admin-status`).set(auth(admin)).send({ status: 'SHIPPED' }).expect(201);
    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(shipped.shippingClass).toMatch(/^(SMALL|MEDIUM|LARGE|VERY_LARGE)$/);
    expect(shipped.deliveryFee).not.toBeNull();
    expect(await prisma.invoice.count({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } })).toBe(1);
  });

  it('no shipping-cap escalation exists any more', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'VERY_LARGE' }).expect(200);
    const alerts = await prisma.notification.count({ where: { title: { contains: 'حجم شحنة أعلى من الشحن المقدَّر' } } });
    expect(alerts).toBe(0);
  });
});
```

Check `createActor` returns `.id` (the user id); if the field is named differently, read `test/helpers/auth.helper.ts` and use it. Check the notification `metadata` JSON filter syntax against existing e2e usages (`grep -rn "path: '\$" test/e2e`). If there are none, load the customer's notifications and `.find` on `metadata.reason` in JS.

- [ ] **Step 5: Run it.** `npm run test:e2e -- test/e2e/deferred-shipping.e2e-spec.ts`. Expected: FAIL. The first test returns 200, because the size is optional today; `deliveryFee` is null.

- [ ] **Step 6: Require the size on the trader route.** In `dto/update-suborder-status.dto.ts`:

```ts
import { IsEnum, IsIn, ValidateIf } from "class-validator";
...
  /** Required to ship: the platform rate table prices the shipment by size. */
  @ValidateIf((o) => o.status === SubOrderStatusUpdateEnum.SHIPPED)
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"], { message: "اختار حجم الشحنة" })
  shippingClass?: string;
```

The admin route keeps it optional; the service falls back to the suggested class.

- [ ] **Step 7: `upsertShippingInvoice` in `InvoiceService`.** Add next to `createInvoiceForOrder`:

```ts
  /**
   * Issue — or re-price in place while still unpaid — the SHIPPING invoice of
   * one shipment from its current deliveryFee. Idempotent per sub-order.
   */
  async upsertShippingInvoice(subOrderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: {
        id: true,
        deliveryFee: true,
        order: {
          select: {
            orderNumber: true,
            userId: true,
            shippingAddress: true,
            user: { select: InvoiceService.SAFE_USER_SELECT },
          },
        },
      },
    });
    if (!subOrder) throw new NotFoundException("SubOrder not found");
    if (subOrder.deliveryFee == null) throw new BadRequestException("Shipping fee is not set yet");

    const input = {
      subOrderId,
      userId: subOrder.order.userId,
      orderNumber: subOrder.order.orderNumber,
      deliveryFee: toDecimal(subOrder.deliveryFee).toNumber(),
      shippingAddress: subOrder.order.shippingAddress,
      user: subOrder.order.user,
    };

    const existing = await this.prisma.invoice.findUnique({
      where: { subOrderId_invoiceType: { subOrderId, invoiceType: "SHIPPING" } },
    });
    if (existing) {
      const fresh = buildShippingInvoiceData(input, existing.invoiceNumber);
      if (toDecimal(existing.total).equals(fresh.total)) return existing;
      if (existing.status !== "ISSUED") {
        throw new BadRequestException("Shipping invoice is already settled");
      }
      return this.prisma.invoice.update({
        where: { id: existing.id },
        data: {
          subtotal: fresh.subtotal,
          vatAmount: fresh.vatAmount,
          total: fresh.total,
          items: fresh.items as unknown as Prisma.InputJsonValue,
        },
      });
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const data = buildShippingInvoiceData(input, await this.generateInvoiceNumber());
      try {
        return await this.prisma.invoice.create({
          data: data as unknown as Prisma.InvoiceUncheckedCreateInput,
        });
      } catch (error) {
        const target = (error as any)?.meta?.target;
        const isNumberCollision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002" &&
          String(target).includes("invoiceNumber");
        if (isNumberCollision && attempt < 4) continue;
        // A concurrent call created the same sub-order's invoice first.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return this.prisma.invoice.findUniqueOrThrow({
            where: { subOrderId_invoiceType: { subOrderId, invoiceType: "SHIPPING" } },
          });
        }
        throw error;
      }
    }
    throw new Error("Failed to allocate an invoice number");
  }
```

Imports: `buildShippingInvoiceData` from `./invoice-data.util`; `BadRequestException` from `@nestjs/common`; `toDecimal` from `../common/money.util` (add any that are missing).

- [ ] **Step 8: Compute the fee and notify in `SubOrdersService`.** Add these near the shipping helpers:

```ts
  /**
   * Price one shipment from the platform rate table: the shipment size (the
   * supplier's pick, or the weight/volume suggestion when none is given), the
   * customer's governorate and the distance from the supplier's pickup point.
   */
  async computeDeliveryFee(
    subOrderId: string,
    shippingClass?: string
  ): Promise<{ shippingClass: string; deliveryFee: Decimal }> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: {
        sourceSectionId: true,
        order: { select: { destinationSectionId: true } },
        subOrderItems: { select: { orderItem: { select: { itemId: true, quantity: true } } } },
      },
    });
    if (!subOrder) throw new NotFoundException("SubOrder not found");
    if (!subOrder.order.destinationSectionId) {
      throw new BadRequestException("Destination governorate is required for shipping");
    }
    const result = await this.shippingCostService.calculateClassShippingCost(
      {
        destinationSectionId: subOrder.order.destinationSectionId,
        sourceSectionId: subOrder.sourceSectionId || undefined,
        items: subOrder.subOrderItems
          .filter((l) => l.orderItem.itemId)
          .map((l) => ({ itemId: l.orderItem.itemId!, quantity: l.orderItem.quantity })),
      },
      shippingClass
    );
    return { shippingClass: result.shippingClass, deliveryFee: round2(toDecimal(result.cost)) };
  }

  /** Tell the customer what this shipment's shipping costs. Best-effort. */
  async notifyDeliveryFee(subOrderId: string, invoiceId: string | null): Promise<void> {
    try {
      const so = await this.prisma.subOrder.findUniqueOrThrow({
        where: { id: subOrderId },
        select: { deliveryFee: true, orderId: true, order: { select: { orderNumber: true, userId: true } } },
      });
      if (!so.order.userId || so.deliveryFee == null) return;
      const fee = round2(toDecimal(so.deliveryFee)).toNumber();
      await this.notificationsService.create({
        userId: so.order.userId,
        type: "ORDER_STATUS_CHANGED" as any,
        title: "تم تحديد مصاريف الشحن",
        message: `مصاريف شحن طلبك رقم ${so.order.orderNumber} هي ${fee} ج، وتُدفع للمندوب عند الاستلام بفاتورة منفصلة.`,
        link: invoiceId ? `/invoice/${invoiceId}` : `/orders/${so.orderId}`,
        metadata: { orderId: so.orderId, subOrderId, deliveryFee: fee, reason: "DELIVERY_FEE_SET" },
      });
    } catch (error) {
      this.logger.error(`Delivery-fee notification failed for SubOrder ${subOrderId}: ${(error as Error).message}`);
    }
  }

  /** Issue/refresh the shipping invoice, then tell the customer. Never fails the caller. */
  private async afterDeliveryFeeChanged(subOrderId: string): Promise<void> {
    let invoiceId: string | null = null;
    try {
      invoiceId = (await this.invoiceService.upsertShippingInvoice(subOrderId)).id;
    } catch (error) {
      this.logger.error(`Shipping invoice failed for SubOrder ${subOrderId}: ${(error as Error).message}`);
    }
    await this.notifyDeliveryFee(subOrderId, invoiceId);
  }
```

`round2`, `toDecimal` and `Decimal` are already imported in this file; check with grep.

- [ ] **Step 9: Rewire SHIPPED in `updateSubOrderStatus`.**
  1. Delete the line `if (options?.shippingClass && newStatus !== 'SHIPPED') throw …` and replace it with the same check in Arabic:

  ```ts
    if (options?.shippingClass && newStatus !== "SHIPPED") {
      throw new BadRequestException("حجم الشحنة بيتحدد وقت الشحن بس");
    }
  ```

  2. Replace the `if (newStatus === "SHIPPED") { … }` body with:

  ```ts
    if (newStatus === "SHIPPED") {
      updateData.shippedAt = new Date();
      const fee = await this.computeDeliveryFee(subOrderId, options?.shippingClass);
      updateData.shippingClass = fee.shippingClass;
      updateData.deliveryFee = fee.deliveryFee.toNumber();
      updateData.deliveryFeeSetAt = new Date();
    }
  ```

  3. Delete:
     - the `totalChange` and `shippingCap` declarations;
     - the whole `options?.shippingClass ? await this.prisma.$transaction(…)` branch;
     - the "Finalising the shipment…" notification block;
     - the `if (shippingCap) { … }` call.

     Replace them with:

  ```ts
    const updatedSubOrder = await this.prisma.$transaction((tx) => persist(tx));

    if (newStatus === "SHIPPED") {
      await this.afterDeliveryFeeChanged(subOrderId);
    }
  ```

- [ ] **Step 10: Remove assignment-time shipping.** In the assignment method (~L1894-1993):
  - Delete the `let shippingCost …` calculation block.
  - Delete the `shippingCost:` line from `client.subOrder.update`.
  - Delete the `orderFullyCoveredBySubOrders`/`repriceOrderFromSubOrders` block and its comment.
  - Delete the `let repriced …` declaration and the `await this.notifyCustomerOfTotalChange(subOrder, repriced);` line.
  - Keep the `SELECT … FOR UPDATE` order lock: it still serialises concurrent assignments of siblings.
  - Keep the `sourceSectionId` calculation and its write; `computeDeliveryFee` reads it at ship time.
  - Then delete these methods: `notifyCustomerOfTotalChange`, `capSupplierShippingInTx`, `escalateCappedShippingClass`, `repriceOrderFromSubOrders`, `orderFullyCoveredBySubOrders`, and the `ShippingClassCap` interface/type.
  - Run `grep -n "ShippingClassCap\|repriceOrder\|orderFullyCovered\|notifyCustomerOfTotalChange\|capSupplierShipping\|escalateCapped\|splitVatInclusive\|amountDueOnDelivery" src/sub-orders/sub-orders.service.ts`. Remove dead references and remove imports only when `tsc` flags them unused.
  - Also grep `src/sub-orders/*.spec.ts` for those names, and delete unit tests that only cover the removed methods.

- [ ] **Step 11: Typecheck.** Run `npx tsc --noEmit -p tsconfig.json`. Expected: clean.
- [ ] **Step 12: Run.**
  - `npm run test:e2e -- test/e2e/deferred-shipping.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/order-total-consistency.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/sub-orders.e2e-spec.ts`
  - `npx jest src/sub-orders src/payments`
  - Expected: PASS.
  - The 6 trader-route `SHIPPED` sends in `sub-orders`, `stock-money-invariants`, `order-fulfillment-control`, `supplier-money` and `trader-order-access` now need `shippingClass`. Fix them in Step 13.
- [ ] **Step 13: Fix trader-route ship calls.** Run:

  ```bash
  grep -rn -A3 "sub-orders/.*/status\`" test/e2e | grep -n "SHIPPED"
  ```

  To each `.send({ status: 'SHIPPED' })` on the trader route, add `shippingClass: 'SMALL'`, except tests that assert the 400 for a missing size. Re-run each touched suite. Expected: PASS.
- [ ] **Step 14: Commit.**

```bash
git add backend/src/payments/invoice-data.util.ts backend/src/payments/invoice-data.util.spec.ts backend/src/payments/invoice.service.ts backend/src/sub-orders/sub-orders.service.ts backend/src/sub-orders/dto/update-suborder-status.dto.ts backend/test/e2e/deferred-shipping.e2e-spec.ts <each touched e2e file and sub-orders spec>
git commit -m "feat(shipping): price shipment by size at ship time with a separate shipping invoice; drop cap and repricing"
```

---

### Task 5: The courier collects the shipping fee, and delivery marks the shipping invoice PAID

**Files:**
- Modify: `backend/src/sub-orders/supplier-view.util.ts`
- Modify: `backend/src/sub-orders/sub-orders.service.ts` (DELIVERED branch of `updateSubOrderStatus`)
- Modify: `backend/src/payments/invoice.service.ts` (add `markShippingInvoicePaid`)
- Modify: every `TRADER_SUB_ORDER_INCLUDE`-style select that feeds `computeSupplierView` with a sub-order: `order-details.service.ts:99` and `delivery-notes.service.ts:~992`. Pass `deliveryFee` if those selects are explicit.
- Test: `backend/src/sub-orders/supplier-view.util.spec.ts`, `backend/test/e2e/deferred-shipping.e2e-spec.ts`, `backend/test/e2e/prepaid-orders.e2e-spec.ts` (~L150-160)

**Interfaces:**
- Produces:
  - `SupplierView.deliveryFee: number`
  - `SupplierViewInput.subOrder.deliveryFee?: DecimalLike | null`
  - `InvoiceService.markShippingInvoicePaid(subOrderId: string): Promise<void>`
  - `toTraderSubOrderView` output adds `deliveryFee` and `deliveryFeeSetAt`.

- [ ] **Step 1: Unit tests.** Append to `supplier-view.util.spec.ts`:

```ts
describe('computeSupplierView — shipping fee', () => {
  const order = { paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositAmount: 1000, depositPercent: 1, depositStatus: 'CONFIRMED', total: 1000 };

  it('a fully prepaid order still collects the shipping fee at the door', () => {
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 228 }, order });
    expect(v.amountToCollectFromCustomer).toBe(228);
    expect(v.deliveryFee).toBe(228);
    expect(v.amountOwedToSupplier).toBe(800);
    expect(v.depositHeldByPlatform).toBe(1000);
  });

  it('a deposit order collects the balance plus the shipping fee', () => {
    const dep = { ...order, paymentStatus: 'PENDING', depositAmount: 250, depositPercent: 0.25 };
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 100 }, order: dep });
    expect(v.amountToCollectFromCustomer).toBe(850);
    expect(v.depositHeldByPlatform).toBe(250);
  });

  it('no fee yet → nothing extra', () => {
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800 }, order });
    expect(v.amountToCollectFromCustomer).toBe(0);
    expect(v.deliveryFee).toBe(0);
  });
});
```

- [ ] **Step 2: Run it.** `npx jest src/sub-orders/supplier-view.util.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `supplier-view.util.ts`:
  1. Add `/** Shipping fee the courier collects for this shipment (supplier's money). */ deliveryFee: number;` to `SupplierView`.
  2. Add `/** Supplier-collected shipping fee; never in the deposit maths. */ deliveryFee?: DecimalLike | null;` to `SupplierViewInput.subOrder`.
  3. In `computeSupplierView`:

  ```ts
    const deliveryFee = dec(subOrder.deliveryFee);
    const toCollect = (fullyPrepaid
      ? toDecimal(0)
      : Decimal.max(customerTotal.minus(depositShare), 0)
    ).plus(deliveryFee);

    return {
      amountOwedToSupplier: round2(dec(subOrder.internalPrice)).toNumber(),
      amountToCollectFromCustomer: round2(toCollect).toNumber(),
      depositHeldByPlatform: (fullyPrepaid ? round2(customerTotal) : depositShare).toNumber(),
      deliveryFee: round2(deliveryFee).toNumber(),
    };
  ```

  4. In `toTraderSubOrderView`, add `deliveryFee: subOrder.deliveryFee, deliveryFeeSetAt: subOrder.deliveryFeeSetAt,` after `shippingClass`.

  Run the unit test. Expected: PASS. Run `npx tsc --noEmit -p tsconfig.json`; fix any object literal typed as `SupplierView` (e.g. a default `{…}` in project/cabin views) by adding `deliveryFee: 0`.

- [ ] **Step 4: Failing e2e for delivery.** Append to `deferred-shipping.e2e-spec.ts`:

```ts
  it('fully prepaid: the courier collects exactly the shipping fee; delivery marks the shipping invoice PAID', async () => {
    const { order, sub } = await placeAndAssign({ bankTransferAmount: 'FULL' });
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });

    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeCloseTo(Number(shipped.deliveryFee), 2);
    expect(view.body.supplierView.deliveryFee).toBeCloseTo(Number(shipped.deliveryFee), 2);

    await shipAsTrader(sub.id, { status: 'DELIVERED' }).expect(200);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('PAID');
    expect(inv.paidAt).not.toBeNull();

    // Shipping is the supplier's money: never in the order total or platform dues.
    const done = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(done.shippingCost)).toBe(0);
    const rec = await prisma.commissionRecord.findFirst({ where: { subOrderId: sub.id } });
    if (rec) expect(Number(rec.margin)).toBe(Number(shipped.adminMargin));
  });

  it('delivery confirmed through a delivery note also settles the shipping invoice', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    // Confirm through the delivery-notes flow the same way delivery-notes.e2e-spec.ts does
    // (create the note for this sub-order, then confirm it as admin).
    // … copy the exact two requests from delivery-notes.e2e-spec.ts …
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('PAID');
  });
```

For the second test, open `test/e2e/delivery-notes.e2e-spec.ts`, find the create + confirm requests for a SHIPPED sub-order, and paste them in place of the comment. Don't leave the comment.

Run the suite. Expected: FAIL (the invoice stays `ISSUED`).

- [ ] **Step 5: Implement `markShippingInvoicePaid`.** In `InvoiceService`:

```ts
  /** The courier collected this shipment's shipping fee at delivery. */
  async markShippingInvoicePaid(subOrderId: string): Promise<void> {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { deliveryFee: true } });
    if (!so || so.deliveryFee == null) return;
    const invoice = await this.upsertShippingInvoice(subOrderId);
    if (invoice.status === "PAID") return;
    await this.prisma.invoice.update({ where: { id: invoice.id }, data: { status: "PAID", paidAt: new Date() } });
  }
```

In `updateSubOrderStatus`, right after `const updatedSubOrder = await this.prisma.$transaction(…)` and the SHIPPED hook from Task 4:

```ts
    if (newStatus === "DELIVERED") {
      try {
        await this.invoiceService.markShippingInvoicePaid(subOrderId);
      } catch (error) {
        this.logger.error(`Failed to settle shipping invoice for SubOrder ${subOrderId}:`, error);
      }
    }
```

- [ ] **Step 6: Update the prepaid DEPOSIT test math.** In `prepaid-orders.e2e-spec.ts` (~L150-160), the courier now also collects the fee. Change the expectation to:

```ts
    const fee = Number(deliveredSub.deliveryFee ?? 0);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeCloseTo(
      subOrderCustomerTotal - view.body.supplierView.depositHeldByPlatform + fee,
      2,
    );
```

Apply the same `+ fee` to the order-level equality right after it.

- [ ] **Step 7: Run.**
  - `npx jest src/sub-orders`
  - `npm run test:e2e -- test/e2e/deferred-shipping.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/prepaid-orders.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/supplier-money.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/delivery-notes.e2e-spec.ts`
  - Expected: PASS. Where a test asserts `amountToCollectFromCustomer` on a shipped sub-order, add the sub-order's `deliveryFee` the same way as Step 6.
- [ ] **Step 8: Commit** (explicit paths for every file touched in this task):

```bash
git commit -m "feat(shipping): courier collects the shipping fee; delivery settles the shipping invoice"
```

---

### Task 6: Re-pick size, admin override, and size quotes

**Files:**
- Create: `backend/src/sub-orders/dto/delivery-fee.dto.ts`
- Modify: `backend/src/sub-orders/sub-orders.service.ts`, `backend/src/sub-orders/sub-orders.controller.ts`
- Test: `backend/test/e2e/deferred-shipping.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `GET /sub-orders/:id/shipping-quotes` (TRADER owning the sub-order, or ADMIN) → `{ suggestedClass: ShippingClass; quotes: Array<{ shippingClass: ShippingClass; cost: number }> }`
  - `PATCH /sub-orders/:id/delivery-fee` (TRADER) body `{ shippingClass }` → the updated trader view `{ deliveryFee, shippingClass }`
  - `POST /sub-orders/:id/admin-delivery-fee` (ADMIN) body `{ amount: number; reason: string }` → `{ deliveryFee }`
  - Only allowed while the status is `SHIPPED` or `DELIVERY_FAILED`; otherwise 400 «مصاريف الشحن اتقفلت بعد التسليم» (or «الشحنة لسه ماتشحنتش» before SHIPPED).

- [ ] **Step 1: Failing e2e.** Append:

```ts
  it('quotes every size for the supplier before shipping', async () => {
    const { sub } = await placeAndAssign();
    const res = await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(trader)).expect(200);
    expect(res.body.suggestedClass).toMatch(/^(SMALL|MEDIUM|LARGE|VERY_LARGE)$/);
    expect(res.body.quotes.map((q: any) => q.shippingClass)).toEqual(['SMALL', 'MEDIUM', 'LARGE', 'VERY_LARGE']);
    expect(res.body.quotes.every((q: any) => q.cost >= 0)).toBe(true);
    await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(customer)).expect(403);
  });

  it('re-picking the size re-prices the same unpaid shipping invoice; locked after delivery', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const first = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });

    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'LARGE' }).expect(200);
    const so = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(so.shippingClass).toBe('LARGE');
    const invs = await prisma.invoice.findMany({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(invs).toHaveLength(1);
    expect(invs[0].invoiceNumber).toBe(first.invoiceNumber);
    expect(Number(invs[0].total)).toBe(Number(so.deliveryFee));

    await shipAsTrader(sub.id, { status: 'DELIVERED' }).expect(200);
    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'SMALL' }).expect(400);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 10, reason: 'x' }).expect(400);
  });

  it('admin can override the fee with a free amount', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'MEDIUM' }).expect(200);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 350, reason: 'اتفاق مع العميل' }).expect(201);
    const so = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(so.deliveryFee)).toBe(350);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(Number(inv.total)).toBe(350);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: -1, reason: 'x' }).expect(400);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(trader)).send({ amount: 1, reason: 'x' }).expect(403);
  });
```

Run it. Expected: FAIL (404 routes).

- [ ] **Step 2: DTOs.** Create `dto/delivery-fee.dto.ts`:

```ts
import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsNumber, IsString, Max, MaxLength, Min, MinLength } from "class-validator";

export class RepickDeliveryFeeDto {
  @ApiProperty({ enum: ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"] })
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"], { message: "اختار حجم الشحنة" })
  shippingClass: string;
}

export class AdminDeliveryFeeDto {
  @ApiProperty({ description: "Shipping fee the courier collects, EGP (VAT-inclusive)" })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  amount: number;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}
```

- [ ] **Step 3: Service methods.** Add to `SubOrdersService`:

```ts
  private static readonly FEE_EDITABLE = new Set<string>(["SHIPPED", "DELIVERY_FAILED"]);
  private static readonly SHIPPING_CLASSES = ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"] as const;

  private assertFeeEditable(status: string) {
    if (status === "DELIVERED" || status === "CASH_RECEIVED") {
      throw new BadRequestException("مصاريف الشحن اتقفلت بعد التسليم");
    }
    if (!SubOrdersService.FEE_EDITABLE.has(status)) {
      throw new BadRequestException("الشحنة لسه ماتشحنتش");
    }
  }

  /** Price every shipment size for this sub-order (supplier owner or admin). */
  async getShippingQuotes(subOrderId: string, caller: { traderId?: string; isAdmin: boolean }) {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { traderId: true } });
    if (!so) throw new NotFoundException("SubOrder not found");
    if (!caller.isAdmin && (!caller.traderId || so.traderId !== caller.traderId)) {
      throw new ForbiddenException("You can only quote your own SubOrders");
    }
    const suggested = await this.computeDeliveryFee(subOrderId);
    const quotes = [];
    for (const shippingClass of SubOrdersService.SHIPPING_CLASSES) {
      const q = await this.computeDeliveryFee(subOrderId, shippingClass);
      quotes.push({ shippingClass, cost: q.deliveryFee.toNumber() });
    }
    return { suggestedClass: suggested.shippingClass, quotes };
  }

  /** Supplier corrects the shipment size after shipping, before delivery. */
  async repickDeliveryFee(subOrderId: string, traderId: string, shippingClass: string) {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { traderId: true, status: true } });
    if (!so) throw new NotFoundException("SubOrder not found");
    if (so.traderId !== traderId) throw new ForbiddenException("You can only update your own SubOrders");
    this.assertFeeEditable(so.status);
    const fee = await this.computeDeliveryFee(subOrderId, shippingClass);
    const { count } = await this.prisma.subOrder.updateMany({
      where: { id: subOrderId, status: so.status },
      data: { shippingClass: fee.shippingClass, deliveryFee: fee.deliveryFee.toNumber(), deliveryFeeSetAt: new Date() },
    });
    if (count === 0) throw new ConflictException("SubOrder changed; reload and try again");
    await this.afterDeliveryFeeChanged(subOrderId);
    return { shippingClass: fee.shippingClass, deliveryFee: fee.deliveryFee.toNumber() };
  }

  /** Admin sets the fee by hand (e.g. a dispute with the customer). */
  async overrideDeliveryFee(subOrderId: string, adminId: string, amount: number, reason: string) {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { status: true, deliveryFee: true } });
    if (!so) throw new NotFoundException("SubOrder not found");
    this.assertFeeEditable(so.status);
    const fee = round2(toDecimal(amount));
    const { count } = await this.prisma.subOrder.updateMany({
      where: { id: subOrderId, status: so.status },
      data: { deliveryFee: fee.toNumber(), deliveryFeeSetAt: new Date() },
    });
    if (count === 0) throw new ConflictException("SubOrder changed; reload and try again");
    try {
      await this.activityLogsService.create({
        userId: adminId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "subOrder",
        entityId: subOrderId,
        action: "delivery_fee_overridden",
        description: `Admin set shipping fee ${toDecimal(so.deliveryFee ?? 0).toNumber()} → ${fee.toNumber()} EGP: ${reason}`,
        metadata: { previous: toDecimal(so.deliveryFee ?? 0).toNumber(), next: fee.toNumber(), reason },
      });
    } catch (error) {
      this.logger.error(`Failed to log delivery fee override for SubOrder ${subOrderId}:`, error);
    }
    await this.afterDeliveryFeeChanged(subOrderId);
    return { deliveryFee: fee.toNumber() };
  }
```

Check that the `activityLogsService.create` signature accepts `userId` (`grep -n "async create" src/activity-logs/activity-logs.service.ts`); if it takes `actorId` or similar, use that field name. Check `ConflictException` and `ForbiddenException` are imported.

- [ ] **Step 4: Controller routes.** In `sub-orders.controller.ts`, place these before any `@Get(":id")` catch-all, so the static suffixes match first:

```ts
  @Get(":id/shipping-quotes")
  @Roles("TRADER", "ADMIN")
  @ApiOperation({ summary: "Price each shipment size for this sub-order" })
  async getShippingQuotes(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    if (user.role === "ADMIN") return this.subOrdersService.getShippingQuotes(id, { isAdmin: true });
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id } });
    if (!trader) throw new NotFoundException("Trader profile not found");
    return this.subOrdersService.getShippingQuotes(id, { traderId: trader.id, isAdmin: false });
  }

  @Patch(":id/delivery-fee")
  @Roles("TRADER")
  @ApiOperation({ summary: "Correct the shipment size (and fee) before delivery" })
  async repickDeliveryFee(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RepickDeliveryFeeDto,
    @CurrentUser() user: any
  ) {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id } });
    if (!trader) throw new NotFoundException("Trader profile not found");
    return this.subOrdersService.repickDeliveryFee(id, trader.id, dto.shippingClass);
  }

  @Post(":id/admin-delivery-fee")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Override a shipment's shipping fee (admin only)" })
  async overrideDeliveryFee(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdminDeliveryFeeDto,
    @CurrentUser() user: any
  ) {
    return this.subOrdersService.overrideDeliveryFee(id, user.id, dto.amount, dto.reason);
  }
```

Check whether the trader actor's `role` can be a cabin manufacturer: the portal serves two roles, so gate on whatever the existing `PATCH :id/status` uses (`@Roles("TRADER")`). Match it.

- [ ] **Step 5: Run.** `npm run test:e2e -- test/e2e/deferred-shipping.e2e-spec.ts`. Expected: PASS.
- [ ] **Step 6: Commit** (explicit paths):

```bash
git commit -m "feat(shipping): size quotes, supplier re-pick and admin override of the shipping fee"
```

---

### Task 7: Customers can see and open their shipping invoices

**Files:**
- Modify: `backend/src/payments/invoice.service.ts` (`getInvoice` include; `generateInvoiceHTML` title/order number/payment line for SHIPPING)
- Modify: `backend/src/orders/orders.service.ts` (`findOne`, ~L1725: sub-order include)
- Test: `backend/test/e2e/deferred-shipping.e2e-spec.ts`

**Interfaces:**
- Produces:
  - Each sub-order in `GET /orders/:id` gains `deliveryFee`, `deliveryFeeSetAt` (scalars, already included) and `invoices: Array<{ id, invoiceNumber, status }>`, filtered to `SHIPPING`.
  - `GET /invoices/:id` for a SHIPPING invoice includes `subOrder.order.orderNumber`.

- [ ] **Step 1: Failing e2e.**

```ts
  it('the customer sees the fee and opens the shipping invoice; another customer cannot', async () => {
    const { order, sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);

    const res = await http().get(`${P}/orders/${order.id}`).set(auth(customer)).expect(200);
    const body = res.body.order ?? res.body;
    const s = body.subOrders.find((x: any) => x.id === sub.id);
    expect(Number(s.deliveryFee)).toBeGreaterThan(0);
    expect(s.invoices).toHaveLength(1);
    expect(s.invoices[0].status).toBe('ISSUED');
    expect(JSON.stringify(body)).not.toContain(trader.traderProfileId!);

    const invId = s.invoices[0].id;
    const inv = await http().get(`${P}/invoices/${invId}`).set(auth(customer)).expect(200);
    expect(inv.body.invoiceType).toBe('SHIPPING');
    expect(inv.body.subOrder.order.orderNumber).toBe(body.orderNumber);
    expect(JSON.stringify(inv.body)).not.toContain(trader.traderProfileId!);

    const html = await http().get(`${P}/invoices/${invId}/html`).set(auth(customer)).expect(200);
    expect(html.text).toContain('فاتورة شحن');
    expect(html.text).toContain(body.orderNumber);
    expect(html.text).toContain('غير مدفوعة');

    await http().get(`${P}/invoices/${invId}`).set(auth(otherCustomer)).expect(403);
  });
```

Run it. Expected: FAIL (`s.invoices` is undefined).

- [ ] **Step 2: `findOne` include.** In the `subOrders.include` block of `findOne` (~L1725), add:

```ts
            invoices: {
              where: { invoiceType: "SHIPPING" },
              select: { id: true, invoiceNumber: true, status: true, total: true, paidAt: true },
            },
```

- [ ] **Step 3: `getInvoice` include.** Change `subOrder: { select: { traderId: true } }` to:

```ts
        subOrder: { select: { traderId: true, order: { select: { orderNumber: true, userId: true } } } },
```

In the ownership check, extend `isOwner` with `|| invoice.subOrder?.order?.userId === caller.userId`.

- [ ] **Step 4: HTML for SHIPPING.** In `generateInvoiceHTML`:

```ts
    const isShipping = invoice.invoiceType === "SHIPPING";
    const orderNumber = order?.orderNumber || (invoice as any).subOrder?.order?.orderNumber || "—";
    const paymentLabel = isShipping ? "نقدًا للمندوب عند الاستلام" : order ? orderPaymentLabelAr(order) : "—";
```

- Use `orderNumber` in the «رقم الطلب» row and `paymentLabel` in the «طريقة الدفع» row.
- In `renderInvoiceShell`, pass `documentTitle: isShipping ? "فاتورة شحن" : "فاتورة"` and `documentSubtitle: isShipping ? "SHIPPING INVOICE" : "INVOICE"`.
- Change the column header «الصنف» to `${isShipping ? "البند" : "الصنف"}`.

- [ ] **Step 5: Run.**
  - `npm run test:e2e -- test/e2e/deferred-shipping.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/invoice.e2e-spec.ts`
  - `npm run test:e2e -- test/e2e/supplier-anonymity.e2e-spec.ts`
  - Expected: PASS.
- [ ] **Step 6: Commit** (explicit paths):

```bash
git commit -m "feat(invoice): customers see per-shipment shipping fee and open its invoice"
```

---

### Task 8: Client checkout — products only, shipping later

**Files:**
- Modify: `frontend-client/app/checkout/page.tsx`, `frontend-client/lib/api/client.ts`, `frontend-client/lib/i18n/translations.ts`, `frontend-client/app/cart/page.tsx` (shipping row/copy at ~L488, L573)

**Precondition:** another session has uncommitted edits to `checkout/page.tsx`, `cart/page.tsx`, `translations.ts`, `cart.store.ts` and `types/index.ts` in the main tree. This task runs in the worktree off `master`. At merge time, resolve conflicts by keeping both sets of changes. If those edits have landed on `master` by then, rebase onto it first.

- [ ] **Step 1: Remove the estimate.** In `checkout/page.tsx`:
  - Delete the `shippingEstimate` state, the effect that calls `apiClient.estimateOrderShippingCost`, and every `shippingEstimate` reference.
  - `checkoutTotal = Math.max(0, subtotal - estimatedLoyaltyDiscount)`.
  - Remove `shippingCost:` from the create-order payload, and `shipping:` from the analytics payload (or set it to `0` if the tracker type requires it).
  - In `lib/api/client.ts`, delete `estimateOrderShippingCost`. Keep `estimateShippingCost` only if `grep -rn "estimateShippingCost(" frontend-client/app frontend-client/components` finds a caller; otherwise delete it too.

- [ ] **Step 2: Copy.** Replace the summary's shipping row value with `t.checkout.shippingLater`. Add a note under the total with `t.checkout.shippingLaterNote`. Remove the old «الشحن يُحسب نهائيًا بعد تجهيز الطلب» footnote. In `translations.ts`, under `checkout` in both locales:

```ts
// ar
shippingLater: "يُحدَّد لاحقًا ويُدفع عند الاستلام",
shippingLaterNote: "الإجمالي ده للمنتجات بس. سعر الشحن هيوصلك في إشعار قبل التسليم، وله فاتورة منفصلة تدفعها للمندوب.",
// en
shippingLater: "Set later, paid on delivery",
shippingLaterNote: "This total covers the products only. You'll be notified of the shipping fee before delivery; it has its own invoice, paid to the courier.",
```

Do the same in `cart/page.tsx`: the shipping row shows `t.checkout.shippingLater`, and the ~L573 English sentence gets the same meaning.

- [ ] **Step 3: Verify.** From `frontend-client/`:
  - `npx tsc --noEmit` and `npx vitest run lib/store/cart.store.test.ts` (or the repo's test command, from `package.json`). Expected: clean/PASS.
  - Run `grep -rn "shippingEstimate\|estimateOrderShippingCost" app lib components`. Expected: no matches.
- [ ] **Step 4: Commit** (explicit paths):

```bash
git commit -m "feat(checkout): charge products only; shipping set later and paid on delivery"
```

---

### Task 9: Client order page and invoice page

**Files:**
- Modify: `frontend-client/app/orders/[id]/page.tsx`:
  - ~L161-166: `shippingTotal`
  - ~L594-608: per-shipment row
  - ~L746-758: summary row
- Modify: `frontend-client/app/invoice/[id]/page.tsx` (~L24-32 types, ~L170-220 title/order number)
- Modify: `frontend-client/lib/types/index.ts` (SubOrder: `deliveryFee?: number | string | null; deliveryFeeSetAt?: string | null; invoices?: Array<{ id: string; invoiceNumber: string; status: string; total: number | string; paidAt: string | null }>`; Invoice: `invoiceType?: string; subOrder?: { order?: { orderNumber?: string } } | null`)

- [ ] **Step 1: Per-shipment row.** Replace the «مصاريف الشحن» value expression with:

```tsx
{(() => {
  const fee = subOrder.deliveryFee != null ? Number(subOrder.deliveryFee) : null;
  const shipInvoice = subOrder.invoices?.[0];
  if (fee == null) {
    return isAr ? "في انتظار التسعير" : "Awaiting pricing";
  }
  return (
    <span className="flex items-center gap-2">
      <span>
        {formatCurrency(fee)} · {isAr ? "يُدفع عند الاستلام" : "paid on delivery"}
      </span>
      {shipInvoice && (
        <Link href={`/invoice/${shipInvoice.id}`} className="text-primary underline-offset-4 hover:underline">
          {isAr ? "فاتورة الشحن" : "Shipping invoice"}
        </Link>
      )}
    </span>
  );
})()}
```

`Link` is already imported (used at L383).

- [ ] **Step 2: Summary row.**
  - Delete `shippingTotal`.
  - The summary «الشحن» row becomes the sum of the known fees with the label «يُدفع عند الاستلام». If none are known yet, show «يُحدَّد لاحقًا».

```tsx
const knownFees = (order.subOrders ?? []).map((s: any) => s.deliveryFee).filter((f: any) => f != null).map(Number);
const shippingDue = knownFees.reduce((a: number, b: number) => a + b, 0);
```

  - Value: `knownFees.length ? `${formatCurrency(shippingDue)} — ${isAr ? "يُدفع عند الاستلام" : "paid on delivery"}` : (isAr ? "يُحدَّد لاحقًا" : "Set later")`.
  - `grandTotal` stays `Number(order.total)` (products). Relabel it, if it reads «الإجمالي», to «إجمالي المنتجات المدفوع» / "Products total".

- [ ] **Step 3: Invoice page.**
  - `const isShipping = invoice?.invoiceType === "SHIPPING";`
  - `const orderNumber = invoice?.order?.orderNumber ?? invoice?.subOrder?.order?.orderNumber;`
  - Heading: `isShipping ? (isAr ? "فاتورة شحن" : "Shipping invoice") : <existing>`.
  - Under the status badge, when `isShipping && status is ISSUED`, show `isAr ? "تُدفع للمندوب عند الاستلام" : "Paid to the courier on delivery"`.

- [ ] **Step 4: Verify.** `npx tsc --noEmit` in `frontend-client/`. Expected: clean.
- [ ] **Step 5: Commit** (explicit paths):

```bash
git commit -m "feat(client): per-shipment shipping fee and shipping invoice on the order page"
```

---

### Task 10: Trader portal — priced size picker, collect breakdown, re-pick

**Files:**
- Modify: `frontend-trader/lib/api/client.ts` (~L548): add `getShippingQuotes(subOrderId)` → `GET /sub-orders/${id}/shipping-quotes`, and `repickDeliveryFee(subOrderId, shippingClass)` → `PATCH /sub-orders/${id}/delivery-fee`
- Modify: `frontend-trader/app/dashboard/orders/[id]/page.tsx`:
  - `ShipDialog` ~L847-930
  - collect card ~L673-700
  - info row ~L649
- Modify: the trader type file declaring `supplierView` and `ShippingClass` (find it with `grep -rn "amountToCollectFromCustomer" frontend-trader/lib`): add `deliveryFee: number` to the view, and `deliveryFee?: number | string | null` to the sub-order.
- Modify: the trader i18n file (find `shipDialogTitle`): add the keys below.

- [ ] **Step 1: API methods.**

```ts
  async getShippingQuotes(subOrderId: string): Promise<{ suggestedClass: ShippingClass; quotes: Array<{ shippingClass: ShippingClass; cost: number }> }> {
    const response = await this.client.get(`/sub-orders/${subOrderId}/shipping-quotes`);
    return response.data;
  }

  async repickDeliveryFee(subOrderId: string, shippingClass: ShippingClass) {
    const response = await this.client.patch(`/sub-orders/${subOrderId}/delivery-fee`, { shippingClass });
    return response.data;
  }
```

- [ ] **Step 2: `ShipDialog`.**
  - When `open`, fetch the quotes once:

  ```ts
  const [quotes, setQuotes] = React.useState<Record<string, number> | null>(null);
  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    apiClient.getShippingQuotes(order.id).then((q) => {
      if (!alive) return;
      setQuotes(Object.fromEntries(q.quotes.map((x) => [x.shippingClass, x.cost])));
      setSize((cur) => cur ?? q.suggestedClass);
    }).catch(() => alive && setQuotes(null));
    return () => { alive = false; };
  }, [open, order.id]);
  ```

  - Inside each size button, render `quotes?.[value] != null ? formatCurrency(quotes[value]) : "…"` on the trailing side. Use the page's existing currency formatter: grep `formatCurrency\|formatEGP` in this file.
  - Under the radio group, add `<p className="text-xs text-muted-foreground">{t.orders.shippingFeeHint}</p>`.
  - Add an optional `mode: "ship" | "repick"` prop. In `repick` mode the submit calls `apiClient.repickDeliveryFee(order.id, size)` and the title is `t.orders.repickTitle`.

- [ ] **Step 3: Collect card.** Where it renders `collect`, show the breakdown when `view.deliveryFee > 0`:

```tsx
{view.deliveryFee > 0 && (
  <div className="flex justify-between text-xs text-muted-foreground">
    <span>{t.orders.collectBreakdown}</span>
    <span className="tabular-nums">
      {formatCurrency(collect - view.deliveryFee)} + {formatCurrency(view.deliveryFee)}
    </span>
  </div>
)}
```

- [ ] **Step 4: Re-pick button.** Next to the shipment-size `InfoRow` (~L649): when `order.status === "SHIPPED" || order.status === "DELIVERY_FAILED"`, render a small outline button `t.orders.changeShipmentSize` that opens `ShipDialog` in `repick` mode.

- [ ] **Step 5: i18n keys** (ar / en):

```ts
shippingFeeHint: "سعر الشحن محسوب من جدول أسعار المنصة حسب الحجم والمسافة، والعميل بيدفعه للمندوب عند الاستلام، وده حقك بالكامل." / "Priced from the platform rate table by size and distance. The customer pays it to the courier on delivery; it is all yours.",
collectBreakdown: "متبقي المنتجات + الشحن" / "Products balance + shipping",
changeShipmentSize: "تعديل حجم الشحنة" / "Change shipment size",
repickTitle: "تعديل حجم الشحنة" / "Change shipment size",
```

- [ ] **Step 6: Verify.** `npx tsc --noEmit` in `frontend-trader/`. Expected: clean.
- [ ] **Step 7: Commit** (explicit paths):

```bash
git commit -m "feat(trader): priced shipment-size picker, collect breakdown, re-pick size"
```

---

### Task 11: Admin order page — per-shipment fee, invoice status, override

**Files:**
- Modify: `frontend-admin/app/dashboard/orders/[id]/page.tsx`:
  - the summary shipping row ~L461-472
  - the sub-order cards ~L551-640
- Modify: the admin API client (find it with `grep -rn "admin-status" frontend-admin/lib`): add `overrideDeliveryFee(subOrderId, amount, reason)` → `POST /sub-orders/${id}/admin-delivery-fee`.
- Backend check: the admin `GET /orders/:id` uses `findOne`, so `subOrders[].invoices` and `deliveryFee` already arrive (Task 7).

- [ ] **Step 1: Summary.**
  - Delete the `order.shippingCost > 0` row.
  - The products line becomes `(order.total || 0) - (order.tax || 0)`.
  - Add a row «الشحن (يُحصَّل عند الاستلام للمورد)» showing the sum of `subOrders[].deliveryFee`, or «لم يُحدَّد بعد» when none are set.

- [ ] **Step 2: Per sub-order card.** Under the trader line, add:

```tsx
<div className="flex flex-wrap items-center gap-2 text-sm">
  <span className="text-muted-foreground">الشحن:</span>
  {subOrder.deliveryFee != null ? (
    <>
      <span className="font-medium tabular-nums">{formatEGP(Number(subOrder.deliveryFee))}</span>
      {subOrder.shippingClass && <Badge variant="outline">{SHIPPING_CLASS_AR[subOrder.shippingClass] ?? subOrder.shippingClass}</Badge>}
      {subOrder.invoices?.[0] && (
        <Badge className={subOrder.invoices[0].status === "PAID" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}>
          فاتورة الشحن: {subOrder.invoices[0].status === "PAID" ? "مدفوعة" : "غير مدفوعة"}
        </Badge>
      )}
      {["SHIPPED", "DELIVERY_FAILED"].includes(subOrder.status) && (
        <Button size="sm" variant="outline" onClick={() => openFeeOverride(subOrder)}>تعديل سعر الشحن</Button>
      )}
    </>
  ) : (
    <span className="text-muted-foreground">يتحدد عند الشحن</span>
  )}
</div>
```

  - Define `const SHIPPING_CLASS_AR = { SMALL: "صغيرة", MEDIUM: "متوسطة", LARGE: "كبيرة", VERY_LARGE: "كبيرة جدًا" } as Record<string, string>;` at module scope.
  - Use the page's existing currency formatter in place of `formatEGP` if the name differs.

- [ ] **Step 3: Override dialog.**
  - Copy the existing reschedule dialog's structure in this file (state + `<Dialog>`).
  - It has a number input (`min=0`) and a required reason textarea.
  - On save: `await adminApi.overrideDeliveryFee(id, amount, reason)`, then `toast.success("تم تعديل سعر الشحن")`, then refetch the order.
  - Disable save while the amount is invalid or the reason is shorter than 2 characters.

- [ ] **Step 4: Verify.** `npx tsc --noEmit` in `frontend-admin/`. Expected: clean.
- [ ] **Step 5: Commit** (explicit paths):

```bash
git commit -m "feat(admin): per-shipment shipping fee, shipping invoice status and override"
```

---

### Task 12: Full verification

- [ ] **Step 1:** From `backend/`: `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: all unit suites PASS.
- [ ] **Step 2:** From `backend/`: `npm run test:e2e` (full serial run). Expected: PASS, apart from any failures recorded as pre-existing in Task 0. Fix any suite that still asserts shipping in `Order.total`, or a collect amount without `deliveryFee`, by applying Task 5 Step 6's adjustment.
- [ ] **Step 3:** Run `npx tsc --noEmit` in `frontend-client`, `frontend-trader` and `frontend-admin`. Expected: clean.
- [ ] **Step 4:** Run `grep -rn "SHIPPING_CLASS_CAPPED\|repriceOrderFromSubOrders\|estimateOrderShippingCost\|orders/shipping-cost" backend/src frontend-*/app frontend-*/lib`. Expected: no matches.
- [ ] **Step 5:** Manual smoke on the local dev stack (`run` skill):
  - place an order;
  - confirm FULL in the admin;
  - check the customer's invoice says «مدفوعة»;
  - in the trader portal, ship and pick a size, and check the price shows;
  - check the customer sees the fee and the shipping invoice;
  - deliver, and check the shipping invoice says «مدفوعة».
- [ ] **Step 6:** Update `BUSINESS_OVERVIEW.html` (see memory `business-overview-maintenance`): shipping is now a separate, supplier-collected invoice, and checkout charges products only.
