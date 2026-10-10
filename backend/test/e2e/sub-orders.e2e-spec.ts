import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createSection,
  createItem,
  createListing,
  createOrder,
  createTrader,
} from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';
import { placeConfirmedOrder } from '../helpers/orders.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * SubOrders (src/sub-orders/sub-orders.controller.ts).
 *
 * Trader status machine per sub-orders.service.ts updateSubOrderStatus:
 *   ASSIGNED -> SHIPPED -> DELIVERED (terminal)
 * DELIVERED triggers commission accrual (CommissionRecord margin =
 * subOrder.adminMargin) and flips the COD order paymentStatus to PAID.
 * Delivery failure: SHIPPED -> DELIVERY_FAILED -> (admin reschedule)
 * ASSIGNED -> ... second failure -> CANCELLED.
 */
describe('SubOrders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  /** Shipping is priced at ship time, which needs the customer's governorate. */
  let destinationSectionId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    // Orders must resolve a destination section (governorate coverage).
    destinationSectionId = (await createSection(prisma, { name: 'Cairo' })).id;
    admin = await createActor(app, 'ADMIN');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /**
   * Seeds order + orderItem + subOrder(+item link) in a given status with
   * consistent money fields (price 103/unit over supplier 100 => margin 3/unit).
   */
  const seedSubOrder = async ({
    customer = customerA,
    trader = traderA as TestActor | null,
    status = 'ASSIGNED',
    qty = 2,
    listingStock = 0,
  }: {
    customer?: TestActor;
    trader?: TestActor | null;
    status?: string;
    qty?: number;
    listingStock?: number;
  } = {}) => {
    const item = await createItem(prisma);
    let listing: any = null;
    if (trader && listingStock > 0) {
      listing = await createListing(prisma, {
        itemId: item.id,
        supplierId: trader.traderProfileId!,
        stock: listingStock,
        supplierPrice: 100,
      });
    }
    const order = await createOrder(prisma, {
      userId: customer.id,
      status: 'PROCESSING',
      paymentMethod: 'CASH_ON_DELIVERY',
      total: 103 * qty,
      destinationSectionId,
      shippingAddress: {
        name: 'Buyer',
        street: '1 Test St',
        city: 'Cairo',
        phone: '01000000000',
      },
      orderItems: {
        create: [
          { itemId: item.id, quantity: qty, price: 103, subtotal: 103 * qty },
        ],
      },
    });
    const orderItem = await prisma.orderItem.findFirstOrThrow({
      where: { orderId: order.id },
    });
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: trader ? trader.traderProfileId! : null,
        status: status as any,
        total: 103 * qty,
        internalPrice: 100 * qty,
        adminMargin: 3 * qty,
        assignedAt: trader ? new Date() : null,
        subOrderItems: { create: [{ orderItemId: orderItem.id }] },
      },
    });
    return { item, listing, order, orderItem, subOrder };
  };

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/sub-orders/trader/accepted`],
      ['get', `${P}/sub-orders/trader`],
      ['get', `${P}/sub-orders/order/${NIL}`],
      ['get', `${P}/sub-orders/${NIL}`],
      ['get', `${P}/sub-orders/${NIL}/available-traders`],
      ['post', `${P}/sub-orders/${NIL}/assign`],
      ['patch', `${P}/sub-orders/${NIL}/status`],
      ['post', `${P}/sub-orders/${NIL}/confirm-cash-payment`],
      ['post', `${P}/sub-orders/${NIL}/delivery-failed`],
      ['post', `${P}/sub-orders/${NIL}/reschedule`],
      ['get', `${P}/sub-orders/${NIL}/delivery-note`],
      ['get', `${P}/sub-orders/${NIL}/delivery-note/html`],
      ['post', `${P}/sub-orders/${NIL}/delivery-note/generate`],
      ['get', `${P}/sub-orders/${NIL}/order-details-html`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    const traderOnly: Array<[string, string]> = [
      ['get', `${P}/sub-orders/trader/accepted`],
      ['get', `${P}/sub-orders/trader`],
      ['patch', `${P}/sub-orders/${NIL}/status`],
      ['post', `${P}/sub-orders/${NIL}/confirm-cash-payment`],
      ['post', `${P}/sub-orders/${NIL}/delivery-failed`],
      ['post', `${P}/sub-orders/${NIL}/delivery-note/generate`],
    ];

    it.each(traderOnly)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customerA)).expect(403);
    });

    const adminOnly: Array<[string, string]> = [
      ['get', `${P}/sub-orders/${NIL}/available-traders`],
      ['post', `${P}/sub-orders/${NIL}/assign`],
      ['post', `${P}/sub-orders/${NIL}/reschedule`],
    ];

    it.each(adminOnly)('%s %s -> 403 as TRADER', async (method, url) => {
      await (http() as any)[method](url).set(auth(traderA)).expect(403);
    });

    it('400: non-UUID id is rejected by ParseUUIDPipe', async () => {
      await http()
        .get(`${P}/sub-orders/not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });
  });

  // ---------------- Order splitting (via real POST /orders) ----------------

  describe('order splitting produces sub-orders whose sums equal the parent', () => {
    it('two single-item traders -> two sub-orders, totals add up to order total', async () => {
      const splitTrader1 = await createTrader(prisma);
      const splitTrader2 = await createTrader(prisma);
      const itemX = await createItem(prisma);
      const itemY = await createItem(prisma);
      await createListing(prisma, {
        itemId: itemX.id,
        supplierId: splitTrader1.id,
        stock: 10,
        supplierPrice: 100,
      });
      await createListing(prisma, {
        itemId: itemY.id,
        supplierId: splitTrader2.id,
        stock: 10,
        supplierPrice: 200,
      });

      const { order } = await placeConfirmedOrder(
        app,
        customerA,
        admin,
        [
          { itemId: itemX.id, quantity: 2 },
          { itemId: itemY.id, quantity: 1 },
        ],
        { shippingAddress: { name: 'Buyer', phone: '01000000000', street: '1 St', city: 'Cairo', governorate: 'Cairo' } },
      );
      const orderId = order.id;
      const dbOrder = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { orderItems: true },
      });
      const subOrders = await prisma.subOrder.findMany({
        where: { orderId },
        include: { subOrderItems: { include: { orderItem: true } } },
      });

      expect(subOrders).toHaveLength(2);

      // Item sums: every order item appears in exactly one sub-order.
      const linkedOrderItemIds = subOrders
        .flatMap((s) => s.subOrderItems)
        .map((soi) => soi.orderItemId)
        .sort();
      expect(linkedOrderItemIds).toEqual(
        dbOrder.orderItems.map((oi) => oi.id).sort(),
      );

      // Money sums: sub-order totals/margins add up to the parent totals.
      const sum = (k: 'total' | 'internalPrice' | 'adminMargin') =>
        subOrders.reduce((acc, s) => acc + toNumber((s as any)[k] ?? 0), 0);
      // Sub-order totals are item money; the order adds the shipping on top.
      expect(sum('total') + toNumber(dbOrder.shippingCost)).toBe(toNumber(dbOrder.total));
      const itemsSubtotal = dbOrder.orderItems.reduce(
        (acc, oi) => acc + toNumber(oi.subtotal),
        0,
      );
      expect(sum('total')).toBe(itemsSubtotal);
      expect(sum('internalPrice')).toBe(2 * 100 + 1 * 200);
      expect(sum('total') - sum('internalPrice')).toBe(sum('adminMargin'));

      // Each sub-order is force-assigned to the trader who lists its item.
      const byTrader = new Map(subOrders.map((s) => [s.traderId, s]));
      expect(byTrader.has(splitTrader1.id)).toBe(true);
      expect(byTrader.has(splitTrader2.id)).toBe(true);
      for (const s of subOrders) expect(s.status).toBe('ASSIGNED');
    });

    it('one trader covering all items -> a single grouped sub-order', async () => {
      const soloTrader = await createTrader(prisma);
      const itemX = await createItem(prisma);
      const itemY = await createItem(prisma);
      for (const item of [itemX, itemY]) {
        await createListing(prisma, {
          itemId: item.id,
          supplierId: soloTrader.id,
          stock: 10,
          supplierPrice: 100,
        });
      }

      const { order } = await placeConfirmedOrder(
        app,
        customerA,
        admin,
        [
          { itemId: itemX.id, quantity: 1 },
          { itemId: itemY.id, quantity: 1 },
        ],
        { shippingAddress: { name: 'Buyer', phone: '01000000000', street: '1 St', city: 'Cairo', governorate: 'Cairo' } },
      );

      const subOrders = await prisma.subOrder.findMany({
        where: { orderId: order.id },
        include: { subOrderItems: true },
      });
      expect(subOrders).toHaveLength(1);
      expect(subOrders[0].traderId).toBe(soloTrader.id);
      expect(subOrders[0].subOrderItems).toHaveLength(2);
    });
  });

  // ---------------- Trader listing endpoints ----------------

  describe('GET /sub-orders/trader and /trader/accepted', () => {
    it('assigned trader sees the sub-order; the other trader does not', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });

      const mine = await http()
        .get(`${P}/sub-orders/trader/accepted`)
        .set(auth(traderA))
        .expect(200);
      expect(mine.body.map((s: any) => s.id)).toContain(subOrder.id);

      const theirs = await http()
        .get(`${P}/sub-orders/trader/accepted`)
        .set(auth(traderB))
        .expect(200);
      expect(theirs.body.map((s: any) => s.id)).not.toContain(subOrder.id);
    });

    it('status filter works on GET /sub-orders/trader', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });

      const shipped = await http()
        .get(`${P}/sub-orders/trader?status=SHIPPED`)
        .set(auth(traderA))
        .expect(200);
      expect(shipped.body.map((s: any) => s.id)).toContain(subOrder.id);

      const delivered = await http()
        .get(`${P}/sub-orders/trader?status=DELIVERED`)
        .set(auth(traderA))
        .expect(200);
      expect(delivered.body.map((s: any) => s.id)).not.toContain(subOrder.id);
    });
  });

  // ---------------- Read endpoints + ownership ----------------

  describe('GET /sub-orders/:id ownership', () => {
    it('404: nonexistent sub-order', async () => {
      await http().get(`${P}/sub-orders/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: assigned trader and admin can read it', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });
      for (const actor of [traderA, admin]) {
        const res = await http()
          .get(`${P}/sub-orders/${subOrder.id}`)
          .set(auth(actor))
          .expect(200);
        expect(res.body.id).toBe(subOrder.id);
      }
    });

    it('403 IDOR: another trader cannot read it', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });
      await http()
        .get(`${P}/sub-orders/${subOrder.id}`)
        .set(auth(traderB))
        .expect(403);
    });

    it('403/404 IDOR: a stranger customer cannot read someone else’s sub-order (BUG: returns 200 today)', async () => {
      const { subOrder } = await seedSubOrder({ customer: customerA, trader: traderA });
      const res = await http()
        .get(`${P}/sub-orders/${subOrder.id}`)
        .set(auth(customerB));
      expect([403, 404]).toContain(res.status);
    });
  });

  describe('GET /sub-orders/order/:orderId', () => {
    it('returns the sub-orders of the order for admin', async () => {
      const { order, subOrder } = await seedSubOrder({ trader: traderA });
      const res = await http()
        .get(`${P}/sub-orders/order/${order.id}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.map((s: any) => s.id)).toEqual([subOrder.id]);
    });

    it('403/404 IDOR: a stranger customer cannot list someone else’s order sub-orders (BUG: returns 200 today)', async () => {
      const { order } = await seedSubOrder({ customer: customerA, trader: traderA });
      const res = await http()
        .get(`${P}/sub-orders/order/${order.id}`)
        .set(auth(customerB));
      expect([403, 404]).toContain(res.status);
    });
  });

  // ---------------- PATCH /sub-orders/:id/status (state machine) ----------------

  describe('PATCH /sub-orders/:id/status', () => {
    it('400: invalid status value (only SHIPPED/DELIVERED allowed)', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'CANCELLED' })
        .expect(400);
    });

    it('403 IDOR: trader B cannot move trader A’s sub-order', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderB))
        .send({ status: 'SHIPPED', shippingClass: 'SMALL' })
        .expect(403);
      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('ASSIGNED');
    });

    it('400: illegal jump ASSIGNED -> DELIVERED', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA });
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'DELIVERED' })
        .expect(400);
    });

    it('legal chain ASSIGNED -> SHIPPED -> DELIVERED with money side effects', async () => {
      const { subOrder, order } = await seedSubOrder({ trader: traderA, qty: 2 });
      const balanceBefore = (
        await prisma.traderProfile.findUniqueOrThrow({
          where: { id: traderA.traderProfileId! },
        })
      ).commissionBalance;

      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'SHIPPED', shippingClass: 'SMALL' })
        .expect(200);
      let db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('SHIPPED');
      expect(db.shippedAt).not.toBeNull();

      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'DELIVERED' })
        .expect(200);
      db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('DELIVERED');
      expect(db.deliveredAt).not.toBeNull();
      expect(db.commissionAccrued).toBe(true);

      // Single margin: dues are exactly the price spread (adminMargin); the
      // commission bands are never applied a second time to internalPrice.
      const commission = await prisma.commissionRecord.findFirstOrThrow({
        where: { subOrderId: subOrder.id },
      });
      const expectedDues = toNumber(db.adminMargin!);
      expect(toNumber(commission.priceMargin)).toBeCloseTo(toNumber(db.adminMargin!), 6);
      expect(toNumber(commission.supplierCommission)).toBeCloseTo(0, 6);
      expect(toNumber(commission.margin)).toBeCloseTo(expectedDues, 6);
      expect(commission.status).toBe('ACCRUED');
      expect(commission.traderId).toBe(traderA.traderProfileId);

      // Trader balance moved by exactly the total dues
      const balanceAfter = (
        await prisma.traderProfile.findUniqueOrThrow({
          where: { id: traderA.traderProfileId! },
        })
      ).commissionBalance;
      expect(toNumber(balanceAfter) - toNumber(balanceBefore)).toBeCloseTo(expectedDues, 6);

      // COD order flips to PAID
      const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(dbOrder.paymentStatus).toBe('PAID');
    });

    it('400: DELIVERED is terminal', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'DELIVERED' });
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'SHIPPED', shippingClass: 'SMALL' })
        .expect(400);
    });
  });

  // ---------------- confirm-cash (deprecated but guarded) ----------------

  describe('POST /sub-orders/:id/confirm-cash-payment', () => {
    it('403: not the owning trader', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'DELIVERED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/confirm-cash-payment`)
        .set(auth(traderB))
        .expect(403);
    });

    it('400: sub-order not DELIVERED yet', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/confirm-cash-payment`)
        .set(auth(traderA))
        .expect(400);
    });

    it('201: DELIVERED sub-order returns deprecation acknowledgement', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'DELIVERED' });
      const res = await http()
        .post(`${P}/sub-orders/${subOrder.id}/confirm-cash-payment`)
        .set(auth(traderA))
        .expect(201);
      expect(res.body.message).toMatch(/DEPRECATED/i);
      expect(res.body.subOrderId).toBe(subOrder.id);
    });
  });

  // ---------------- Delivery failure + reschedule ----------------

  describe('delivery-failed / reschedule lifecycle', () => {
    it('400: cannot report failure unless SHIPPED', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'ASSIGNED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_NOT_AVAILABLE' })
        .expect(400);
    });

    it('400: reason OTHER requires notes', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'OTHER' })
        .expect(400);
    });

    it('403: another trader cannot report failure', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderB))
        .send({ reason: 'CLIENT_NOT_AVAILABLE' })
        .expect(403);
    });

    it('full cycle: fail -> admin reschedule -> fail again -> CANCELLED', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });

      // 1st failure
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_NOT_AVAILABLE', notes: 'nobody home' })
        .expect(201);
      let db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('DELIVERY_FAILED');
      expect(db.deliveryFailedAt).not.toBeNull();
      expect((db.deliveryFailureReason as any).reason).toBe('CLIENT_NOT_AVAILABLE');

      // Reschedule is admin-only and requires DELIVERY_FAILED. Send a real
      // date: the DTO once typed it as Date, and implicit conversion made
      // @IsDateString reject every dated reschedule with a 400.
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/reschedule`)
        .set(auth(admin))
        .send({ notes: 'retry tomorrow', newDeliveryDate: '2026-09-20T10:00:00Z' })
        .expect(201);
      db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('ASSIGNED');
      expect(db.reScheduledAt).not.toBeNull();
      expect(db.traderId).toBe(traderA.traderProfileId); // same trader retries

      // Second reschedule attempt must be rejected later; first move to SHIPPED
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(traderA))
        .send({ status: 'SHIPPED', shippingClass: 'SMALL' })
        .expect(200);

      // 2nd failure after a reschedule cancels the sub-order
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(traderA))
        .send({ reason: 'CLIENT_REFUSED' })
        .expect(201);
      db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('CANCELLED');
      expect(db.cancellationReason).toMatch(/Delivery failed after reschedule/);
    });

    it('400: cannot reschedule a sub-order that is not DELIVERY_FAILED', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/reschedule`)
        .set(auth(admin))
        .expect(400);
    });

    it('400: only one reschedule is allowed', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'DELIVERY_FAILED' });
      await prisma.subOrder.update({
        where: { id: subOrder.id },
        data: { reScheduledAt: new Date() },
      });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/reschedule`)
        .set(auth(admin))
        .expect(400);
    });
  });

  // ---------------- Delivery-failure attribution (anti fake-order) ----------------

  describe('delivery-failure attribution to customer trust', () => {
    const failDelivery = (subOrderId: string, trader: TestActor, body: any) =>
      http()
        .post(`${P}/sub-orders/${subOrderId}/delivery-failed`)
        .set(auth(trader))
        .send(body)
        .expect(201);
    // 2026-09-25 audit (owner decision): a supplier's customer-fault claim is a
    // pending review; the customer is only penalised once an admin confirms.
    const reviewFault = (subOrderId: string, action: 'CONFIRM' | 'DISMISS') =>
      http()
        .post(`${P}/sub-orders/${subOrderId}/delivery-failure/review`)
        .set(auth(admin))
        .send({ action })
        .expect((res) => expect([200, 201]).toContain(res.status));

    it('a customer-fault claim waits for admin review; DISMISS never penalises the customer', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const { subOrder } = await seedSubOrder({ customer, trader: traderA, status: 'SHIPPED' });

      await failDelivery(subOrder.id, traderA, { reason: 'CLIENT_NOT_AVAILABLE' });
      let user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(0);

      await reviewFault(subOrder.id, 'DISMISS');
      user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(0);
      expect(user.trustStatus).toBe('NORMAL');
    });

    it('customer-fault reason: trader keeps reliability, customer counter +1, reason flagged', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const { subOrder } = await seedSubOrder({ customer, trader: traderA, status: 'SHIPPED' });
      const before = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderA.traderProfileId! },
      });

      await failDelivery(subOrder.id, traderA, { reason: 'CLIENT_NOT_AVAILABLE' });
      await reviewFault(subOrder.id, 'CONFIRM');

      const after = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderA.traderProfileId! },
      });
      expect(after.reliabilityScore).toBe(before.reliabilityScore);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(1);
      expect(user.trustStatus).toBe('NORMAL');

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect((db.deliveryFailureReason as any).customerFault).toBe(true);
    });

    it('OTHER reason: trader penalized, customer counter untouched', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const { subOrder } = await seedSubOrder({ customer, trader: traderB, status: 'SHIPPED' });
      const before = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderB.traderProfileId! },
      });

      await failDelivery(subOrder.id, traderB, { reason: 'OTHER', notes: 'truck broke down' });

      const after = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderB.traderProfileId! },
      });
      expect(after.reliabilityScore).toBeLessThan(before.reliabilityScore!);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(0);

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect((db.deliveryFailureReason as any).customerFault).toBe(false);
    });

    it('second customer-fault failure flips trustStatus to WARNING', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      await prisma.user.update({
        where: { id: customer.id },
        data: { failedDeliveries: 1 },
      });
      const { subOrder } = await seedSubOrder({ customer, trader: traderA, status: 'SHIPPED' });

      await failDelivery(subOrder.id, traderA, { reason: 'CLIENT_REFUSED' });
      await reviewFault(subOrder.id, 'CONFIRM');

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(2);
      expect(user.trustStatus).toBe('WARNING');
      expect(user.blockedAt).toBeNull();
    });

    it('third customer-fault failure auto-blocks the customer', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      await prisma.user.update({
        where: { id: customer.id },
        data: { failedDeliveries: 2, trustStatus: 'WARNING' },
      });
      const { subOrder } = await seedSubOrder({ customer, trader: traderA, status: 'SHIPPED' });

      await failDelivery(subOrder.id, traderA, { reason: 'PAYMENT_NOT_READY' });
      await reviewFault(subOrder.id, 'CONFIRM');

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(3);
      expect(user.trustStatus).toBe('BLOCKED');
      expect(user.blockedAt).not.toBeNull();
    });

    it('post-reschedule cancellation also counts toward the customer', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const { subOrder } = await seedSubOrder({ customer, trader: traderA, status: 'SHIPPED' });
      await prisma.subOrder.update({
        where: { id: subOrder.id },
        data: { reScheduledAt: new Date() },
      });
      const before = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderA.traderProfileId! },
      });

      await failDelivery(subOrder.id, traderA, { reason: 'CLIENT_REFUSED' });
      await reviewFault(subOrder.id, 'CONFIRM');

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('CANCELLED');

      const after = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderA.traderProfileId! },
      });
      expect(after.reliabilityScore).toBe(before.reliabilityScore);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(user.failedDeliveries).toBe(1);
    });
  });

  // ---------------- Manual assignment (admin) ----------------

  describe('POST /sub-orders/:id/assign', () => {
    it('404: unknown sub-order', async () => {
      await http()
        .post(`${P}/sub-orders/${NIL}/assign`)
        .set(auth(admin))
        .send({ traderId: traderA.traderProfileId })
        .expect(404);
    });

    it('happy: assigns a CONFIRMED sub-order and decrements trader stock', async () => {
      const { subOrder, item } = await seedSubOrder({
        trader: null,
        status: 'CONFIRMED',
        qty: 2,
      });
      const listing = await createListing(prisma, {
        itemId: item.id,
        supplierId: traderB.traderProfileId!,
        stock: 5,
        supplierPrice: 100,
      });

      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: traderB.traderProfileId })
        .expect(201);

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('ASSIGNED');
      expect(db.traderId).toBe(traderB.traderProfileId);

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(3); // 5 - qty 2

      const assignment = await prisma.subOrderAssignment.findFirstOrThrow({
        where: { subOrderId: subOrder.id },
      });
      expect(assignment.status).toBe('ACCEPTED');
      expect(assignment.traderId).toBe(traderB.traderProfileId);
    });

    it('400: cannot reassign once ASSIGNED', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'ASSIGNED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: traderB.traderProfileId })
        .expect(400);
    });

    it('404: deactivated or unverified trader can never receive an assignment', async () => {
      const { subOrder, item } = await seedSubOrder({ trader: null, status: 'CONFIRMED' });
      const ghost = await createTrader(prisma, { isVerified: false });
      await createListing(prisma, {
        itemId: item.id,
        supplierId: ghost.id,
        stock: 10,
      });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: ghost.id })
        .expect(404);

      const inactive = await createTrader(prisma, { isActive: false });
      await createListing(prisma, {
        itemId: item.id,
        supplierId: inactive.id,
        stock: 10,
      });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: inactive.id })
        .expect(404);
    });

    it('400: trader without sufficient stock is rejected', async () => {
      const { subOrder, item } = await seedSubOrder({
        trader: null,
        status: 'CONFIRMED',
        qty: 5,
      });
      await createListing(prisma, {
        itemId: item.id,
        supplierId: traderB.traderProfileId!,
        stock: 1,
      });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/assign`)
        .set(auth(admin))
        .send({ traderId: traderB.traderProfileId })
        .expect(400);
    });
  });

  describe('GET /sub-orders/:id/available-traders', () => {
    it('lists active+verified traders with full stock, excludes the rest', async () => {
      const { subOrder, item } = await seedSubOrder({ trader: null, status: 'CONFIRMED', qty: 2 });
      const eligible = await createTrader(prisma);
      const lowStock = await createTrader(prisma);
      const unverified = await createTrader(prisma, { isVerified: false });
      await createListing(prisma, { itemId: item.id, supplierId: eligible.id, stock: 5 });
      await createListing(prisma, { itemId: item.id, supplierId: lowStock.id, stock: 1 });
      await createListing(prisma, { itemId: item.id, supplierId: unverified.id, stock: 5 });

      const res = await http()
        .get(`${P}/sub-orders/${subOrder.id}/available-traders`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).toContain(eligible.id);
      expect(ids).not.toContain(lowStock.id);
      expect(ids).not.toContain(unverified.id);
    });
  });

  // ---------------- Delivery note sub-routes ----------------

  describe('delivery note generation for a sub-order', () => {
    it('404: trader cannot generate a note for someone else’s sub-order', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-note/generate`)
        .set(auth(traderB))
        .expect(404);
    });

    it('404: GET delivery-note before any note exists', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      await http()
        .get(`${P}/sub-orders/${subOrder.id}/delivery-note`)
        .set(auth(traderA))
        .expect(404);
    });

    it('happy: generate returns note + html, and the note mirrors the sub-order items', async () => {
      const { subOrder, item, orderItem } = await seedSubOrder({
        trader: traderA,
        status: 'SHIPPED',
        qty: 3,
      });

      const res = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-note/generate`)
        .set(auth(traderA))
        .expect(201);
      expect(res.body.deliveryNote.subOrderId).toBe(subOrder.id);
      expect(res.body.html).toContain(item.name);

      const note = await prisma.deliveryNote.findFirstOrThrow({
        where: { subOrderId: subOrder.id },
      });
      expect(note.deliveredBy).toBe(traderA.traderProfileId);
      const items = note.items as any[];
      expect(items).toHaveLength(1);
      expect(items[0].itemId).toBe(item.id);
      expect(items[0].quantity).toBe(orderItem.quantity);

      // Owner + admin can read it back through the sub-order route
      for (const actor of [traderA, admin]) {
        const read = await http()
          .get(`${P}/sub-orders/${subOrder.id}/delivery-note`)
          .set(auth(actor))
          .expect(200);
        expect(read.body.id).toBe(note.id);
      }

      // Other trader is locked out
      await http()
        .get(`${P}/sub-orders/${subOrder.id}/delivery-note`)
        .set(auth(traderB))
        .expect(404);
    });

    it('order-details-html: owner 200, other trader 404', async () => {
      const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
      const res = await http()
        .get(`${P}/sub-orders/${subOrder.id}/order-details-html`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.html).toEqual(expect.any(String));

      await http()
        .get(`${P}/sub-orders/${subOrder.id}/order-details-html`)
        .set(auth(traderB))
        .expect(404);
    });

    // GET /sub-orders/:id/delivery-note/html (sub-orders.controller.ts:247)
    // lazily CREATES the note for the owning trader when none exists yet.
    describe('GET /sub-orders/:id/delivery-note/html', () => {
      it('owner trader: 200 + html, and the note is created on demand', async () => {
        const { subOrder, item } = await seedSubOrder({
          trader: traderA,
          status: 'SHIPPED',
        });

        // No note exists yet.
        expect(
          await prisma.deliveryNote.findFirst({ where: { subOrderId: subOrder.id } }),
        ).toBeNull();

        const res = await http()
          .get(`${P}/sub-orders/${subOrder.id}/delivery-note/html`)
          .set(auth(traderA))
          .expect(200);
        expect(res.body.html).toEqual(expect.any(String));
        expect(res.body.html).toContain(item.name);

        // The handler created the note for the owning trader.
        const note = await prisma.deliveryNote.findFirstOrThrow({
          where: { subOrderId: subOrder.id },
        });
        expect(note.deliveredBy).toBe(traderA.traderProfileId);
      });

      it('404 IDOR: another trader cannot pull (or create) the html', async () => {
        const { subOrder } = await seedSubOrder({ trader: traderA, status: 'SHIPPED' });
        await http()
          .get(`${P}/sub-orders/${subOrder.id}/delivery-note/html`)
          .set(auth(traderB))
          .expect(404);
        // No note was created as a side effect of the rejected request.
        expect(
          await prisma.deliveryNote.findFirst({ where: { subOrderId: subOrder.id } }),
        ).toBeNull();
      });

      it('403: customer is not allowed by the route @Roles', async () => {
        const { subOrder } = await seedSubOrder({
          customer: customerA,
          trader: traderA,
          status: 'SHIPPED',
        });
        await http()
          .get(`${P}/sub-orders/${subOrder.id}/delivery-note/html`)
          .set(auth(customerA))
          .expect(403);
      });
    });
  });
});
