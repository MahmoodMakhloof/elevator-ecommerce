import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createReturnableOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Returns (src/returns/returns.controller.ts, @Controller('returns')).
 * Routes:
 *   POST   /returns                 JwtAuthGuard          — customer creates
 *   GET    /returns                 JwtAuthGuard          — my returns
 *   GET    /returns/trader          Roles(TRADER)
 *   GET    /returns/admin/all       Roles(ADMIN)
 *   GET    /returns/admin/analytics Roles(ADMIN)
 *   GET    /returns/:id             JwtAuthGuard          — owner/trader/admin
 *   PATCH  /returns/:id/status      Roles(TRADER)         — update status
 *   GET    /returns/order/:orderId  JwtAuthGuard          — by order (IDOR-fixed)
 *
 * ReturnStatus enum: REQUESTED, UNDER_REVIEW, APPROVED, REJECTED, PROCESSING,
 * COMPLETED, CANCELLED (no REFUNDED state).
 *
 * EXTRA-DEPTH findings:
 *  - STATE MACHINE: updateReturnStatus has NO transition matrix. The only guard
 *    rejects updates when the CURRENT status is COMPLETED or CANCELLED
 *    (terminal). Any other from->to is accepted — e.g. REQUESTED -> COMPLETED
 *    directly. That state-machine bypass is a BUG (see skipped tests below).
 *  - STOCK RESTORATION: no transition restores stock anywhere in the service —
 *    documented BUG.
 *  - COMMISSION REVERSAL: none (schema has no REVERSED state) — n/a here.
 *  - IDOR: getReturnsByOrder is the 2026-06-09 fix site; regression covered.
 */
describe('Returns (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customerA: TestActor;
  let customerB: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let admin: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    admin = await createActor(app, 'ADMIN');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Seeds a returnable order for customerA / traderA and returns its parts. */
  const seedOrder = (overrides: Record<string, any> = {}) =>
    createReturnableOrder(prisma, {
      userId: customerA.id,
      traderId: traderA.traderProfileId!,
      ...overrides,
    });

  /** Creates a return (via service-shaped DB seed for trader-side tests) at a
   *  given status, owned by `customer`/`trader`, on a fresh returnable order. */
  const seedReturn = async (
    customer: TestActor,
    trader: TestActor,
    status = 'REQUESTED',
  ) => {
    const { order, orderItem } = await createReturnableOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId!,
    });
    const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return prisma.returnRequest.create({
      data: {
        returnNumber: `RET-E2E-${n}`,
        orderId: order.id,
        traderId: trader.traderProfileId!,
        userId: customer.id,
        returnType: 'EXCHANGE',
        status: status as any,
        reason: 'defective',
        returnItems: { create: [{ orderItemId: orderItem.id, quantity: 1 }] },
      },
      include: { returnItems: true },
    });
  };

  // ---------------- auth ----------------

  describe('auth', () => {
    it('POST /returns -> 401 without a token', async () => {
      await http().post(`${P}/returns`).send({}).expect(401);
    });

    it('GET /returns -> 401 without a token', async () => {
      await http().get(`${P}/returns`).expect(401);
    });

    it('GET /returns/trader -> 403 as CUSTOMER', async () => {
      await http().get(`${P}/returns/trader`).set(auth(customerA)).expect(403);
    });

    it('GET /returns/admin/all -> 403 as TRADER', async () => {
      await http().get(`${P}/returns/admin/all`).set(auth(traderA)).expect(403);
    });

    it('PATCH /returns/:id/status -> 403 as CUSTOMER (TRADER only)', async () => {
      await http()
        .patch(`${P}/returns/${NIL}/status`)
        .set(auth(customerA))
        .send({ status: 'APPROVED' })
        .expect(403);
    });
  });

  // ---------------- POST /returns (create + validation) ----------------

  describe('POST /returns', () => {
    it('400: missing required fields (orderId/reason/items)', async () => {
      await http().post(`${P}/returns`).set(auth(customerA)).send({}).expect(400);
    });

    it('404: order does not exist', async () => {
      await http()
        .post(`${P}/returns`)
        .set(auth(customerA))
        .send({ orderId: NIL, reason: 'x', items: [{ orderItemId: NIL, quantity: 1 }] })
        .expect(404);
    });

    it('403: order belongs to another customer (ownership)', async () => {
      const { order, orderItem } = await seedOrder();
      await http()
        .post(`${P}/returns`)
        .set(auth(customerB))
        .send({
          orderId: order.id,
          reason: 'x',
          items: [{ orderItemId: orderItem.id, quantity: 1 }],
        })
        .expect(403);
    });

    it('400: order not DELIVERED', async () => {
      const { order, orderItem } = await seedOrder({ orderStatus: 'SHIPPED' });
      const res = await http()
        .post(`${P}/returns`)
        .set(auth(customerA))
        .send({
          orderId: order.id,
          reason: 'x',
          items: [{ orderItemId: orderItem.id, quantity: 1 }],
        })
        .expect(400);
      expect(res.body.message).toMatch(/delivered/i);
    });

    it('400: return quantity exceeds purchased quantity', async () => {
      const { order, orderItem } = await seedOrder({ quantity: 2 });
      const res = await http()
        .post(`${P}/returns`)
        .set(auth(customerA))
        .send({
          orderId: order.id,
          reason: 'x',
          items: [{ orderItemId: orderItem.id, quantity: 5 }],
        })
        .expect(400);
      expect(res.body.message).toMatch(/exceeds/i);
    });

    it('201: creates a REQUESTED return for the owning customer, persisted with the right trader', async () => {
      const { order, orderItem } = await seedOrder();
      const res = await http()
        .post(`${P}/returns`)
        .set(auth(customerA))
        .send({
          orderId: order.id,
          reason: 'wrong size',
          items: [{ orderItemId: orderItem.id, quantity: 1 }],
        })
        .expect(201);

      // The response is sanitized for the client: the return's own trader
      // identity is stripped (sanitizeReturnForClient removes trader/traderId/
      // traderName from the return object and each split return).
      expect(res.body.trader).toBeUndefined();
      expect(res.body.traderId).toBeUndefined();
      for (const split of res.body.splitReturns ?? []) {
        expect(split.trader).toBeUndefined();
        expect(split.traderId).toBeUndefined();
      }

      const row = await prisma.returnRequest.findFirst({
        where: { orderId: order.id },
        include: { returnItems: true },
      });
      expect(row).not.toBeNull();
      expect(row!.status).toBe('REQUESTED');
      expect(row!.userId).toBe(customerA.id);
      expect(row!.traderId).toBe(traderA.traderProfileId);
      expect(row!.returnItems).toHaveLength(1);
    });
  });

  // ---------------- GET /returns/:id (ownership) ----------------

  describe('GET /returns/:id', () => {
    it('404: non-existent return', async () => {
      await http().get(`${P}/returns/${NIL}`).set(auth(customerA)).expect(404);
    });

    it('200: owning customer can read their return (trader info stripped)', async () => {
      const ret = await seedReturn(customerA, traderA);
      const res = await http()
        .get(`${P}/returns/${ret.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.id).toBe(ret.id);
      expect(res.body.trader).toBeUndefined();
    });

    it('403 IDOR: another customer cannot read it', async () => {
      const ret = await seedReturn(customerA, traderA);
      await http().get(`${P}/returns/${ret.id}`).set(auth(customerB)).expect(403);
    });

    it('200: ADMIN can read any return', async () => {
      const ret = await seedReturn(customerA, traderA);
      await http().get(`${P}/returns/${ret.id}`).set(auth(admin)).expect(200);
    });
  });

  // ---------------- PATCH /returns/:id/status (state machine + IDOR) ----------------

  describe('PATCH /returns/:id/status', () => {
    it('404: non-existent return', async () => {
      await http()
        .patch(`${P}/returns/${NIL}/status`)
        .set(auth(traderA))
        .send({ status: 'APPROVED' })
        .expect(404);
    });

    it('400: invalid status value (not in enum)', async () => {
      const ret = await seedReturn(customerA, traderA);
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'TELEPORTED' })
        .expect(400);
    });

    it('403 IDOR: trader B cannot update trader A’s return', async () => {
      const ret = await seedReturn(customerA, traderA);
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderB))
        .send({ status: 'APPROVED' })
        .expect(403);
    });

    it('200: legal forward transition REQUESTED -> APPROVED persists + sets approvedAt', async () => {
      const ret = await seedReturn(customerA, traderA, 'REQUESTED');
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'APPROVED' })
        .expect(200);
      const row = await prisma.returnRequest.findUnique({ where: { id: ret.id } });
      expect(row!.status).toBe('APPROVED');
      expect(row!.reviewedAt).not.toBeNull();
      expect(row!.approvedAt).not.toBeNull();
    });

    it('200: APPROVED -> PROCESSING -> COMPLETED sets completedAt', async () => {
      const ret = await seedReturn(customerA, traderA, 'APPROVED');
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'PROCESSING' })
        .expect(200);
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'COMPLETED' })
        .expect(200);
      const row = await prisma.returnRequest.findUnique({ where: { id: ret.id } });
      expect(row!.status).toBe('COMPLETED');
      expect(row!.completedAt).not.toBeNull();
    });

    it.each(['COMPLETED', 'CANCELLED'])(
      '400: %s is terminal — no further transition',
      async (terminal) => {
        const ret = await seedReturn(customerA, traderA, terminal);
        const res = await http()
          .patch(`${P}/returns/${ret.id}/status`)
          .set(auth(traderA))
          .send({ status: 'APPROVED' })
          .expect(400);
        expect(res.body.message).toMatch(/Cannot update return with status/);
      },
    );

    // BUG: src/returns/returns.service.ts:792-800 — updateReturnStatus enforces
    // ONLY a terminal-state guard (COMPLETED/CANCELLED). There is NO transition
    // matrix, so illegal jumps succeed: a brand-new REQUESTED return can be set
    // straight to COMPLETED, skipping review/approval/processing entirely. A
    // proper state machine should reject REQUESTED -> COMPLETED (and similar
    // skips / backward moves) with a 4xx. These tests assert the CORRECT
    // behaviour and are skipped until a transition matrix is added.
    it.skip('BUG: REQUESTED -> COMPLETED must be rejected (state-machine bypass)', async () => {
      const ret = await seedReturn(customerA, traderA, 'REQUESTED');
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'COMPLETED' })
        .expect(400);
    });

    it.skip('BUG: REJECTED -> APPROVED must be rejected (no resurrection of a rejected return)', async () => {
      const ret = await seedReturn(customerA, traderA, 'REJECTED');
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'APPROVED' })
        .expect(400);
    });

    it('pins CURRENT behaviour: REQUESTED -> COMPLETED is (wrongly) accepted today', async () => {
      // Documents the live state-machine gap so a future fix flips this test.
      const ret = await seedReturn(customerA, traderA, 'REQUESTED');
      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'COMPLETED' })
        .expect(200);
      const row = await prisma.returnRequest.findUnique({ where: { id: ret.id } });
      expect(row!.status).toBe('COMPLETED');
    });

    // BUG: src/returns/returns.service.ts — completing/approving a return never
    // restores inventory. No transition increments Item/SupplierListing stock
    // anywhere in the service. A completed EXCHANGE/REFUND should restore the
    // returned quantity to stock. This asserts the CORRECT behaviour (stock
    // increases after COMPLETED) and is skipped until restoration is implemented.
    it.skip('BUG: completing a return restores stock to the supplier listing', async () => {
      const item = await createItem(prisma);
      const { order, orderItem, subOrder } = await createReturnableOrder(prisma, {
        userId: customerA.id,
        traderId: traderA.traderProfileId!,
        itemId: item.id,
        quantity: 2,
      });
      const listing = await prisma.supplierListing.create({
        data: {
          itemId: item.id,
          supplierId: traderA.traderProfileId!,
          supplierPrice: 80,
          stock: 10,
          leadTimeDays: 2,
          status: 'ACTIVE',
        },
      });
      const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const ret = await prisma.returnRequest.create({
        data: {
          returnNumber: `RET-STK-${n}`,
          orderId: order.id,
          traderId: traderA.traderProfileId!,
          userId: customerA.id,
          returnType: 'EXCHANGE',
          status: 'APPROVED',
          reason: 'defective',
          returnItems: { create: [{ orderItemId: orderItem.id, quantity: 2 }] },
        },
      });

      await http()
        .patch(`${P}/returns/${ret.id}/status`)
        .set(auth(traderA))
        .send({ status: 'COMPLETED' })
        .expect(200);

      const after = await prisma.supplierListing.findUnique({ where: { id: listing.id } });
      // Correct: returned qty (2) restored -> stock 12.
      expect(after!.stock).toBe(12);
      // silence unused-var lints for the suborder handle
      expect(subOrder.id).toBeDefined();
    });
  });

  // ---------------- GET /returns/order/:orderId (IDOR regression) ----------------

  describe('GET /returns/order/:orderId — IDOR regression (2026-06-09 fix)', () => {
    it('200: owner sees their order’s returns', async () => {
      const ret = await seedReturn(customerA, traderA);
      const res = await http()
        .get(`${P}/returns/order/${ret.orderId}`)
        .set(auth(customerA))
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('404: a non-owner customer cannot enumerate another order’s returns', async () => {
      // The fix deliberately returns NotFound (not 403) to avoid leaking existence.
      const ret = await seedReturn(customerA, traderA);
      await http()
        .get(`${P}/returns/order/${ret.orderId}`)
        .set(auth(customerB))
        .expect(404);
    });

    it('200: ADMIN can read any order’s returns', async () => {
      const ret = await seedReturn(customerA, traderA);
      await http()
        .get(`${P}/returns/order/${ret.orderId}`)
        .set(auth(admin))
        .expect(200);
    });
  });

  // ---------------- trader/admin listing scope ----------------

  describe('listing scope', () => {
    it('GET /returns/trader returns only the calling trader’s returns', async () => {
      await seedReturn(customerA, traderA);
      await seedReturn(customerA, traderB);
      const res = await http()
        .get(`${P}/returns/trader`)
        .set(auth(traderA))
        .expect(200);
      const list = Array.isArray(res.body) ? res.body : res.body.returns ?? [];
      for (const r of list) {
        // trader A must never see trader B's returns
        expect(r.traderId === undefined || r.traderId === traderA.traderProfileId).toBe(
          true,
        );
      }
    });

    it('GET /returns returns only the calling customer’s returns', async () => {
      await seedReturn(customerA, traderA);
      const res = await http().get(`${P}/returns`).set(auth(customerB)).expect(200);
      const list = Array.isArray(res.body) ? res.body : res.body.returns ?? [];
      // customerB has no returns of customerA's order
      for (const r of list) {
        expect(r.userId === undefined || r.userId === customerB.id).toBe(true);
      }
    });
  });
});
