import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createItem,
  createOrder,
  createSubOrder,
  createProjectOrder,
} from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Delivery notes (src/delivery-notes/delivery-notes.controller.ts).
 *
 * The controller is class-guarded with JwtAuthGuard + RolesGuard. Delivery
 * notes carry the customer's PII, so the trader-facing read/confirm/reject
 * routes are ownership-gated (note.deliveredBy === trader.id). This suite
 * covers the full surface — all 11 routes — across the role + ownership
 * matrix. truncateAll runs once in beforeAll, so each describe seeds its own
 * rows and the tests are order-independent.
 */
describe('DeliveryNotes (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let traderA: TestActor; // owns the seeded delivery notes
  let traderB: TestActor; // other trader (IDOR)
  let admin: TestActor;
  let customer: TestActor;

  let itemXId: string;

  let noteId: string; // ProjectOrder-backed PENDING note delivered by traderA
  let traderCompanyName: string; // traderA's TraderProfile.companyName
  let traderEmail: string; // traderA's user email

  /** Seeds a ProjectOrder + a PENDING delivery note delivered by `trader`. */
  const seedProjectNote = async (
    trader: TestActor,
    overrides: Record<string, any> = {},
  ) => {
    const po = await createProjectOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId!,
      status: 'SHIPPED',
    });
    const n = Date.now() + Math.floor(Math.random() * 100000);
    return prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber: `DN-TEST-${n}`,
        projectOrderId: po.id,
        deliveredBy: trader.traderProfileId!,
        deliveredAt: new Date(),
        status: 'PENDING',
        items: [{ itemId: itemXId, itemName: 'Test Item', quantity: 1, unit: 'PCS' }],
        customerDetails: {
          name: 'Site Contact',
          address: '12 Test St',
          city: 'Cairo',
          phone: '01000000000',
        },
        ...overrides,
      },
    });
  };

  /**
   * Seeds an Order + a SubOrder (with the pricing confirmDelivery needs to
   * accrue commission) + a PENDING delivery note delivered by `trader`. The
   * note carries `orderId`, which the acknowledge route resolves to check
   * customer ownership.
   */
  const seedSubOrderNote = async (
    trader: TestActor,
    orderOwner: TestActor,
    overrides: Record<string, any> = {},
  ) => {
    const order = await createOrder(prisma, { userId: orderOwner.id });
    const subOrder = await createSubOrder(prisma, {
      orderId: order.id,
      traderId: trader.traderProfileId!,
      status: 'SHIPPED',
      total: 1000,
      internalPrice: 700,
      adminMargin: 300,
    });
    const n = Date.now() + Math.floor(Math.random() * 100000);
    const note = await prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber: `DN-TEST-${n}`,
        subOrderId: subOrder.id,
        orderId: order.id,
        deliveredBy: trader.traderProfileId!,
        deliveredAt: new Date(),
        status: 'PENDING',
        items: [{ itemId: itemXId, itemName: 'Test Item', quantity: 1, unit: 'PCS' }],
        customerDetails: {
          name: 'Site Contact',
          address: '12 Test St',
          city: 'Cairo',
          phone: '01000000000',
        },
        ...overrides,
      },
    });
    return { order, subOrder, note };
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    itemXId = (await createItem(prisma)).id;

    traderEmail = traderA.email;
    const traderProfile = await prisma.traderProfile.findUnique({
      where: { id: traderA.traderProfileId! },
    });
    traderCompanyName = traderProfile!.companyName;

    const note = await seedProjectNote(traderA);
    noteId = note.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ============================================================
  // POST sub-orders/:subOrderId/create  @Roles TRADER
  // ============================================================
  describe('POST /delivery-notes/sub-orders/:subOrderId/create', () => {
    let subOrderId: string;

    beforeAll(async () => {
      // SHIPPED sub-order owned by traderA, with an item the note can reference.
      const order = await createOrder(prisma, { userId: customer.id });
      const oi = await prisma.orderItem.create({
        data: {
          orderId: order.id,
          itemId: itemXId,
          quantity: 3,
          price: 100,
          subtotal: 300,
        },
      });
      const subOrder = await createSubOrder(prisma, {
        orderId: order.id,
        traderId: traderA.traderProfileId!,
        status: 'SHIPPED',
        subOrderItems: { create: [{ orderItemId: oi.id }] },
      });
      subOrderId = subOrder.id;
    });

    it('401: no token', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/create`)
        .expect(401);
    });

    it('403: customer cannot create', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/create`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: trader B does not own the sub-order', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/create`)
        .set(auth(traderB))
        .expect(404);
    });

    it('404: sub-order does not exist', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${NIL}/create`)
        .set(auth(traderA))
        .expect(404);
    });

    it('201: owner creates a note referencing the sub-order items', async () => {
      const res = await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/create`)
        .set(auth(traderA))
        .send({ notes: 'left at reception' })
        .expect(201);

      expect(res.body.subOrderId).toBe(subOrderId);
      expect(res.body.deliveredBy).toBe(traderA.traderProfileId);
      expect(res.body.deliveryNoteNumber).toMatch(/^DN-\d{4}-\d{6}$/);
      const items = res.body.items as any[];
      expect(items).toHaveLength(1);
      expect(items[0].itemId).toBe(itemXId);
      expect(items[0].quantity).toBe(3);
      // No prices leak into the delivery note items
      expect(items[0]).not.toHaveProperty('price');
      expect(items[0]).not.toHaveProperty('unitPrice');
    });
  });

  // ============================================================
  // POST :id/confirm  @Roles TRADER, ADMIN
  // ============================================================
  describe('POST /delivery-notes/:id/confirm', () => {
    it('401: no token', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http().post(`${P}/delivery-notes/${note.id}/confirm`).send({}).expect(401);
    });

    it('403: customer cannot use the confirm route', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(customer))
        .send({})
        .expect(403);
    });

    it('404: trader B does not own the note', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderB))
        .send({})
        .expect(404);
    });

    it('201: owner trader confirms — accrues commission from the sub-order margin', async () => {
      const { subOrder, note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(201);

      expect(res.body.updatedNote.status).toBe('CONFIRMED');
      const commission = await prisma.commissionRecord.findFirst({
        where: { subOrderId: subOrder.id },
      });
      expect(commission).not.toBeNull();
      // Single margin: dues are the spread (300) — no band on the 700 supplier price
      expect(toNumber(commission!.priceMargin)).toBeCloseTo(300, 6);
      expect(toNumber(commission!.supplierCommission)).toBeCloseTo(0, 6);
      expect(toNumber(commission!.margin)).toBeCloseTo(300, 6);
      const row = await prisma.deliveryNote.findUnique({ where: { id: note.id } });
      expect(row!.status).toBe('CONFIRMED');
      expect(row!.commissionRecordId).toBe(commission!.id);
    });

    it('201: admin can confirm any note', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(admin))
        .send({})
        .expect(201);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');
    });

    it('201: confirming a ProjectOrder-backed note with no prior commission accrues from the project margin', async () => {
      const po = await createProjectOrder(
        prisma,
        {
          userId: customer.id,
          traderId: traderA.traderProfileId!,
          status: 'SHIPPED',
          total: 500,
        },
        [{ itemId: itemXId, quantity: 2, unitPrice: 100 }], // supplier value 200 -> margin 300
      );
      const n = Date.now() + Math.floor(Math.random() * 100000);
      const note = await prisma.deliveryNote.create({
        data: {
          deliveryNoteNumber: `DN-TEST-${n}`,
          projectOrderId: po.id,
          deliveredBy: traderA.traderProfileId!,
          deliveredAt: new Date(),
          status: 'PENDING',
          items: [{ itemId: itemXId, itemName: 'Test Item', quantity: 2, unit: 'PCS' }],
          customerDetails: { name: 'Site', address: 'x', city: 'Cairo', phone: '0100' },
        },
      });

      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(201);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');

      const commission = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(commission).not.toBeNull();
      // Single margin: total - sum(items) = 500 - 200 = 300, nothing on top
      expect(toNumber(commission!.margin)).toBeCloseTo(300, 6);
    });
  });

  // ============================================================
  // POST :id/reject  @Roles ADMIN
  // ============================================================
  describe('POST /delivery-notes/:id/reject', () => {
    it('401: no token', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .send({ reason: 'damaged' })
        .expect(401);
    });

    it('403: customer cannot use the reject route', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .set(auth(customer))
        .send({ reason: 'damaged' })
        .expect(403);
    });

    it('403: traders cannot reject (admin-only route)', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      for (const t of [traderA, traderB]) {
        await http()
          .post(`${P}/delivery-notes/${note.id}/reject`)
          .set(auth(t))
          .send({ reason: 'damaged' })
          .expect(403);
      }
    });

    it('201: admin rejects — note moves to REJECTED, sub-order status is left for the sub-order flows', async () => {
      const { subOrder, note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .set(auth(admin))
        .send({ reason: 'items damaged in transit' })
        .expect(201);

      expect(res.body.status).toBe('REJECTED');
      expect(res.body.notes).toContain('REJECTED: items damaged in transit');
      const so = await prisma.subOrder.findUnique({ where: { id: subOrder.id } });
      expect(so!.status).toBe('SHIPPED');
    });

    it('201: admin can reject any note', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .set(auth(admin))
        .send({ reason: 'admin call' })
        .expect(201);
      expect(res.body.status).toBe('REJECTED');
    });
  });

  // ============================================================
  // GET sub-orders/:subOrderId  @Roles TRADER, ADMIN, CUSTOMER
  // ============================================================
  describe('GET /delivery-notes/sub-orders/:subOrderId', () => {
    let ownedSubOrderId: string;

    beforeAll(async () => {
      const { subOrder } = await seedSubOrderNote(traderA, customer);
      ownedSubOrderId = subOrder.id;
    });

    it('401: no token', async () => {
      await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .expect(401);
    });

    it('200: the owning trader can read the note for their sub-order', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.subOrderId).toBe(ownedSubOrderId);
    });

    it('404 IDOR: trader B does not own the sub-order', async () => {
      await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .set(auth(traderB))
        .expect(404);
    });

    it('200: admin can read it (not ownership-gated)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.subOrderId).toBe(ownedSubOrderId);
    });

    it('200: customer can read it (not ownership-gated by the route), and the supplier is never named (2026-09-21 fix)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .set(auth(customer))
        .expect(200);
      expect(res.body.subOrderId).toBe(ownedSubOrderId);
      expect(res.body.vendor).toBeUndefined();
      expect(res.body.deliveredBy).toBeUndefined();
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderCompanyName);
      expect(body).not.toContain(traderEmail);
    });

    it('200: the owning trader still sees the real vendor (not redacted for TRADER)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/sub-orders/${ownedSubOrderId}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.deliveredBy).toBe(traderA.traderProfileId);
    });
  });

  // ============================================================
  // GET :id/html  @Roles TRADER, ADMIN, CUSTOMER
  // ============================================================
  describe('GET /delivery-notes/:id/html', () => {
    it('401: no token', async () => {
      await http().get(`${P}/delivery-notes/${noteId}/html`).expect(401);
    });

    it('200: admin gets the printable HTML', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}/html`)
        .set(auth(admin))
        .expect(200);
      expect(typeof res.body.html).toBe('string');
      expect(res.body.html).toContain('DN-');
    });

    it('403 IDOR: a trader who did not deliver the note cannot pull its HTML (customer PII)', async () => {
      await http()
        .get(`${P}/delivery-notes/${noteId}/html`)
        .set(auth(traderB))
        .expect(403);
    });

    it('does not print the supplier name or email on the customer copy (ProjectOrder-backed note)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}/html`)
        .set(auth(customer))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).not.toContain(traderCompanyName);
      expect(html).not.toContain(traderEmail);
      expect(html).toContain('معلومات المورد');
    });

    it('still prints the supplier on the trader copy (ProjectOrder-backed note)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}/html`)
        .set(auth(traderA))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).toContain(traderCompanyName);
    });

    // The SubOrder path (generateDeliveryNoteHTML's own supplier block,
    // not the ProjectOrder delegate above) is the more common order flow —
    // it needs its own, separate proof of the same redaction.
    it('does not print the supplier name or email on the customer copy (SubOrder-backed note)', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .get(`${P}/delivery-notes/${note.id}/html`)
        .set(auth(customer))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).not.toContain(traderCompanyName);
      expect(html).not.toContain(traderEmail);
      expect(html).toContain('معلومات المورد');
    });

    it('still prints the supplier on the trader copy (SubOrder-backed note)', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .get(`${P}/delivery-notes/${note.id}/html`)
        .set(auth(traderA))
        .expect(200);

      const html = typeof res.body === 'string' ? res.body : res.body.html;
      expect(html).toContain(traderCompanyName);
    });
  });

  // ============================================================
  // POST :id/acknowledge  @Roles CUSTOMER
  // ============================================================
  describe('POST /delivery-notes/:id/acknowledge', () => {
    it('401: no token', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http().post(`${P}/delivery-notes/${note.id}/acknowledge`).expect(401);
    });

    it('403: trader cannot acknowledge', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/acknowledge`)
        .set(auth(traderA))
        .expect(403);
    });

    it('404: a customer who does not own the underlying order', async () => {
      // Order owned by `customer`; a different customer must be denied.
      const other = await createActor(app, 'CUSTOMER');
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .post(`${P}/delivery-notes/${note.id}/acknowledge`)
        .set(auth(other))
        .expect(404);
    });

    it('201: the owning customer acknowledges — note becomes CONFIRMED', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/acknowledge`)
        .set(auth(customer))
        .send({ feedback: 'received, thanks' })
        .expect(201);
      // The customer gets the redacted note view back (2026-09-25 audit), not
      // the raw { updatedNote, commissionRecord } pair.
      expect(res.body.status).toBe('CONFIRMED');
      expect(res.body.commissionRecord).toBeUndefined();
      const db = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: note.id } });
      expect(db.status).toBe('CONFIRMED');
      expect(db.confirmationType).toBe('CLIENT_ACK');
    });
  });

  // ============================================================
  // GET /  (list)  @Roles ADMIN
  // ============================================================
  describe('GET /delivery-notes (admin list)', () => {
    beforeAll(async () => {
      // Ensure at least two notes exist for the listing.
      await seedProjectNote(traderA);
      await seedProjectNote(traderA);
    });

    it('401: no token', async () => {
      await http().get(`${P}/delivery-notes`).expect(401);
    });

    it('403: trader cannot list all notes', async () => {
      await http().get(`${P}/delivery-notes`).set(auth(traderA)).expect(403);
    });

    it('403: customer cannot list all notes', async () => {
      await http().get(`${P}/delivery-notes`).set(auth(customer)).expect(403);
    });

    it('200: admin lists notes with a pagination envelope', async () => {
      const res = await http()
        .get(`${P}/delivery-notes`)
        .set(auth(admin))
        .expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(2);
      expect(res.body.pagination).toEqual(
        expect.objectContaining({
          total: expect.any(Number),
          page: expect.any(Number),
          limit: expect.any(Number),
          totalPages: expect.any(Number),
        }),
      );
    });
  });

  // ============================================================
  // PATCH :id/override  @Roles ADMIN
  // ============================================================
  describe('PATCH /delivery-notes/:id/override', () => {
    it('401: no token', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .patch(`${P}/delivery-notes/${note.id}/override`)
        .send({ status: 'CONFIRMED', reason: 'x' })
        .expect(401);
    });

    it('403: trader cannot override', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .patch(`${P}/delivery-notes/${note.id}/override`)
        .set(auth(traderA))
        .send({ status: 'CONFIRMED', reason: 'x' })
        .expect(403);
    });

    it('400: an unsupported override status', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      await http()
        .patch(`${P}/delivery-notes/${note.id}/override`)
        .set(auth(admin))
        .send({ status: 'PENDING', reason: 'nope' })
        .expect(400);
    });

    it('200: admin overrides to CONFIRMED', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const res = await http()
        .patch(`${P}/delivery-notes/${note.id}/override`)
        .set(auth(admin))
        .send({ status: 'CONFIRMED', reason: 'manual confirm' })
        .expect(200);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');
    });
  });

  // ============================================================
  // POST auto-confirm  @Roles ADMIN
  // ============================================================
  describe('POST /delivery-notes/auto-confirm', () => {
    it('401: no token', async () => {
      await http().post(`${P}/delivery-notes/auto-confirm`).send({}).expect(401);
    });

    it('403: trader cannot trigger auto-confirm', async () => {
      await http()
        .post(`${P}/delivery-notes/auto-confirm`)
        .set(auth(traderA))
        .send({})
        .expect(403);
    });

    it('403: customer cannot trigger auto-confirm', async () => {
      await http()
        .post(`${P}/delivery-notes/auto-confirm`)
        .set(auth(customer))
        .send({})
        .expect(403);
    });

    it('201: admin triggers auto-confirm and gets a result envelope', async () => {
      const res = await http()
        .post(`${P}/delivery-notes/auto-confirm`)
        .set(auth(admin))
        .send({ timeoutHours: 1 })
        .expect(201);
      expect(res.body).toEqual(
        expect.objectContaining({
          confirmed: expect.any(Number),
          failed: expect.any(Number),
        }),
      );
    });
  });

  // ============================================================
  // GET traders/:traderId/summary  @Roles ADMIN, TRADER
  // ============================================================
  describe('GET /delivery-notes/traders/:traderId/summary', () => {
    it('401: no token', async () => {
      await http()
        .get(`${P}/delivery-notes/traders/${traderA.traderProfileId}/summary`)
        .expect(401);
    });

    it('403: customer cannot read a trader summary', async () => {
      await http()
        .get(`${P}/delivery-notes/traders/${traderA.traderProfileId}/summary`)
        .set(auth(customer))
        .expect(403);
    });

    it('200: a trader can read their own summary', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/traders/${traderA.traderProfileId}/summary`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.traderId).toBe(traderA.traderProfileId);
      expect(res.body.summary).toEqual(
        expect.objectContaining({
          total: expect.any(Number),
          pending: expect.any(Number),
          confirmed: expect.any(Number),
          rejected: expect.any(Number),
          totalCommission: expect.any(Number),
        }),
      );
    });

    it('404: a trader cannot read another trader’s summary', async () => {
      await http()
        .get(`${P}/delivery-notes/traders/${traderB.traderProfileId}/summary`)
        .set(auth(traderA))
        .expect(404);
    });

    it('200: admin can read any trader summary', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/traders/${traderA.traderProfileId}/summary`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.traderId).toBe(traderA.traderProfileId);
    });
  });

  // ============================================================
  // GET :id  @Roles TRADER, ADMIN, CUSTOMER  (ownership matrix — pre-existing)
  // ============================================================
  describe('GET /delivery-notes/:id ownership matrix', () => {
    it('401: no token', async () => {
      await http().get(`${P}/delivery-notes/${noteId}`).expect(401);
    });

    it('200: the trader who delivered the note can read it', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.id).toBe(noteId);
      expect(res.body.deliveredBy).toBe(traderA.traderProfileId);
    });

    it('403 IDOR: another trader cannot read it (customer PII)', async () => {
      await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(traderB))
        .expect(403);
    });

    it('200: admin can read any delivery note', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(noteId);
    });

    it('200: the customer JSON view never names the supplier (2026-09-21 fix — this used to return the raw vendor/deliveredBy)', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(customer))
        .expect(200);

      expect(res.body.id).toBe(noteId);
      expect(res.body.vendor).toBeUndefined();
      expect(res.body.deliveredBy).toBeUndefined();
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderCompanyName);
      expect(body).not.toContain(traderEmail);
    });

    it('200: the customer JSON view drops commissionRecord entirely — the platform margin has no customer use (2026-09-21)', async () => {
      const { note } = await seedSubOrderNote(traderA, customer);
      const commissionRecord = await prisma.commissionRecord.create({
        data: {
          subOrderId: note.subOrderId!,
          traderId: traderA.traderProfileId!,
          // Distinctive decimal amounts: a plain "300" also turned up inside
          // random UUIDs in the response and failed the scan by chance.
          supplierPrice: 70123.45,
          sellingPrice: 100432.12,
          margin: 30308.67,
        },
      });
      await prisma.deliveryNote.update({
        where: { id: note.id },
        data: { commissionRecordId: commissionRecord.id },
      });

      const customerRes = await http()
        .get(`${P}/delivery-notes/${note.id}`)
        .set(auth(customer))
        .expect(200);
      expect(customerRes.body.commissionRecord).toBeUndefined();
      const customerBody = JSON.stringify(customerRes.body);
      for (const amount of ['70123.45', '100432.12', '30308.67']) {
        expect(customerBody).not.toContain(amount);
      }

      // Trader/admin still get the commission trail.
      const adminRes = await http()
        .get(`${P}/delivery-notes/${note.id}`)
        .set(auth(admin))
        .expect(200);
      expect(Number(adminRes.body.commissionRecord.margin)).toBe(30308.67);
    });

    it('404: nonexistent note for the owner-checked trader path', async () => {
      await http()
        .get(`${P}/delivery-notes/${NIL}`)
        .set(auth(traderA))
        .expect(404);
    });

    it('404: nonexistent note for admin', async () => {
      await http().get(`${P}/delivery-notes/${NIL}`).set(auth(admin)).expect(404);
    });
  });
});
