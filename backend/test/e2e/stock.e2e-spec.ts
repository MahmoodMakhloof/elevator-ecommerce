import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createCategory,
  createItem,
  createListing,
  createTrader,
} from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Stock summary (src/stock/stock.controller.ts, @Controller('admin/stock'),
 * ADMIN-only). Read-only aggregation over ACTIVE supplier listings:
 *   totalStock = Σ stock, availableStock = totalStock - Σ reservedStock,
 *   status: EMPTY (0), LOW (< item.minStock), OK otherwise.
 *
 * NOTE: stock mutations themselves happen in the assignment/acceptance
 * transactions (covered in orders/sub-orders/supplier-orders specs, which
 * assert the `stock >= qty` guard keeps stock from ever going negative).
 */
describe('Stock summary (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;

  let okItem: any;
  let lowItem: any;
  let emptyItem: any;
  let inactiveOnlyItem: any;
  let categoryId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    const supplierA = await createTrader(prisma);
    const supplierB = await createTrader(prisma);
    const category = await createCategory(prisma);
    categoryId = category.id;

    // OK: two active listings 10+2, reserved 1, prices 100/200, minStock 5
    okItem = await createItem(prisma, {
      name: 'OK Widget Alpha',
      categoryId,
      minStock: 5,
    });
    await createListing(prisma, {
      itemId: okItem.id,
      supplierId: supplierA.id,
      stock: 10,
      reservedStock: 1,
      supplierPrice: 100,
    });
    await createListing(prisma, {
      itemId: okItem.id,
      supplierId: supplierB.id,
      stock: 2,
      supplierPrice: 200,
    });

    // LOW: stock 2 < minStock 5
    lowItem = await createItem(prisma, { name: 'Low Widget Beta', minStock: 5 });
    await createListing(prisma, {
      itemId: lowItem.id,
      supplierId: supplierA.id,
      stock: 2,
      supplierPrice: 50,
    });

    // EMPTY: active listing with zero stock
    emptyItem = await createItem(prisma, { name: 'Empty Widget Gamma' });
    await createListing(prisma, {
      itemId: emptyItem.id,
      supplierId: supplierA.id,
      stock: 0,
      supplierPrice: 75,
    });

    // Only an INACTIVE listing -> counts as EMPTY with zero traders
    inactiveOnlyItem = await createItem(prisma, { name: 'Ghost Widget Delta' });
    await createListing(prisma, {
      itemId: inactiveOnlyItem.id,
      supplierId: supplierA.id,
      stock: 99,
      status: 'INACTIVE',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const summaryFor = (body: any, itemId: string) =>
    body.items.find((s: any) => s.itemId === itemId);

  describe('authorization', () => {
    it('401: no token', async () => {
      await http().get(`${P}/admin/stock`).expect(401);
    });

    it('403: trader and customer are rejected', async () => {
      await http().get(`${P}/admin/stock`).set(auth(trader)).expect(403);
      await http().get(`${P}/admin/stock`).set(auth(customer)).expect(403);
    });
  });

  describe('GET /admin/stock aggregation', () => {
    it('aggregates stock, reserved stock, prices and status per item', async () => {
      const res = await http().get(`${P}/admin/stock`).set(auth(admin)).expect(200);
      expect(res.body.count).toBe(res.body.items.length);

      const ok = summaryFor(res.body, okItem.id);
      expect(ok).toMatchObject({
        totalStock: 12,
        availableStock: 11, // 12 - 1 reserved
        traderCount: 2,
        averageSupplierPrice: 150, // (100 + 200) / 2
        status: 'OK',
      });

      const low = summaryFor(res.body, lowItem.id);
      expect(low).toMatchObject({ totalStock: 2, status: 'LOW' });

      const empty = summaryFor(res.body, emptyItem.id);
      expect(empty).toMatchObject({ totalStock: 0, status: 'EMPTY' });

      // Inactive listings are invisible to the stock summary
      const ghost = summaryFor(res.body, inactiveOnlyItem.id);
      expect(ghost).toMatchObject({
        totalStock: 0,
        traderCount: 0,
        status: 'EMPTY',
      });
    });

    it('filters by status', async () => {
      const res = await http()
        .get(`${P}/admin/stock?status=LOW`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      for (const s of res.body.items) {
        expect(s.status).toBe('LOW');
      }
      expect(res.body.items.map((s: any) => s.itemId)).toContain(lowItem.id);
    });

    it('filters by categoryId', async () => {
      const res = await http()
        .get(`${P}/admin/stock?categoryId=${categoryId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.items.map((s: any) => s.itemId)).toEqual([okItem.id]);
    });

    it('filters by search term', async () => {
      const res = await http()
        .get(`${P}/admin/stock?search=Ghost Widget`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.items.map((s: any) => s.itemId)).toEqual([
        inactiveOnlyItem.id,
      ]);
    });
  });
});
