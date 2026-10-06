import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { placeConfirmedOrder } from '../helpers/orders.helper';

const P = '/api/v1';

/**
 * Shipping is billed per shipment after checkout (2026-10-05): the supplier
 * picks a size, the platform rate table prices it, and a separate SHIPPING
 * invoice is paid to the courier at delivery. All of it belongs to the
 * supplier — never in the order total, commission or platform dues.
 */
describe('Deferred shipping (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let otherCustomer: TestActor;
  let trader: TestActor;
  let otherTrader: TestActor;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    otherCustomer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    otherTrader = await createActor(app, 'TRADER');
  });
  afterAll(async () => { await app.close(); });

  const listed = async (supplierPrice = 3000) => {
    const item = await createItem(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
    return item;
  };
  const placeAndAssign = async (opts = {}) => {
    const item = await listed();
    const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }], opts);
    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
    return { order, sub };
  };
  const shipAsTrader = (subId: string, body: Record<string, unknown>) =>
    http().patch(`${P}/sub-orders/${subId}/status`).set(auth(trader)).send(body);

  it('the supplier must pick a shipment size to ship', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED' }).expect(400);
  });

  it('shipping prices the shipment from the rate table and issues an unpaid shipping invoice', async () => {
    const { order, sub } = await placeAndAssign();
    const totalBefore = Number((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).total);

    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'MEDIUM' }).expect(200);

    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(shipped.shippingClass).toBe('MEDIUM');
    // MEDIUM default range is [500, 1000]; the distance fraction keeps it inside.
    expect(Number(shipped.deliveryFee)).toBeGreaterThanOrEqual(500);
    expect(Number(shipped.deliveryFee)).toBeLessThanOrEqual(1000);
    expect(shipped.deliveryFeeSetAt).not.toBeNull();
    expect(Number(shipped.shippingCost)).toBe(0);

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(after.total)).toBe(totalBefore);
    expect(Number(after.shippingCost)).toBe(0);

    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.orderId).toBeNull();
    expect(inv.userId).toBe(customer.id);
    expect(inv.status).toBe('ISSUED');
    expect(Number(inv.total)).toBe(Number(shipped.deliveryFee));

    const note = await prisma.notification.findFirst({
      where: { userId: customer.id, metadata: { path: '$.reason', equals: 'DELIVERY_FEE_SET' } },
      orderBy: { createdAt: 'desc' },
    });
    expect(note?.message).toContain(String(Number(shipped.deliveryFee)));
  });

  it('admin shipping without a size falls back to the suggested size and still bills shipping', async () => {
    const { sub } = await placeAndAssign();
    await http().post(`${P}/sub-orders/${sub.id}/admin-status`).set(auth(admin)).send({ status: 'SHIPPED' }).expect(201);
    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(shipped.shippingClass).toMatch(/^(SMALL|MEDIUM|LARGE|VERY_LARGE)$/);
    expect(shipped.deliveryFee).not.toBeNull();
    expect(await prisma.invoice.count({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } })).toBe(1);
  });

  it('no shipping-cap escalation exists any more', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'VERY_LARGE' }).expect(200);
    const alerts = await prisma.notification.count({ where: { title: { contains: 'حجم شحنة أعلى من الشحن المقدَّر' } } });
    expect(alerts).toBe(0);
  });
  it('fully prepaid: the courier collects exactly the shipping fee; delivery marks the shipping invoice PAID', async () => {
    const { order, sub } = await placeAndAssign({ bankTransferAmount: 'FULL' });
    const totalBeforeShip = Number((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).total);
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const shipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(shipped.deliveryFee)).toBeGreaterThan(0);
    expect(Number((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).total)).toBe(totalBeforeShip);

    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeCloseTo(Number(shipped.deliveryFee), 2);
    expect(view.body.supplierView.deliveryFee).toBeCloseTo(Number(shipped.deliveryFee), 2);

    await shipAsTrader(sub.id, { status: 'DELIVERED' }).expect(200);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('PAID');
    expect(inv.paidAt).not.toBeNull();

    // Shipping is the supplier's money: never in the order total or platform dues.
    const done = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(done.shippingCost)).toBe(0);
    const rec = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: sub.id } });
    expect(Number(rec.margin)).toBe(Number(shipped.adminMargin));
    // Order.total never includes the fee, before or after delivery.
    expect(Number(done.total)).toBe(totalBeforeShip);
  });

  it('delivery confirmed through a delivery note also settles the shipping invoice', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const created = await http()
      .post(`${P}/delivery-notes/sub-orders/${sub.id}/create`)
      .set(auth(trader))
      .send({ notes: 'left at reception' })
      .expect(201);
    await http()
      .post(`${P}/delivery-notes/${created.body.id}/confirm`)
      .set(auth(admin))
      .send({})
      .expect(201);
    expect((await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('DELIVERED');
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('PAID');
  });

  // Failures below use reason OTHER (not the customer's fault) so the shared
  // test customer is never trust-blocked from placing the next order.
  it('a shipment cancelled after its second failed delivery cancels its shipping invoice', async () => {
    const { sub } = await placeAndAssign();
    const adminPost = (path: string, body: object) => http().post(`${P}${path}`).set(auth(admin)).send(body);
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await adminPost(`/sub-orders/${sub.id}/delivery-failed`, { reason: 'OTHER', notes: 'العنوان مش واضح' }).expect(201);
    await adminPost(`/sub-orders/${sub.id}/reschedule`, { notes: 'بكرة' }).expect(201);
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await adminPost(`/sub-orders/${sub.id}/delivery-failed`, { reason: 'OTHER', notes: 'العنوان مش واضح' }).expect(201);

    expect((await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('CANCELLED');
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('CANCELLED');
  });

  it('an admin cancelling a failed shipment cancels its shipping invoice', async () => {
    const { sub } = await placeAndAssign();
    const adminPost = (path: string, body: object) => http().post(`${P}${path}`).set(auth(admin)).send(body);
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await adminPost(`/sub-orders/${sub.id}/delivery-failed`, { reason: 'OTHER', notes: 'العنوان مش واضح' }).expect(201);
    await adminPost(`/sub-orders/${sub.id}/admin-status`, { status: 'CANCELLED', reason: 'العميل لغى' }).expect(201);

    expect((await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('CANCELLED');
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('CANCELLED');
  });

  it('cancelling the whole order cancels the shipping invoice of a failed shipment', async () => {
    const { order, sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await http().post(`${P}/sub-orders/${sub.id}/delivery-failed`).set(auth(admin)).send({ reason: 'OTHER', notes: 'العنوان مش واضح' }).expect(201);
    await http().patch(`${P}/orders/${order.id}/status`).set(auth(admin)).send({ status: 'CANCELLED' }).expect(200);

    expect((await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('CANCELLED');
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(inv.status).toBe('CANCELLED');
  });

  it('quotes every size for the supplier before shipping', async () => {
    const { sub } = await placeAndAssign();
    const res = await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(trader)).expect(200);
    expect(res.body.suggestedClass).toMatch(/^(SMALL|MEDIUM|LARGE|VERY_LARGE)$/);
    expect(res.body.quotes.map((q: any) => q.shippingClass)).toEqual(['SMALL', 'MEDIUM', 'LARGE', 'VERY_LARGE']);
    expect(res.body.quotes.every((q: any) => q.cost >= 0)).toBe(true);
    await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(customer)).expect(403);
  });

  it('re-picking the size re-prices the same unpaid shipping invoice; locked after delivery', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const first = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });

    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'LARGE' }).expect(200);
    const so = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(so.shippingClass).toBe('LARGE');
    const invs = await prisma.invoice.findMany({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(invs).toHaveLength(1);
    expect(invs[0].invoiceNumber).toBe(first.invoiceNumber);
    expect(Number(invs[0].total)).toBe(Number(so.deliveryFee));

    await shipAsTrader(sub.id, { status: 'DELIVERED' }).expect(200);
    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'SMALL' }).expect(400);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 10, reason: 'x' }).expect(400);
  });

  it('admin can override the fee with a free amount', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'MEDIUM' }).expect(200);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 350, reason: 'اتفاق مع العميل' }).expect(201);
    const so = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(so.deliveryFee)).toBe(350);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(Number(inv.total)).toBe(350);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: -1, reason: 'x' }).expect(400);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(trader)).send({ amount: 1, reason: 'x' }).expect(403);
  });

  it('a trader who does not own the shipment cannot quote or re-price it; admin can quote', async () => {
    const { sub } = await placeAndAssign();
    await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(otherTrader)).expect(403);
    await http().get(`${P}/sub-orders/${sub.id}/shipping-quotes`).set(auth(admin)).expect(200);
    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(otherTrader)).send({ shippingClass: 'SMALL' }).expect(403);
  });

  it('the fee cannot be re-picked before the shipment is shipped', async () => {
    const { sub } = await placeAndAssign();
    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'SMALL' }).expect(400);
  });

  it('an admin fee override is written to the activity log', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 120, reason: 'سبب' }).expect(201);
    const log = await prisma.activityLog.findFirst({ where: { action: 'delivery_fee_overridden', entityId: sub.id } });
    expect(log).not.toBeNull();
  });

  it('the customer sees the fee and opens the shipping invoice; another customer cannot', async () => {
    const { order, sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);

    const res = await http().get(`${P}/orders/${order.id}`).set(auth(customer)).expect(200);
    const body = res.body.order ?? res.body;
    const s = body.subOrders.find((x: any) => x.id === sub.id);
    expect(Number(s.deliveryFee)).toBeGreaterThan(0);
    expect(s.invoices).toHaveLength(1);
    expect(s.invoices[0].status).toBe('ISSUED');
    expect(JSON.stringify(body)).not.toContain(trader.traderProfileId!);

    const invId = s.invoices[0].id;
    const inv = await http().get(`${P}/invoices/${invId}`).set(auth(customer)).expect(200);
    expect(inv.body.invoiceType).toBe('SHIPPING');
    expect(inv.body.subOrder.order.orderNumber).toBe(body.orderNumber);
    expect(JSON.stringify(inv.body)).not.toContain(trader.traderProfileId!);

    const html = await http().get(`${P}/invoices/${invId}/html`).set(auth(customer)).expect(200);
    expect(html.text).toContain('فاتورة شحن');
    expect(html.text).toContain(body.orderNumber);
    expect(html.text).toContain('غير مدفوعة');

    await http().get(`${P}/invoices/${invId}`).set(auth(otherCustomer)).expect(403);
  });

  it('a supplier cannot re-pick the size after an admin overrode the fee', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await http().post(`${P}/sub-orders/${sub.id}/admin-delivery-fee`).set(auth(admin)).send({ amount: 275, reason: 'اتفاق' }).expect(201);
    const res = await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'LARGE' }).expect(400);
    expect(res.body.message).toContain('سعر الشحن اتحدد من الإدارة');
    const so = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(so.deliveryFee)).toBe(275);
    expect(so.deliveryFeeOverriddenAt).not.toBeNull();
  });

  it('a supplier re-pick is written to the activity log with the old and new size and fee', async () => {
    const { sub } = await placeAndAssign();
    await shipAsTrader(sub.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const before = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    await http().patch(`${P}/sub-orders/${sub.id}/delivery-fee`).set(auth(trader)).send({ shippingClass: 'LARGE' }).expect(200);
    const after = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    const log = await prisma.activityLog.findFirstOrThrow({ where: { action: 'delivery_fee_repicked', entityId: sub.id } });
    expect(log.userId).toBe(trader.id);
    expect(log.metadata).toMatchObject({
      previousClass: 'SMALL',
      nextClass: 'LARGE',
      previous: Number(before.deliveryFee),
      next: Number(after.deliveryFee),
    });
  });

  it('a multi-supplier order gets one shipping invoice and one fee notice per shipment', async () => {
    const itemA = await createItem(prisma);
    await createListing(prisma, { itemId: itemA.id, supplierId: trader.traderProfileId!, supplierPrice: 3000, stock: 10 });
    const itemB = await createItem(prisma);
    await createListing(prisma, { itemId: itemB.id, supplierId: otherTrader.traderProfileId!, supplierPrice: 2000, stock: 10 });
    const { order } = await placeConfirmedOrder(app, customer, admin, [
      { itemId: itemA.id, quantity: 1 },
      { itemId: itemB.id, quantity: 1 },
    ]);
    const placed = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    const subs = await prisma.subOrder.findMany({ where: { orderId: order.id } });
    expect(subs).toHaveLength(2);
    const subA = subs.find((s) => s.traderId === trader.traderProfileId)!;
    const subB = subs.find((s) => s.traderId === otherTrader.traderProfileId)!;
    expect(subA).toBeDefined();
    expect(subB).toBeDefined();

    await shipAsTrader(subA.id, { status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    await http().patch(`${P}/sub-orders/${subB.id}/status`).set(auth(otherTrader)).send({ status: 'SHIPPED', shippingClass: 'LARGE' }).expect(200);

    const [shippedA, shippedB] = await Promise.all([
      prisma.subOrder.findUniqueOrThrow({ where: { id: subA.id } }),
      prisma.subOrder.findUniqueOrThrow({ where: { id: subB.id } }),
    ]);
    const invoices = await prisma.invoice.findMany({ where: { subOrderId: { in: [subA.id, subB.id] }, invoiceType: 'SHIPPING' } });
    expect(invoices).toHaveLength(2);
    const invA = invoices.find((i) => i.subOrderId === subA.id)!;
    const invB = invoices.find((i) => i.subOrderId === subB.id)!;
    expect(Number(invA.total)).toBe(Number(shippedA.deliveryFee));
    expect(Number(invB.total)).toBe(Number(shippedB.deliveryFee));
    expect(invA.orderId).toBeNull();
    expect(invB.orderId).toBeNull();
    expect(invA.status).toBe('ISSUED');
    expect(invB.status).toBe('ISSUED');

    const notices = await prisma.notification.findMany({
      where: {
        userId: customer.id,
        AND: [
          { metadata: { path: '$.reason', equals: 'DELIVERY_FEE_SET' } },
          { metadata: { path: '$.orderId', equals: order.id } },
        ],
      },
    });
    expect(notices).toHaveLength(2);
    expect(new Set(notices.map((n: any) => n.metadata.subOrderId))).toEqual(new Set([subA.id, subB.id]));

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(Number(after.total)).toBe(Number(placed.total));
    expect(Number(after.shippingCost)).toBe(0);
  });

  it('a rescheduled shipment drops its fee and voids its invoice; the next ship re-prices and revives the same invoice', async () => {
    const item = await listed();
    await createListing(prisma, { itemId: item.id, supplierId: otherTrader.traderProfileId!, supplierPrice: 3000, stock: 10 });
    const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }]);
    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
    const owner = sub.traderId === trader.traderProfileId ? trader : otherTrader;
    const replacement = owner === trader ? otherTrader : trader;
    const adminPost = (path: string, body: object) => http().post(`${P}${path}`).set(auth(admin)).send(body);

    await http().patch(`${P}/sub-orders/${sub.id}/status`).set(auth(owner)).send({ status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
    const first = await prisma.invoice.findFirstOrThrow({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    await adminPost(`/sub-orders/${sub.id}/delivery-failed`, { reason: 'OTHER', notes: 'العنوان مش واضح' }).expect(201);
    await adminPost(`/sub-orders/${sub.id}/reschedule`, { notes: 'بكرة' }).expect(201);

    const rescheduled = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(rescheduled.status).toBe('ASSIGNED');
    expect(rescheduled.deliveryFee).toBeNull();
    expect(rescheduled.deliveryFeeSetAt).toBeNull();
    expect(rescheduled.deliveryFeeOverriddenAt).toBeNull();
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: first.id } })).status).toBe('CANCELLED');

    await adminPost(`/sub-orders/${sub.id}/reassign`, { traderId: replacement.traderProfileId, reason: 'تاجر أقرب' }).expect(201);
    await http().patch(`${P}/sub-orders/${sub.id}/status`).set(auth(replacement)).send({ status: 'SHIPPED', shippingClass: 'LARGE' }).expect(200);

    const reshipped = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(reshipped.shippingClass).toBe('LARGE');
    const invs = await prisma.invoice.findMany({ where: { subOrderId: sub.id, invoiceType: 'SHIPPING' } });
    expect(invs).toHaveLength(1);
    expect(invs[0].invoiceNumber).toBe(first.invoiceNumber);
    expect(invs[0].status).toBe('ISSUED');
    expect(Number(invs[0].total)).toBe(Number(reshipped.deliveryFee));
  });
});
