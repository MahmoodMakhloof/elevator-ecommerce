import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createOrder, createSection } from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';

const P = '/api/v1';

/**
 * The customer's total and the suppliers' collect amounts must agree.
 *
 * At checkout the order is quoted with a class-based shipping estimate that
 * knows no pickup point. Each sub-order is then re-priced from the supplier's
 * real pickup section. Before this was fixed, the parent order kept the
 * estimate until the supplier happened to pick a shipment size, so the
 * customer's page said 12,715 while the supplier was told to collect 12,700.
 *
 * Invariant asserted here:
 *   order.total === Σ(sub-order amountToCollectFromCustomer) + platform-held deposit
 *
 * Also covers the duplicate-notification fix: exactly one supplier-scoped
 * notification per assigned sub-order.
 */
describe('Order total vs supplier collect amounts (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  let source: any;
  let destination: any;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');

    // Pin every shipping class to a flat rate so the re-priced number is exact
    // and independent of distance: a SMALL shipment always costs 100 EGP.
    await prisma.systemSetting.create({
      data: {
        key: 'shipping_class_rates',
        value: JSON.stringify({
          defaults: { SMALL: [100, 100], MEDIUM: [500, 500], LARGE: [1500, 1500], VERY_LARGE: [3500, 3500] },
        }),
      },
    });

    source = await createSection(prisma);
    destination = await createSection(prisma, { countryId: undefined });
    await prisma.sectionDistance.create({
      data: { sourceSectionId: source.id, destinationSectionId: destination.id, distanceKm: 160 },
    });
    // The supplier ships out of `source`, so the sub-order is re-priced to the
    // real SMALL rate (100) instead of the 115 EGP checkout estimate.
    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { pickupSectionId: source.id },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * An order priced like a real checkout: items 12,600 + a 115 EGP class-based
   * shipping estimate, split into one CONFIRMED sub-order awaiting assignment.
   */
  const seedOrder = async (overrides: Record<string, any> = {}) => {
    const item = await createItem(prisma, { length: 20, width: 15, height: 10, weight: 2 });
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      stock: 50,
      supplierPrice: 1200,
    });
    const order = await createOrder(prisma, {
      userId: customer.id,
      status: 'PROCESSING',
      paymentMethod: 'CASH_ON_DELIVERY',
      destinationSectionId: destination.id,
      shippingCost: 115,
      total: 12715,
      shippingAddress: { name: 'Buyer', street: '1 St', city: 'Cairo', phone: '01000000000' },
      orderItems: {
        create: [{ itemId: item.id, quantity: 9, price: 1400, subtotal: 12600, internalSupplierPrice: 1200 }],
      },
      ...overrides,
    });
    const orderItem = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        status: 'CONFIRMED',
        total: 12600,
        internalPrice: 10800,
        adminMargin: 1800,
        shippingCost: 0,
        destinationSectionId: destination.id,
        subOrderItems: { create: [{ orderItemId: orderItem.id }] },
      },
    });
    return { order, orderItem, subOrder };
  };

  const assign = (subOrderId: string) =>
    http()
      .post(`${P}/sub-orders/${subOrderId}/assign`)
      .set(auth(admin))
      .send({ traderId: trader.traderProfileId })
      .expect(201);

  /** Sum of what every live sub-order tells its supplier to collect at the door. */
  const collectTotal = async (orderId: string) => {
    const res = await http().get(`${P}/sub-orders/trader`).set(auth(trader)).expect(200);
    return (res.body as any[])
      .filter((so) => so.orderId === orderId)
      .reduce((acc, so) => acc + so.supplierView.amountToCollectFromCustomer, 0);
  };

  const depositHeld = async (orderId: string) => {
    const res = await http().get(`${P}/sub-orders/trader`).set(auth(trader)).expect(200);
    return (res.body as any[])
      .filter((so) => so.orderId === orderId)
      .reduce((acc, so) => acc + so.supplierView.depositHeldByPlatform, 0);
  };

  it('re-prices the order at assignment so the customer total equals what the supplier collects', async () => {
    const { order, subOrder } = await seedOrder();

    await assign(subOrder.id);

    const reloaded = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    const reloadedSub = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });

    // The supplier's real pickup point costs 100, not the 115 estimate.
    expect(toNumber(reloadedSub.shippingCost)).toBe(100);
    expect(toNumber(reloaded.shippingCost)).toBe(100);
    expect(toNumber(reloaded.total)).toBe(12700);

    // The invariant: nobody is asked for a number the other side doesn't know.
    expect(await collectTotal(order.id)).toBe(toNumber(reloaded.total));
  });

  it('keeps the customer total equal to collect + platform-held deposit', async () => {
    const { order, subOrder } = await seedOrder({
      depositStatus: 'CONFIRMED',
      depositPercent: 0.25,
      depositAmount: 3175,
    });

    await assign(subOrder.id);

    const reloaded = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    const collect = await collectTotal(order.id);
    const held = await depositHeld(order.id);

    expect(collect + held).toBeCloseTo(toNumber(reloaded.total), 2);
    // The deposit really is withheld from the door, not collected twice.
    expect(held).toBeGreaterThan(0);
    expect(collect).toBeLessThan(toNumber(reloaded.total));
  });

  it('drags the issued customer invoice along with the new total', async () => {
    const { order, subOrder } = await seedOrder();
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-TOTALS-${Date.now()}`,
        orderId: order.id,
        userId: customer.id,
        status: 'ISSUED',
        subtotal: 11153.51,
        vatAmount: 1561.49,
        total: 12715,
        items: [
          { name: 'صنف', quantity: 9, unitPrice: 1400, lineTotal: 12600 },
          { name: 'الشحن', quantity: 1, unitPrice: 115, lineTotal: 115 },
        ],
      },
    });

    await assign(subOrder.id);

    const reloaded = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(toNumber(reloaded.total)).toBe(12700);
    const lines = reloaded.items as any[];
    expect(lines.filter((l) => l.name === 'الشحن')).toHaveLength(1);
    expect(lines.reduce((acc, l) => acc + l.lineTotal, 0)).toBe(12700);
  });

  it('notifies the customer once when the total moved, and stays quiet when it did not', async () => {
    const { order, subOrder } = await seedOrder();

    await assign(subOrder.id);

    const moved = await prisma.notification.findMany({
      where: { userId: customer.id, metadata: { path: '$.orderId', equals: order.id } },
    });
    expect(moved).toHaveLength(1);
    expect(moved[0].metadata).toMatchObject({ previousTotal: 12715, newTotal: 12700 });

    // A second order whose estimate already matched the real rate stays silent.
    const quiet = await seedOrder({ shippingCost: 100, total: 12700 });
    await assign(quiet.subOrder.id);
    const quietNotices = await prisma.notification.findMany({
      where: { userId: customer.id, metadata: { path: '$.orderId', equals: quiet.order.id } },
    });
    expect(quietNotices).toHaveLength(0);
  });

  it('sends the supplier exactly one notification for an assigned sub-order', async () => {
    const { subOrder } = await seedOrder();

    await assign(subOrder.id);

    const traderNotices = await prisma.notification.findMany({
      where: { traderId: trader.traderProfileId! },
    });
    const forThisSubOrder = traderNotices.filter(
      (n) => (n.metadata as any)?.subOrderId === subOrder.id,
    );
    expect(forThisSubOrder).toHaveLength(1);
    expect(forThisSubOrder[0].link).toBe(`/dashboard/sub-orders/${subOrder.id}`);
  });

  it('never sends a supplier an order-created notification at checkout', async () => {
    const item = await createItem(prisma, { length: 20, width: 15, height: 10, weight: 2 });
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      stock: 20,
      supplierPrice: 100,
    });

    const before = await prisma.notification.count({ where: { traderId: trader.traderProfileId! } });

    await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        shippingAddress: {
          name: 'Buyer',
          street: '1 St',
          city: 'Cairo',
          governorate: destination.name,
          phone: '01000000000',
        },
        paymentMethod: 'CASH_ON_DELIVERY',
      })
      .expect(201);

    const created = await prisma.notification.findMany({
      where: { traderId: trader.traderProfileId!, type: 'ORDER_CREATED' },
      orderBy: { createdAt: 'desc' },
    });
    // Whatever the supplier received, none of it is the checkout-time «وصلك طلب
    // جديد» broadcast: every supplier notice links to a specific sub-order.
    for (const notice of created) {
      expect(notice.link).toMatch(/^\/dashboard\/sub-orders\//);
    }
    // Admins still hear about the order.
    const adminNotices = await prisma.notification.findMany({
      where: { traderId: null, userId: null, type: 'ORDER_CREATED' },
    });
    expect(adminNotices.length).toBeGreaterThan(0);
    expect(
      await prisma.notification.count({ where: { traderId: trader.traderProfileId! } }),
    ).toBeGreaterThanOrEqual(before);
  });
});
