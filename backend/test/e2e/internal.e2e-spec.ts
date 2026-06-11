import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createOrder, createTrader } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * /internal is secured with JwtAuthGuard + RolesGuard and every route is
 * @Roles('ADMIN') — verified here for all three endpoints.
 */
describe('Internal (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;

  let itemId: string; // item with two active listings
  let bareItemId: string; // item without listings
  let cheapSupplierId: string;
  let pricySupplierId: string;
  let orderWithMarginId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    // Two suppliers, one clearly better on every score dimension.
    const cheap = await createTrader(prisma);
    const pricy = await createTrader(prisma);
    cheapSupplierId = cheap.id;
    pricySupplierId = pricy.id;

    const item = await createItem(prisma, { name: 'Traction Motor' });
    itemId = item.id;
    await createListing(prisma, {
      itemId,
      supplierId: cheapSupplierId,
      supplierPrice: 100,
      stock: 10,
      leadTimeDays: 2,
    });
    await createListing(prisma, {
      itemId,
      supplierId: pricySupplierId,
      supplierPrice: 200,
      stock: 5,
      leadTimeDays: 5,
    });

    const bareItem = await createItem(prisma, { name: 'Listing-less Item' });
    bareItemId = bareItem.id;

    // Orders for margin analytics — two with margins (same trader), one without.
    const order1 = await createOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId,
      total: 1100,
      internalSupplierPrice: 1000,
      adminMargin: 100,
    });
    orderWithMarginId = order1.id;
    await prisma.orderItem.create({
      data: {
        orderId: order1.id,
        itemId,
        quantity: 2,
        price: 550,
        subtotal: 1100,
        internalSupplierPrice: 500,
        adminMargin: 50,
      },
    });

    await createOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId,
      total: 550,
      internalSupplierPrice: 500,
      adminMargin: 50,
    });

    // Control: no adminMargin/traderId — must not appear in margin analytics.
    await createOrder(prisma, { userId: customer.id, total: 999 });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('access control (JWT + ADMIN role on every route)', () => {
    const routes = [
      `${P}/internal/supplier-selection/${NIL}`,
      `${P}/internal/margins`,
      `${P}/internal/margins/order/${NIL}`,
    ];

    it('401: every route rejects missing token', async () => {
      for (const r of routes) {
        await http().get(r).expect(401);
      }
    });

    it('403: every route rejects TRADER', async () => {
      for (const r of routes) {
        await http().get(r).set(auth(trader)).expect(403);
      }
    });

    it('403: every route rejects CUSTOMER', async () => {
      for (const r of routes) {
        await http().get(r).set(auth(customer)).expect(403);
      }
    });
  });

  describe('GET /internal/supplier-selection/:itemId', () => {
    it('404: unknown item', async () => {
      await http()
        .get(`${P}/internal/supplier-selection/${NIL}`)
        .set(auth(admin))
        .expect(404);
    });

    it('400: item with no active supplier listings', async () => {
      await http()
        .get(`${P}/internal/supplier-selection/${bareItemId}`)
        .set(auth(admin))
        .expect(400);
    });

    it('200: returns all listings, marks the best-scored supplier selected, exposes internal pricing', async () => {
      const res = await http()
        .get(`${P}/internal/supplier-selection/${itemId}`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.item).toMatchObject({ id: itemId, name: 'Traction Motor' });
      expect(res.body.supplierListings).toHaveLength(2);

      // The cheap supplier wins on price, stock AND lead time.
      const selected = res.body.supplierListings.filter((l: any) => l.isSelected);
      expect(selected).toHaveLength(1);
      expect(selected[0].supplierId).toBe(cheapSupplierId);
      expect(res.body.selectedSupplier.supplierId).toBe(cheapSupplierId);

      // Pricing: with default commission settings (3% rate, 1000 cap, 1%
      // min margin) the final price must be >= the max supplier price.
      expect(res.body.pricing.internalSupplierPrice).toBe(100);
      expect(res.body.pricing.finalPrice).toBeGreaterThanOrEqual(200);
      expect(res.body.pricing.adminMargin).toBe(
        res.body.pricing.finalPrice - res.body.pricing.internalSupplierPrice,
      );
    });
  });

  describe('GET /internal/margins', () => {
    it('200: aggregates only orders that have adminMargin and a trader', async () => {
      const res = await http()
        .get(`${P}/internal/margins`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.summary).toEqual({
        totalOrders: 2,
        totalMargin: 150,
        averageMargin: 75,
      });

      expect(res.body.bySupplier).toHaveLength(1);
      expect(res.body.bySupplier[0]).toMatchObject({
        supplierId: trader.traderProfileId,
        totalMargin: 150,
        orderCount: 2,
      });
    });
  });

  describe('GET /internal/margins/order/:orderId', () => {
    it('404: unknown order', async () => {
      await http()
        .get(`${P}/internal/margins/order/${NIL}`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: returns order-level and item-level margin details', async () => {
      const res = await http()
        .get(`${P}/internal/margins/order/${orderWithMarginId}`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.order).toMatchObject({
        id: orderWithMarginId,
        total: 1100,
        internalSupplierPrice: 1000,
        adminMargin: 100,
      });
      expect(res.body.order.client).toMatchObject({ id: customer.id, email: customer.email });
      expect(res.body.order.supplier).toMatchObject({ id: trader.traderProfileId });

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        itemName: 'Traction Motor',
        quantity: 2,
        price: 550,
        subtotal: 1100,
        internalSupplierPrice: 500,
        adminMargin: 50,
      });
    });
  });
});
