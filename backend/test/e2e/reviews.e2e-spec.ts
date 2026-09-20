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
 */
describe('Reviews (e2e)', () => {
  let app: INestApplication;
  let customer1: TestActor;
  let customer2: TestActor;

  let traderId: string; // TraderProfile id reviewed via orders
  let itemId: string;
  let deliveredOrder1Id: string; // customer1, DELIVERED, subOrder -> trader
  let deliveredOrder2Id: string; // customer2, DELIVERED, subOrder -> trader
  let pendingOrderId: string; // customer1, PENDING, subOrder -> trader
  let reviewableOrderId: string; // customer2, DELIVERED, used by reviewable-orders flow
  let reviewableTraderId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    customer1 = await createActor(app, 'CUSTOMER');
    customer2 = await createActor(app, 'CUSTOMER');

    const trader = await createTrader(prisma);
    traderId = trader.id;
    itemId = (await createItem(prisma)).id;

    const d1 = await createOrder(prisma, { userId: customer1.id, status: 'DELIVERED' });
    deliveredOrder1Id = d1.id;
    await createSubOrder(prisma, { orderId: d1.id, traderId, status: 'DELIVERED' });

    const d2 = await createOrder(prisma, { userId: customer2.id, status: 'DELIVERED' });
    deliveredOrder2Id = d2.id;
    await createSubOrder(prisma, { orderId: d2.id, traderId, status: 'DELIVERED' });

    const pending = await createOrder(prisma, { userId: customer1.id, status: 'PENDING' });
    pendingOrderId = pending.id;
    await createSubOrder(prisma, { orderId: pending.id, traderId });

    // A second trader/order kept pristine for the reviewable-orders flow.
    const trader2 = await createTrader(prisma);
    reviewableTraderId = trader2.id;
    const d3 = await createOrder(prisma, { userId: customer2.id, status: 'DELIVERED' });
    reviewableOrderId = d3.id;
    await createSubOrder(prisma, { orderId: d3.id, traderId: trader2.id, status: 'DELIVERED' });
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
      await http().get(`${P}/reviews/order/${deliveredOrder1Id}`).expect(401);
    });
  });

  // ---------------- POST /reviews ----------------

  describe('POST /reviews', () => {
    it.each([0, 6, -1])('400: rating %p is outside the 1-5 bounds', async (rating) => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating, orderId: deliveredOrder1Id })
        .expect(400);
    });

    it('400: rating missing', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ orderId: deliveredOrder1Id })
        .expect(400);
    });

    it('404: nonexistent orderId', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: NIL })
        .expect(404);
    });

    it("400 IDOR: cannot review another user's order", async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 5, orderId: deliveredOrder1Id })
        .expect(400);
      expect(res.body.message).toMatch(/own orders/i);
    });

    it('400: cannot review an order that is not DELIVERED', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: pendingOrderId })
        .expect(400);
      expect(res.body.message).toMatch(/delivered/i);
    });

    it('201: review on own delivered order; traderId auto-filled from the sub-order server-side but never returned to the customer; trader rating aggregate updated', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 5, orderId: deliveredOrder1Id, comment: 'Excellent supplier' })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          userId: customer1.id,
          orderId: deliveredOrder1Id,
          rating: 5,
          comment: 'Excellent supplier',
        }),
      );
      // The submitting customer never learns which supplier they reviewed —
      // traderId defaults from subOrders[0] server-side (verified via the DB
      // row below) but must never come back in the API response.
      expect(res.body.traderId).toBeUndefined();
      expect(res.body.trader).toBeUndefined();
      expect(res.body.user).toEqual(expect.objectContaining({ id: customer1.id }));

      const dbReview = await getPrisma(app).review.findUnique({ where: { id: res.body.id } });
      expect(dbReview!.traderId).toBe(traderId);

      const profile = await getPrisma(app).traderProfile.findUnique({ where: { id: traderId } });
      expect(profile!.rating).toBeCloseTo(5);
    });

    it('400: duplicate review for the same order+trader', async () => {
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer1))
        .send({ rating: 1, orderId: deliveredOrder1Id, traderId })
        .expect(400);
      expect(res.body.message).toMatch(/already reviewed/i);
      // Aggregate untouched by the rejected attempt.
      const profile = await getPrisma(app).traderProfile.findUnique({ where: { id: traderId } });
      expect(profile!.rating).toBeCloseTo(5);
    });

    it('201: second review by another customer re-averages the trader rating', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 3, orderId: deliveredOrder2Id })
        .expect(201);

      const profile = await getPrisma(app).traderProfile.findUnique({ where: { id: traderId } });
      expect(profile!.rating).toBeCloseTo(4); // (5 + 3) / 2
    });

    it('201 (real rule): a review WITHOUT orderId is accepted with no purchase verification', async () => {
      // The service only gates when orderId is present. An item-only review
      // passes straight through (and is stored isVerified=false).
      const res = await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 2, itemId, comment: 'never bought this' })
        .expect(201);
      expect(res.body.itemId).toBe(itemId);
      expect(res.body.orderId).toBeNull();
      const db = await getPrisma(app).review.findUnique({ where: { id: res.body.id } });
      expect(db!.isVerified).toBe(false);
    });

    it('400: nonexistent traderId fails the FK constraint', async () => {
      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 4, traderId: NIL })
        .expect(400);
    });
  });

  // ---------------- GET /reviews/reviewable-orders ----------------

  describe('GET /reviews/reviewable-orders', () => {
    it('200: lists only own delivered orders with unreviewed traders, then drops them once reviewed', async () => {
      const before = await http()
        .get(`${P}/reviews/reviewable-orders`)
        .set(auth(customer2))
        .expect(200);
      const beforeIds = before.body.map((o: any) => o.id);
      expect(beforeIds).toContain(reviewableOrderId);
      expect(beforeIds).not.toContain(pendingOrderId); // not delivered
      expect(beforeIds).not.toContain(deliveredOrder1Id); // another user's order
      const entry = before.body.find((o: any) => o.id === reviewableOrderId);
      // Never the trader's id or name — only the order-line (subOrder)
      // reference, which is not supplier identity.
      expect(entry.unreviewedTraders).toEqual([
        { subOrderId: expect.any(String) },
      ]);
      expect(JSON.stringify(before.body)).not.toContain(reviewableTraderId);

      await http()
        .post(`${P}/reviews`)
        .set(auth(customer2))
        .send({ rating: 4, orderId: reviewableOrderId })
        .expect(201);

      const after = await http()
        .get(`${P}/reviews/reviewable-orders`)
        .set(auth(customer2))
        .expect(200);
      expect(after.body.map((o: any) => o.id)).not.toContain(reviewableOrderId);
    });
  });

  // ---------------- GET /reviews/order/:orderId ----------------

  describe('GET /reviews/order/:orderId', () => {
    it('200: returns the reviews of an order with reviewer name', async () => {
      const res = await http()
        .get(`${P}/reviews/order/${deliveredOrder1Id}`)
        .set(auth(customer1))
        .expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toEqual(
        expect.objectContaining({ orderId: deliveredOrder1Id, rating: 5 }),
      );
      expect(res.body[0].user.name).toEqual(expect.any(String));
    });

    it('200: empty array for an order without reviews / unknown id', async () => {
      const res = await http()
        .get(`${P}/reviews/order/${NIL}`)
        .set(auth(customer1))
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it("200 (real rule): no ownership check — any authenticated user can read another user's order reviews", async () => {
      // Documents actual behavior: the endpoint takes any orderId without
      // verifying the caller is a party to the order.
      const res = await http()
        .get(`${P}/reviews/order/${deliveredOrder1Id}`)
        .set(auth(customer2))
        .expect(200);
      expect(res.body).toHaveLength(1);
    });
  });
});
