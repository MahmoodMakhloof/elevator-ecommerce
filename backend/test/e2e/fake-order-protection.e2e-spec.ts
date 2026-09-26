import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Fake-order protection (BREAK-THE-SYSTEM case 3), end-to-end:
 *  - COD orders above the customer's tiered cap are HELD pending a deposit;
 *    no supplier sub-order is created until an admin confirms/waives it.
 *  - Customer-fault delivery failures (no-show / refusal) escalate the
 *    customer NORMAL → WARNING → BLOCKED and DON'T dent the supplier's
 *    reliability; a BLOCKED customer is refused at checkout.
 *  - An OTHER (supplier-fault) failure still penalizes the supplier and does
 *    NOT touch the customer.
 *  - Admins can see flagged customers + history and lift a block.
 */
describe('Fake-order protection (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    // Orders must resolve a destination section (governorate coverage); this
    // name-matches the shippingAddress.governorate used below.
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const setPolicy = (key: string, value: number) =>
    prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    });

  /** Item + ACTIVE listing owned by a fresh verified trader, priced as given. */
  const seedSellableItem = async (supplierPrice: number, stock = 100) => {
    const trader = await createActor(app, 'TRADER');
    const item = await createItem(prisma);
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      supplierPrice,
      stock,
    });
    return { trader, item };
  };

  /** A SHIPPED sub-order owned by `trader` for an order placed by `customer`. */
  const seedShippedSubOrder = async (customer: TestActor, trader: TestActor) => {
    const order = await prisma.order.create({
      data: {
        orderNumber: `ORD-FOP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: customer.id,
        traderId: trader.traderProfileId,
        status: 'CONFIRMED',
        paymentStatus: 'PENDING',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 1000,
      },
    });
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: trader.traderProfileId,
        status: 'SHIPPED',
        total: 1000,
      },
    });
    return { order, subOrder };
  };

  const placeOrder = (customer: TestActor, itemId: string, quantity = 1) =>
    http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId, quantity }],
        shippingAddress: { street: 'X', city: 'Cairo', governorate: 'Cairo' },
      });

  // ── Deposit on large orders ──────────────────────────────────────────────

  it('holds an over-cap order pending a deposit; admin confirm releases fulfillment', async () => {
    await setPolicy('cod_cap_base_egp', 1000); // any real order exceeds this
    await setPolicy('order_deposit_percent', 0.25);
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(5000);

    const res = await placeOrder(customer, item.id);
    expect(res.status).toBe(201);
    expect(res.body.depositRequired).toBe(true);
    expect(res.body.order.depositStatus).toBe('PENDING');
    expect(res.body.order.status).toBe('PENDING');
    expect(res.body.deposit.amount).toBe(Math.round(res.body.order.total * 0.25));

    const orderId = res.body.order.id;
    // No supplier is committed yet.
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

    // Order shows up in the admin's pending-deposit queue.
    const queue = await http()
      .get(`${P}/orders/pending-deposit`)
      .set(auth(admin));
    expect(queue.status).toBe(200);
    expect(queue.body.map((o: any) => o.id)).toContain(orderId);

    // Admin confirms the deposit → fulfillment released.
    const settle = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({ action: 'CONFIRM' });
    expect(settle.status).toBe(200);

    const after = await prisma.order.findUnique({ where: { id: orderId } });
    expect(after?.depositStatus).toBe('CONFIRMED');
    // Released from the deposit hold; fulfillment may have already advanced it
    // past CONFIRMED via automatic sub-order assignment.
    expect(after?.status).not.toBe('PENDING');
    expect(after?.depositConfirmedBy).toBe(admin.id);
    expect(await prisma.subOrder.count({ where: { orderId } })).toBeGreaterThan(0);
  });

  it('lets an order within the cap through with no deposit and immediate fulfillment', async () => {
    await setPolicy('cod_cap_base_egp', 100_000_000); // cap effectively unlimited
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(5000);

    const res = await placeOrder(customer, item.id);
    expect(res.status).toBe(201);
    expect(res.body.depositRequired).toBe(false);
    expect(res.body.order.depositStatus).toBe('NOT_REQUIRED');
    expect(res.body.order.status).toBe('CONFIRMED');
    expect(
      await prisma.subOrder.count({ where: { orderId: res.body.order.id } }),
    ).toBeGreaterThan(0);
  });

  // ── Trust escalation, supplier protection, block + unblock ───────────────

  it('escalates customer to BLOCKED on repeated customer-fault failures without denting the supplier', async () => {
    await setPolicy('customer_failed_warning_threshold', 2);
    await setPolicy('customer_failed_block_threshold', 3);
    await setPolicy('cod_cap_base_egp', 100_000_000); // isolate from deposit logic

    const customer = await createActor(app, 'CUSTOMER');
    const trader = await createActor(app, 'TRADER');
    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { reliabilityScore: 100 },
    });

    const reportRefusal = async () => {
      const { subOrder } = await seedShippedSubOrder(customer, trader);
      const r = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(trader))
        .send({ reason: 'CLIENT_REFUSED' });
      expect(r.status).toBe(201);
      // Customer-fault claims are penalised only after an admin confirms them
      // (2026-09-25 audit, owner decision).
      const review = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failure/review`)
        .set(auth(admin))
        .send({ action: 'CONFIRM' });
      expect([200, 201]).toContain(review.status);
    };

    await reportRefusal();
    let u = await prisma.user.findUnique({ where: { id: customer.id } });
    expect(u?.failedDeliveries).toBe(1);
    expect(u?.trustStatus).toBe('NORMAL');

    await reportRefusal();
    u = await prisma.user.findUnique({ where: { id: customer.id } });
    expect(u?.trustStatus).toBe('WARNING');

    await reportRefusal();
    u = await prisma.user.findUnique({ where: { id: customer.id } });
    expect(u?.failedDeliveries).toBe(3);
    expect(u?.trustStatus).toBe('BLOCKED');
    expect(u?.blockedAt).toBeTruthy();

    // Supplier reliability is untouched by customer-fault failures.
    const t = await prisma.traderProfile.findUnique({
      where: { id: trader.traderProfileId! },
    });
    expect(t?.reliabilityScore).toBe(100);

    // Blocked customer is refused at checkout.
    const { item } = await seedSellableItem(1000);
    const blocked = await placeOrder(customer, item.id);
    expect(blocked.status).toBe(403);

    // Admin sees the customer flagged, with full failed-delivery history.
    const flagged = await http()
      .get(`${P}/admin/customers/flagged`)
      .set(auth(admin));
    expect(flagged.status).toBe(200);
    expect(flagged.body.map((c: any) => c.id)).toContain(customer.id);

    const trust = await http()
      .get(`${P}/admin/customers/${customer.id}/trust`)
      .set(auth(admin));
    expect(trust.status).toBe(200);
    expect(trust.body.failedDeliveries).toBe(3);
    expect(trust.body.history.length).toBeGreaterThanOrEqual(3);
    expect(trust.body.history[0].reason).toBe('CLIENT_REFUSED');

    // Admin lifts the block → customer can order again.
    const unblock = await http()
      .patch(`${P}/admin/customers/${customer.id}/unblock`)
      .set(auth(admin));
    expect(unblock.status).toBe(200);
    expect(unblock.body.trustStatus).toBe('NORMAL');

    const reorder = await placeOrder(customer, item.id);
    expect(reorder.status).toBe(201);
  });

  it('penalizes the supplier (not the customer) for an OTHER-reason failure', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const trader = await createActor(app, 'TRADER');
    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { reliabilityScore: 100 },
    });

    const { subOrder } = await seedShippedSubOrder(customer, trader);
    const r = await http()
      .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
      .set(auth(trader))
      .send({ reason: 'OTHER', notes: 'truck broke down' });
    expect(r.status).toBe(201);

    const t = await prisma.traderProfile.findUnique({
      where: { id: trader.traderProfileId! },
    });
    expect(t?.reliabilityScore).toBe(92); // -8 supplier penalty

    const u = await prisma.user.findUnique({ where: { id: customer.id } });
    expect(u?.failedDeliveries).toBe(0); // customer untouched
    expect(u?.trustStatus).toBe('NORMAL');
  });
});
