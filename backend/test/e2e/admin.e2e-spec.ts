import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Admin (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;
  let deliveredOrderId: string;
  let seedDate: string; // ISO date (YYYY-MM-DD) captured at seed time

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    // Capture the date at seed time so trend-bucket assertions are not
    // susceptible to midnight rollovers between seeding and assertion.
    seedDate = new Date().toISOString().slice(0, 10);

    // ---- deterministic platform data (suite owns the DB) ----
    const item = await createItem(prisma, { name: 'Admin Suite Item' });
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      supplierPrice: 900,
      stock: 5,
    });

    // Order A: DELIVERED + PAID + COD, with a DELIVERED SubOrder (margin 100).
    const orderA = await createOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentMethod: 'CASH_ON_DELIVERY',
      total: 1000,
      internalSupplierPrice: 900,
      adminMargin: 100,
    });
    deliveredOrderId = orderA.id;
    await prisma.subOrder.create({
      data: {
        orderId: orderA.id,
        traderId: trader.traderProfileId!,
        status: 'DELIVERED',
        total: 1000,
        internalPrice: 900,
        adminMargin: 100,
        deliveredAt: new Date(),
      },
    });

    // Order B: still pending/unpaid.
    await createOrder(prisma, { userId: customer.id, total: 500 });

    // Commission records: one PAID (30), one ACCRUED (20).
    await prisma.commissionRecord.create({
      data: {
        traderId: trader.traderProfileId!,
        supplierPrice: 870,
        sellingPrice: 900,
        margin: 30,
        status: 'PAID',
        paidAt: new Date(),
      },
    });
    await prisma.commissionRecord.create({
      data: {
        traderId: trader.traderProfileId!,
        supplierPrice: 480,
        sellingPrice: 500,
        margin: 20,
        status: 'ACCRUED',
      },
    });
    // The ledger keeps the balance: only the unpaid 20 is still owed.
    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { commissionBalance: 20 },
    });

    // Pricing settings must pre-exist: updatePricingSettings uses update(),
    // not upsert(), so it requires seeded rows.
    await prisma.systemSetting.createMany({
      data: [
        { key: 'commission_rate', value: '0.04', category: 'pricing' },
        { key: 'commission_max_cap_egp', value: '2000', category: 'pricing' },
        { key: 'minimum_margin_rate', value: '0.02', category: 'pricing' },
        { key: 'platform_commission_rate', value: '0.025', category: 'pricing' },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ----------------------------------------------------------------
  // Access control: every /admin route is JWT + ADMIN
  // ----------------------------------------------------------------
  describe('access control', () => {
    const routes: Array<['get' | 'post' | 'patch', string]> = [
      ['get', `${P}/admin/stats`],
      ['get', `${P}/admin/analytics`],
      ['get', `${P}/admin/ledger/entries`],
      ['get', `${P}/admin/ledger/user/${NIL}/balance`],
      ['get', `${P}/admin/ledger/analytics`],
      ['get', `${P}/admin/webhook-events`],
      ['get', `${P}/admin/settings/pricing`],
      ['patch', `${P}/admin/settings/pricing`],
      ['get', `${P}/admin/settings`],
      ['patch', `${P}/admin/settings`],
      ['get', `${P}/admin/financial/traders`],
      ['get', `${P}/admin/financial/traders/${NIL}`],
      ['get', `${P}/admin/financial/traders/${NIL}/breakdown`],
      ['get', `${P}/admin/financial/traders/${NIL}/breakdown-unified`],
      ['get', `${P}/admin/financial/orders/${NIL}`],
      ['post', `${P}/admin/settlements/traders/${NIL}`],
      ['get', `${P}/admin/settlements/pending`],
      ['get', `${P}/admin/settlements/traders/${NIL}/history`],
      ['get', `${P}/admin/projects`],
      ['get', `${P}/admin/projects/stats`],
      ['get', `${P}/admin/projects/${NIL}`],
    ];

    it('401: every route rejects missing token', async () => {
      for (const [method, route] of routes) {
        await http()[method](route).expect(401);
      }
    });

    it('403: every route rejects TRADER', async () => {
      for (const [method, route] of routes) {
        await http()[method](route).set(auth(trader)).expect(403);
      }
    });

    it('403: every route rejects CUSTOMER', async () => {
      for (const [method, route] of routes) {
        await http()[method](route).set(auth(customer)).expect(403);
      }
    });
  });

  // ----------------------------------------------------------------
  // GET /admin/stats
  // ----------------------------------------------------------------
  describe('GET /admin/stats', () => {
    it('200: exact platform counts from seeded data', async () => {
      const res = await http().get(`${P}/admin/stats`).set(auth(admin)).expect(200);

      expect(res.body).toMatchObject({
        users: 3, // the three actors
        traders: 1, // the TRADER actor's active profile
        items: 1,
        listings: 1,
        orders: 2,
        paidOrders: 1,
        deliveredOrders: 1,
        projectOrders: 0,
        totalRevenue: 1000, // revenue = DELIVERED orders only
        commission: { total: 50, paid: 30, pending: 20 },
      });
    });
  });

  // ----------------------------------------------------------------
  // GET /admin/analytics
  // ----------------------------------------------------------------
  describe('GET /admin/analytics', () => {
    it('200: 30-day analytics aggregates the seeded orders and commissions', async () => {
      const res = await http().get(`${P}/admin/analytics`).set(auth(admin)).expect(200);

      expect(res.body.period.days).toBe(30);
      expect(res.body.platformSummary).toMatchObject({
        totalOrders: 2,
        paidOrders: 1,
        deliveredOrders: 1,
        totalRevenue: 1000,
        totalCommissionAccrued: 50,
        totalCommissionPaid: 30,
        totalCommissionPending: 20,
        averageOrderValue: 1000,
      });

      expect(res.body.orders.byStatus).toMatchObject({ PENDING: 1, DELIVERED: 1 });
      expect(res.body.projectOrders.total).toBe(0);
      expect(res.body.commission.recordsCount).toBe(2);
      expect(res.body.traders.total).toBe(1);

      // Daily trends: the seed-day bucket must carry the delivered total /
      // margins.  seedDate is captured at beforeAll time so this never flakes
      // across a midnight rollover.
      expect(Object.keys(res.body.trends.salesByDay)).toHaveLength(1);
      expect(res.body.trends.salesByDay[seedDate]).toBe(1000);
      expect(Object.keys(res.body.trends.ordersByDay)).toHaveLength(1);
      expect(res.body.trends.ordersByDay[seedDate]).toBe(1);
      expect(Object.keys(res.body.trends.commissionByDay)).toHaveLength(1);
      expect(res.body.trends.commissionByDay[seedDate]).toBe(50);

      // Top traders are keyed off commission records.
      expect(res.body.traders.topPerformers[0]).toMatchObject({
        traderId: trader.traderProfileId,
        totalCommission: 50,
        ordersCount: 2,
      });

      expect(res.body.reviews).toMatchObject({ total: 0, averageRating: 0 });
      expect(res.body.stock.summary).toBeDefined();
      expect(res.body.sections.total).toBe(0);
    });
  });

  // ----------------------------------------------------------------
  // Deprecated ledger / webhook endpoints keep their contract
  // ----------------------------------------------------------------
  describe('deprecated endpoints', () => {
    it('GET /admin/ledger/entries — 200 with empty entries + deprecation message', async () => {
      const res = await http()
        .get(`${P}/admin/ledger/entries?limit=10&offset=5`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.entries).toEqual([]);
      expect(res.body.summary).toEqual({
        totalCredits: 0,
        totalDebits: 0,
        netBalance: 0,
        totalEntries: 0,
      });
      expect(res.body.pagination).toEqual({ total: 0, limit: 10, offset: 5 });
      expect(res.body.message).toMatch(/deprecated/i);
    });

    it('GET /admin/ledger/user/:userId/balance — 200 zero balance + message', async () => {
      const res = await http()
        .get(`${P}/admin/ledger/user/${customer.id}/balance`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toMatchObject({
        userId: customer.id,
        currentBalance: 0,
        lastEntryDate: null,
        user: null,
      });
      expect(res.body.message).toMatch(/deprecated/i);
    });

    it('GET /admin/webhook-events — 200 with empty events + message', async () => {
      const res = await http()
        .get(`${P}/admin/webhook-events`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.events).toEqual([]);
      expect(res.body.message).toMatch(/deprecated/i);
    });

    it('POST /admin/settlements/traders/:traderId — deprecated message', async () => {
      const res = await http()
        .post(`${P}/admin/settlements/traders/${trader.traderProfileId}`)
        .set(auth(admin))
        .send({ notes: 'n/a' })
        .expect(201);

      expect(res.body.message).toMatch(/deprecated/i);
      expect(res.body.traderId).toBe(trader.traderProfileId);
    });

    it('GET /admin/settlements/pending — deprecated, empty list', async () => {
      const res = await http()
        .get(`${P}/admin/settlements/pending`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.settlements).toEqual([]);
      expect(res.body.message).toMatch(/deprecated/i);
    });

    it('GET /admin/settlements/traders/:traderId/history — deprecated, empty history', async () => {
      const res = await http()
        .get(`${P}/admin/settlements/traders/${trader.traderProfileId}/history`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.history).toEqual([]);
      expect(res.body.message).toMatch(/deprecated/i);
    });
  });

  // ----------------------------------------------------------------
  // GET /admin/ledger/analytics
  // ----------------------------------------------------------------
  describe('GET /admin/ledger/analytics', () => {
    it('200: platform revenue from commission records + trader balances', async () => {
      const res = await http()
        .get(`${P}/admin/ledger/analytics`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.platformRevenue).toMatchObject({
        totalCommission: 50,
        totalSupplierPrice: 1350,
        totalSellingPrice: 1400,
        transactionCount: 2,
      });

      // Trader receivable here = unpaid (ACCRUED/INVOICED) commission
      // records (20), not the SubOrder adminMargin.
      expect(res.body.traders.total).toBe(1);
      expect(res.body.traders.totalReceivable).toBe(20);
      expect(res.body.traders.netBalance).toBe(-20);
    });
  });

  // ----------------------------------------------------------------
  // Pricing settings (GET runs before PATCH — suite is sequential)
  // ----------------------------------------------------------------
  describe('GET /admin/settings/pricing', () => {
    it('200: returns seeded rates with derived percents and 4 examples', async () => {
      const res = await http()
        .get(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toMatchObject({
        commissionRate: 0.04,
        commissionRatePercent: 4,
        commissionMaxCap: 2000,
        minimumMarginRate: 0.02,
        platformCommissionRate: 0.025,
        currency: 'EGP',
      });
      expect(res.body.examples).toHaveLength(5);
      // Example math under the active degressive band: 5000 -> 250 commission.
      expect(res.body.examples[0]).toMatchObject({
        supplierPrice: 5000,
        commission: 250,
        finalPrice: 5250,
      });
    });
  });

  describe('PATCH /admin/settings/pricing', () => {
    it('400: commissionRate above 1', async () => {
      await http()
        .patch(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .send({ commissionRate: 1.5 })
        .expect(400);
    });

    it('400: negative commissionMaxCap', async () => {
      await http()
        .patch(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .send({ commissionMaxCap: -5 })
        .expect(400);
    });

    it('400: minimumMarginRate above 1', async () => {
      await http()
        .patch(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .send({ minimumMarginRate: 2 })
        .expect(400);
    });

    it('400: negative platformCommissionRate', async () => {
      await http()
        .patch(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .send({ platformCommissionRate: -0.1 })
        .expect(400);
    });

    it('200: updates the rate, persists it and stamps updatedBy', async () => {
      const res = await http()
        .patch(`${P}/admin/settings/pricing`)
        .set(auth(admin))
        .send({ commissionRate: 0.05 })
        .expect(200);

      expect(res.body.commissionRate).toBe(0.05);

      const db = await getPrisma(app).systemSetting.findUnique({
        where: { key: 'commission_rate' },
      });
      expect(db!.value).toBe('0.05');
      expect(db!.updatedBy).toBe(admin.id);
    });
  });

  // ----------------------------------------------------------------
  // System settings
  // ----------------------------------------------------------------
  describe('GET /admin/settings', () => {
    it('200: settings grouped by category', async () => {
      const res = await http().get(`${P}/admin/settings`).set(auth(admin)).expect(200);

      expect(res.body.pricing).toBeDefined();
      const keys = res.body.pricing.map((s: any) => s.key);
      expect(keys).toEqual(
        expect.arrayContaining(['commission_rate', 'commission_max_cap_egp']),
      );
    });
  });

  describe('PATCH /admin/settings', () => {
    it('200: upserts new keys with inferred categories', async () => {
      const res = await http()
        .patch(`${P}/admin/settings`)
        .set(auth(admin))
        .send([
          { key: 'some_general_flag', value: 'on' },
          { key: 'assignment_timeout_minutes', value: '15' },
        ])
        .expect(200);

      const general = res.body.general?.map((s: any) => s.key) ?? [];
      const assignment = res.body.assignment?.map((s: any) => s.key) ?? [];
      expect(general).toContain('some_general_flag');
      expect(assignment).toContain('assignment_timeout_minutes');

      const db = await getPrisma(app).systemSetting.findUnique({
        where: { key: 'assignment_timeout_minutes' },
      });
      expect(db).toMatchObject({
        value: '15',
        category: 'assignment',
        updatedBy: admin.id,
      });
    });
  });

  // ----------------------------------------------------------------
  // Financial endpoints
  // ----------------------------------------------------------------
  describe('GET /admin/financial/traders', () => {
    it('200: lists traders with computed balances', async () => {
      const res = await http()
        .get(`${P}/admin/financial/traders`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toHaveLength(1);
      // One truth: receivable = the trader's ledger balance (20 still unpaid),
      // the same figure GET .../traders/:id reports.
      expect(res.body[0]).toMatchObject({
        traderId: trader.traderProfileId,
        payable: 0,
        receivable: 20,
        netBalance: -20,
        totalCommission: 20,
        subOrdersCount: 1,
        projectOrdersCount: 0,
      });
      expect(res.body[0].trader.user.email).toBe(trader.email);
    });
  });

  describe('GET /admin/financial/traders/:traderId', () => {
    it('400: non-UUID trader id', async () => {
      await http()
        .get(`${P}/admin/financial/traders/not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });

    it('200: balance of a trader comes from the ledger balance, not sub-order margins', async () => {
      const res = await http()
        .get(`${P}/admin/financial/traders/${trader.traderProfileId}`)
        .set(auth(admin))
        .expect(200);

      // The delivered sub-order's adminMargin (100) is not what is owed; the
      // ledger balance (20 unpaid) is.
      expect(res.body).toEqual({ payable: 0, receivable: 20, netBalance: -20 });
    });

    it('200: unknown trader id returns zero balances (no 404 — documented behavior)', async () => {
      const res = await http()
        .get(`${P}/admin/financial/traders/${NIL}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toEqual({ payable: 0, receivable: 0, netBalance: 0 });
    });
  });

  describe('GET /admin/financial/traders/:traderId/breakdown', () => {
    it('400: non-UUID trader id', async () => {
      await http()
        .get(`${P}/admin/financial/traders/x/breakdown`)
        .set(auth(admin))
        .expect(400);
    });

    it('200: per-SubOrder breakdown', async () => {
      const res = await http()
        .get(`${P}/admin/financial/traders/${trader.traderProfileId}/breakdown`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({
        orderId: deliveredOrderId,
        subOrderTotal: 1000,
        adminMargin: 100,
        status: 'DELIVERED',
      });
    });
  });

  describe('GET /admin/financial/traders/:traderId/breakdown-unified', () => {
    it('200: unified breakdown sums suborders + project orders', async () => {
      const res = await http()
        .get(`${P}/admin/financial/traders/${trader.traderProfileId}/breakdown-unified`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.subOrders).toHaveLength(1);
      expect(res.body.subOrders[0]).toMatchObject({
        type: 'SUBORDER',
        total: 1000,
        commission: 100,
        status: 'DELIVERED',
      });
      expect(res.body.projectOrders).toEqual([]);
      expect(res.body.summary).toEqual({
        totalSubOrders: 1,
        totalProjectOrders: 0,
        totalCommission: 100,
        subOrdersCommission: 100,
        projectOrdersCommission: 0,
      });
    });
  });

  describe('GET /admin/financial/orders/:orderId', () => {
    it('400: non-UUID order id', async () => {
      await http()
        .get(`${P}/admin/financial/orders/not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });

    it('404: unknown order', async () => {
      await http()
        .get(`${P}/admin/financial/orders/${NIL}`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: order financial details with per-trader receivables', async () => {
      const res = await http()
        .get(`${P}/admin/financial/orders/${deliveredOrderId}`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toMatchObject({
        orderId: deliveredOrderId,
        customerPayment: 1000,
        platformCommission: 100,
      });
      expect(res.body.traders).toHaveLength(1);
      expect(res.body.traders[0]).toMatchObject({
        traderId: trader.traderProfileId,
        payable: 0,
        receivable: 100,
      });
      expect(res.body.traders[0].subOrders[0]).toMatchObject({
        subOrderTotal: 1000,
        adminMargin: 100,
        status: 'DELIVERED',
      });
    });
  });

  // ----------------------------------------------------------------
  // /admin/projects (AdminProjectsController)
  // ----------------------------------------------------------------
  describe('GET /admin/projects', () => {
    it('200: empty paginated list when no projects exist', async () => {
      const res = await http().get(`${P}/admin/projects`).set(auth(admin)).expect(200);
      expect(res.body).toEqual({ projects: [], total: 0, page: 1, totalPages: 0 });
    });
  });

  describe('GET /admin/projects/stats', () => {
    it('200: zeroed status counters', async () => {
      const res = await http()
        .get(`${P}/admin/projects/stats`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toEqual({
        total: 0,
        byStatus: { draft: 0, pendingQuotes: 0, quoted: 0, ordered: 0, cancelled: 0 },
      });
    });
  });

  describe('GET /admin/projects/:id', () => {
    it('404: nonexistent project', async () => {
      await http().get(`${P}/admin/projects/${NIL}`).set(auth(admin)).expect(404);
    });
  });
});
