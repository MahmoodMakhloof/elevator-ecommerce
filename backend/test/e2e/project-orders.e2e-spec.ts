import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createProjectOrder } from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Trader-side project orders (src/projects/project-orders.controller.ts,
 * @Controller('trader/project-orders'), all routes @Roles('TRADER')).
 *
 * State machine per project-orders.service.ts:
 *   PENDING -> CONFIRMED -> SHIPPED -> DELIVERED (terminal)
 *   every non-terminal state -> CANCELLED (terminal)
 * Side effects: SHIPPED creates a DeliveryNote; DELIVERED accrues the
 * commission (CommissionRecord margin = total - sum(items unitPrice*qty))
 * and marks COD orders PAID.
 */
describe('Trader ProjectOrders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let traderA: TestActor; // assigned trader
  let traderB: TestActor; // other trader (IDOR)
  let customer: TestActor;
  let admin: TestActor;

  let itemXId: string;
  let itemYId: string;

  /** Creates a ProjectOrder assigned to traderA for `customer` with
   *  total 500 over supplier-priced items worth 400 (margin 100). */
  const makeOrder = (overrides: Record<string, any> = {}) =>
    createProjectOrder(
      prisma,
      {
        userId: customer.id,
        traderId: traderA.traderProfileId!,
        total: 500,
        paymentMethod: 'CASH_ON_DELIVERY',
        shippingAddress: {
          name: 'Site Contact',
          street: '12 Test St',
          city: 'Cairo',
          phone: '01000000000',
        },
        ...overrides,
      },
      [
        { itemId: itemXId, quantity: 2, unitPrice: 100 },
        { itemId: itemYId, quantity: 1, unitPrice: 200 },
      ],
    );

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    itemXId = (await createItem(prisma)).id;
    itemYId = (await createItem(prisma)).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/trader/project-orders/${NIL}`],
      ['patch', `${P}/trader/project-orders/${NIL}/status`],
      ['post', `${P}/trader/project-orders/${NIL}/delivery-failure`],
      ['get', `${P}/trader/project-orders/${NIL}/invoice-html`],
      ['get', `${P}/trader/project-orders/${NIL}/delivery-note-html`],
      ['post', `${P}/trader/project-orders/${NIL}/delivery-note`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as ADMIN', async (method, url) => {
      await (http() as any)[method](url).set(auth(admin)).expect(403);
    });
  });

  // ---------------- GET /trader/project-orders/:id ----------------

  describe('GET /trader/project-orders/:id', () => {
    it('400: id is not a UUID', async () => {
      await http()
        .get(`${P}/trader/project-orders/not-a-uuid`)
        .set(auth(traderA))
        .expect(400);
    });

    it('404: nonexistent project order', async () => {
      await http().get(`${P}/trader/project-orders/${NIL}`).set(auth(traderA)).expect(404);
    });

    it('403 IDOR: trader B cannot read trader A’s order', async () => {
      const po = await makeOrder();
      await http()
        .get(`${P}/trader/project-orders/${po.id}`)
        .set(auth(traderB))
        .expect(403);
    });

    it('200: assigned trader gets normalized order details', async () => {
      const po = await makeOrder();
      const res = await http()
        .get(`${P}/trader/project-orders/${po.id}`)
        .set(auth(traderA))
        .expect(200);

      expect(res.body.id).toBe(po.id);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.items).toHaveLength(2);
      // Normalized backward-compat fields
      expect(res.body.shippedAt).toBeNull();
      expect(res.body.deliveredAt).toBeNull();
      expect(res.body.commissionAccrued).toBe(false);
      expect(res.body.commissionRecord).toBeNull();
      expect(res.body.deliveryNote).toBeNull();
      // Supplier-safe: the supplier's own total (2*100 + 1*200 = 400), what to
      // collect (the COD total, 500) — never the platform commission or its rate.
      expect(res.body).not.toHaveProperty('commissionAmount');
      expect(res.body).not.toHaveProperty('commissionRate');
      expect(res.body.total).toBeCloseTo(400, 6);
      expect(res.body.supplierTotal).toBeCloseTo(400, 6);
      expect(res.body.supplierView).toEqual({ amountOwedToSupplier: 400, amountToCollectFromCustomer: 500 });
      expect(res.body.items.map((i: any) => i.supplierSubtotal).sort()).toEqual([200, 200]);
      expect(res.body.user?.email).toBeUndefined();
    });
  });

  // ---------------- PATCH /trader/project-orders/:id/status ----------------

  describe('PATCH /trader/project-orders/:id/status', () => {
    it('400: status not a valid OrderStatus', async () => {
      const po = await makeOrder();
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'TELEPORTED' })
        .expect(400);
    });

    it('403 IDOR: trader B cannot move trader A’s order', async () => {
      const po = await makeOrder();
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderB))
        .send({ status: 'CONFIRMED' })
        .expect(403);
    });

    it.each([
      ['PENDING', 'SHIPPED'],
      ['PENDING', 'DELIVERED'],
      ['CONFIRMED', 'DELIVERED'],
      ['CONFIRMED', 'PENDING'],
    ])('400: illegal transition %s -> %s', async (from, to) => {
      const po = await makeOrder({ status: from });
      const res = await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: to })
        .expect(400);
      expect(res.body.message).toMatch(/Invalid status transition/);
    });

    it.each(['DELIVERED', 'CANCELLED'])(
      '400: %s is terminal — no further transitions',
      async (terminal) => {
        const po = await makeOrder({ status: terminal });
        const res = await http()
          .patch(`${P}/trader/project-orders/${po.id}/status`)
          .set(auth(traderA))
          .send({ status: 'CONFIRMED' })
          .expect(400);
        expect(res.body.message).toMatch(/terminal state/);
      },
    );

    it('full transition lifecycle: PENDING -> CONFIRMED -> SHIPPED -> DELIVERED with side effects', async () => {
      const po = await makeOrder();

      // PENDING -> CONFIRMED
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'CONFIRMED' })
        .expect(200);
      let row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('CONFIRMED');

      // CONFIRMED -> SHIPPED: shippedAt set + delivery note created
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'SHIPPED' })
        .expect(200);
      row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('SHIPPED');
      expect(row!.shippedAt).not.toBeNull();
      const note = await prisma.deliveryNote.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(note).not.toBeNull();
      expect(note!.deliveryNoteNumber).toMatch(/^DN-\d{4}-\d{6}$/);
      expect(note!.status).toBe('PENDING');
      // Delivery note items carry no prices
      for (const it of note!.items as any[]) {
        expect(it).not.toHaveProperty('unitPrice');
        expect(it).not.toHaveProperty('totalPrice');
      }

      // SHIPPED -> DELIVERED: commission accrued, COD order marked PAID
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'DELIVERED' })
        .expect(200);
      row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('DELIVERED');
      expect(row!.deliveredAt).not.toBeNull();
      expect(row!.commissionAccrued).toBe(true);
      expect(row!.paymentStatus).toBe('PAID'); // COD auto-paid on delivery

      const commission = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(commission).not.toBeNull();
      expect(commission!.traderId).toBe(traderA.traderProfileId);
      expect(toNumber(commission!.supplierPrice)).toBeCloseTo(400, 6);
      expect(toNumber(commission!.sellingPrice)).toBeCloseTo(500, 6);
      // Single margin: dues are the spread (500 - 400 = 100), nothing on top
      expect(toNumber(commission!.priceMargin)).toBeCloseTo(100, 6);
      expect(toNumber(commission!.supplierCommission)).toBeCloseTo(0, 6);
      expect(toNumber(commission!.margin)).toBeCloseTo(100, 6);
      expect(commission!.status).toBe('ACCRUED');

      // The GET endpoint now surfaces the commission record
      const res = await http()
        .get(`${P}/trader/project-orders/${po.id}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.commissionRecord.id).toBe(commission!.id);
      expect(res.body.commissionRecord).not.toHaveProperty('margin');
    });

    it('cancellation from PENDING records a default reason', async () => {
      const po = await makeOrder();
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'CANCELLED' })
        .expect(200);
      const row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('CANCELLED');
      expect(row!.cancellationReason).toBe('Cancelled by trader');
    });

    it('cancellationReason sent by the trader is stored; customer is notified', async () => {
      const po = await makeOrder();
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'CANCELLED', cancellationReason: 'Item discontinued' })
        .expect(200);
      const row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.cancellationReason).toBe('Item discontinued');
      const note = await prisma.notification.findFirst({
        where: { userId: customer.id, type: 'ORDER_STATUS_CHANGED', metadata: { path: '$.projectOrderId', equals: po.id } },
      });
      expect(note).not.toBeNull();
    });

    it('customer is notified on every status change (CONFIRMED)', async () => {
      const po = await makeOrder();
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(traderA))
        .send({ status: 'CONFIRMED' })
        .expect(200);
      const notes = await prisma.notification.findMany({
        where: { userId: customer.id, metadata: { path: '$.projectOrderId', equals: po.id } },
      });
      expect(notes.map((n) => (n.metadata as any).status)).toContain('CONFIRMED');
    });
  });

  // ---------------- POST /trader/project-orders/:id/delivery-failure ----------------

  describe('POST /trader/project-orders/:id/delivery-failure', () => {
    it('400: reason missing', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({})
        .expect(400);
    });

    it('400: reason OTHER requires notes', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'OTHER', notes: '   ' })
        .expect(400);
    });

    it('400: order must be SHIPPED', async () => {
      const po = await makeOrder(); // PENDING
      const res = await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'CUSTOMER_UNREACHABLE' })
        .expect(400);
      expect(res.body.message).toMatch(/Must be SHIPPED/);
    });

    it('403 IDOR: trader B cannot report on trader A’s order', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderB))
        .send({ reason: 'CUSTOMER_UNREACHABLE' })
        .expect(403);
    });

    it('201: records failure, cancels the order; cannot be reported twice', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      const res = await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'WRONG_ADDRESS', notes: 'No such street' })
        .expect(201);
      expect(res.body.status).toBe('CANCELLED');

      const row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('CANCELLED');
      expect(row!.deliveryFailedAt).not.toBeNull();
      expect(row!.deliveryFailureReason).toMatchObject({
        reason: 'WRONG_ADDRESS',
        notes: 'No such street',
      });

      // Now CANCELLED, a second report must be rejected
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'WRONG_ADDRESS' })
        .expect(400);
    });
  });

  describe('delivery failure goes through the cancel path', () => {
    it('restores stock, voids the award, stores reason; OTHER without notes has a clean 400', async () => {
      // Confirm (stock decremented), ship, then fail delivery.
      const po = await makeOrder();
      const listingBefore = await prisma.supplierListing.findUnique({
        where: { itemId_supplierId: { itemId: itemXId, supplierId: traderA.traderProfileId! } },
      });
      await prisma.project.update({ where: { id: po.projectId }, data: { status: 'ORDERED' } });
      for (const status of ['CONFIRMED', 'SHIPPED']) {
        await http()
          .patch(`${P}/trader/project-orders/${po.id}/status`)
          .set(auth(traderA))
          .send({ status })
          .expect(200);
      }
      const afterConfirm = await prisma.supplierListing.findUnique({ where: { id: listingBefore!.id } });
      expect(afterConfirm!.stock).toBe(listingBefore!.stock - 2);

      const bad = await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'OTHER' })
        .expect(400);
      expect(bad.body.message).toEqual(['notes is required when reason is OTHER']);

      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'CUSTOMER_REFUSED', notes: 'Refused at gate' })
        .expect(201);

      const row = await prisma.projectOrder.findUnique({ where: { id: po.id } });
      expect(row!.status).toBe('CANCELLED');
      expect(row!.cancellationReason).toBe('Delivery failed: CUSTOMER_REFUSED — Refused at gate');
      expect(row!.deliveryFailureReason).toMatchObject({ reason: 'CUSTOMER_REFUSED', notes: 'Refused at gate' });
      const restored = await prisma.supplierListing.findUnique({ where: { id: listingBefore!.id } });
      expect(restored!.stock).toBe(afterConfirm!.stock + 2);
      const project = await prisma.project.findUnique({ where: { id: po.projectId } });
      // Managed awarding is retired: the customer gets the BOM tool back.
      expect(project!.status).toBe('DRAFT');
      expect(project!.bomConfirmedAt).toBeNull();
    });

    it('400: unknown failure reason', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-failure`)
        .set(auth(traderA))
        .send({ reason: 'ALIENS' })
        .expect(400);
    });
  });

  describe('GET /traders/projects/my-projects (trader view)', () => {
    it('paginates {data,total,page,limit}, scopes BOM to own lines, returns supplier totals and tracking fields', async () => {
      const t = await createActor(app, 'TRADER');
      const other = await createActor(app, 'TRADER');
      const project = await prisma.project.create({
        data: { installerId: customer.id, name: 'Scoped BOM', buildingsCount: 1, floorsPerBuilding: 5, elevatorsCount: 1, status: 'ORDERED' },
      });
      const spec = await prisma.projectSpecification.create({
        data: { projectId: project.id, elevatorIndex: 0, capacityKg: 630, speedMps: 1, stops: 5, doorType: 'AUTOMATIC', machineType: 'GEARLESS', controlType: 'MICROPROCESSOR', features: [] },
      });
      const bomMine = await prisma.billOfMaterialItem.create({
        data: { projectId: project.id, specId: spec.id, category: 'DOOR', productRole: 'landing door', quantity: 2, unit: 'PCS', itemId: itemXId },
      });
      const bomOther = await prisma.billOfMaterialItem.create({
        data: { projectId: project.id, specId: spec.id, category: 'MACHINE', productRole: 'machine', quantity: 1, unit: 'PCS', itemId: itemYId },
      });
      const mine = await prisma.projectOrder.create({
        data: {
          orderNumber: `PRJ-SCOPE-${Date.now()}`, projectId: project.id, userId: customer.id, traderId: t.traderProfileId!,
          status: 'CANCELLED', total: 999, cancellationReason: 'x',
          deliveryFailureReason: { reason: 'WRONG_ADDRESS', notes: 'no street' },
          items: { create: [{ itemId: itemXId, bomItemId: bomMine.id, quantity: 2, unitPrice: 100, totalPrice: 200 }] },
        },
      });
      await prisma.projectOrder.create({
        data: {
          orderNumber: `PRJ-SCOPE-O-${Date.now()}`, projectId: project.id, userId: customer.id, traderId: other.traderProfileId!,
          status: 'PENDING', total: 400,
          items: { create: [{ itemId: itemYId, bomItemId: bomOther.id, quantity: 1, unitPrice: 300, totalPrice: 300 }] },
        },
      });

      const res = await http()
        .get(`${P}/traders/projects/my-projects?page=1&limit=10`)
        .set(auth(t))
        .expect(200);
      expect(res.body).toMatchObject({ total: 1, page: 1, limit: 10 });
      expect(res.body.data).toHaveLength(1);
      const p = res.body.data[0];
      expect(p.bomItems.map((b: any) => b.id)).toEqual([bomMine.id]);
      expect(p.order.id).toBe(mine.id);
      expect(p.order.total).toBe(200); // supplier total, not the marked-up 999
      expect(p.order.itemsCount).toBe(1);
      expect(p.order.cancellationReason).toBe('x');
      expect(p.order.deliveryFailureReason).toBe('WRONG_ADDRESS — no street');
      expect(p.order).toHaveProperty('shippedAt');
      expect(p.order).toHaveProperty('deliveredAt');

      const detail = await http().get(`${P}/traders/projects/my-projects/${project.id}`).set(auth(t)).expect(200);
      expect(detail.body.bomItems.map((b: any) => b.id)).toEqual([bomMine.id]);
    });
  });

  // ---------------- GET /trader/project-orders/:id/invoice-html ----------------

  describe('GET /trader/project-orders/:id/invoice-html', () => {
    it('404: nonexistent order', async () => {
      await http()
        .get(`${P}/trader/project-orders/${NIL}/invoice-html`)
        .set(auth(traderA))
        .expect(404);
    });

    it('403 IDOR: trader B cannot fetch trader A’s invoice', async () => {
      const po = await makeOrder();
      await http()
        .get(`${P}/trader/project-orders/${po.id}/invoice-html`)
        .set(auth(traderB))
        .expect(403);
    });

    it('200: returns printable HTML with the order number', async () => {
      const po = await makeOrder();
      const res = await http()
        .get(`${P}/trader/project-orders/${po.id}/invoice-html`)
        .set(auth(traderA))
        .expect(200);
      expect(typeof res.body.html).toBe('string');
      expect(res.body.html).toContain(po.orderNumber);
      // Supplier copy: their dues line, never the platform commission or the
      // marked-up grand total label.
      expect(res.body.html).toContain('مستحقك');
      expect(res.body.html).toContain('400 ج.م');
      expect(res.body.html).not.toContain('عمولة المنصة');
      expect(res.body.html).not.toContain('المبلغ الإجمالي');
    });
  });

  // ---------------- delivery-note endpoints ----------------

  describe('POST /trader/project-orders/:id/delivery-note', () => {
    it('404 IDOR: trader B is denied with not-found semantics', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-note`)
        .set(auth(traderB))
        .expect(404);
    });

    it('400: cannot create a delivery note before the order ships', async () => {
      const po = await makeOrder(); // PENDING
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-note`)
        .set(auth(traderA))
        .expect(400);
    });

    it('201: creates the note for a SHIPPED order; second call is idempotent', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      const res = await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-note`)
        .set(auth(traderA))
        .expect(201);
      expect(res.body.deliveryNote.deliveryNoteNumber).toMatch(/^DN-\d{4}-\d{6}$/);
      expect(typeof res.body.html).toBe('string');

      const again = await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-note`)
        .set(auth(traderA))
        .expect(201);
      expect(again.body.deliveryNote.id).toBe(res.body.deliveryNote.id);
    });
  });

  describe('GET /trader/project-orders/:id/delivery-note-html', () => {
    it('400: order not yet shipped (note cannot be created)', async () => {
      const po = await makeOrder(); // PENDING
      await http()
        .get(`${P}/trader/project-orders/${po.id}/delivery-note-html`)
        .set(auth(traderA))
        .expect(400);
    });

    it('200: creates-on-demand and returns HTML for a SHIPPED order', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      const res = await http()
        .get(`${P}/trader/project-orders/${po.id}/delivery-note-html`)
        .set(auth(traderA))
        .expect(200);
      expect(typeof res.body.html).toBe('string');
      expect(res.body.html).toContain('DN-');
    });

    it('IDOR: trader B cannot fetch an existing delivery note', async () => {
      const po = await makeOrder({ status: 'SHIPPED' });
      // Owner creates the note first
      await http()
        .post(`${P}/trader/project-orders/${po.id}/delivery-note`)
        .set(auth(traderA))
        .expect(201);

      await http()
        .get(`${P}/trader/project-orders/${po.id}/delivery-note-html`)
        .set(auth(traderB))
        .expect(403);
    });
  });

  // ---------------- delivery-note confirmation for ProjectOrder notes ----------------

  describe('POST /delivery-notes/:id/confirm on a ProjectOrder-backed note', () => {
    /** Drives a fresh order to DELIVERED (which accrues the commission and
     *  creates its ACCRUED ledger entry) and returns the order + its note. */
    const makeDeliveredOrder = async () => {
      const po = await makeOrder();
      for (const status of ['CONFIRMED', 'SHIPPED', 'DELIVERED']) {
        await http()
          .patch(`${P}/trader/project-orders/${po.id}/status`)
          .set(auth(traderA))
          .send({ status })
          .expect(200);
      }
      const note = await prisma.deliveryNote.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(note).not.toBeNull();
      return { po, note: note! };
    };

    it('confirms the note when the commission record already exists', async () => {
      // The DELIVERED transition already accrued the commission, so the
      // confirm call takes the existing-commission branch (subOrderId null).
      const { po, note } = await makeDeliveredOrder();

      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(201);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');

      const commission = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(res.body.commissionRecord.id).toBe(commission!.id);
      const row = await prisma.deliveryNote.findUnique({ where: { id: note.id } });
      expect(row!.commissionRecordId).toBe(commission!.id);
    });

    it('regression: backfills a missing ACCRUED ledger entry instead of crashing on the null subOrderId', async () => {
      // Existing commission record but no ACCRUED ledger entry — the exact
      // "backfill" state the existing-commission branch repairs. Before the
      // fix this 500ed with `Cannot read properties of null (reading 'slice')`
      // because the ledger description was built from the null subOrderId.
      const { po, note } = await makeDeliveredOrder();
      const commission = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      await prisma.commissionLedgerEntry.deleteMany({
        where: { commissionRecordId: commission!.id },
      });

      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(201);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');

      // The backfilled ledger entry references the ProjectOrder, not a SubOrder
      const ledger = await prisma.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: commission!.id, entryType: 'ACCRUED' },
      });
      expect(ledger).not.toBeNull();
      expect(toNumber(ledger!.amount)).toBeCloseTo(toNumber(commission!.margin), 6);
      expect(ledger!.description).toContain(`ProjectOrder ${po.id.slice(0, 8)}`);
    });
  });
});
