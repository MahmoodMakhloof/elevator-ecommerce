import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing, createTrader } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Public catalog endpoints. Pricing is cross-checked against the
 * pricing-engine algorithm (src/pricing-engine/pricing-engine.service.ts):
 *   bestSupplier = weighted(price .5, stock .3, leadTime .2) over in-stock ACTIVE listings
 *   commission   = min(bestPrice * commission_rate, commission_max_cap_egp)
 *   finalPrice   = round(max(bestPrice + commission,
 *                            bestPrice * (1 + minimum_margin_rate),
 *                            maxInStockPrice * (1 + minimum_margin_rate)))
 */
describe('Client Items (e2e, public)', () => {
  let app: INestApplication;

  let catXId: string;
  let catYId: string;
  let itemAId: string; // 2 in-stock listings (1000/10/5d, 1200/5/2d) + 1 zero-stock
  let itemBId: string; // single ACTIVE listing with stock 0 -> fallback avg price
  let itemCId: string; // no listings at all
  let itemEId: string; // 1 ACTIVE (stock 4) + 1 INACTIVE (stock 50) listing
  let itemDId: string; // sole listing belongs to a deactivated, unverified trader

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);

    // Deterministic commission config for the price cross-check.
    await prisma.systemSetting.createMany({
      data: [
        { key: 'commission_rate', value: '0.05', category: 'pricing' },
        { key: 'commission_max_cap_egp', value: '1000', category: 'pricing' },
        { key: 'minimum_margin_rate', value: '0.01', category: 'pricing' },
      ],
    });

    const catX = await createCategory(prisma);
    catXId = catX.id;
    const catY = await createCategory(prisma);
    catYId = catY.id;
    const catZ = await createCategory(prisma);

    const t1 = await createTrader(prisma);
    const t2 = await createTrader(prisma);
    const t3 = await createTrader(prisma);
    const deadTrader = await createTrader(prisma, { isActive: false, isVerified: false });

    const itemA = await createItem(prisma, {
      categoryId: catXId,
      name: 'Traction Machine X',
      brand: 'Montra',
    });
    itemAId = itemA.id;
    await createListing(prisma, {
      itemId: itemAId, supplierId: t1.id, supplierPrice: 1000, stock: 10, leadTimeDays: 5,
    });
    await createListing(prisma, {
      itemId: itemAId, supplierId: t2.id, supplierPrice: 1200, stock: 5, leadTimeDays: 2,
    });
    // Zero-stock listing: ignored for price/stock but counts toward popularity.
    await createListing(prisma, {
      itemId: itemAId, supplierId: t3.id, supplierPrice: 1100, stock: 0, leadTimeDays: 1,
    });

    const itemB = await createItem(prisma, { categoryId: catYId, name: 'Out Of Stock Buffer' });
    itemBId = itemB.id;
    await createListing(prisma, {
      itemId: itemBId, supplierId: t1.id, supplierPrice: 500, stock: 0, leadTimeDays: 3,
    });

    const itemC = await createItem(prisma, { categoryId: catYId, name: 'Unlisted Item' });
    itemCId = itemC.id;

    const itemE = await createItem(prisma, { categoryId: catYId, name: 'Mixed Status Item' });
    itemEId = itemE.id;
    await createListing(prisma, {
      itemId: itemEId, supplierId: t1.id, supplierPrice: 200, stock: 4, leadTimeDays: 1,
    });
    await createListing(prisma, {
      itemId: itemEId, supplierId: t2.id, supplierPrice: 150, stock: 50, leadTimeDays: 1,
      status: 'INACTIVE',
    });

    const itemD = await createItem(prisma, { categoryId: catZ.id, name: 'Dead Trader Item' });
    itemDId = itemD.id;
    await createListing(prisma, {
      itemId: itemDId, supplierId: deadTrader.id, supplierPrice: 800, stock: 5, leadTimeDays: 2,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- GET /client/items/:id ----------------

  describe('GET /client/items/:id', () => {
    it('200: returns the exact engine-computed price and aggregated stock', async () => {
      const res = await http().get(`${P}/client/items/${itemAId}`).expect(200);

      // best supplier = 1000 (weighted score wins); commission = min(1000*0.05, 1000) = 50
      // initial = 1050; minMargin = 1010; maxInStock = 1200 -> floor = 1212
      // finalPrice = round(max(1050, 1010, 1212)) = 1212
      expect(res.body.finalPrice).toBe(1212);
      expect(res.body.stockAvailability).toEqual({
        totalStock: 15, // 10 + 5; zero-stock listing excluded
        lowestLeadTime: 2,
        isAvailable: true,
      });
      expect(res.body.category.id).toBe(catXId);
      expect(res.body.brand).toBe('Montra');
    });

    it('200: never exposes supplier internals', async () => {
      const res = await http().get(`${P}/client/items/${itemAId}`).expect(200);
      expect(res.body).not.toHaveProperty('supplierListings');
      expect(res.body).not.toHaveProperty('selectedSupplierId');
      expect(res.body).not.toHaveProperty('internalSupplierPrice');
      expect(res.body).not.toHaveProperty('adminMargin');
      expect(res.body).not.toHaveProperty('commission');
      expect(JSON.stringify(res.body)).not.toContain('supplierPrice');
    });

    // NOTE: this read-only assertion depends on the row seeded in beforeAll.
    // It is deterministic in isolation and in a clean full run (verified 5x
    // isolated + repeated full runs). Any intermittent failure here is
    // cross-session DB contention: another worktree sharing the montra_test DB
    // on port 3307 truncates / `prisma db push --accept-data-loss` mid-suite,
    // wiping the seed. The fix is DB isolation per worktree, not this test.
    it('200: all-listings-out-of-stock falls back to avg supplier price, unavailable', async () => {
      const res = await http().get(`${P}/client/items/${itemBId}`).expect(200);
      expect(res.body.finalPrice).toBe(500); // avg of supplier prices, no commission
      expect(res.body.stockAvailability).toEqual({
        totalStock: 0,
        lowestLeadTime: 999,
        isAvailable: false,
      });
    });

    it('200: INACTIVE listings are excluded from price and stock', async () => {
      const res = await http().get(`${P}/client/items/${itemEId}`).expect(200);
      // Only the ACTIVE listing (200 EGP, stock 4) participates:
      // commission = 10 -> initial 210; floors 202 -> finalPrice 210
      expect(res.body.finalPrice).toBe(210);
      expect(res.body.stockAvailability.totalStock).toBe(4);
    });

    it('200: item with no listings at all is visible but unpriced', async () => {
      // Contract (post pricing fix): an item nobody lists still opens its
      // detail page. It reads as unpurchasable — finalPrice 0, no stock —
      // rather than throwing, so the quote CTA can take over.
      const res = await http().get(`${P}/client/items/${itemCId}`).expect(200);

      expect(res.body.id).toBe(itemCId);
      expect(res.body.finalPrice).toBe(0);
      expect(res.body.stockAvailability).toEqual({
        totalStock: 0,
        lowestLeadTime: 999,
        isAvailable: false,
      });
    });

    it('404: nonexistent item id', async () => {
      await http().get(`${P}/client/items/${NIL}`).expect(404);
    });

    it('200: item whose ONLY listings belong to disabled traders is unpriced and unavailable', async () => {
      // Contract (post pricing fix): the item is still publicly visible, but
      // since every ACTIVE listing belongs to a deactivated/unverified trader
      // it must read as unpurchasable — finalPrice 0, no stock — rather than
      // throwing or leaking the disabled trader's price.
      const res = await http().get(`${P}/client/items/${itemDId}`).expect(200);

      expect(res.body.id).toBe(itemDId);
      expect(res.body.finalPrice).toBe(0);
      expect(res.body.stockAvailability).toEqual({
        totalStock: 0,
        lowestLeadTime: 999,
        isAvailable: false,
      });

      // And no supplier internals may surface in the body — in particular not
      // the disabled trader's wholesale price (800) or identity.
      expect(res.body).not.toHaveProperty('supplierListings');
      expect(res.body).not.toHaveProperty('selectedSupplierId');
      expect(res.body).not.toHaveProperty('internalSupplierPrice');
      expect(res.body).not.toHaveProperty('adminMargin');
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain('supplierPrice');
      expect(raw).not.toContain('supplierId');
      expect(raw).not.toContain('Fixture Co'); // trader company name fixture prefix
    });
  });

  // ---------------- GET /client/items ----------------

  describe('GET /client/items', () => {
    it('200: returns paginated shape with computed prices per item', async () => {
      const res = await http().get(`${P}/client/items`).expect(200);
      expect(res.body).toEqual(
        expect.objectContaining({ total: expect.any(Number), page: 1, limit: 20 }),
      );
      const a = res.body.items.find((i: any) => i.id === itemAId);
      expect(a.finalPrice).toBe(1212);
      // Items where pricing fails (no listings) degrade to price 0, not an error.
      const c = res.body.items.find((i: any) => i.id === itemCId);
      expect(c.finalPrice).toBe(0);
      expect(c.stockAvailability.isAvailable).toBe(false);
    });

    it('200: categoryId filter returns exactly the items of that category', async () => {
      const res = await http().get(`${P}/client/items`).query({ categoryId: catXId }).expect(200);
      expect(res.body.items.map((i: any) => i.id)).toEqual([itemAId]);
      expect(res.body.total).toBe(1);
    });

    it('200: pagination splits a category into disjoint pages covering all items', async () => {
      const page1 = await http()
        .get(`${P}/client/items`)
        .query({ categoryId: catYId, limit: 2, page: 1 })
        .expect(200);
      const page2 = await http()
        .get(`${P}/client/items`)
        .query({ categoryId: catYId, limit: 2, page: 2 })
        .expect(200);

      expect(page1.body.total).toBe(3);
      expect(page2.body.total).toBe(3);
      expect(page1.body.items).toHaveLength(2);
      expect(page2.body.items).toHaveLength(1);
      const all = [...page1.body.items, ...page2.body.items].map((i: any) => i.id);
      expect(new Set(all).size).toBe(3);
      expect(all.sort()).toEqual([itemBId, itemCId, itemEId].sort());
    });

    it('200: default order puts purchasable items first, the unpriced bulk last', async () => {
      const res = await http().get(`${P}/client/items`).query({ limit: 50 }).expect(200);
      const ids: string[] = res.body.items.map((i: any) => i.id);
      // A (2 in-stock listings) and E (1 in-stock listing) can be bought now;
      // B is quotable (listed, no stock); C has nothing; D's only supplier is dead.
      expect(ids.slice(0, 2)).toEqual([itemAId, itemEId]);
      expect(ids.indexOf(itemBId)).toBeLessThan(ids.indexOf(itemCId));
      expect(ids.indexOf(itemBId)).toBeLessThan(ids.indexOf(itemDId));
      // Stock badges agree with the order: nothing unavailable precedes something available.
      const avail = res.body.items.map((i: any) => i.stockAvailability.isAvailable);
      expect(avail.lastIndexOf(true)).toBeLessThan(avail.indexOf(false));
    });

    it('200: sort=newest restores plain createdAt order', async () => {
      const res = await http().get(`${P}/client/items`).query({ limit: 50, sort: 'newest' }).expect(200);
      const ids: string[] = res.body.items.map((i: any) => i.id);
      // D was created last in the fixtures, A first.
      expect(ids.indexOf(itemDId)).toBeLessThan(ids.indexOf(itemAId));
    });

    it('200: inStock=true lists exactly the purchasable items, wherever they sit in the catalogue', async () => {
      const res = await http().get(`${P}/client/items`).query({ inStock: 'true', limit: 50 }).expect(200);
      const ids: string[] = res.body.items.map((i: any) => i.id);
      expect(ids.sort()).toEqual([itemAId, itemEId].sort());
      expect(res.body.total).toBe(2);
      // Listed, but out of stock / only dead suppliers / unlisted: all excluded.
      for (const id of [itemBId, itemCId, itemDId]) expect(ids).not.toContain(id);
      expect(res.body.items.every((i: any) => i.stockAvailability.isAvailable)).toBe(true);
    });

    it('200: inStock=true composes with the category filter and with search', async () => {
      const byCat = await http()
        .get(`${P}/client/items`)
        .query({ inStock: 'true', categoryId: catYId })
        .expect(200);
      expect(byCat.body.items.map((i: any) => i.id)).toEqual([itemEId]);
      expect(byCat.body.total).toBe(1);

      const bySearch = await http()
        .get(`${P}/client/items`)
        .query({ inStock: 'true', search: 'Buffer' })
        .expect(200);
      expect(bySearch.body.items).toHaveLength(0);
      expect(bySearch.body.total).toBe(0);
    });

    it('200: featured=true orders by listing count (most-listed item first)', async () => {
      const res = await http().get(`${P}/client/items`).query({ featured: 'true' }).expect(200);
      expect(res.body.items[0].id).toBe(itemAId); // 3 listings, the maximum
    });

    it('200: list responses never expose supplier internals', async () => {
      const res = await http().get(`${P}/client/items`).expect(200);
      expect(JSON.stringify(res.body)).not.toContain('supplierPrice');
      expect(JSON.stringify(res.body)).not.toContain('selectedSupplierId');
    });

    it('200: search returns only items matching name/description', async () => {
      const res = await http().get(`${P}/client/items`).query({ search: 'Traction' }).expect(200);
      const ids = res.body.items.map((i: any) => i.id);
      expect(ids).toContain(itemAId);
      expect(ids).not.toContain(itemBId);
      expect(ids).not.toContain(itemCId);

      // Case-insensitivity must survive without Prisma's Postgres-only
      // `mode: 'insensitive'` (MySQL utf8mb4 collation handles it).
      const mixed = await http()
        .get(`${P}/client/items`)
        .query({ search: 'tRaCtIoN mAcHiNe' })
        .expect(200);
      const mixedIds = mixed.body.items.map((i: any) => i.id);
      expect(mixedIds).toContain(itemAId);
      expect(mixedIds).not.toContain(itemBId);
    });
  });

  // ---------------- typo-tolerant search ----------------

  describe('typo-tolerant Arabic search', () => {
    let lockId: string;
    let motorId: string;
    let catId: string;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      catId = (await createCategory(prisma)).id;
      lockId = (await createItem(prisma, {
        categoryId: catId,
        name: 'Automatic Door Lock',
        nameAr: 'كالون باب أوتوماتيك',
      })).id;
      motorId = (await createItem(prisma, {
        categoryId: catId,
        name: 'Geared Motor',
        nameAr: 'موتور جير',
      })).id;
    });

    const ids = (res: request.Response) => res.body.items.map((i: any) => i.id);

    it.each(['قلون', 'كلون', 'الكالون', 'كالون'])('200: "%s" finds the lock', async (q) => {
      const res = await http().get(`${P}/client/items`).query({ search: q }).expect(200);
      expect(ids(res)).toEqual([lockId]);
      expect(res.body.total).toBe(1);
      expect(res.body.didYouMean).toBeUndefined();
    });

    it('200: hamza and word order do not matter; every word must match', async () => {
      const res = await http()
        .get(`${P}/client/items`)
        .query({ search: 'اوتوماتيك باب' })
        .expect(200);
      expect(ids(res)).toEqual([lockId]);

      const none = await http()
        .get(`${P}/client/items`)
        .query({ search: 'ماتور باب' })
        .expect(200);
      expect(ids(none)).toEqual([]);
    });

    it('200: a typo is corrected and the correction is returned', async () => {
      const res = await http().get(`${P}/client/items`).query({ search: 'كالوم' }).expect(200);
      expect(ids(res)).toEqual([lockId]);
      expect(res.body.didYouMean).toBe('كالون');
    });

    it('200: search composes with the category filter', async () => {
      const inCat = await http()
        .get(`${P}/client/items`)
        .query({ search: 'ماتور', categoryId: catId })
        .expect(200);
      expect(ids(inCat)).toEqual([motorId]);

      const otherCat = await http()
        .get(`${P}/client/items`)
        .query({ search: 'ماتور', categoryId: catXId })
        .expect(200);
      expect(ids(otherCat)).toEqual([]);
      expect(otherCat.body.total).toBe(0);
    });

    it('200: a product added after a search is found by the next one', async () => {
      await http().get(`${P}/client/items`).query({ search: 'كالون' }).expect(200);
      const added = await createItem(getPrisma(app), {
        categoryId: catId,
        name: 'Safety Gear',
        nameAr: 'باراشوت',
      });
      const res = await http().get(`${P}/client/items`).query({ search: 'براشوت' }).expect(200);
      expect(ids(res)).toEqual([added.id]);
    });
  });

  // ---------------- isActive ----------------

  describe('disabled products are hidden from the storefront', () => {
    let hiddenId: string;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      const hidden = await createItem(prisma, {
        name: 'Hidden Widget XYZ',
        slug: 'hidden-widget-xyz',
        categoryId: catXId,
        isActive: false,
      });
      hiddenId = hidden.id;
    });

    it('is absent from the catalog list', async () => {
      const res = await http().get(`${P}/client/items`).query({ limit: 50 }).expect(200);
      expect(res.body.items.map((i: any) => i.id)).not.toContain(hiddenId);
    });

    it('is absent from the sitemap feed', async () => {
      const res = await http().get(`${P}/client/items/sitemap`).expect(200);
      expect(res.body.items.map((i: any) => i.id)).not.toContain(hiddenId);
    });

    it('the list caps its page size at 50', async () => {
      const res = await http().get(`${P}/client/items`).query({ limit: 5000 }).expect(200);
      expect(res.body.limit).toBe(50);
    });

    it('is absent from search results', async () => {
      const res = await http()
        .get(`${P}/client/items`)
        .query({ search: 'Hidden Widget XYZ' })
        .expect(200);
      expect(res.body.items).toHaveLength(0);
    });

    it('is absent when browsing its category', async () => {
      const res = await http()
        .get(`${P}/client/items`)
        .query({ categoryId: catXId, limit: 100 })
        .expect(200);
      expect(res.body.items.map((i: any) => i.id)).not.toContain(hiddenId);
    });

    it('404s on direct id lookup', async () => {
      await http().get(`${P}/client/items/${hiddenId}`).expect(404);
    });

    it('404s on slug lookup', async () => {
      await http().get(`${P}/client/items/slug/hidden-widget-xyz`).expect(404);
    });

    it('reappears once re-enabled', async () => {
      const prisma = getPrisma(app);
      await prisma.item.update({ where: { id: hiddenId }, data: { isActive: true } });

      const res = await http()
        .get(`${P}/client/items`)
        .query({ search: 'Hidden Widget XYZ' })
        .expect(200);
      expect(res.body.items.map((i: any) => i.id)).toContain(hiddenId);

      await prisma.item.update({ where: { id: hiddenId }, data: { isActive: false } });
    });
  });

  // ---------------- POST /client/items/availability ----------------

  // The cart lives in the browser; this is how it learns its stock figures went
  // stale before the customer is told "out of stock" by a rejected order.
  describe('POST /client/items/availability', () => {
    it('200 public: reports per-line stock against the requested quantity', async () => {
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({
          items: [
            { itemId: itemAId, quantity: 15 },
            { itemId: itemAId, quantity: 16 },
            { itemId: itemBId, quantity: 1 },
          ],
        })
        .expect(200);

      expect(res.body.items).toEqual([
        expect.objectContaining({ available: 15, isEnough: true, isAvailable: true }),
        expect.objectContaining({ available: 15, isEnough: false }),
        // Every listing out of stock -> nothing to reserve.
        expect.objectContaining({ available: 0, isAvailable: false, isEnough: false }),
      ]);
    });

    it('an item with no listings at all is simply unavailable, not an error', async () => {
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: itemCId, quantity: 1 }] })
        .expect(200);

      expect(res.body.items[0]).toMatchObject({
        exists: true,
        available: 0,
        isEnough: false,
      });
    });

    it('a product that no longer exists comes back as gone, not a 404', async () => {
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: NIL, quantity: 1 }] })
        .expect(200);

      expect(res.body.items[0]).toMatchObject({ exists: false, isEnough: false });
    });

    it('never leaks supplier internals', async () => {
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: itemAId, quantity: 1 }] })
        .expect(200);

      expect(JSON.stringify(res.body)).not.toContain('supplierPrice');
      expect(res.body.items[0]).not.toHaveProperty('finalPrice');
    });

    // The cart snapshots the price at add time; this is how it learns a
    // supplier repriced the line before the customer sees a different total
    // on the order than the one they agreed to.
    it('returns the live customer price, matching the product page', async () => {
      const item = await http().get(`${P}/client/items/${itemAId}`).expect(200);
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: itemAId, quantity: 1 }] })
        .expect(200);

      expect(res.body.items[0].price).toBe(item.body.finalPrice);
      expect(res.body.items[0].price).toBeGreaterThan(0);
    });

    it('reprices immediately after a supplier changes their listing price', async () => {
      const before = await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: itemAId, quantity: 1 }] })
        .expect(200);
      const prisma = getPrisma(app);
      const listings = await prisma.supplierListing.findMany({ where: { itemId: itemAId } });
      try {
        await prisma.supplierListing.updateMany({
          where: { itemId: itemAId },
          data: { supplierPrice: { multiply: 10 } },
        });
        const after = await http()
          .post(`${P}/client/items/availability`)
          .send({ items: [{ itemId: itemAId, quantity: 1 }] })
          .expect(200);
        expect(after.body.items[0].price).toBeGreaterThan(before.body.items[0].price);
      } finally {
        for (const l of listings) {
          await prisma.supplierListing.update({
            where: { id: l.id },
            data: { supplierPrice: l.supplierPrice },
          });
        }
      }
    });

    it('a product without a price comes back with price null', async () => {
      const res = await http()
        .post(`${P}/client/items/availability`)
        .send({
          items: [
            { itemId: itemCId, quantity: 1 },
            { itemId: NIL, quantity: 1 },
          ],
        })
        .expect(200);

      expect(res.body.items.map((l: any) => l.price)).toEqual([null, null]);
    });

    it('400 on an empty or malformed cart', async () => {
      await http().post(`${P}/client/items/availability`).send({ items: [] }).expect(400);
      await http()
        .post(`${P}/client/items/availability`)
        .send({ items: [{ itemId: itemAId, quantity: 0 }] })
        .expect(400);
    });
  });
});
