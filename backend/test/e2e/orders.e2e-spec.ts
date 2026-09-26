import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createItem,
  createListing,
  createOrder,
  createSection,
  createTrader,
} from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';
import { confirmOrderPayment } from '../helpers/orders.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Orders (src/orders/orders.controller.ts) — the money/stock-critical path.
 *
 * Behavioral contract (orders.service.ts + sub-orders.service.ts):
 * - POST /orders prices items via the pricing engine (default commission 3%
 *   => finalPrice = supplierPrice * 1.03 for a single listing), creates the
 *   order CONFIRMED, then creates SubOrders and force-assigns them. The
 *   forced assignment DECREMENTS listing stock inside a transaction guarded
 *   by `stock >= quantity`, so stock can never go negative.
 * - Status machine: forward-only + cancellation; terminal DELIVERED/CANCELLED;
 *   customers may never change status (2026-06-09 regression).
 */
describe('Orders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let traderA: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    traderA = await createActor(app, 'TRADER');
    // Order creation now requires a resolvable destination section (see
    // "governorate coverage — ordersEnabled" below) — this name-matches the
    // shared shippingAddress.governorate fixture so every existing postOrder()
    // call in this file keeps resolving a destination exactly as before.
    await createSection(prisma, { name: 'NowhereGov' });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Item listed by `supplierId` with the given stock/price. */
  const listedItem = async (
    supplierId: string,
    { stock = 10, price = 100 }: { stock?: number; price?: number } = {},
  ) => {
    const item = await createItem(prisma);
    const listing = await createListing(prisma, {
      itemId: item.id,
      supplierId,
      stock,
      supplierPrice: price,
    });
    return { item, listing };
  };

  const shippingAddress = {
    name: 'Buyer',
    street: '1 Test St',
    city: 'Cairo',
    governorate: 'NowhereGov',
    phone: '01000000000',
  };

  const postOrder = (actor: TestActor, items: any[], extra: any = {}) =>
    http()
      .post(`${P}/orders`)
      .set(auth(actor))
      .send({ items, shippingAddress, paymentMethod: 'BANK_TRANSFER', bankTransferAmount: 'FULL', ...extra });

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['post', `${P}/orders`],
      ['get', `${P}/orders`],
      ['get', `${P}/orders/${NIL}`],
      ['patch', `${P}/orders/${NIL}/status`],
      ['get', `${P}/orders/${NIL}/assignments`],
      ['post', `${P}/orders/${NIL}/assignments/manual`],
      ['get', `${P}/orders/items/${NIL}/available-traders`],
      ['post', `${P}/orders/shipping-cost`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each([
      ['get', `${P}/orders/${NIL}/assignments`],
      ['post', `${P}/orders/${NIL}/assignments/manual`],
      ['get', `${P}/orders/items/${NIL}/available-traders`],
      // Cancelling the parent order cancels every supplier's sub-order and
      // releases their stock; DELIVERED marks it paid and accrues commission.
      ['patch', `${P}/orders/${NIL}/status`],
    ] as Array<[string, string]>)(
      '%s %s -> 403 for non-admin roles',
      async (method, url) => {
        await (http() as any)[method](url).set(auth(customerA)).expect(403);
        await (http() as any)[method](url).set(auth(traderA)).expect(403);
      },
    );
  });

  // ---------------- POST /orders validation ----------------

  describe('POST /orders validation', () => {
    it('400: items missing entirely', async () => {
      await http()
        .post(`${P}/orders`)
        .set(auth(customerA))
        .send({ shippingAddress })
        .expect(400);
    });

    it('400: empty items array', async () => {
      await postOrder(customerA, []).expect(400);
    });

    it('400: item entry without itemId', async () => {
      await postOrder(customerA, [{ quantity: 1 }]).expect(400);
    });

    it('400: shippingAddress missing', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      await http()
        .post(`${P}/orders`)
        .set(auth(customerA))
        .send({ items: [{ itemId: item.id, quantity: 1 }] })
        .expect(400);
    });

    it('400: cash on delivery is no longer accepted', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      const res = await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], { paymentMethod: 'CASH_ON_DELIVERY' }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام مش متاح');
    });

    it('400: the FULL/DEPOSIT choice is required', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: undefined }).expect(400);
    });
  });

  // ---------------- POST /orders happy path ----------------

  describe('POST /orders happy path (DB side effects)', () => {
    it('creates order + sub-order and decrements listing stock by the exact quantity', async () => {
      const { item, listing } = await listedItem(traderA.traderProfileId!, {
        stock: 5,
        price: 100,
      });

      const res = await postOrder(customerA, [
        { itemId: item.id, quantity: 2 },
      ]).expect(201);

      const orderId = res.body.order.id;
      expect(res.body.paymentMethod).toBe('BANK_TRANSFER');

      // Order row + items
      const dbOrder = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { orderItems: true },
      });
      expect(dbOrder.userId).toBe(customerA.id);
      expect(dbOrder.paymentStatus).toBe('PENDING');
      expect(dbOrder.orderItems).toHaveLength(1);
      expect(dbOrder.orderItems[0].quantity).toBe(2);
      expect(toNumber(dbOrder.orderItems[0].price)).toBe(105);
      // Single listing @100, first degressive band 5% -> finalPrice 105, qty 2.
      expect(toNumber(dbOrder.orderItems[0].subtotal)).toBe(210);
      expect(toNumber(dbOrder.orderItems[0].internalSupplierPrice)).toBe(100);
      // The order total is the item subtotal plus the server-computed shipping
      // cost (never a client-supplied value, and never 0 just because a
      // section happens to resolve — see ShippingCostService for the algorithm).
      expect(toNumber(dbOrder.shippingCost)).toBeGreaterThan(0);
      expect(res.body.order.total).toBe(210 + toNumber(dbOrder.shippingCost));
      expect(toNumber(dbOrder.total)).toBe(210 + toNumber(dbOrder.shippingCost));

      // Held until the transfer is confirmed; confirming releases assignment.
      expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);
      await confirmOrderPayment(app, admin, orderId);

      // STOCK: decremented by exactly the ordered quantity (forced assignment)
      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(3);

      // SubOrder force-assigned to the only lister, money split consistent
      const subOrders = await prisma.subOrder.findMany({
        where: { orderId },
      });
      expect(subOrders).toHaveLength(1);
      expect(subOrders[0].status).toBe('ASSIGNED');
      expect(subOrders[0].traderId).toBe(traderA.traderProfileId);
      expect(toNumber(subOrders[0].total)).toBe(210);
      expect(toNumber(subOrders[0].internalPrice)).toBe(200);
      expect(toNumber(subOrders[0].adminMargin)).toBe(10);

      // Assignment history recorded as ACCEPTED (forced acceptance)
      const assignments = await prisma.subOrderAssignment.findMany({
        where: { subOrderId: subOrders[0].id },
      });
      expect(assignments).toHaveLength(1);
      expect(assignments[0].status).toBe('ACCEPTED');
      expect(assignments[0].traderId).toBe(traderA.traderProfileId);
    });

    it('the checkout response itself never names the supplier or leaks the internal cost trail (2026-09-21)', async () => {
      const traderProfile = await prisma.traderProfile.findUniqueOrThrow({
        where: { id: traderA.traderProfileId! },
      });
      const { item } = await listedItem(traderA.traderProfileId!, { price: 100 });

      const res = await postOrder(customerA, [
        { itemId: item.id, quantity: 2 },
      ]).expect(201);

      // Order.traderId ("the selected supplier") and OrderItem/Order's
      // internal cost fields (what the supplier is paid, and the platform's
      // margin) used to come straight through on this exact response —
      // caught by the sweep, same category as the findAll/findOne fix.
      expect(res.body.order.traderId).toBeUndefined();
      expect(res.body.order.internalSupplierPrice).toBeUndefined();
      expect(res.body.order.adminMargin).toBeUndefined();
      for (const oi of res.body.order.orderItems) {
        expect(oi.internalSupplierPrice).toBeUndefined();
        expect(oi.adminMargin).toBeUndefined();
        expect(oi.reservedSupplierId).toBeUndefined();
      }
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderProfile.companyName);

      // DB-verified: the internal values are still actually persisted —
      // this is a response-shaping fix, not a data-loss regression.
      const dbOrder = await prisma.order.findUniqueOrThrow({
        where: { id: res.body.order.id },
      });
      expect(dbOrder.traderId).toBe(traderA.traderProfileId);
      expect(Number(dbOrder.internalSupplierPrice)).toBeGreaterThan(0);
    });

    it('400 + stock unchanged when ordering more than available stock', async () => {
      const { item, listing } = await listedItem(traderA.traderProfileId!, {
        stock: 3,
      });

      const res = await postOrder(customerA, [
        { itemId: item.id, quantity: 4 },
      ]).expect(400);
      // Arabic, product-named copy plus the structured shortfall the cart reads.
      expect(res.body.code).toBe('INSUFFICIENT_STOCK');
      expect(res.body.message).toContain('الكمية المتاحة');
      expect(res.body.unavailableItems).toEqual([
        expect.objectContaining({
          itemId: item.id,
          available: 3,
          requested: 4,
        }),
      ]);

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(3);
      const orders = await prisma.orderItem.findMany({
        where: { itemId: item.id },
      });
      expect(orders).toHaveLength(0);
    });

    it('400 when the only lister is unverified (publicly out of stock)', async () => {
      const ghost = await createTrader(prisma, { isVerified: false });
      const { item, listing } = await listedItem(ghost.id, { stock: 10 });

      await postOrder(customerA, [{ itemId: item.id, quantity: 1 }]).expect(400);

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(10);
    });
  });

  // ---------------- CONCURRENCY: race for the last unit ----------------

  describe('CONCURRENCY: two parallel orders for the last unit', () => {
    it('stock never goes negative and only one sub-order is ever assigned', async () => {
      const { item, listing } = await listedItem(traderA.traderProfileId!, {
        stock: 1,
        price: 100,
      });

      const [r1, r2] = await Promise.all([
        postOrder(customerA, [{ itemId: item.id, quantity: 1 }]),
        postOrder(customerB, [{ itemId: item.id, quantity: 1 }]),
      ]);

      const statuses = [r1.status, r2.status].sort();
      // OBSERVED (2026-06-11, 3 runs): both requests return 201 — order
      // creation never fails for the loser because the stock-guarded
      // assignment transaction aborts but createSubOrdersForOrder swallows
      // the error. The decisive invariants are asserted below. We still
      // tolerate a 400 in case the requests fully serialize.
      for (const s of statuses) {
        expect([201, 400]).toContain(s);
      }
      expect(statuses).toContain(201);

      // Orders are held until the transfer is confirmed; release every winner.
      for (const r of [r1, r2]) {
        if (r.status === 201) await confirmOrderPayment(app, admin, r.body.order.id);
      }

      // INVARIANT 1: stock is exactly 0 and never negative.
      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(0);

      // INVARIANT 2: the single unit is force-assigned exactly once. The
      // losing request (if it returned 201) keeps an UNASSIGNED sub-order
      // (status CONFIRMED, traderId null) because assignment failures are
      // swallowed during order creation — admin must reassign manually.
      const subOrders = await prisma.subOrder.findMany({
        where: { subOrderItems: { some: { orderItem: { itemId: item.id } } } },
      });
      const assigned = subOrders.filter((s) => s.status === 'ASSIGNED');
      expect(assigned).toHaveLength(1);
      expect(assigned[0].traderId).toBe(traderA.traderProfileId);
      for (const so of subOrders) {
        if (so.id !== assigned[0].id) {
          expect(so.status).toBe('CONFIRMED');
          expect(so.traderId).toBeNull();
        }
      }
    });
  });

  // ---------------- GET /orders (role scoping) ----------------

  describe('GET /orders role scoping', () => {
    it('customer sees only their own orders', async () => {
      const res = await http().get(`${P}/orders`).set(auth(customerA)).expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const order of res.body) {
        expect(order.userId).toBe(customerA.id);
      }
    });

    it('admin sees orders of multiple customers', async () => {
      // Create customerB's order deterministically here: the concurrent-race
      // test above is not a reliable source (since checkout-time stock
      // reservation, the race loser correctly gets a 400 and creates nothing).
      const { item } = await listedItem(traderA.traderProfileId!);
      await postOrder(customerB, [{ itemId: item.id, quantity: 1 }]).expect(201);

      const res = await http().get(`${P}/orders`).set(auth(admin)).expect(200);
      const userIds = new Set(res.body.map((o: any) => o.userId));
      expect(userIds.has(customerA.id)).toBe(true);
      expect(userIds.has(customerB.id)).toBe(true);
    });

    it('trader sees only orders they fulfil a sub-order of, trimmed to their part', async () => {
      const res = await http().get(`${P}/orders`).set(auth(traderA)).expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const order of res.body) {
        expect(order).not.toHaveProperty('orderItems');
        expect(order.subOrders.length).toBeGreaterThan(0);
        for (const so of order.subOrders) {
          expect(so.traderId).toBe(traderA.traderProfileId);
          expect(so).not.toHaveProperty('adminMargin');
        }
      }
    });

    // Regression: the role branch used to be "CUSTOMER does X, TRADER does Y",
    // so every other role fell through to an unscoped query and received every
    // order in the platform, customer names and emails included.
    it.each(['FINANCE', 'CABIN_MANUFACTURER'] as const)(
      '%s sees no marketplace orders at all',
      async (role) => {
        const outsider = await createActor(app, role);
        const res = await http().get(`${P}/orders`).set(auth(outsider)).expect(200);
        expect(res.body).toEqual([]);
      },
    );
  });

  // ---------------- GET /orders/:id (IDOR) ----------------

  describe('GET /orders/:id', () => {
    let orderAId: string;

    beforeAll(async () => {
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'CONFIRMED',
      });
      orderAId = order.id;
    });

    it('404: nonexistent order', async () => {
      await http().get(`${P}/orders/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: owner reads their own order', async () => {
      const res = await http()
        .get(`${P}/orders/${orderAId}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.id).toBe(orderAId);
    });

    it('404 IDOR: customer B cannot read customer A’s order', async () => {
      await http().get(`${P}/orders/${orderAId}`).set(auth(customerB)).expect(404);
    });

    it('200: admin reads any order', async () => {
      await http().get(`${P}/orders/${orderAId}`).set(auth(admin)).expect(200);
    });

    // Regression: a trader used to be authorized by holding an ACTIVE listing
    // for ANY item in the order, so whoever stocked a commonly-carried part
    // could read every order containing it — customer name, phone, address,
    // and every competing supplier's sub-order and prices.
    it('404: a supplier who stocks the item but holds no sub-order cannot read it', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      // Built directly, with no SubOrder: traderA stocks the item but was
      // never handed any of this order to fulfil.
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'CONFIRMED',
        orderItems: {
          create: [{ itemId: item.id, quantity: 1, price: 100, subtotal: 100 }],
        },
      });

      await http()
        .get(`${P}/orders/${order.id}`)
        .set(auth(traderA))
        .expect(404);
    });

    it.each(['FINANCE', 'CABIN_MANUFACTURER'] as const)(
      '404: %s cannot read a marketplace order',
      async (role) => {
        const outsider = await createActor(app, role);
        await http().get(`${P}/orders/${orderAId}`).set(auth(outsider)).expect(404);
      },
    );
  });

  // ---------------- PATCH /orders/:id/status (state machine) ----------------

  describe('PATCH /orders/:id/status', () => {
    const makeOrder = (status: string, userId = customerA.id) =>
      createOrder(prisma, { userId, status });

    it('400: invalid enum value', async () => {
      const order = await makeOrder('CONFIRMED');
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'NOT_A_STATUS' })
        .expect(400);
    });

    it('403 regression: customer cannot set ANY status on their own order', async () => {
      const order = await makeOrder('CONFIRMED');
      for (const status of ['DELIVERED', 'SHIPPED', 'CANCELLED']) {
        await http()
          .patch(`${P}/orders/${order.id}/status`)
          .set(auth(customerA))
          .send({ status })
          .expect(403);
      }
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('CONFIRMED');
    });

    it('403 IDOR: customer B cannot touch customer A’s order (status is admin-only)', async () => {
      const order = await makeOrder('CONFIRMED');
      // 403, not 404: the route is @Roles("ADMIN"), so a customer is refused
      // before the order is ever looked up. The answer no longer varies with
      // whether the order exists, so nothing is leaked by the different code.
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(customerB))
        .send({ status: 'CANCELLED' })
        .expect(403);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('CONFIRMED');
    });

    it('200: admin walks the legal chain CONFIRMED -> SHIPPED -> DELIVERED', async () => {
      const order = await makeOrder('CONFIRMED');
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'SHIPPED' })
        .expect(200);
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'DELIVERED' })
        .expect(200);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('DELIVERED');
    });

    it('400: backward move SHIPPED -> CONFIRMED is rejected', async () => {
      const order = await makeOrder('SHIPPED');
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'CONFIRMED' })
        .expect(400);
    });

    it('400: terminal DELIVERED cannot be cancelled or resurrected', async () => {
      const order = await makeOrder('DELIVERED');
      for (const status of ['CANCELLED', 'PENDING', 'SHIPPED']) {
        await http()
          .patch(`${P}/orders/${order.id}/status`)
          .set(auth(admin))
          .send({ status })
          .expect(400);
      }
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.status).toBe('DELIVERED');
    });

    it('400: terminal CANCELLED cannot be resurrected', async () => {
      const order = await makeOrder('CANCELLED');
      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'SHIPPED' })
        .expect(400);
    });
  });

  // ---------------- Manual assignment (admin) ----------------

  describe('POST /orders/:id/assignments/manual + GET assignments', () => {
    it('404: unknown order', async () => {
      await http()
        .post(`${P}/orders/${NIL}/assignments/manual`)
        .set(auth(admin))
        .send({ itemId: NIL, traderId: NIL })
        .expect(404);
    });

    it('happy: creates a PENDING assignment and reserves stock', async () => {
      const { item, listing } = await listedItem(traderA.traderProfileId!, {
        stock: 10,
      });
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'CONFIRMED',
        orderItems: {
          create: [{ itemId: item.id, quantity: 3, price: 103, subtotal: 309 }],
        },
      });

      const res = await http()
        .post(`${P}/orders/${order.id}/assignments/manual`)
        .set(auth(admin))
        .send({ itemId: item.id, traderId: traderA.traderProfileId })
        .expect(201);
      expect(res.body.assignment.status).toBe('PENDING');
      expect(res.body.wasChanged).toBe(false);

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.reservedStock).toBe(3);
      expect(dbListing.stock).toBe(10); // reserved, not yet decremented

      // Admin can read the assignment back
      const list = await http()
        .get(`${P}/orders/${order.id}/assignments`)
        .set(auth(admin))
        .expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0].supplierId).toBe(traderA.traderProfileId);
    });

    it('404: itemId not part of the order', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      const stranger = await createItem(prisma);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        orderItems: {
          create: [{ itemId: item.id, quantity: 1, price: 103, subtotal: 103 }],
        },
      });
      await http()
        .post(`${P}/orders/${order.id}/assignments/manual`)
        .set(auth(admin))
        .send({ itemId: stranger.id, traderId: traderA.traderProfileId })
        .expect(404);
    });

    it('400: trader has no active listing for the item', async () => {
      const otherTrader = await createTrader(prisma);
      const { item } = await listedItem(traderA.traderProfileId!);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        orderItems: {
          create: [{ itemId: item.id, quantity: 1, price: 103, subtotal: 103 }],
        },
      });
      await http()
        .post(`${P}/orders/${order.id}/assignments/manual`)
        .set(auth(admin))
        .send({ itemId: item.id, traderId: otherTrader.id })
        .expect(400);
    });

    it('400: insufficient stock for the requested quantity', async () => {
      const { item } = await listedItem(traderA.traderProfileId!, { stock: 1 });
      const order = await createOrder(prisma, {
        userId: customerA.id,
        orderItems: {
          create: [{ itemId: item.id, quantity: 5, price: 103, subtotal: 515 }],
        },
      });
      await http()
        .post(`${P}/orders/${order.id}/assignments/manual`)
        .set(auth(admin))
        .send({ itemId: item.id, traderId: traderA.traderProfileId })
        .expect(400);
    });
  });

  // ---------------- Available traders for an item ----------------

  describe('GET /orders/items/:itemId/available-traders', () => {
    it('lists only traders whose stock covers the requested quantity', async () => {
      const richTrader = await createTrader(prisma);
      const poorTrader = await createTrader(prisma);
      const item = await createItem(prisma);
      await createListing(prisma, {
        itemId: item.id,
        supplierId: richTrader.id,
        stock: 10,
      });
      await createListing(prisma, {
        itemId: item.id,
        supplierId: poorTrader.id,
        stock: 1,
      });

      const res = await http()
        .get(`${P}/orders/items/${item.id}/available-traders?quantity=5`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).toContain(richTrader.id);
      expect(ids).not.toContain(poorTrader.id);
    });
  });

  // ---------------- POST /orders/shipping-cost ----------------

  describe('POST /orders/shipping-cost', () => {
    it('200: returns base-cost estimate when no other sections exist', async () => {
      const section = await createSection(prisma);
      const { item } = await listedItem(traderA.traderProfileId!);
      const res = await http()
        .post(`${P}/orders/shipping-cost`)
        .set(auth(customerA))
        .send({
          items: [{ itemId: item.id, quantity: 1 }],
          destinationSectionId: section.id,
        })
        .expect(201);
      expect(res.body.cost).toBeGreaterThanOrEqual(res.body.breakdown.baseCost);
      expect(res.body.breakdown).toEqual(
        expect.objectContaining({
          baseCost: expect.any(Number),
          distanceCost: expect.any(Number),
          volumeCost: expect.any(Number),
          weightCost: expect.any(Number),
        }),
      );
    });

    it('400: unknown item id', async () => {
      const section = await createSection(prisma);
      await http()
        .post(`${P}/orders/shipping-cost`)
        .set(auth(customerA))
        .send({
          items: [{ itemId: NIL, quantity: 1 }],
          destinationSectionId: section.id,
        })
        .expect(400);
    });

    it('400: the section is closed for parts orders (ordersEnabled false)', async () => {
      const closed = await createSection(prisma, { ordersEnabled: false });
      const { item } = await listedItem(traderA.traderProfileId!);
      await http()
        .post(`${P}/orders/shipping-cost`)
        .set(auth(customerA))
        .send({
          items: [{ itemId: item.id, quantity: 1 }],
          destinationSectionId: closed.id,
        })
        .expect(400);
    });
  });

  // ---------------- Governorate coverage: ordersEnabled ----------------

  describe('governorate coverage — ordersEnabled', () => {
    it('400: ordering into a governorate closed for parts orders, stock left untouched', async () => {
      const closed = await createSection(prisma, { ordersEnabled: false });
      const { item, listing } = await listedItem(traderA.traderProfileId!, { stock: 5 });

      const res = await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], {
        destinationSectionId: closed.id,
      }).expect(400);
      expect(res.body.message).toContain('مابنشحنش');

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(dbListing.stock).toBe(5);
    });

    it('201: ordering into a governorate open for parts orders still succeeds', async () => {
      const open = await createSection(prisma, { ordersEnabled: true });
      const { item } = await listedItem(traderA.traderProfileId!, { stock: 5 });

      await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], {
        destinationSectionId: open.id,
      }).expect(201);
    });

    it('400: no destinationSectionId and a shippingAddress.governorate that matches no known section — never falls through to free shipping', async () => {
      const { item, listing } = await listedItem(traderA.traderProfileId!, { stock: 5 });

      const res = await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], {
        shippingAddress: { ...shippingAddress, governorate: 'Atlantis — not a real governorate' },
      }).expect(400);
      expect(res.body.message).toContain('اختار محافظة صحيحة');

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listing.id } });
      expect(dbListing.stock).toBe(5);
      const orders = await prisma.orderItem.findMany({ where: { itemId: item.id } });
      expect(orders).toHaveLength(0);
    });
  });
});
