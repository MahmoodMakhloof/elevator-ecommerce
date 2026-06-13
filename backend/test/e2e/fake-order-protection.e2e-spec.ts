import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Fake-order protection (BREAK-THE-SYSTEM cases 3+7):
 * - tiered COD caps on order creation
 * - customer-attributed delivery failures (supplier reliability untouched)
 * - auto-block after the threshold + admin unblock
 *
 * NOTE: the POST /orders throttle (ORDER_CREATE_RATE_LIMIT) is raised to
 * 1,000,000 in .env.test exactly like the global RATE_LIMIT_LIMIT, so it is
 * not e2e-testable here — it is covered by configuration, not assertions.
 */
describe('Fake-order protection (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let attacker: TestActor; // customer who will get blocked
  let buyer: TestActor; // well-behaved customer
  let trader: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    attacker = await createActor(app, 'CUSTOMER');
    buyer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const shippingAddress = {
    name: 'Buyer',
    street: '1 Test St',
    city: 'Cairo',
    governorate: 'NowhereGov',
    phone: '01000000000',
  };

  /** Item listed by the trader with the given stock/price. */
  const listedItem = async ({ stock = 50, price = 100 } = {}) => {
    const item = await createItem(prisma);
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId,
      stock,
      supplierPrice: price,
    });
    return item;
  };

  const postOrder = (actor: TestActor, items: any[]) =>
    http().post(`${P}/orders`).set(auth(actor)).send({ items, shippingAddress });

  describe('COD cap', () => {
    it('400: a new customer cannot exceed the base cap (default 20000 EGP)', async () => {
      const expensive = await listedItem({ price: 25000 }); // final ≈ 25750 > 20000
      const res = await postOrder(buyer, [
        { itemId: expensive.id, quantity: 1 },
      ]);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('cash-on-delivery limit');
    });

    it('201: within the cap is fine, and outstanding exposure counts', async () => {
      const cheap = await listedItem({ price: 9000 }); // final ≈ 9270
      await postOrder(buyer, [{ itemId: cheap.id, quantity: 1 }]).expect(201);

      // Second 9270 order: 18540 outstanding < 20000 → allowed
      await postOrder(buyer, [{ itemId: cheap.id, quantity: 1 }]).expect(201);

      // Third: 27810 > 20000 → rejected because of the OUTSTANDING orders
      const res = await postOrder(buyer, [{ itemId: cheap.id, quantity: 1 }]);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('cash-on-delivery limit');
    });
  });

  describe('delivery-failure attribution + auto-block + unblock', () => {
    /** Creates an order for the attacker and walks its sub-order to SHIPPED. */
    const shippedSubOrderForAttacker = async () => {
      const item = await listedItem({ price: 100 });
      const orderRes = await postOrder(attacker, [
        { itemId: item.id, quantity: 1 },
      ]).expect(201);

      const subOrder = await prisma.subOrder.findFirst({
        where: { orderId: orderRes.body.id },
      });
      expect(subOrder).toBeTruthy();
      // Walk to SHIPPED through the trader transitions (ASSIGNED → ... → SHIPPED)
      await prisma.subOrder.update({
        where: { id: subOrder!.id },
        data: { status: 'SHIPPED' },
      });
      return subOrder!.id;
    };

    const failDelivery = (subOrderId: string, reason: string) =>
      http()
        .post(`${P}/sub-orders/${subOrderId}/delivery-failed`)
        .set(auth(trader))
        .send({ reason });

    it('customer-caused failure increments the counter and leaves trader reliability untouched', async () => {
      const before = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });

      const subOrderId = await shippedSubOrderForAttacker();
      await failDelivery(subOrderId, 'CLIENT_REFUSED').expect(201);

      const user = await prisma.user.findUnique({
        where: { id: attacker.id },
        select: { failedDeliveries: true, orderingBlockedAt: true },
      });
      expect(user!.failedDeliveries).toBe(1);
      expect(user!.orderingBlockedAt).toBeNull();

      const after = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });
      expect(after!.reliabilityScore).toBe(before!.reliabilityScore);
    });

    it('OTHER failure penalizes the trader, not the customer', async () => {
      const before = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });

      const subOrderId = await shippedSubOrderForAttacker();
      await failDelivery(subOrderId, 'OTHER').expect(400); // notes required for OTHER
      await http()
        .post(`${P}/sub-orders/${subOrderId}/delivery-failed`)
        .set(auth(trader))
        .send({ reason: 'OTHER', notes: 'courier truck broke down' })
        .expect(201);

      const after = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });
      expect(after!.reliabilityScore).toBeLessThan(before!.reliabilityScore);

      const user = await prisma.user.findUnique({
        where: { id: attacker.id },
        select: { failedDeliveries: true },
      });
      expect(user!.failedDeliveries).toBe(1); // unchanged from previous test
    });

    it('auto-blocks after the threshold (3) and POST /orders then returns 403', async () => {
      // failures #2 and #3 (counter already at 1)
      for (const reason of ['CLIENT_NOT_AVAILABLE', 'PAYMENT_NOT_READY']) {
        const subOrderId = await shippedSubOrderForAttacker();
        await failDelivery(subOrderId, reason).expect(201);
      }

      const user = await prisma.user.findUnique({
        where: { id: attacker.id },
        select: { failedDeliveries: true, orderingBlockedAt: true },
      });
      expect(user!.failedDeliveries).toBe(3);
      expect(user!.orderingBlockedAt).not.toBeNull();

      const item = await listedItem({ price: 100 });
      const res = await postOrder(attacker, [{ itemId: item.id, quantity: 1 }]);
      expect(res.status).toBe(403);
      expect(res.body.message).toContain('blocked');

      // admin notification about the block exists
      const alert = await prisma.notification.findFirst({
        where: { type: 'SYSTEM_ALERT', userId: null, traderId: null },
      });
      expect(alert).toBeTruthy();
    });

    it('admin unblock resets the counter and ordering works again; non-admins are 403', async () => {
      await http()
        .patch(`${P}/users/${attacker.id}/unblock-ordering`)
        .set(auth(buyer))
        .expect(403);

      const res = await http()
        .patch(`${P}/users/${attacker.id}/unblock-ordering`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.failedDeliveries).toBe(0);
      expect(res.body.orderingBlockedAt).toBeNull();

      const item = await listedItem({ price: 100 });
      await postOrder(attacker, [{ itemId: item.id, quantity: 1 }]).expect(201);
    });
  });
});
