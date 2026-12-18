import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createOrder } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Supplier-facing order access and the delivery lifecycle guards.
 *
 * Owner decision: suppliers never see the platform margin. They see what they
 * are owed (their listing price) and how much cash to collect at the door.
 *
 * Covers:
 *  1. PATCH /orders/:id/status is admin-only; GET /orders(/:id) for suppliers
 *     requires owning a sub-order and returns only their trimmed part.
 *  2. GET /sub-orders/:id + trader lists: trimmed shape + supplierView money.
 *  3. Newly assigned trader is notified (traderId-scoped).
 *  4. Default trader list includes failed/rescheduled/cancelled; failures
 *     notify admins; admin reschedule notifies the trader.
 *  5. Second delivery failure restores stock.
 *  6. Status writes are conditional (no DELIVERED overwrite).
 *  7. Delivery-note confirm requires SHIPPED and goes through the real
 *     delivery path; reject is admin-only and leaves the sub-order alone.
 */
describe('Trader order access & delivery guards (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let manufacturer: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER', { phone: '01011112222' });
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    manufacturer = await createActor(app, 'CABIN_MANUFACTURER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /**
   * An order split between traderA (items 550 + shipping 50, supplier price
   * 500) and traderB (items 400, supplier price 300). Order total 1000.
   * Both traders also list both items, so "has a listing" is never enough.
   */
  const seedSplitOrder = async (orderOverrides: Record<string, any> = {}) => {
    const itemA = await createItem(prisma, { nameAr: 'مكون أ', images: ['/a.jpg'] });
    const itemB = await createItem(prisma);
    for (const t of [traderA, traderB]) {
      for (const it of [itemA, itemB]) {
        await createListing(prisma, { itemId: it.id, supplierId: t.traderProfileId!, stock: 10 });
      }
    }
    const order = await createOrder(prisma, {
      userId: customer.id,
      status: 'PROCESSING',
      paymentMethod: 'CASH_ON_DELIVERY',
      total: 1000,
      shippingCost: 50,
      adminMargin: 150,
      billingAddress: { street: 'secret billing' },
      paymentReceiptUrl: '/uploads/receipt.jpg',
      shippingAddress: { name: 'Buyer', street: '1 Test St', city: 'Cairo', phone: '01000000000' },
      notes: 'ring twice',
      orderItems: {
        create: [
          { itemId: itemA.id, quantity: 1, price: 550, subtotal: 550, internalSupplierPrice: 500, adminMargin: 50 },
          { itemId: itemB.id, quantity: 1, price: 400, subtotal: 400, internalSupplierPrice: 300, adminMargin: 100 },
        ],
      },
      ...orderOverrides,
    });
    const oiA = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id, itemId: itemA.id } });
    const oiB = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id, itemId: itemB.id } });
    const subA = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: traderA.traderProfileId!,
        status: 'ASSIGNED',
        total: 550,
        shippingCost: 50,
        internalPrice: 500,
        adminMargin: 50,
        assignedAt: new Date(),
        subOrderItems: { create: [{ orderItemId: oiA.id }] },
        assignmentHistory: {
          create: [{ traderId: traderB.traderProfileId!, status: 'REJECTED', assignedAt: new Date() }],
        },
      },
    });
    const subB = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: traderB.traderProfileId!,
        status: 'ASSIGNED',
        total: 400,
        internalPrice: 300,
        adminMargin: 100,
        assignedAt: new Date(),
        subOrderItems: { create: [{ orderItemId: oiB.id }] },
      },
    });
    return { order, itemA, itemB, subA, subB };
  };

  /** Single-item COD order + sub-order for `trader` in `status`, with a stocked listing. */
  const seedSubOrder = async ({
    trader = traderA,
    status = 'SHIPPED',
    qty = 2,
    stock = 5,
    subOrderOverrides = {} as Record<string, any>,
  } = {}) => {
    const item = await createItem(prisma);
    const listing = await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      stock,
      supplierPrice: 100,
    });
    const order = await createOrder(prisma, {
      userId: customer.id,
      status: 'PROCESSING',
      paymentMethod: 'CASH_ON_DELIVERY',
      total: 103 * qty,
      orderItems: { create: [{ itemId: item.id, quantity: qty, price: 103, subtotal: 103 * qty }] },
    });
    const orderItem = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: trader.traderProfileId!,
        status: status as any,
        total: 103 * qty,
        internalPrice: 100 * qty,
        adminMargin: 3 * qty,
        assignedAt: new Date(),
        subOrderItems: { create: [{ orderItemId: orderItem.id }] },
        ...subOrderOverrides,
      },
    });
    return { item, listing, order, orderItem, subOrder };
  };

  /** Keys that must never reach a supplier. */
  const expectNoMarginOrPrivateData = (subOrderView: any) => {
    expect(subOrderView).not.toHaveProperty('adminMargin');
    expect(subOrderView).not.toHaveProperty('total');
    expect(subOrderView).not.toHaveProperty('commissionAmount');
    expect(subOrderView).not.toHaveProperty('assignmentHistory');
    expect(subOrderView).not.toHaveProperty('trader');
    if (subOrderView.order) {
      for (const k of ['adminMargin', 'total', 'depositAmount', 'paymentReceiptUrl', 'paymentReceiptRef', 'billingAddress', 'internalSupplierPrice', 'subOrders', 'orderItems']) {
        expect(subOrderView.order).not.toHaveProperty(k);
      }
      expect(Object.keys(subOrderView.order.user ?? {}).sort()).toEqual(['name', 'phone']);
    }
    for (const soi of subOrderView.subOrderItems ?? []) {
      expect(soi.orderItem).not.toHaveProperty('price');
      expect(soi.orderItem).not.toHaveProperty('subtotal');
      expect(soi.orderItem).not.toHaveProperty('adminMargin');
    }
    expect(JSON.stringify(subOrderView)).not.toContain('@test.local');
  };

  // ------------------------------------------------------------------ 1

  describe('1. orders: status is admin-only, supplier reads are scoped and trimmed', () => {
    it('PATCH /orders/:id/status: a trader with listings on the order is refused (403), status unchanged', async () => {
      const { order } = await seedSplitOrder();
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(traderA))
        .send({ status: 'DELIVERED' })
        .expect(403);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('PROCESSING');
    });

    it('PATCH /orders/:id/status: a cabin manufacturer is refused (403)', async () => {
      const { order } = await seedSplitOrder();
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(manufacturer))
        .send({ status: 'CANCELLED' })
        .expect(403);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('PROCESSING');
    });

    it('PATCH /orders/:id/status: admin still can (200)', async () => {
      const { order } = await seedSplitOrder();
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'SHIPPED' })
        .expect(200);
    });

    it('GET /orders/:id: a trader who only has a listing (no sub-order) gets 404', async () => {
      const { order, subA } = await seedSplitOrder();
      await prisma.subOrder.update({ where: { id: subA.id }, data: { traderId: traderB.traderProfileId! } });
      await http().get(`${P}/orders/${order.id}`).set(auth(traderA)).expect(404);
    });

    it('GET /orders/:id: owning trader sees only their own sub-order, without margins or other suppliers', async () => {
      const { order, subA, subB } = await seedSplitOrder();
      const res = await http().get(`${P}/orders/${order.id}`).set(auth(traderA)).expect(200);
      expect(res.body.id).toBe(order.id);
      expect(res.body.subOrders.map((s: any) => s.id)).toEqual([subA.id]);
      expect(res.body.subOrders.map((s: any) => s.id)).not.toContain(subB.id);
      for (const k of ['orderItems', 'adminMargin', 'total', 'billingAddress', 'paymentReceiptUrl', 'companyAccount', 'traderId', 'userId']) {
        expect(res.body).not.toHaveProperty(k);
      }
      expect(res.body.user).toEqual({ name: expect.any(String), phone: '01011112222' });
      expectNoMarginOrPrivateData(res.body.subOrders[0]);
      expect(res.body.subOrders[0].supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 600,
        customerPaidPlatform: false,
        deliveryFee: 0,
      });
      expect(JSON.stringify(res.body)).not.toContain(traderB.email);
    });

    // Default-deny, shaped like a missing order: 404 on a read, an empty list.
    it('GET /orders/:id and GET /orders: cabin manufacturer sees nothing (404 / [])', async () => {
      const { order } = await seedSplitOrder();
      await http().get(`${P}/orders/${order.id}`).set(auth(manufacturer)).expect(404);
      const res = await http().get(`${P}/orders`).set(auth(manufacturer)).expect(200);
      expect(res.body).toEqual([]);
    });

    it('GET /orders/:id and GET /orders: a TRADER account without a trader profile sees nothing (404 / [])', async () => {
      const orphan = await createActor(app, 'TRADER');
      await prisma.traderProfile.delete({ where: { id: orphan.traderProfileId! } });
      const { order } = await seedSplitOrder();
      await http().get(`${P}/orders/${order.id}`).set(auth(orphan)).expect(404);
      const res = await http().get(`${P}/orders`).set(auth(orphan)).expect(200);
      expect(res.body).toEqual([]);
    });

    it('GET /orders: trader lists only orders they fulfil, trimmed to their part', async () => {
      const { order, subA } = await seedSplitOrder();
      const res = await http().get(`${P}/orders`).set(auth(traderA)).expect(200);
      const mine = res.body.find((o: any) => o.id === order.id);
      expect(mine.subOrders.map((s: any) => s.id)).toEqual([subA.id]);
      for (const o of res.body) {
        expect(o).not.toHaveProperty('orderItems');
        for (const so of o.subOrders) {
          expect(so.traderId).toBe(traderA.traderProfileId);
          expectNoMarginOrPrivateData(so);
        }
      }
    });
  });

  // ------------------------------------------------------------------ 2

  describe('2. sub-orders: trimmed supplier view + what to collect', () => {
    it('GET /sub-orders/:id (trader): trimmed shape, items with supplier price, COD collect = items + shipping', async () => {
      const { subA, itemA } = await seedSplitOrder();
      const res = await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderA)).expect(200);
      expectNoMarginOrPrivateData(res.body);
      expect(res.body.order.orderNumber).toEqual(expect.any(String));
      expect(res.body.order.paymentMethod).toBe('CASH_ON_DELIVERY');
      expect(res.body.order.notes).toBe('ring twice');
      expect(res.body.order.shippingAddress.street).toBe('1 Test St');
      expect(Number(res.body.internalPrice)).toBe(500);
      expect(Number(res.body.shippingCost)).toBe(50);
      expect(res.body.subOrderItems).toHaveLength(1);
      expect(res.body.subOrderItems[0].orderItem).toEqual(
        expect.objectContaining({
          quantity: 1,
          item: { id: itemA.id, name: itemA.name, nameAr: 'مكون أ', image: '/a.jpg' },
        }),
      );
      expect(Number(res.body.subOrderItems[0].orderItem.unitSupplierPrice)).toBe(500);
      expect(res.body.supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 600,
        customerPaidPlatform: false,
        deliveryFee: 0,
      });
    });

    it('COD with a confirmed platform deposit: deposit is allocated proportionally and deducted from the cash to collect', async () => {
      // deposit 250 of a 1000 order; traderA's part is 600/1000 -> 150 held, 450 to collect.
      const { subA, subB } = await seedSplitOrder({ depositStatus: 'CONFIRMED', depositAmount: 250, depositPercent: 0.25 });
      const a = await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderA)).expect(200);
      expect(a.body.supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 450,
        customerPaidPlatform: true,
        deliveryFee: 0,
      });
      // traderB's part is 400/1000 -> 100 held, 300 to collect; shares sum to the deposit.
      const b = await http().get(`${P}/sub-orders/${subB.id}`).set(auth(traderB)).expect(200);
      expect(b.body.supplierView).toEqual({
        amountOwedToSupplier: 300,
        amountToCollectFromCustomer: 300,
        customerPaidPlatform: true,
        deliveryFee: 0,
      });
    });

    it('a pending (unconfirmed) deposit is not deducted', async () => {
      const { subA } = await seedSplitOrder({ depositStatus: 'RECEIPT_SUBMITTED', depositAmount: 250 });
      const a = await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderA)).expect(200);
      expect(a.body.supplierView.amountToCollectFromCustomer).toBe(600);
      expect(a.body.supplierView.customerPaidPlatform).toBe(false);
    });

    it('fully prepaid bank transfer: nothing to collect', async () => {
      const { subA } = await seedSplitOrder({
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
        depositStatus: 'CONFIRMED',
        depositPercent: 1,
        depositAmount: 1000,
      });
      const a = await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderA)).expect(200);
      expect(a.body.supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 0,
        customerPaidPlatform: true,
        deliveryFee: 0,
      });
    });

    it('supplier payloads never carry a customer-side amount (deposit / prepaid total), only the cash to collect', async () => {
      // 1000 order fully prepaid by transfer: the customer total is 1000, traderA's share 600.
      const { subA, order } = await seedSplitOrder({
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
        depositStatus: 'CONFIRMED',
        depositPercent: 1,
        depositAmount: 1000,
      });
      const bodies = [
        (await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderA)).expect(200)).body,
        (await http().get(`${P}/orders/${order.id}`).set(auth(traderA)).expect(200)).body,
        (await http().get(`${P}/orders`).set(auth(traderA)).expect(200)).body,
        (await http().get(`${P}/sub-orders/trader`).set(auth(traderA)).expect(200)).body,
      ];
      for (const body of bodies) {
        const json = JSON.stringify(body);
        expect(json).not.toContain('depositHeldByPlatform');
        expect(json).not.toContain('depositAmount');
        expect(json).not.toMatch(/"(total|grandTotal|customerTotal)":/);
      }
      expect(bodies[0].supplierView).toEqual({
        amountOwedToSupplier: 500,
        amountToCollectFromCustomer: 0,
        customerPaidPlatform: true,
        deliveryFee: 0,
      });
    });

    it('GET /sub-orders/:id: another trader 403; trader without profile 403; admin still sees margins', async () => {
      const { subA } = await seedSplitOrder();
      await http().get(`${P}/sub-orders/${subA.id}`).set(auth(traderB)).expect(403);

      const orphan = await createActor(app, 'TRADER');
      await prisma.traderProfile.delete({ where: { id: orphan.traderProfileId! } });
      await http().get(`${P}/sub-orders/${subA.id}`).set(auth(orphan)).expect(403);

      const adminRes = await http().get(`${P}/sub-orders/${subA.id}`).set(auth(admin)).expect(200);
      expect(Number(adminRes.body.adminMargin)).toBe(50);
      expect(adminRes.body.assignmentHistory.length).toBeGreaterThan(0);
    });

    it('GET /sub-orders/trader, /trader/accepted, /order/:orderId (trader): trimmed, own only', async () => {
      const { order, subA, subB } = await seedSplitOrder();
      for (const url of [`${P}/sub-orders/trader`, `${P}/sub-orders/trader/accepted`, `${P}/sub-orders/order/${order.id}`]) {
        const res = await http().get(url).set(auth(traderA)).expect(200);
        const ids = res.body.map((s: any) => s.id);
        expect(ids).toContain(subA.id);
        expect(ids).not.toContain(subB.id);
        for (const so of res.body) {
          expectNoMarginOrPrivateData(so);
          expect(so.supplierView).toEqual(expect.objectContaining({ amountOwedToSupplier: expect.any(Number) }));
        }
      }
    });

    it('GET /sub-orders/trader: unknown status filter is a 400, not a 500', async () => {
      await http().get(`${P}/sub-orders/trader?status=NOPE`).set(auth(traderA)).expect(400);
    });
  });

  // ------------------------------------------------------------------ 3

  describe('3. assigned trader is notified', () => {
    it('admin assignment creates a traderId-scoped notification linking the sub-order', async () => {
      const { subOrder, item } = await seedSubOrder({ status: 'CONFIRMED' });
      await prisma.subOrder.update({ where: { id: subOrder.id }, data: { traderId: null } });
      await createListing(prisma, { itemId: item.id, supplierId: traderB.traderProfileId!, stock: 5 });

      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: traderB.traderProfileId })
        .expect(201);

      const note = await prisma.notification.findFirst({
        where: { traderId: traderB.traderProfileId!, link: `/dashboard/sub-orders/${subOrder.id}` },
      });
      expect(note).not.toBeNull();

      const inbox = await http().get(`${P}/notifications`).set(auth(traderB)).expect(200);
      expect(inbox.body.map((n: any) => n.id)).toContain(note!.id);
      const otherInbox = await http().get(`${P}/notifications`).set(auth(traderA)).expect(200);
      expect(otherInbox.body.map((n: any) => n.id)).not.toContain(note!.id);
    });
  });

  // ------------------------------------------------------------------ 4

  describe('4. failure visibility', () => {
    it('default trader list includes DELIVERY_FAILED, RE_SCHEDULED and CANCELLED sub-orders', async () => {
      const failed = await seedSubOrder({ status: 'DELIVERY_FAILED' });
      const rescheduled = await seedSubOrder({ status: 'RE_SCHEDULED' });
      const cancelled = await seedSubOrder({ status: 'CANCELLED' });
      const res = await http().get(`${P}/sub-orders/trader`).set(auth(traderA)).expect(200);
      const ids = res.body.map((s: any) => s.id);
      expect(ids).toEqual(
        expect.arrayContaining([failed.subOrder.id, rescheduled.subOrder.id, cancelled.subOrder.id]),
      );
    });

    it('a delivery failure notifies admins; the admin reschedule notifies the trader', async () => {
      const { subOrder, order } = await seedSubOrder({ status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_NOT_AVAILABLE' })
        .expect(201);

      const adminNote = await prisma.notification.findFirst({
        where: { userId: null, traderId: null, link: `/dashboard/orders/${order.id}`, title: { contains: 'فشل' } },
      });
      expect(adminNote).not.toBeNull();
      const adminInbox = await http().get(`${P}/notifications`).set(auth(admin)).expect(200);
      expect(adminInbox.body.map((n: any) => n.id)).toContain(adminNote!.id);

      await http()
        .post(`${P}/sub-orders/${subOrder.id}/reschedule`)
        .set(auth(admin))
        .send({ notes: 'try again' })
        .expect(201);
      const traderNote = await prisma.notification.findFirst({
        where: {
          traderId: traderA.traderProfileId!,
          link: `/dashboard/sub-orders/${subOrder.id}`,
          title: { contains: 'جدولة' },
        },
      });
      expect(traderNote).not.toBeNull();
    });
  });

  // ------------------------------------------------------------------ 5

  describe('5. second delivery failure restores stock', () => {
    it('cancelling after a reschedule gives the stock back exactly once', async () => {
      const { subOrder, listing } = await seedSubOrder({
        status: 'SHIPPED',
        qty: 2,
        stock: 5,
        subOrderOverrides: { reScheduledAt: new Date(), stockDecremented: true },
      });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_REFUSED' })
        .expect(201);

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('CANCELLED');
      expect(db.stockDecremented).toBe(false);
      const dbListing = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(dbListing.stock).toBe(7);

      // A retry cannot restore twice (the sub-order is no longer SHIPPED).
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_REFUSED' })
        .expect(400);
      const again = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(again.stock).toBe(7);
    });
  });

  // ------------------------------------------------------------------ 6

  describe('6. conditional status writes', () => {
    it('racing DELIVERED and a failure report: exactly one wins and DELIVERED is never overwritten', async () => {
      for (let i = 0; i < 5; i++) {
        const { subOrder } = await seedSubOrder({ status: 'SHIPPED' });
        const [deliver, fail] = await Promise.all([
          http().patch(`${P}/sub-orders/${subOrder.id}/status`).set(auth(traderA)).send({ status: 'DELIVERED' }),
          http()
            .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
            .set(auth(traderA))
            .send({ reason: 'CLIENT_NOT_AVAILABLE' }),
        ]);
        const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        const delivered = deliver.status === 200;
        const failed = fail.status === 201;
        expect(delivered !== failed).toBe(true); // exactly one succeeds
        expect([400, 409]).toContain(delivered ? fail.status : deliver.status);
        if (delivered) {
          expect(db.status).toBe('DELIVERED');
          expect(db.deliveryFailedAt).toBeNull();
        } else {
          expect(db.status).toBe('DELIVERY_FAILED');
          expect(db.deliveredAt).toBeNull();
          expect(await prisma.commissionRecord.count({ where: { subOrderId: subOrder.id } })).toBe(0);
        }
      }
    });

    it('a late failure report on a DELIVERED sub-order is refused and changes nothing', async () => {
      const { subOrder } = await seedSubOrder({ status: 'DELIVERED' });
      const res = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_NOT_AVAILABLE' });
      expect([400, 409]).toContain(res.status);
      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('DELIVERED');
    });
  });

  // ------------------------------------------------------------------ 7

  describe('7. delivery notes', () => {
    const makeNote = (subOrder: any, order: any, trader = traderA) =>
      prisma.deliveryNote.create({
        data: {
          deliveryNoteNumber: `DN-TOA-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
          subOrderId: subOrder.id,
          orderId: order.id,
          deliveredBy: trader.traderProfileId!,
          deliveredAt: new Date(),
          status: 'PENDING',
          items: [],
          customerDetails: { name: 'x', address: 'y', city: 'Cairo', phone: '0100' },
        },
      });

    it('vendor confirm cannot deliver a sub-order that was never shipped', async () => {
      const { subOrder, order } = await seedSubOrder({ status: 'ASSIGNED' });
      const note = await makeNote(subOrder, order);
      await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(400);
      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('ASSIGNED');
      const dbNote = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: note.id } });
      expect(dbNote.status).toBe('PENDING');
      expect(await prisma.commissionRecord.count({ where: { subOrderId: subOrder.id } })).toBe(0);
    });

    it('vendor confirm on a SHIPPED sub-order runs the real delivery path', async () => {
      const { subOrder, order } = await seedSubOrder({ status: 'SHIPPED' });
      const note = await makeNote(subOrder, order);
      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/confirm`)
        .set(auth(traderA))
        .send({})
        .expect(201);
      expect(res.body.updatedNote.status).toBe('CONFIRMED');

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('DELIVERED');
      expect(db.deliveredAt).not.toBeNull();
      expect(db.commissionAccrued).toBe(true);
      expect(await prisma.commissionRecord.count({ where: { subOrderId: subOrder.id } })).toBe(1);
      const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(dbOrder.status).toBe('DELIVERED');
      expect(dbOrder.paymentStatus).toBe('PAID'); // COD, all parts delivered
      const dbNote = await prisma.deliveryNote.findUniqueOrThrow({ where: { id: note.id } });
      expect(dbNote.commissionRecordId).not.toBeNull();
    });

    it('reject: trader is refused (403); admin reject marks only the note and leaves the sub-order + stock alone', async () => {
      const { subOrder, order, listing } = await seedSubOrder({ status: 'SHIPPED', subOrderOverrides: { stockDecremented: true } });
      const note = await makeNote(subOrder, order);
      await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .set(auth(traderA))
        .send({ reason: 'damaged' })
        .expect(403);

      const res = await http()
        .post(`${P}/delivery-notes/${note.id}/reject`)
        .set(auth(admin))
        .send({ reason: 'damaged' })
        .expect(201);
      expect(res.body.status).toBe('REJECTED');
      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('SHIPPED');
      const dbListing = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(dbListing.stock).toBe(listing.stock);
    });
  });
});
