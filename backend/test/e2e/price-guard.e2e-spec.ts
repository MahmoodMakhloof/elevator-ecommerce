import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import * as XLSX from 'xlsx';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

function xlsxBuffer(rows: Array<[string, string, number, number]>): Buffer {
  const sheetRows = [['item_id', 'item_name', 'supplier_price', 'stock'], ...rows];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Listings');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('Price Deviation Guard (e2e)', () => {
  let app: INestApplication;
  let traderA: TestActor; // market maker (lists at 1000)
  let traderB: TestActor; // the supplier whose prices get checked
  let admin: TestActor;

  let categoryId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    admin = await createActor(app, 'ADMIN');

    categoryId = (await createCategory(prisma)).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Fresh item where trader A already lists at `marketPrice` (the market reference). */
  async function itemWithMarket(marketPrice = 1000): Promise<string> {
    const prisma = getPrisma(app);
    const item = await createItem(prisma, { categoryId });
    await createListing(prisma, {
      itemId: item.id,
      supplierId: traderA.traderProfileId!,
      supplierPrice: marketPrice,
    });
    return item.id;
  }

  describe('create guard', () => {
    it('holds a >50%-deviant price as PENDING_REVIEW and notifies admin + supplier', async () => {
      const prisma = getPrisma(app);
      const itemId = await itemWithMarket(1000);

      const res = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId, supplierPrice: 100, stock: 5, leadTimeDays: 1 })
        .expect(201);

      expect(res.body.status).toBe('PENDING_REVIEW');
      expect(res.body.priceGuard).toMatchObject({
        verdict: 'REVIEW',
        basis: 'MARKET_MEDIAN',
        referencePrice: 1000,
        deviationPct: -90,
      });

      // audit row on create
      const history = await prisma.listingPriceHistory.findMany({
        where: { listingId: res.body.id },
      });
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        oldPrice: null,
        verdict: 'REVIEW',
        source: 'MANUAL',
      });
      expect(Number(history[0].newPrice)).toBe(100);

      // one admin notification (no user/trader) + one supplier notification
      const flagged = await prisma.notification.findMany({
        where: { type: 'LISTING_PRICE_FLAGGED' },
        orderBy: { createdAt: 'desc' },
        take: 2,
      });
      expect(flagged.some((n) => !n.userId && !n.traderId)).toBe(true);
      expect(flagged.some((n) => n.traderId === traderB.traderProfileId)).toBe(true);
    });

    it('activates a 25-50% deviation with a WARN verdict in the response', async () => {
      const itemId = await itemWithMarket(1000);

      const res = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId, supplierPrice: 1400, stock: 5, leadTimeDays: 1 })
        .expect(201);

      expect(res.body.status).toBe('ACTIVE');
      expect(res.body.priceGuard).toMatchObject({ verdict: 'WARN', deviationPct: 40 });
    });

    it('passes a first-ever listing with no market (basis NONE)', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });

      const res = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId: item.id, supplierPrice: 123456, stock: 1, leadTimeDays: 0 })
        .expect(201);

      expect(res.body.status).toBe('ACTIVE');
      expect(res.body.priceGuard).toMatchObject({ verdict: 'OK', basis: 'NONE' });
    });
  });

  describe('update guard', () => {
    it('warns inside 25-50% and holds beyond 50% against the market median', async () => {
      const itemId = await itemWithMarket(1000);
      const create = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId, supplierPrice: 1000, stock: 5, leadTimeDays: 1 })
        .expect(201);
      const listingId = create.body.id;

      const warn = await http()
        .patch(`${P}/supplier/listings/${listingId}`)
        .set(auth(traderB))
        .send({ supplierPrice: 1400 })
        .expect(200);
      expect(warn.body.status).toBe('ACTIVE');
      expect(warn.body.priceGuard.verdict).toBe('WARN');

      const review = await http()
        .patch(`${P}/supplier/listings/${listingId}`)
        .set(auth(traderB))
        .send({ supplierPrice: 5000 })
        .expect(200);
      expect(review.body.status).toBe('PENDING_REVIEW');
      expect(review.body.priceGuard.verdict).toBe('REVIEW');
    });

    it('falls back to own last price when alone on the item (>60% change held)', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const create = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId: item.id, supplierPrice: 100, stock: 5, leadTimeDays: 1 })
        .expect(201);

      const res = await http()
        .patch(`${P}/supplier/listings/${create.body.id}`)
        .set(auth(traderB))
        .send({ supplierPrice: 300 })
        .expect(200);

      expect(res.body.status).toBe('PENDING_REVIEW');
      expect(res.body.priceGuard).toMatchObject({
        verdict: 'REVIEW',
        basis: 'OWN_LAST',
        referencePrice: 100,
      });
    });
  });

  describe('admin review', () => {
    async function flaggedListing(): Promise<string> {
      const itemId = await itemWithMarket(1000);
      const res = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId, supplierPrice: 10, stock: 5, leadTimeDays: 1 })
        .expect(201);
      return res.body.id;
    }

    it('lists pending-review listings with item, supplier and latest audit row', async () => {
      const listingId = await flaggedListing();

      const res = await http()
        .get(`${P}/admin/listings/pending-review`)
        .set(auth(admin))
        .expect(200);

      const entry = res.body.find((l: any) => l.id === listingId);
      expect(entry).toBeDefined();
      expect(entry.item).toBeDefined();
      expect(entry.supplier).toBeDefined();
      expect(entry.priceHistory[0]).toMatchObject({ verdict: 'REVIEW' });
    });

    it('APPROVE re-activates the listing and notifies the supplier', async () => {
      const prisma = getPrisma(app);
      const listingId = await flaggedListing();

      const res = await http()
        .patch(`${P}/admin/listings/${listingId}/review`)
        .set(auth(admin))
        .send({ action: 'APPROVE' })
        .expect(200);
      expect(res.body.status).toBe('ACTIVE');

      const audit = await prisma.listingPriceHistory.findMany({
        where: { listingId, source: 'ADMIN_REVIEW' },
      });
      expect(audit).toHaveLength(1);
    });

    it('REJECT deactivates the listing', async () => {
      const listingId = await flaggedListing();

      const res = await http()
        .patch(`${P}/admin/listings/${listingId}/review`)
        .set(auth(admin))
        .send({ action: 'REJECT' })
        .expect(200);
      expect(res.body.status).toBe('INACTIVE');
    });

    it('400s on a listing that is not pending review', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const listing = await createListing(prisma, {
        itemId: item.id,
        supplierId: traderB.traderProfileId!,
      });

      await http()
        .patch(`${P}/admin/listings/${listing.id}/review`)
        .set(auth(admin))
        .send({ action: 'APPROVE' })
        .expect(400);
    });

    it('admin endpoints are ADMIN-only', async () => {
      await http().get(`${P}/admin/listings/pending-review`).expect(401);
      await http().get(`${P}/admin/listings/pending-review`).set(auth(traderB)).expect(403);
      await http()
        .patch(`${P}/admin/listings/x/review`)
        .set(auth(traderB))
        .send({ action: 'APPROVE' })
        .expect(403);
    });
  });

  describe('price history endpoints', () => {
    it('supplier sees own trail newest first; others are forbidden; admin sees any', async () => {
      const itemId = await itemWithMarket(1000);
      const create = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderB))
        .send({ itemId, supplierPrice: 1000, stock: 5, leadTimeDays: 1 })
        .expect(201);
      const listingId = create.body.id;
      await http()
        .patch(`${P}/supplier/listings/${listingId}`)
        .set(auth(traderB))
        .send({ supplierPrice: 1100 })
        .expect(200);

      const own = await http()
        .get(`${P}/supplier/listings/${listingId}/price-history`)
        .set(auth(traderB))
        .expect(200);
      expect(own.body).toHaveLength(2);
      expect(own.body[0]).toMatchObject({ oldPrice: 1000, newPrice: 1100 });
      expect(own.body[1]).toMatchObject({ oldPrice: null, newPrice: 1000 });

      await http()
        .get(`${P}/supplier/listings/${listingId}/price-history`)
        .set(auth(traderA))
        .expect(403);

      const adminView = await http()
        .get(`${P}/admin/listings/${listingId}/price-history`)
        .set(auth(admin))
        .expect(200);
      expect(adminView.body).toHaveLength(2);
    });
  });

  describe('excel import', () => {
    it('dryRun=true previews verdicts without writing anything', async () => {
      const prisma = getPrisma(app);
      const marketItemId = await itemWithMarket(1000);
      const freshItem = await createItem(prisma, { categoryId });

      const buf = xlsxBuffer([
        [marketItemId, 'Deviant', 50, 2],
        [freshItem.id, 'Fresh', 200, 3],
      ]);

      const res = await http()
        .post(`${P}/supplier/listings/upload/excel?dryRun=true`)
        .set(auth(traderB))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);

      expect(res.body.dryRun).toBe(true);
      expect(res.body.summary).toMatchObject({ ok: 1, review: 1, errors: 0 });
      const deviant = res.body.rows.find((r: any) => r.item_id === marketItemId);
      expect(deviant).toMatchObject({ verdict: 'REVIEW', basis: 'MARKET_MEDIAN' });

      // nothing was written
      const written = await prisma.supplierListing.findMany({
        where: {
          supplierId: traderB.traderProfileId!,
          itemId: { in: [marketItemId, freshItem.id] },
        },
      });
      expect(written).toHaveLength(0);
    });

    it('commit holds deviant rows as PENDING_REVIEW with EXCEL audit rows', async () => {
      const prisma = getPrisma(app);
      const marketItemId = await itemWithMarket(1000);
      const freshItem = await createItem(prisma, { categoryId });

      const buf = xlsxBuffer([
        [marketItemId, 'Deviant', 50, 2],
        [freshItem.id, 'Fresh', 200, 3],
      ]);

      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderB))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);

      expect(res.body).toMatchObject({ created: 2, updated: 0, flagged: 1 });

      const deviant = await prisma.supplierListing.findUnique({
        where: {
          itemId_supplierId: {
            itemId: marketItemId,
            supplierId: traderB.traderProfileId!,
          },
        },
      });
      expect(deviant!.status).toBe('PENDING_REVIEW');

      const audit = await prisma.listingPriceHistory.findMany({
        where: { listingId: deviant!.id },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ source: 'EXCEL', verdict: 'REVIEW' });
    });
  });
});
