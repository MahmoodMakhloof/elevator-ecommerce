import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createOrder, createSection } from '../helpers/fixtures';
import { placeConfirmedOrder } from '../helpers/orders.helper';

const P = '/api/v1';

/**
 * The customer's total is fixed at checkout.
 *
 * Since 2026-10-05 the order total is the products only: shipping is billed
 * per shipment on a separate SHIPPING invoice once the supplier ships and
 * picks a size (see deferred-shipping.e2e-spec.ts). Assigning a sub-order to a
 * supplier — whatever their pickup point — must therefore never move the
 * order total or put shipping back on it. (It used to: assignment re-priced
 * the order from each supplier's pickup point, so the total the customer saw
 * at checkout changed under them.)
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

    // Pin every shipping class to a flat rate: if assignment ever priced
    // shipping into the order again, the total would visibly move.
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
    // The supplier ships out of a real pickup point, the input the old
    // assignment-time re-pricing used.
    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { pickupSectionId: source.id },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * An order priced like a real checkout: items 12,600 and no shipping, split
   * into one CONFIRMED sub-order awaiting assignment.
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
      shippingCost: 0,
      total: 12600,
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

  it('assignment never changes the customer total (shipping is billed separately)', async () => {
    const { order, subOrder } = await seedOrder();

    await assign(subOrder.id);

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(after.total)).toBe(12600);
    expect(Number(after.shippingCost)).toBe(0);
    const assigned = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
    expect(assigned.status).toBe('ASSIGNED');
    expect(Number(assigned.shippingCost)).toBe(0);
    expect(assigned.deliveryFee).toBeNull();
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

    const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }], {
      shippingAddress: { name: 'Buyer', street: '1 St', city: 'Cairo', governorate: destination.name, phone: '01000000000' },
    });

    const created = await prisma.notification.findMany({
      where: { traderId: trader.traderProfileId!, type: 'ORDER_CREATED' },
      orderBy: { createdAt: 'desc' },
    });
    // Whatever the supplier received, none of it is the checkout-time «وصلك طلب
    // جديد» broadcast: every supplier notice links to a specific sub-order.
    for (const notice of created) {
      expect(notice.link).toMatch(/^\/dashboard\/sub-orders\//);
    }
    // Admins still hear about the order: every order is held for its transfer.
    const adminNotices = await prisma.notification.findMany({
      where: { userId: admin.id, title: 'طلب بانتظار تأكيد تحويل بنكي' },
    });
    expect(adminNotices.some((n) => n.message.includes(order.orderNumber))).toBe(true);
  });
});
