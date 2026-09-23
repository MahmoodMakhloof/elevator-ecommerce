import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createItem,
  createListing,
  createOrder,
  createTrader,
} from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Supplier orders (src/supplier-orders/supplier-orders.controller.ts,
 * @Controller('supplier/orders'), all routes @Roles('TRADER')).
 *
 * accept/reject are wrappers around SubOrdersService.acceptSubOrder /
 * rejectSubOrder; the :assignmentId parameter is the SubOrder id.
 * Rejection triggers createNextSubOrder, whose trader picker
 * (findTraderWithMostAvailability) only considers active+verified suppliers
 * (hardened in 04e416a) and excludes the rejecting trader.
 */
describe('SupplierOrders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const future = () => new Date(Date.now() + 60 * 60 * 1000);
  const past = () => new Date(Date.now() - 60 * 60 * 1000);

  /**
   * Seeds an order + ASSIGNED sub-order for `trader` with a PENDING
   * SubOrderAssignment (accept/reject expect one) and a listing with stock.
   */
  const seedAssigned = async ({
    trader = traderA,
    qty = 2,
    stock = 5,
    timeoutAt = future() as Date | null,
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
        traderId: trader.traderProfileId!,
        status: 'ASSIGNED',
        total: 103 * qty,
        internalPrice: 100 * qty,
        adminMargin: 3 * qty,
        assignedAt: new Date(),
        subOrderItems: { create: [{ orderItemId: orderItem.id }] },
      },
    });
    const assignment = await prisma.subOrderAssignment.create({
      data: {
        subOrderId: subOrder.id,
        traderId: trader.traderProfileId!,
        status: 'PENDING',
        assignedAt: new Date(),
        timeoutAt,
      },
    });
    return { item, listing, order, orderItem, subOrder, assignment };
  };

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/supplier/orders/pending`],
      ['get', `${P}/supplier/orders/history`],
      ['post', `${P}/supplier/orders/${NIL}/accept`],
      ['post', `${P}/supplier/orders/${NIL}/reject`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as ADMIN', async (method, url) => {
      await (http() as any)[method](url).set(auth(admin)).expect(403);
    });
  });

  // ---------------- GET /supplier/orders/pending ----------------

  describe('GET /supplier/orders/pending', () => {
    it('trader sees only their own non-expired pending assignments', async () => {
      const mine = await seedAssigned({ trader: traderA });
      const expired = await seedAssigned({ trader: traderA, timeoutAt: past() });
      const someoneElses = await seedAssigned({ trader: traderB });

      const res = await http()
        .get(`${P}/supplier/orders/pending`)
        .set(auth(traderA))
        .expect(200);

      const ids = res.body.map((p: any) => p.subOrderId);
      expect(ids).toContain(mine.subOrder.id);
      expect(ids).not.toContain(expired.subOrder.id); // expired filtered out
      expect(ids).not.toContain(someoneElses.subOrder.id); // scoping

      const entry = res.body.find((p: any) => p.subOrderId === mine.subOrder.id);
      expect(entry.items).toHaveLength(1);
      expect(entry.items[0].quantity).toBe(2);
      expect(entry.amountOwedToSupplier).toBe(Number(mine.subOrder.internalPrice));
      expect(entry).not.toHaveProperty('total');
      expect(entry.customer.id).toBe(customer.id);
      expect(entry.customer).not.toHaveProperty('email');
    });
  });

  // ---------------- GET /supplier/orders/history ----------------

  describe('GET /supplier/orders/history', () => {
    // Sub-order based: only finished outcomes (delivered / failed / cancelled)
    // of the calling trader, priced at the supplier's own price.
    const seedFinished = async (trader: TestActor, status: string) => {
      const seeded = await seedAssigned({ trader });
      await prisma.subOrder.update({
        where: { id: seeded.subOrder.id },
        data: {
          status: status as any,
          ...(status === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });
      return seeded;
    };

    let delivered: Awaited<ReturnType<typeof seedFinished>>;
    let cancelled: Awaited<ReturnType<typeof seedFinished>>;
    let otherTrader: Awaited<ReturnType<typeof seedFinished>>;

    beforeAll(async () => {
      delivered = await seedFinished(traderA, 'DELIVERED');
      cancelled = await seedFinished(traderA, 'CANCELLED');
      otherTrader = await seedFinished(traderB, 'DELIVERED');
      await seedFinished(traderA, 'SHIPPED'); // in progress — not history
    });

    it('returns only the calling trader’s finished sub-orders in the clean shape', async () => {
      const res = await http()
        .get(`${P}/supplier/orders/history`)
        .set(auth(traderA))
        .expect(200);
      const ids = res.body.assignments.map((a: any) => a.subOrderId);
      expect(ids).toEqual(
        expect.arrayContaining([delivered.subOrder.id, cancelled.subOrder.id]),
      );
      expect(ids).not.toContain(otherTrader.subOrder.id);
      for (const a of res.body.assignments) {
        expect(['DELIVERED', 'CASH_RECEIVED', 'DELIVERY_FAILED', 'CANCELLED']).toContain(a.status);
      }

      const row = res.body.assignments.find((a: any) => a.subOrderId === delivered.subOrder.id);
      expect(Object.keys(row).sort()).toEqual(
        [
          'amountOwedToSupplier',
          'createdAt',
          'deliveredAt',
          'id',
          'itemsSummary',
          'orderNumber',
          'status',
          'subOrderId',
        ].sort(),
      );
      expect(row.orderNumber).toBe(delivered.order.orderNumber);
      expect(row.amountOwedToSupplier).toBe(200); // internalPrice, not the 206 customer total
      expect(row.itemsSummary).toContain('× 2');
      expect(row.deliveredAt).not.toBeNull();
    });

    it('supports status filter and pagination', async () => {
      const onlyCancelled = await http()
        .get(`${P}/supplier/orders/history?status=CANCELLED`)
        .set(auth(traderA))
        .expect(200);
      expect(onlyCancelled.body.total).toBeGreaterThanOrEqual(1);
      for (const a of onlyCancelled.body.assignments) {
        expect(a.status).toBe('CANCELLED');
      }

      const all = await http()
        .get(`${P}/supplier/orders/history`)
        .set(auth(traderA))
        .expect(200);
      const page = await http()
        .get(`${P}/supplier/orders/history?page=1&limit=1`)
        .set(auth(traderA))
        .expect(200);
      expect(page.body.assignments).toHaveLength(1);
      expect(page.body.total).toBe(all.body.total);
      expect(page.body.limit).toBe(1);
    });

    it('400: a non-history status filter', async () => {
      await http()
        .get(`${P}/supplier/orders/history?status=SHIPPED`)
        .set(auth(traderA))
        .expect(400);
    });
  });

  // ---------------- POST /:id/accept ----------------

  describe('POST /supplier/orders/:assignmentId/accept', () => {
    it('404: unknown sub-order', async () => {
      await http()
        .post(`${P}/supplier/orders/${NIL}/accept`)
        .set(auth(traderA))
        .send({})
        .expect(404);
    });

    it('403: trader B cannot accept trader A’s sub-order', async () => {
      const { subOrder } = await seedAssigned({ trader: traderA });
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/accept`)
        .set(auth(traderB))
        .send({})
        .expect(403);
    });

    it('400: sub-order not in ASSIGNED state', async () => {
      const { subOrder } = await seedAssigned({ trader: traderA });
      await prisma.subOrder.update({
        where: { id: subOrder.id },
        data: { status: 'SHIPPED' },
      });
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/accept`)
        .set(auth(traderA))
        .send({})
        .expect(400);
    });

    it('happy: accept marks the assignment ACCEPTED and decrements stock', async () => {
      const { subOrder, listing, assignment } = await seedAssigned({
        trader: traderA,
        qty: 2,
        stock: 5,
      });

      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/accept`)
        .set(auth(traderA))
        .send({})
        .expect(201);

      const dbSubOrder = await prisma.subOrder.findUniqueOrThrow({
        where: { id: subOrder.id },
      });
      expect(dbSubOrder.status).toBe('ASSIGNED'); // forced-acceptance flow keeps ASSIGNED
      expect(dbSubOrder.acceptedAt).not.toBeNull();

      const dbAssignment = await prisma.subOrderAssignment.findUniqueOrThrow({
        where: { id: assignment.id },
      });
      expect(dbAssignment.status).toBe('ACCEPTED');

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(3); // 5 - qty 2, never negative
    });

    it('400 + reset to CONFIRMED when the assignment has expired', async () => {
      const { subOrder } = await seedAssigned({
        trader: traderA,
        timeoutAt: past(),
      });

      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/accept`)
        .set(auth(traderA))
        .send({})
        .expect(400);

      const db = await prisma.subOrder.findUniqueOrThrow({
        where: { id: subOrder.id },
      });
      expect(db.status).toBe('CONFIRMED');
      expect(db.traderId).toBeNull();
    });
  });

  // ---------------- POST /:id/reject (+ auto-reassignment) ----------------

  describe('POST /supplier/orders/:assignmentId/reject', () => {
    it('400: rejection reason is required', async () => {
      const { subOrder } = await seedAssigned({ trader: traderA });
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderA))
        .send({})
        .expect(400);
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderA))
        .send({ reason: '   ' })
        .expect(400);
    });

    it('403: trader B cannot reject trader A’s sub-order', async () => {
      const { subOrder } = await seedAssigned({ trader: traderA });
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderB))
        .send({ reason: 'not mine anyway' })
        .expect(403);
    });

    it('rejection reassigns the items to the next active+verified trader', async () => {
      const { subOrder, item, order } = await seedAssigned({
        trader: traderA,
        qty: 2,
      });
      // traderB also lists the item — eligible fallback. Priced so the
      // platform still keeps a margin on the 103/unit sale: a fallback that
      // would lose money is refused (order-fulfillment-control.e2e-spec).
      const listingB = await createListing(prisma, {
        itemId: item.id,
        supplierId: traderB.traderProfileId!,
        stock: 4,
        supplierPrice: 100,
      });

      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderA))
        .send({ reason: 'out of stock at warehouse' })
        .expect(201);

      // Rejected sub-order is finalized
      const rejected = await prisma.subOrder.findUniqueOrThrow({
        where: { id: subOrder.id },
      });
      expect(rejected.status).toBe('REJECTED');
      expect(rejected.traderId).toBeNull();
      expect(rejected.rejectionCount).toBe(1);
      expect(rejected.rejectionReason).toBe('out of stock at warehouse');

      // A NEW sub-order was created and force-assigned to traderB
      const subOrders = await prisma.subOrder.findMany({
        where: { orderId: order.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(subOrders).toHaveLength(2);
      const next = subOrders.find((s) => s.id !== subOrder.id)!;
      expect(next.status).toBe('ASSIGNED');
      expect(next.traderId).toBe(traderB.traderProfileId);

      // ...and traderB's stock was decremented by the quantity
      const dbListingB = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listingB.id },
      });
      expect(dbListingB.stock).toBe(2); // 4 - 2
    });

    it('rejection never reassigns to an unverified/inactive trader (04e416a hardening)', async () => {
      const { subOrder, item, order } = await seedAssigned({ trader: traderA });
      // The only other lister is unverified — must NOT be picked
      const ghost = await createTrader(prisma, { isVerified: false });
      const ghostListing = await createListing(prisma, {
        itemId: item.id,
        supplierId: ghost.id,
        stock: 50,
        supplierPrice: 50,
      });

      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderA))
        .send({ reason: 'cannot fulfill' })
        .expect(201);

      const subOrders = await prisma.subOrder.findMany({
        where: { orderId: order.id },
      });
      // No new assigned sub-order: the ghost trader is ineligible
      expect(subOrders.filter((s) => s.status === 'ASSIGNED')).toHaveLength(0);
      expect(subOrders.some((s) => s.traderId === ghost.id)).toBe(false);

      const dbGhostListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: ghostListing.id },
      });
      expect(dbGhostListing.stock).toBe(50); // untouched
    });

    it('rejecting trader is excluded from their own reassignment', async () => {
      const { subOrder, item, order, listing } = await seedAssigned({
        trader: traderA,
        stock: 50,
      });
      // No other trader lists the item — reassignment must NOT bounce back to A
      await http()
        .post(`${P}/supplier/orders/${subOrder.id}/reject`)
        .set(auth(traderA))
        .send({ reason: 'refusing this one' })
        .expect(201);

      const subOrders = await prisma.subOrder.findMany({
        where: { orderId: order.id },
      });
      expect(
        subOrders.some(
          (s) => s.status === 'ASSIGNED' && s.traderId === traderA.traderProfileId,
        ),
      ).toBe(false);

      const dbListing = await prisma.supplierListing.findUniqueOrThrow({
        where: { id: listing.id },
      });
      expect(dbListing.stock).toBe(50); // no decrement happened
    });
  });
});
