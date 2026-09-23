import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { FulfillmentReconciliationCronService } from '../../src/sub-orders/fulfillment-reconciliation-cron.service';

const P = '/api/v1';

/**
 * Order fulfillment control (e2e): what happens between "the money is in" and
 * "a trader has the order", and the admin's controls over it.
 *
 * Every scenario here was reproduced as a bug against a real database before
 * the fix: reservations leaking or being released twice, a confirmed deposit
 * reporting success while nobody was assigned, and a sub-order that failed
 * assignment staying stuck forever.
 */
describe('Order fulfillment control (e2e)', () => {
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
  const shippingAddress = { street: '1 Test St', city: 'Cairo', governorate: 'Cairo' };

  /** A cash-on-delivery order above the default 15,000 COD cap → held for a deposit. */
  const placeHeldOrder = async (customer: TestActor, itemId: string) => {
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({ items: [{ itemId, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', shippingAddress });
    expect(res.status).toBe(201);
    expect(res.body.order.depositStatus).toBe('PENDING');
    return res.body.order as { id: string; orderNumber: string; total: number };
  };

  const confirmDeposit = (orderId: string) =>
    http().patch(`${P}/orders/${orderId}/deposit`).set(auth(admin)).send({ action: 'CONFIRM' });

  const listingOf = (itemId: string, supplierId: string) =>
    prisma.supplierListing.findFirstOrThrow({ where: { itemId, supplierId } });

  const latestCustomerMessage = async (userId: string) =>
    (await prisma.notification.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } }))?.message;

  // ─────────────────────────── reservations ───────────────────────────

  describe('checkout reservations', () => {
    it('are released on the reserving supplier even when the order goes to a different trader', async () => {
      const traderA = await createActor(app, 'TRADER');
      const traderB = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: traderA.traderProfileId!, supplierPrice: 20000, stock: 10 });
      await createListing(prisma, { itemId: item.id, supplierId: traderB.traderProfileId!, supplierPrice: 20500, stock: 10 });

      const order = await placeHeldOrder(customer, item.id);
      const reservedOn = (await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } })).reservedSupplierId!;
      const other = reservedOn === traderA.traderProfileId ? traderB : traderA;

      // The reserving supplier pauses the listing while the deposit is pending.
      await prisma.supplierListing.updateMany({ where: { itemId: item.id, supplierId: reservedOn }, data: { status: 'INACTIVE' } });

      await confirmDeposit(order.id).expect(200);

      const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
      expect(sub.traderId).toBe(other.traderProfileId);
      expect((await listingOf(item.id, reservedOn)).reservedStock).toBe(0);
    });

    it('cancelling an assigned order does not release another held order’s reservation', async () => {
      const trader = await createActor(app, 'TRADER');
      const first = await createActor(app, 'CUSTOMER');
      const second = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice: 20000, stock: 10 });

      const assigned = await placeHeldOrder(first, item.id);
      await placeHeldOrder(second, item.id); // stays held and keeps its reservation
      expect((await listingOf(item.id, trader.traderProfileId!)).reservedStock).toBe(2);

      await confirmDeposit(assigned.id).expect(200);
      expect((await listingOf(item.id, trader.traderProfileId!)).reservedStock).toBe(1);

      const cancel = await http()
        .patch(`${P}/orders/${assigned.id}/status`)
        .set(auth(admin))
        .send({ status: 'CANCELLED' });
      expect(cancel.status).toBeLessThan(300);

      const listing = await listingOf(item.id, trader.traderProfileId!);
      expect(listing.reservedStock).toBe(1); // the other order is still reserved
      expect(listing.stock).toBe(10); // the cancelled order's unit is back on the shelf
    });
  });

  // ─────────────────────── deposit → assignment ───────────────────────

  describe('confirming a deposit', () => {
    it('reports the assignment outcome when a trader takes the order', async () => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice: 20000, stock: 10 });
      const order = await placeHeldOrder(customer, item.id);

      const res = await confirmDeposit(order.id).expect(200);

      expect(res.body.fulfillment).toMatchObject({ status: 'ASSIGNED', assigned: 1, awaitingAssignment: 0 });
    });

    it('keeps the deposit, parks the order awaiting assignment and alerts the admin when no trader has stock', async () => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice: 20000, stock: 1 });
      const order = await placeHeldOrder(customer, item.id);

      // The last unit is sold elsewhere during the wait.
      await prisma.supplierListing.updateMany({ where: { itemId: item.id }, data: { stock: 0, reservedStock: 0 } });

      const res = await confirmDeposit(order.id).expect(200);

      expect(res.body.fulfillment).toMatchObject({ status: 'AWAITING_ASSIGNMENT', assigned: 0, awaitingAssignment: 1 });

      const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(saved.depositStatus).toBe('CONFIRMED'); // the money is in; we keep it
      expect(saved.status).toBe('CONFIRMED');

      // The admin has something to assign: an unassigned sub-order holding the items.
      const subs = await prisma.subOrder.findMany({ where: { orderId: order.id }, include: { subOrderItems: true } });
      expect(subs).toHaveLength(1);
      expect(subs[0].traderId).toBeNull();
      expect(subs[0].status).toBe('CONFIRMED');
      expect(subs[0].subOrderItems).toHaveLength(1);

      // The customer is not told it is being prepared.
      const message = await latestCustomerMessage(customer.id);
      expect(message).not.toContain('جارٍ تجهيزه');
      expect(message).toContain(order.orderNumber);

      // An admin alert exists (admin notifications have no user).
      const alert = await prisma.notification.findFirst({
        where: { userId: null, traderId: null, title: { contains: 'بانتظار إسناد' } },
        orderBy: { createdAt: 'desc' },
      });
      expect(alert?.message).toContain(order.orderNumber);
    });

    it('the reconciliation job assigns a parked sub-order once stock is back, pricing it from that trader', async () => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice: 20000, stock: 1 });
      const order = await placeHeldOrder(customer, item.id);
      await prisma.supplierListing.updateMany({ where: { itemId: item.id }, data: { stock: 0, reservedStock: 0 } });
      await confirmDeposit(order.id).expect(200);

      // Stock is back, and the parked sub-order is past the checkout grace period.
      await prisma.supplierListing.updateMany({ where: { itemId: item.id }, data: { stock: 5 } });
      await prisma.subOrder.updateMany({
        where: { orderId: order.id },
        data: { createdAt: new Date(Date.now() - 10 * 60 * 1000) },
      });

      await app.get(FulfillmentReconciliationCronService).reconcileMissingSubOrders();

      const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
      expect(sub.status).toBe('ASSIGNED');
      expect(sub.traderId).toBe(trader.traderProfileId);
      expect(Number(sub.internalPrice)).toBe(20000);
      expect(Number(sub.adminMargin)).toBe(Number(sub.total) - 20000);
    });
  });

  // ─────────────────────────── admin controls ───────────────────────────

  describe('admin controls', () => {
    /** A small cash order (under the COD cap) that is assigned at checkout. */
    const placeAssignedOrder = async (supplierPrice = 1000) => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
      const res = await http()
        .post(`${P}/orders`)
        .set(auth(customer))
        .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', shippingAddress })
        .expect(201);
      const subOrder = await prisma.subOrder.findFirstOrThrow({ where: { orderId: res.body.order.id } });
      expect(subOrder.status).toBe('ASSIGNED');
      return { trader, customer, item, order: res.body.order, subOrder };
    };

    const newTraderWithListing = async (itemId: string, supplierPrice: number, stock = 10) => {
      const trader = await createActor(app, 'TRADER');
      await createListing(prisma, { itemId, supplierId: trader.traderProfileId!, supplierPrice, stock });
      return trader;
    };

    const adminPost = (path: string, body: object) =>
      http().post(`${P}${path}`).set(auth(admin)).send(body);

    describe('unassign', () => {
      it('returns the sub-order to awaiting assignment, gives the trader the stock back and tells them', async () => {
        const { trader, item, subOrder } = await placeAssignedOrder();
        expect((await listingOf(item.id, trader.traderProfileId!)).stock).toBe(9);

        await adminPost(`/sub-orders/${subOrder.id}/unassign`, { reason: 'التاجر مش بيرد' }).expect(201);

        const saved = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(saved.status).toBe('CONFIRMED');
        expect(saved.traderId).toBeNull();
        expect(saved.stockDecremented).toBe(false);
        expect((await listingOf(item.id, trader.traderProfileId!)).stock).toBe(10);

        const history = await prisma.subOrderAssignment.findFirstOrThrow({
          where: { subOrderId: subOrder.id, traderId: trader.traderProfileId! },
        });
        expect(history.status).toBe('CANCELLED');
        expect(history.rejectionReason).toBe('التاجر مش بيرد');

        const told = await prisma.notification.findFirst({ where: { traderId: trader.traderProfileId! }, orderBy: { createdAt: 'desc' } });
        expect(told?.title).toContain('إلغاء إسناد');
      });

      it('is refused once the trader has shipped', async () => {
        const { trader, subOrder } = await placeAssignedOrder();
        await http().patch(`${P}/sub-orders/${subOrder.id}/status`).set(auth(trader)).send({ status: 'SHIPPED' }).expect(200);

        await adminPost(`/sub-orders/${subOrder.id}/unassign`, { reason: 'late' }).expect(400);
      });

      it('requires a reason', async () => {
        const { subOrder } = await placeAssignedOrder();
        await adminPost(`/sub-orders/${subOrder.id}/unassign`, {}).expect(400);
      });
    });

    describe('reassign', () => {
      it('moves the sub-order, its stock and its pricing to the new trader', async () => {
        const { trader, item, subOrder } = await placeAssignedOrder(1000);
        const other = await newTraderWithListing(item.id, 900);

        await adminPost(`/sub-orders/${subOrder.id}/reassign`, { traderId: other.traderProfileId, reason: 'أسرع في التوصيل' }).expect(201);

        const saved = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(saved.status).toBe('ASSIGNED');
        expect(saved.traderId).toBe(other.traderProfileId);
        expect(Number(saved.internalPrice)).toBe(900);
        expect(Number(saved.adminMargin)).toBe(Number(saved.total) - 900);
        expect((await listingOf(item.id, trader.traderProfileId!)).stock).toBe(10);
        expect((await listingOf(item.id, other.traderProfileId!)).stock).toBe(9);

        const history = await prisma.subOrderAssignment.findMany({ where: { subOrderId: subOrder.id }, orderBy: { assignedAt: 'asc' } });
        expect(history.map((h) => [h.traderId, h.status])).toEqual([
          [trader.traderProfileId, 'CANCELLED'],
          [other.traderProfileId, 'ACCEPTED'],
        ]);
      });

      it('refuses a trader whose price would lose the platform money, and keeps the current assignment', async () => {
        const { trader, item, subOrder } = await placeAssignedOrder(1000);
        const pricey = await newTraderWithListing(item.id, 5000);

        const res = await adminPost(`/sub-orders/${subOrder.id}/reassign`, { traderId: pricey.traderProfileId, reason: 'test' });
        expect(res.status).toBe(400);
        expect(res.body.message).toContain('هيخسّر المنصة');

        const saved = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(saved.traderId).toBe(trader.traderProfileId);
        expect(saved.status).toBe('ASSIGNED');
        expect((await listingOf(item.id, trader.traderProfileId!)).stock).toBe(9);
      });

      it('refuses reassigning to the same trader', async () => {
        const { trader, subOrder } = await placeAssignedOrder();
        await adminPost(`/sub-orders/${subOrder.id}/reassign`, { traderId: trader.traderProfileId, reason: 'x' }).expect(400);
      });
    });

    describe('status', () => {
      it('moves a sub-order forward on the trader’s behalf, accruing commission on delivery', async () => {
        const { subOrder } = await placeAssignedOrder();

        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'SHIPPED' }).expect(201);
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'DELIVERED' }).expect(201);

        const saved = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(saved.status).toBe('DELIVERED');
        expect(saved.commissionAccrued).toBe(true);
      });

      it('never moves a sub-order backwards', async () => {
        const { subOrder } = await placeAssignedOrder();
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'SHIPPED' }).expect(201);
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'DELIVERED' }).expect(201);
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'SHIPPED' }).expect(400);
      });

      it('cancels a sub-order that has not shipped, returning stock; the order ends cancelled', async () => {
        const { trader, item, order, subOrder } = await placeAssignedOrder();

        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'CANCELLED', reason: 'العميل لغى' }).expect(201);

        const saved = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(saved.status).toBe('CANCELLED');
        expect(saved.cancellationReason).toBe('العميل لغى');
        expect((await listingOf(item.id, trader.traderProfileId!)).stock).toBe(10);
        expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('CANCELLED');
      });

      it('will not cancel a sub-order that is on the road', async () => {
        const { subOrder } = await placeAssignedOrder();
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'SHIPPED' }).expect(201);
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'CANCELLED', reason: 'x' }).expect(400);
      });

      it('lets the admin record a failed delivery', async () => {
        const { subOrder } = await placeAssignedOrder();
        await adminPost(`/sub-orders/${subOrder.id}/admin-status`, { status: 'SHIPPED' }).expect(201);

        await adminPost(`/sub-orders/${subOrder.id}/delivery-failed`, { reason: 'CLIENT_REFUSED' }).expect(201);

        expect((await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } })).status).toBe('DELIVERY_FAILED');
      });
    });
  });

  // ─────────────────────────── history & journey ───────────────────────────

  describe('order history and journey map', () => {
    it('records every step of a turbulent order, with who did it and why', async () => {
      const traderA = await createActor(app, 'TRADER');
      const traderB = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: traderA.traderProfileId!, supplierPrice: 20000, stock: 10 });

      const order = await placeHeldOrder(customer, item.id);
      await confirmDeposit(order.id).expect(200);
      const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
      expect(sub.traderId).toBe(traderA.traderProfileId);

      // B lists the item only now, so the checkout price was set from A alone.
      await createListing(prisma, { itemId: item.id, supplierId: traderB.traderProfileId!, supplierPrice: 20100, stock: 10 });
      const admin_ = (path: string, body: object) => http().post(`${P}${path}`).set(auth(admin)).send(body);

      await admin_(`/sub-orders/${sub.id}/reassign`, { traderId: traderB.traderProfileId, reason: 'أقرب للعميل' }).expect(201);
      await admin_(`/sub-orders/${sub.id}/admin-status`, { status: 'SHIPPED' }).expect(201);
      await admin_(`/sub-orders/${sub.id}/delivery-failed`, { reason: 'CLIENT_NOT_AVAILABLE' }).expect(201);
      await admin_(`/sub-orders/${sub.id}/reschedule`, { notes: 'بكرة' }).expect(201);
      await admin_(`/sub-orders/${sub.id}/admin-status`, { status: 'SHIPPED' }).expect(201);
      await admin_(`/sub-orders/${sub.id}/admin-status`, { status: 'DELIVERED' }).expect(201);

      const res = await http().get(`${P}/orders/${order.id}/timeline`).set(auth(admin)).expect(200);
      const events: any[] = res.body.events;

      // Events come oldest first.
      const times = events.map((e) => new Date(e.at).getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);

      const kinds = events.map((e) => e.kind);
      for (const expected of [
        'ORDER_PLACED',
        'DEPOSIT_REQUIRED',
        'DEPOSIT_CONFIRMED',
        'SUB_ORDER_ASSIGNED',
        'SUB_ORDER_REASSIGNED',
        'SUB_ORDER_STATUS',
      ]) {
        expect(kinds).toContain(expected);
      }

      const placed = events.find((e) => e.kind === 'ORDER_PLACED');
      expect(placed.actor.kind).toBe('CUSTOMER');

      const reassigned = events.find((e) => e.kind === 'SUB_ORDER_REASSIGNED');
      expect(reassigned).toMatchObject({
        subOrderId: sub.id,
        actor: { kind: 'ADMIN' },
        reason: 'أقرب للعميل',
        fromTraderName: expect.any(String),
        toTraderName: expect.any(String),
      });
      expect(reassigned.fromTraderName).not.toBe(reassigned.toTraderName);

      const failed = events.find((e) => e.kind === 'SUB_ORDER_STATUS' && e.toStatus === 'DELIVERY_FAILED');
      expect(failed).toBeTruthy();
      expect(failed.reason).toBe('CLIENT_NOT_AVAILABLE');

      // The journey map: the path each part actually took, detours included.
      const journey = res.body.journeys.subOrders.find((j: any) => j.subOrderId === sub.id);
      expect(journey.path.map((step: any) => step.status)).toEqual([
        'CONFIRMED',
        'ASSIGNED',
        'ASSIGNED',
        'SHIPPED',
        'DELIVERY_FAILED',
        'ASSIGNED',
        'SHIPPED',
        'DELIVERED',
      ]);
      expect(journey.path[1].traderName).not.toBe(journey.path[2].traderName);

      expect(res.body.journeys.order.at(-1)).toBe('DELIVERED');
      expect(res.body.journeys.order[0]).toBe('PENDING');
    });

    it('is admin-only', async () => {
      const { customer, order } = await (async () => {
        const trader = await createActor(app, 'TRADER');
        const c = await createActor(app, 'CUSTOMER');
        const item = await createItem(prisma);
        await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice: 1000, stock: 5 });
        const r = await http().post(`${P}/orders`).set(auth(c))
          .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', shippingAddress }).expect(201);
        return { customer: c, order: r.body.order };
      })();
      await http().get(`${P}/orders/${order.id}/timeline`).set(auth(customer)).expect(403);
    });
  });

  // ─────────────────────── deposit rules (admin) ───────────────────────

  describe('deposit rules are set by the admin', () => {
    const orderFor = async (supplierPrice: number) => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 5 });
      const res = await http().post(`${P}/orders`).set(auth(customer))
        .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', shippingAddress });
      expect(res.status).toBe(201);
      return res.body.order;
    };
    const setRules = (body: Record<string, unknown>) =>
      http().patch(`${P}/admin/settings/pricing`).set(auth(admin)).send(body);

    afterEach(async () => {
      await prisma.systemSetting.deleteMany({
        where: { key: { in: ['cod_cap_base_egp', 'cod_cap_increment_egp', 'cod_cap_max_egp', 'order_deposit_percent'] } },
      });
    });

    it('shows the defaults that are actually in force', async () => {
      const res = await http().get(`${P}/admin/settings/pricing`).set(auth(admin)).expect(200);
      expect(res.body).toMatchObject({
        orderDepositEnabled: true,
        codCapBase: 15000,
        codCapIncrement: 10000,
        codCapMax: 200000,
        orderDepositPercent: 0.25,
      });
    });

    it('raising the cap lets a bigger order through without a deposit', async () => {
      await setRules({ codCapBase: 50000 }).expect(200);
      const order = await orderFor(20000);
      expect(order.depositStatus).toBe('NOT_REQUIRED');
    });

    it('the deposit percent decides how much the customer pays upfront', async () => {
      const res = await setRules({ orderDepositPercent: 0.5 }).expect(200);
      expect(res.body.orderDepositPercent).toBe(0.5);
      const order = await orderFor(20000);
      expect(order.depositStatus).toBe('PENDING');
      expect(Number(order.depositAmount)).toBe(Math.round(Number(order.total) * 0.5));
    });

    it('turning deposits off lets every cash order through', async () => {
      const res = await setRules({ orderDepositEnabled: false }).expect(200);
      expect(res.body.orderDepositEnabled).toBe(false);
      const order = await orderFor(100000);
      expect(order.depositStatus).toBe('NOT_REQUIRED');
    });

    it('refuses rules that make no sense', async () => {
      await setRules({ orderDepositPercent: 1 }).expect(400);
      await setRules({ orderDepositPercent: 0 }).expect(400);
      await setRules({ codCapBase: 50000, codCapMax: 20000 }).expect(400);
      await setRules({ orderDepositEnabled: true, codCapBase: 0 }).expect(400);
    });
  });
});
