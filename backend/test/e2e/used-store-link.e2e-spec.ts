import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing, createTrader } from '../helpers/fixtures';
import { createActor } from '../helpers/auth.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Store <-> used-market link (docs/USED_MARKET.md):
 *   GET /used/alternatives?itemId=            used listings for an UNAVAILABLE store product
 *   GET /used/listings/:id/new-equivalent     in-stock store product for a used listing
 * Both public, read-only; approved listings only; customer price, never supplier data.
 */
describe('Store <-> used market link (e2e)', () => {
  let app: INestApplication;
  let outOfStockItemId: string; // "Fermator Door Operator", stock 0
  let inStockItemId: string; //   "Fermator Door Operator X", stock 7
  let activeListingId: string;
  let pendingSafetyListingId: string;
  let hiddenListingId: string;
  let otherBrandListingId: string;
  let noMatchListingId: string;
  let sellerId: string;
  let categoryId: string;
  let safetyCategoryId: string;
  let seq = 0;

  const http = () => request(app.getHttpServer());

  async function listing(over: Record<string, unknown>) {
    const prisma = getPrisma(app);
    seq += 1;
    return prisma.usedListing.create({
      data: {
        reference: `UL-E2E-${process.pid}-${seq}`,
        sellerUserId: sellerId,
        title: 'x',
        categoryId,
        quantity: 1,
        priceMode: 'FIXED',
        price: 500,
        currency: 'EGP',
        currencyDecimals: 2,
        countryCode: 'EG',
        images: ['https://example.test/uploads/a.jpg'],
        status: 'ACTIVE',
        publishedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
        ...over,
      } as any,
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);

    await prisma.systemSetting.createMany({
      data: [
        { key: 'commission_rate', value: '0.05', category: 'pricing' },
        { key: 'commission_max_cap_egp', value: '1000', category: 'pricing' },
        { key: 'minimum_margin_rate', value: '0.01', category: 'pricing' },
      ],
    });

    const seller = await createActor(app, 'CUSTOMER');
    sellerId = seller.id;
    categoryId = (await prisma.usedCategory.create({ data: { slug: `doors-${process.pid}`, nameAr: 'أبواب', nameEn: 'Doors' } })).id;
    safetyCategoryId = (await prisma.usedCategory.create({ data: { slug: `safety-${process.pid}`, nameAr: 'قطع الأمان', nameEn: 'Safety', safetyCritical: true } })).id;

    const cat = await createCategory(prisma);
    const trader = await createTrader(prisma);
    const out = await createItem(prisma, { categoryId: cat.id, name: 'Fermator Door Operator', brand: 'Fermator' });
    outOfStockItemId = out.id;
    await createListing(prisma, { itemId: out.id, supplierId: trader.id, supplierPrice: 800, stock: 0 });
    const inStock = await createItem(prisma, { categoryId: cat.id, name: 'Fermator Door Operator X', brand: 'Fermator' });
    inStockItemId = inStock.id;
    await createListing(prisma, { itemId: inStock.id, supplierId: trader.id, supplierPrice: 1000, stock: 7 });

    activeListingId = (await listing({ title: 'Fermator Door Operator used', brand: 'Fermator' })).id;
    // Safety listing waiting for an admin: never public.
    pendingSafetyListingId = (await listing({ title: 'Fermator Door Operator safety', brand: 'Fermator', categoryId: safetyCategoryId, safetyCritical: true, status: 'PENDING_REVIEW', publishedAt: null })).id;
    hiddenListingId = (await listing({ title: 'Fermator Door Operator hidden', brand: 'Fermator', hiddenAt: new Date() })).id;
    otherBrandListingId = (await listing({ title: 'Door Operator used', brand: 'Wittur' })).id;
    noMatchListingId = (await listing({ title: 'Steel ropes used', brand: 'Gustav' })).id;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  describe('GET /used/alternatives', () => {
    it('400: itemId is required and must be a UUID', async () => {
      await http().get(`${P}/used/alternatives`).expect(400);
      await http().get(`${P}/used/alternatives`).query({ itemId: 'nope' }).expect(400);
    });

    it('404: unknown item', async () => {
      await http().get(`${P}/used/alternatives`).query({ itemId: NIL }).expect(404);
    });

    it('anonymous, out-of-stock product: approved matching listings only', async () => {
      const res = await http().get(`${P}/used/alternatives`).query({ itemId: outOfStockItemId, countryCode: 'EG' }).expect(200);
      expect(res.body.unavailable).toBe(true);
      const ids = res.body.items.map((i: { id: string }) => i.id);
      expect(ids).toContain(activeListingId);
      expect(ids).not.toContain(pendingSafetyListingId);
      expect(ids).not.toContain(hiddenListingId);
      expect(ids).not.toContain(otherBrandListingId);
      expect(ids).not.toContain(noMatchListingId);
    });

    it('a safety listing appears once an admin approved it', async () => {
      const prisma = getPrisma(app);
      await prisma.usedListing.update({ where: { id: pendingSafetyListingId }, data: { status: 'ACTIVE', publishedAt: new Date() } });
      const res = await http().get(`${P}/used/alternatives`).query({ itemId: outOfStockItemId }).expect(200);
      const hit = res.body.items.find((i: { id: string }) => i.id === pendingSafetyListingId);
      expect(hit?.safetyCritical).toBe(true);
      await prisma.usedListing.update({ where: { id: pendingSafetyListingId }, data: { status: 'PENDING_REVIEW', publishedAt: null } });
    });

    it('in-stock product: no alternatives are offered', async () => {
      const res = await http().get(`${P}/used/alternatives`).query({ itemId: inStockItemId }).expect(200);
      expect(res.body).toEqual({ itemId: inStockItemId, unavailable: false, items: [] });
    });

    it('never leaks seller or supplier identity', async () => {
      const res = await http().get(`${P}/used/alternatives`).query({ itemId: outOfStockItemId }).expect(200);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain(sellerId);
      expect(raw).not.toMatch(/sellerUserId|supplierId|supplierPrice|companyName/);
    });
  });

  describe('GET /used/listings/:id/new-equivalent', () => {
    it('400 / 404 for a bad or non-public listing', async () => {
      await http().get(`${P}/used/listings/not-a-uuid/new-equivalent`).expect(400);
      await http().get(`${P}/used/listings/${NIL}/new-equivalent`).expect(404);
      await http().get(`${P}/used/listings/${pendingSafetyListingId}/new-equivalent`).expect(404);
      await http().get(`${P}/used/listings/${hiddenListingId}/new-equivalent`).expect(404);
    });

    it('returns the in-stock store product with the customer price', async () => {
      const res = await http().get(`${P}/used/listings/${activeListingId}/new-equivalent`).expect(200);
      expect(res.body.listingId).toBe(activeListingId);
      expect(res.body.item).toBeTruthy();
      // The out-of-stock twin must never be offered as "available new".
      expect(res.body.item.id).toBe(inStockItemId);
      expect(res.body.item.price).toBeGreaterThan(1000); // supplier price + commission
      expect(res.body.item.currency).toBe('EGP');
      expect(res.body.item.inStock).toBe(true);
    });

    it('no equivalent -> item null', async () => {
      const res = await http().get(`${P}/used/listings/${noMatchListingId}/new-equivalent`).expect(200);
      expect(res.body.item).toBeNull();
      const other = await http().get(`${P}/used/listings/${otherBrandListingId}/new-equivalent`).expect(200);
      expect(other.body.item).toBeNull(); // brand differs from every store product
    });

    it('never leaks supplier or seller fields', async () => {
      const res = await http().get(`${P}/used/listings/${activeListingId}/new-equivalent`).expect(200);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain(sellerId);
      expect(raw).not.toMatch(/sellerUserId|supplierId|supplierPrice|stockAvailability|totalStock|leadTime/);
    });
  });
});
