import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createItem,
  createOrder,
  createSubOrder,
  createTrader,
} from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Reviews (src/reviews). Controller is JWT-gated with NO @Roles — any
 * authenticated user may call it. Purchase-gating per the service code:
 * the delivered-order/ownership/duplicate checks run ONLY when `orderId`
 * is supplied; a review without orderId is accepted with no purchase
 * verification at all (asserted below as the real rule).
 *
 * One Montra review per order (Task 15): the customer rates "Montra" once
 * per delivered order and never names or picks a supplier. Internally the
 * rating still fans out to one Review row per distinct fulfilling trader,
 * so admin keeps the per-supplier signal.
 */
describe('Reviews (e2e)', () => {
  let app: INestApplication;
  let customer1: TestActor;
  let customer2: TestActor;
  let admin: TestActor;

  let traderSoloId: string; // single-supplier fixtures
  let traderAId: string; // two-supplier fixtures
  let traderBId: string;
  let traderACompanyName: string;
  let traderRejectedId: string; // reassignment fixtures: rejected the sub-order, never fulfilled
  let traderReplacementId: string; // reassignment fixtures: delivered the reassigned sub-order
  let itemId: string;

  let soloOrderId: string; // customer1, DELIVERED, one sub-order -> traderSolo
  let pendingOrderId: string; // customer1, PENDING, sub-order -> traderSolo
  let twoSupplierOrderId: string; // customer1, DELIVERED, sub-orders -> traderA, traderB
  let traderIdLeakOrderId: string; // customer1, DELIVERED, sub-orders -> traderA, traderB (kept pristine)
  let reassignedOrderId: string; // customer1, DELIVERED, sub-orders -> traderRejected(REJECTED), traderReplacement(DELIVERED)

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    customer1 = await createActor(app, 'CUSTOMER');
    customer2 = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');

    const traderSolo = await createTrader(prisma);
    traderSoloId = traderSolo.id;
    const traderA = await createTrader(prisma);
    traderAId = traderA.id;
    traderACompanyName = traderA.companyName;
    const traderB = await createTrader(prisma);
    traderBId = traderB.id;

    itemId = (await createItem(prisma)).id;

    const solo = await createOrder(prisma, { userId: customer1.id, status: 'DELIVERED' });
    soloOrderId = solo.id;
    await createSubOrder(prisma, { orderId: solo.id, traderId: traderSoloId, status: 'DELIVERED' });

    const pending = await createOrder(prisma, { userId: customer1.id, status: 'PENDING' });
    pendingOrderId = pending.id;
    await createSubOrder(prisma, { orderId: pending.id, traderId: traderSoloId });

    const twoSupplier = await createOrder(prisma, { userId: customer1.id, status: 'DELIVERED' });
    twoSupplierOrderId = twoSupplier.id;
    await createSubOrder(prisma, { orderId: twoSupplier.id, traderId: traderAId, status: 'DELIVERED' });
    await createSubOrder(prisma, { orderId: twoSupplier.id, traderId: traderBId, status: 'DELIVERED' });

    const leakOrder = await createOrder(prisma, { userId: customer1.id, status: 'DELIVERED' });
    traderIdLeakOrderId = leakOrder.id;
    await createSubOrder(prisma, { orderId: leakOrder.id, traderId: traderAId, status: 'DELIVERED' });
    await createSubOrder(prisma, { orderId: leakOrder.id, traderId: traderBId, status: 'DELIVERED' });

    // Reassignment: traderRejected's sub-order was rejected and the item
    // handed to traderReplacement, who delivered it. The order's overall
    // status is DELIVERED (deriveOrderStatus ignores REJECTED sub-orders
    // when deciding this), but traderRejected never fulfilled anything.
    const traderRejected = await createTrader(prisma);
    traderRejectedId = traderRejected.id;
    const traderReplacement = await createTrader(prisma);
    traderReplacementId = traderReplacement.id;
    const reassigned = await createOrder(prisma, { userId: customer1.id, status: 'DELIVERED' });
    reassignedOrderId = reassigned.id;
    await createSubOrder(prisma, { orderId: reassigned.id, traderId: traderRejectedId, status: 'REJECTED' });
    await createSubOrder(prisma, { orderId: reassigned.id, traderId: traderReplacementId, status: 'DELIVERED' });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth ----------------

  describe('auth', () => {
    it('POST /reviews -> 401 without token', async () => {
      await http().post(`${P}/reviews`).send({ rating: 5 }).expect(401);
    });

    it('GET /reviews/reviewable-orders -> 401 without token', async () => {
      await http().get(`${P}/reviews/reviewable-orders`).expect(401);
    });

    it('GET /reviews/order/:orderId -> 401 without token', async () => {
      await http().get(`${P}/reviews/order/${soloOrderId}`).expect(401);
    });
  });

  // ---------------- POST /reviews: validation, ownership, status ----------------

  describe('POST /reviews validation', () => {
    it.each([0, 6, -1])('400: rating %p is outside the 1-5 bounds', async (rating) => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating, orderId: soloOrderId })
        .expect(400);
    });

    it('400: rating missing', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: soloOrderId })
        .expect(400);
    });

    it('404: nonexistent orderId', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: NIL })
        .expect(404);
    });

    it("404 IDOR: another user's order answers like a missing one", async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 5, orderId: soloOrderId })
        .expect(404);
    });

    it('403: only customers can post reviews', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(admin))
        .send({ rating: 5, orderId: soloOrderId })
        .expect(403);
    });

    it('400: cannot review an order that is not DELIVERED', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: pendingOrderId })
        .expect(400);
      expect(res.body.message).toMatch(/delivered/i);
    });
  });

  // ---------------- Montra-branded reviews: one per order, fanned out per trader ----------------

  describe('Montra-branded reviews (one per order, fanned out to every fulfilling supplier)', () => {
    it('the two-supplier order is listed as reviewable, with no supplier identity', async () => {
      const res = await http()
        .get(`${P}/reviews/reviewable-orders`)
        .set(auth(customer1))
        .expect(200);
      const ids = res.body.map((o: any) => o.id);
      expect(ids).toContain(twoSupplierOrderId);
      expect(ids).not.toContain(pendingOrderId); // not delivered
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderACompanyName);
      expect(body).not.toContain('companyName');
      expect(body).not.toContain(traderAId);
      expect(body).not.toContain(traderBId);
      const entry = res.body.find((o: any) => o.id === twoSupplierOrderId);
      // No per-trader breakdown survives — one review covers the whole order.
      expect(entry.unreviewedTraders).toBeUndefined();
    });

    it('fans one submitted rating out to every fulfilling supplier', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: twoSupplierOrderId, rating: 4, comment: 'خدمة ممتازة' })
        .expect(201);

      const reviews = await getPrisma(app).review.findMany({ where: { orderId: twoSupplierOrderId } });
      expect(reviews).toHaveLength(2);
      expect(reviews.map((r) => r.traderId).sort()).toEqual([traderAId, traderBId].sort());
      expect(reviews.every((r) => r.rating === 4)).toBe(true);

      const traderA = await getPrisma(app).traderProfile.findUnique({ where: { id: traderAId } });
      const traderB = await getPrisma(app).traderProfile.findUnique({ where: { id: traderBId } });
      expect(Number(traderA?.rating)).toBeGreaterThan(0);
      expect(Number(traderB?.rating)).toBeGreaterThan(0);
    });

    it('drops the order out of reviewable-orders once reviewed', async () => {
      const res = await http()
        .get(`${P}/reviews/reviewable-orders`)
        .set(auth(customer1))
        .expect(200);
      expect(res.body.map((o: any) => o.id)).not.toContain(twoSupplierOrderId);
    });

    it('400: a second submission for the same order is refused, and does not add rows', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: twoSupplierOrderId, rating: 1 })
        .expect(400);
      expect(res.body.message).toMatch(/قيّمت/);

      const reviews = await getPrisma(app).review.findMany({ where: { orderId: twoSupplierOrderId } });
      expect(reviews).toHaveLength(2); // unchanged
    });

    // CONFLICT-D: the global ValidationPipe runs with forbidNonWhitelisted:
    // true (backend/src/common/configure-app.ts), so a body carrying the
    // now-unknown `traderId` property is rejected outright by the pipe —
    // it never reaches the service. Branch A applies.
    it('ignores (rejects) a client-supplied traderId: whitelist violation, zero rows written', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: traderIdLeakOrderId, rating: 5, traderId: traderAId })
        .expect(400);

      const reviews = await getPrisma(app).review.findMany({ where: { orderId: traderIdLeakOrderId } });
      expect(reviews).toHaveLength(0);
    });

    it('rates only the trader who actually fulfilled, never one whose sub-order was rejected and reassigned', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: reassignedOrderId, rating: 5 })
        .expect(201);

      const reviews = await getPrisma(app).review.findMany({ where: { orderId: reassignedOrderId } });
      expect(reviews).toHaveLength(1);
      expect(reviews[0].traderId).toBe(traderReplacementId);

      const replacement = await getPrisma(app).traderProfile.findUnique({
        where: { id: traderReplacementId },
      });
      expect(Number(replacement?.rating)).toBeGreaterThan(0);

      const rejected = await getPrisma(app).traderProfile.findUnique({ where: { id: traderRejectedId } });
      expect(Number(rejected?.rating)).toBe(0); // untouched — never fulfilled anything
    });
  });

  // ---------------- POST /reviews: single-supplier flow + item-only reviews ----------------

  describe('POST /reviews (single-supplier order + item-only)', () => {
    it('201: review on own delivered order; traderId auto-filled server-side but never returned to the customer; trader rating updated', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: soloOrderId, comment: 'Excellent supplier' })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          userId: customer1.id,
          orderId: soloOrderId,
          rating: 5,
          comment: 'Excellent supplier',
        }),
      );
      // The submitting customer never learns which supplier they reviewed.
      expect(res.body.traderId).toBeUndefined();
      expect(res.body.trader).toBeUndefined();
      expect(res.body.user).toEqual(expect.objectContaining({ id: customer1.id }));

      const dbReview = await getPrisma(app).review.findUnique({ where: { id: res.body.id } });
      expect(dbReview!.traderId).toBe(traderSoloId);

      const profile = await getPrisma(app).traderProfile.findUnique({ where: { id: traderSoloId } });
      expect(profile!.rating).toBeCloseTo(5);
    });

    it('400: an item review needs a DELIVERED order containing that item', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 2, itemId, comment: 'never bought this' })
        .expect(400);
      const count = await getPrisma(app).review.count({ where: { userId: customer2.id, itemId } });
      expect(count).toBe(0);
    });

    it('400: a comment longer than 2000 characters is rejected', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 4, itemId, comment: 'x'.repeat(2001) })
        .expect(400);
    });

    it('400: a traderId-only body (no orderId, no itemId) is rejected by the whitelist', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 4, traderId: NIL })
        .expect(400);
    });
  });

  // ---------------- GET /reviews/order/:orderId ----------------

  describe('GET /reviews/order/:orderId scoping', () => {
    it("200: the order's own customer sees ONE collapsed review (not the N fanned-out rows), without supplier identity", async () => {
      const res = await http()
        .get(`${P}/reviews/order/${twoSupplierOrderId}`)
        .set(auth(customer1))
        .expect(200);
      // Two Review rows exist behind this order (one per fulfilling
      // trader), but the row count itself is supplier-identifying — the
      // customer must see exactly one collapsed entry, not two.
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toEqual({
        id: expect.any(String),
        rating: 4,
        comment: 'خدمة ممتازة',
        createdAt: expect.any(String),
        user: expect.objectContaining({ id: customer1.id }),
      });
      const body = JSON.stringify(res.body);
      expect(body).not.toContain('traderId');
      expect(body).not.toContain('orderId');
      expect(body).not.toContain(traderAId);
      expect(body).not.toContain(traderBId);
      expect(res.body[0].user.name).toEqual(expect.any(String));
    });

    it('200: admin sees the full rows, including which trader was reviewed', async () => {
      const res = await http()
        .get(`${P}/reviews/order/${twoSupplierOrderId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toHaveLength(2);
      expect(res.body.map((r: any) => r.traderId).sort()).toEqual([traderAId, traderBId].sort());
    });

    it("200: a different customer sees an empty array for another user's order (no leak, no error)", async () => {
      const res = await http()
        .get(`${P}/reviews/order/${twoSupplierOrderId}`)
        .set(auth(customer2))
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('200: empty array for an order without reviews / unknown id', async () => {
      const res = await http()
        .get(`${P}/reviews/order/${NIL}`)
        .set(auth(customer1))
        .expect(200);
      expect(res.body).toEqual([]);
    });
  });
});
