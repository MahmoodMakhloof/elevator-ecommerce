import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { postOrder, confirmOrderPayment } from '../helpers/orders.helper';

const P = '/api/v1';

/**
 * Fake-order protection (BREAK-THE-SYSTEM case 3), end-to-end:
 *  - Every order is paid by transfer: held until an admin confirms it; COD is refused; DEPOSIT only while the admin allows it.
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

  const placeOrder = (
    customer: TestActor,
    itemId: string,
    quantity = 1,
    bankTransferAmount: 'FULL' | 'DEPOSIT' = 'FULL',
  ) =>
    postOrder(app, customer, [{ itemId, quantity }], {
      bankTransferAmount,
      shippingAddress: { name: 'Buyer', phone: '01000000000', street: 'X', city: 'Cairo', governorate: 'Cairo' },
    });

  // ── Every order is prepaid by transfer ──────────────────────────────────

  it('refuses cash on delivery', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(1000);
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        paymentMethod: 'CASH_ON_DELIVERY',
        bankTransferAmount: 'FULL',
        shippingAddress: { name: 'Buyer', phone: '01000000000', street: 'X', city: 'Cairo', governorate: 'Cairo' },
      });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام غير متاح');
  });

  it('holds a DEPOSIT order of any size until an admin confirms; confirm releases fulfillment', async () => {
    await setPolicy('order_deposit_enabled', 1);
    await setPolicy('order_deposit_percent', 0.25);
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(500); // small: no cap exempts it any more

    const res = await placeOrder(customer, item.id, 1, 'DEPOSIT');
    expect(res.status).toBe(201);
    expect(res.body.depositRequired).toBe(true);
    expect(res.body.order.depositStatus).toBe('PENDING');
    expect(res.body.order.status).toBe('PENDING');
    expect(res.body.deposit.amount).toBe(Math.round(res.body.order.total * 0.25));

    const orderId = res.body.order.id;
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

    const queue = await http().get(`${P}/orders/pending-deposit`).set(auth(admin));
    expect(queue.status).toBe(200);
    expect(queue.body.map((o: any) => o.id)).toContain(orderId);

    await confirmOrderPayment(app, admin, orderId);

    const after = await prisma.order.findUnique({ where: { id: orderId } });
    expect(after?.depositStatus).toBe('CONFIRMED');
    expect(after?.status).not.toBe('PENDING');
    expect(after?.paymentStatus).toBe('PENDING'); // balance is paid at the door
    expect(after?.depositConfirmedBy).toBe(admin.id);
    expect(await prisma.subOrder.count({ where: { orderId } })).toBeGreaterThan(0);
  });

  it('refuses DEPOSIT while deposits are switched off, but still takes FULL', async () => {
    await setPolicy('order_deposit_enabled', 0);
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(1000);

    const deposit = await placeOrder(customer, item.id, 1, 'DEPOSIT');
    expect(deposit.status).toBe(400);
    expect(JSON.stringify(deposit.body.message)).toContain('غير متاح حاليًا');

    const full = await placeOrder(customer, item.id, 1, 'FULL');
    expect(full.status).toBe(201);
    expect(Number(full.body.order.depositPercent)).toBe(1);
    await setPolicy('order_deposit_enabled', 1);
  });

  // ── Trust escalation, supplier protection, block + unblock ───────────────

  it('escalates customer to BLOCKED on repeated customer-fault failures without denting the supplier', async () => {
    await setPolicy('customer_failed_warning_threshold', 2);
    await setPolicy('customer_failed_block_threshold', 3);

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
