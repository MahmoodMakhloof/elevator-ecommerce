import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem, createListing, createTrader } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Customers only ever see Montra. The supplier directory is not public, and
 * no customer-bound payload carries a supplier name.
 */
describe('Supplier anonymity (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
  });

  describe('the supplier directory is not public', () => {
    it('rejects an anonymous listing', async () => {
      await http().get(`${P}/traders`).expect(401);
    });

    it('rejects a customer listing', async () => {
      await http().get(`${P}/traders`).set(auth(customer)).expect(403);
    });

    it('still serves admin', async () => {
      await http().get(`${P}/traders`).set(auth(admin)).expect(200);
    });
  });

  describe('marketplace orders', () => {
    let orderId: string;
    let traderCompanyName: string;
    let competitorCompanyName: string;

    beforeEach(async () => {
      // A delivered order with one sub-order assigned to a named supplier.
      // A second trader also lists the same item — a competing supplier who
      // did not fulfil this order and must never be named to the customer.
      const category = await createSubCategory(prisma, (await createCategory(prisma)).id);
      const item = await createItem(prisma, { categoryId: category.id });
      const trader = await createTrader(prisma, { companyName: 'الهواري للكباين' });
      const competitor = await createTrader(prisma, { companyName: 'مصنع النصر للمصاعد' });
      traderCompanyName = trader.companyName;
      competitorCompanyName = competitor.companyName;
      await createListing(prisma, { itemId: item.id, supplierId: trader.id, supplierPrice: 1000, stock: 10 });
      await createListing(prisma, { itemId: item.id, supplierId: competitor.id, supplierPrice: 950, stock: 5 });

      const order = await prisma.order.create({
        data: {
          orderNumber: `TEST-${Date.now()}`,
          userId: customer.id,
          traderId: trader.id,
          status: 'DELIVERED',
          total: 1000,
          orderItems: {
            create: [{ itemId: item.id, quantity: 1, price: 1000, subtotal: 1000 }],
          },
          subOrders: {
            create: [{ traderId: trader.id, status: 'DELIVERED', total: 1000 }],
          },
        },
      });
      orderId = order.id;
    });

    it('does not name the fulfilling supplier to the customer', async () => {
      const res = await http()
        .get(`${P}/orders/${orderId}`)
        .set(auth(customer))
        .expect(200);

      const body = JSON.stringify(res.body);
      expect(body).not.toContain(traderCompanyName);
      expect(body).not.toContain('companyName');
      expect(res.body.traderId).toBeUndefined();
      expect(res.body.subOrders?.length ?? 0).toBeGreaterThan(0);
      for (const so of res.body.subOrders) {
        expect(so.trader).toBeUndefined();
        expect(so.traderId).toBeUndefined();
      }
    });

    it('does not name a competing supplier who did not fulfil the order', async () => {
      const res = await http()
        .get(`${P}/orders/${orderId}`)
        .set(auth(customer))
        .expect(200);

      const body = JSON.stringify(res.body);
      expect(body).not.toContain(competitorCompanyName);
      expect(res.body.orderItems?.length ?? 0).toBeGreaterThan(0);
      for (const oi of res.body.orderItems) {
        expect(oi.item?.supplierListings).toBeUndefined();
      }
    });

    it('still shows the admin every competing supplier and the fulfilling trader', async () => {
      const res = await http()
        .get(`${P}/orders/${orderId}`)
        .set(auth(admin))
        .expect(200);

      const body = JSON.stringify(res.body);
      expect(body).toContain(traderCompanyName);
      expect(body).toContain(competitorCompanyName);
    });
  });
});
