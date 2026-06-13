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
 * Every test creates its OWN customer/trader actors — counters and reliability
 * scores are cumulative state, so sharing actors across tests makes the suite
 * order-dependent and flaky.
 *
 * NOTE: the POST /orders throttle (ORDER_CREATE_RATE_LIMIT) is raised to
 * 1,000,000 in .env.test exactly like the global RATE_LIMIT_LIMIT, so it is
 * not e2e-testable here — it is covered by configuration, not assertions.
 */
describe('Fake-order protection (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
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

  /** Item listed by the given trader with the given stock/price. */
  const listedItem = async (
    trader: TestActor,
    { stock = 50, price = 100 } = {}
  ) => {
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

  /** Creates an order for `customer` and walks its sub-order to SHIPPED. */
  const shippedSubOrder = async (customer: TestActor, trader: TestActor) => {
    const item = await listedItem(trader, { price: 100 });
    const orderRes = await postOrder(customer, [
      { itemId: item.id, quantity: 1 },
    ]).expect(201);

    const subOrder = await prisma.subOrder.findFirst({
      where: { orderId: orderRes.body.order.id },
    });
    expect(subOrder).toBeTruthy();
    await prisma.subOrder.update({
      where: { id: subOrder!.id },
      data: { status: 'SHIPPED' },
    });
    return subOrder!.id;
  };

  const failDelivery = (
    subOrderId: string,
    trader: TestActor,
    body: Record<string, any>
  ) =>
    http()
      .post(`${P}/sub-orders/${subOrderId}/delivery-failed`)
      .set(auth(trader))
      .send(body);

  describe('COD cap → deposit on over-cap orders', () => {
    it('within the cap: order is CONFIRMED with no deposit, suppliers assigned', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const cheap = await listedItem(trader, { price: 9000 }); // final ≈ 9270 < 20000

      const res = await postOrder(customer, [
        { itemId: cheap.id, quantity: 1 },
      ]).expect(201);
      expect(res.body.order.status).toBe('CONFIRMED');
      expect(res.body.order.depositStatus).toBe('NOT_REQUIRED');

      // suppliers were assigned (sub-orders exist)
      const subCount = await prisma.subOrder.count({
        where: { orderId: res.body.order.id },
      });
      expect(subCount).toBeGreaterThan(0);
    });

    it('over the cap: order stays PENDING with a 25% deposit and NO sub-orders', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const expensive = await listedItem(trader, { price: 25000 }); // final ≈ 25750 > 20000

      const res = await postOrder(customer, [
        { itemId: expensive.id, quantity: 1 },
      ]).expect(201);
      expect(res.body.order.status).toBe('PENDING');
      expect(res.body.order.depositStatus).toBe('PENDING');
      expect(res.body.order.depositAmount).toBeGreaterThan(0);
      // 25% of the ~25750 total
      expect(res.body.order.depositAmount).toBe(
        Math.round(res.body.order.total * 0.25)
      );

      // suppliers are NOT assigned until the deposit is confirmed
      const subCount = await prisma.subOrder.count({
        where: { orderId: res.body.order.id },
      });
      expect(subCount).toBe(0);
    });

    it('outstanding exposure counts toward the cap (third order needs a deposit)', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const cheap = await listedItem(trader, { price: 9000 }); // final ≈ 9270

      const r1 = await postOrder(customer, [{ itemId: cheap.id, quantity: 1 }]).expect(201);
      expect(r1.body.order.depositStatus).toBe('NOT_REQUIRED');
      // 9270 outstanding + 9270 = 18540 < 20000 → still no deposit
      const r2 = await postOrder(customer, [{ itemId: cheap.id, quantity: 1 }]).expect(201);
      expect(r2.body.order.depositStatus).toBe('NOT_REQUIRED');

      // 18540 outstanding + 9270 = 27810 > 20000 → deposit required
      const r3 = await postOrder(customer, [{ itemId: cheap.id, quantity: 1 }]).expect(201);
      expect(r3.body.order.depositStatus).toBe('PENDING');
    });

    it('delivered orders raise the cap by the step (no deposit under the higher cap)', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      // Two DELIVERED orders in history → cap = 20000 + 2×10000 = 40000
      for (let i = 0; i < 2; i++) {
        await prisma.order.create({
          data: {
            orderNumber: `ORD-HIST-${customer.id.slice(0, 6)}-${i}`,
            userId: customer.id,
            status: 'DELIVERED',
            total: 1000,
          },
        });
      }

      const item = await listedItem(trader, { price: 30000 }); // final ≈ 30900 < 40000
      const res = await postOrder(customer, [
        { itemId: item.id, quantity: 1 },
      ]).expect(201);
      expect(res.body.order.depositStatus).toBe('NOT_REQUIRED');
    });

    it('admin confirms the deposit → order CONFIRMED and suppliers assigned; non-admin 403', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const expensive = await listedItem(trader, { price: 25000 });

      const res = await postOrder(customer, [
        { itemId: expensive.id, quantity: 1 },
      ]).expect(201);
      const orderId = res.body.order.id;
      expect(res.body.order.depositStatus).toBe('PENDING');

      // a non-admin cannot confirm the deposit
      await http()
        .patch(`${P}/orders/${orderId}/confirm-deposit`)
        .set(auth(customer))
        .expect(403);

      // admin confirms → order released to suppliers
      const confirmed = await http()
        .patch(`${P}/orders/${orderId}/confirm-deposit`)
        .set(auth(admin))
        .expect(200);
      expect(confirmed.body.depositStatus).toBe('CONFIRMED');
      expect(confirmed.body.status).toBe('CONFIRMED');

      const subCount = await prisma.subOrder.count({ where: { orderId } });
      expect(subCount).toBeGreaterThan(0);
    });
  });

  describe('delivery-failure attribution', () => {
    it('customer-caused failure increments the counter and leaves trader reliability untouched', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const before = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });

      const subOrderId = await shippedSubOrder(customer, trader);
      await failDelivery(subOrderId, trader, { reason: 'CLIENT_REFUSED' }).expect(201);

      const user = await prisma.user.findUnique({
        where: { id: customer.id },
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
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const before = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });

      const subOrderId = await shippedSubOrder(customer, trader);
      // notes are mandatory for OTHER
      await failDelivery(subOrderId, trader, { reason: 'OTHER' }).expect(400);
      await failDelivery(subOrderId, trader, {
        reason: 'OTHER',
        notes: 'courier truck broke down',
      }).expect(201);

      const after = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });
      expect(after!.reliabilityScore).toBeLessThan(before!.reliabilityScore);

      const user = await prisma.user.findUnique({
        where: { id: customer.id },
        select: { failedDeliveries: true },
      });
      expect(user!.failedDeliveries).toBe(0);
    });

    it('SITE_NOT_READY is neutral for both sides', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');
      const before = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });

      const subOrderId = await shippedSubOrder(customer, trader);
      await failDelivery(subOrderId, trader, { reason: 'SITE_NOT_READY' }).expect(201);

      const after = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
        select: { reliabilityScore: true },
      });
      expect(after!.reliabilityScore).toBe(before!.reliabilityScore);
      const user = await prisma.user.findUnique({
        where: { id: customer.id },
        select: { failedDeliveries: true },
      });
      expect(user!.failedDeliveries).toBe(0);
    });
  });

  describe('auto-block + admin unblock', () => {
    it('blocks after 3 customer-caused failures; POST /orders 403; admin unblock restores', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const trader = await createActor(app, 'TRADER');

      for (const reason of [
        'CLIENT_REFUSED',
        'CLIENT_NOT_AVAILABLE',
        'PAYMENT_NOT_READY',
      ]) {
        const subOrderId = await shippedSubOrder(customer, trader);
        await failDelivery(subOrderId, trader, { reason }).expect(201);
      }

      const blocked = await prisma.user.findUnique({
        where: { id: customer.id },
        select: { failedDeliveries: true, orderingBlockedAt: true },
      });
      expect(blocked!.failedDeliveries).toBe(3);
      expect(blocked!.orderingBlockedAt).not.toBeNull();

      // ordering is now refused
      const item = await listedItem(trader, { price: 100 });
      const refused = await postOrder(customer, [
        { itemId: item.id, quantity: 1 },
      ]);
      expect(refused.status).toBe(403);
      expect(refused.body.message).toContain('blocked');

      // an admin SYSTEM_ALERT about the block exists
      const alert = await prisma.notification.findFirst({
        where: { type: 'SYSTEM_ALERT', userId: null, traderId: null },
        orderBy: { createdAt: 'desc' },
      });
      expect(alert).toBeTruthy();

      // non-admin cannot unblock
      await http()
        .patch(`${P}/users/${customer.id}/unblock-ordering`)
        .set(auth(customer))
        .expect(403);

      // admin unblocks → counter reset, ordering works again
      const res = await http()
        .patch(`${P}/users/${customer.id}/unblock-ordering`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.failedDeliveries).toBe(0);
      expect(res.body.orderingBlockedAt).toBeNull();

      await postOrder(customer, [{ itemId: item.id, quantity: 1 }]).expect(201);
    });
  });
});
