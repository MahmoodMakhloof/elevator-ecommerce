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

  /**
   * Task 7 — the leak sweep. Six previous tasks closed supplier-identity
   * leaks one surface at a time (public directory, marketplace orders,
   * delivery notes, cabin orders, post-award project reveal). This test does
   * not re-check any of those fixes individually: it drives one customer
   * through a full journey (a DELIVERED multi-supplier marketplace order, an
   * awarded project, and a cabin order), hits every customer-reachable read
   * route it can find, and scans every response body — JSON and rendered
   * HTML alike — for the exact company names seeded into the DB and for
   * known internal-cost field shapes. If any surface, known or unknown,
   * leaks a supplier's identity or Montra's internal cost trail, this test
   * fails.
   */
  describe('full-journey leak sweep', () => {
    it('leaks no supplier identity or internal cost value on any customer-reachable endpoint', async () => {
      // ---------------------------------------------------------------
      // Fixture journey: everything a customer could plausibly generate.
      // ---------------------------------------------------------------

      // ---- 1. Marketplace: a DELIVERED order fulfilled by two suppliers ----
      const marketCategory = await createSubCategory(prisma, (await createCategory(prisma)).id);
      const itemA = await createItem(prisma, { categoryId: marketCategory.id, name: 'Sweep Item A' });
      const itemB = await createItem(prisma, { categoryId: marketCategory.id, name: 'Sweep Item B' });
      const marketTrader1 = await createTrader(prisma, { companyName: 'شركة الأهرام للمصاعد' });
      const marketTrader2 = await createTrader(prisma, { companyName: 'مصنع الدلتا للكبائن' });
      await createListing(prisma, { itemId: itemA.id, supplierId: marketTrader1.id, supplierPrice: 500, stock: 10 });
      await createListing(prisma, { itemId: itemB.id, supplierId: marketTrader2.id, supplierPrice: 300, stock: 10 });

      const marketplaceOrder = await prisma.order.create({
        data: {
          orderNumber: `SWEEP-ORD-${Date.now()}`,
          userId: customer.id,
          status: 'DELIVERED',
          total: 800,
          orderItems: {
            create: [
              { itemId: itemA.id, quantity: 1, price: 500, subtotal: 500 },
              { itemId: itemB.id, quantity: 1, price: 300, subtotal: 300 },
            ],
          },
          subOrders: {
            create: [
              // Distinctive internal-cost values so the sweep can actually
              // detect them leaking (internalPrice/adminMargin are
              // schema-documented as internal-only, same category as
              // supplierTotalPrice on project offers).
              { traderId: marketTrader1.id, status: 'DELIVERED', total: 500, internalPrice: 461.11, adminMargin: 38.89 },
              { traderId: marketTrader2.id, status: 'DELIVERED', total: 300, internalPrice: 276.67, adminMargin: 23.33 },
            ],
          },
        },
        include: { subOrders: true },
      });
      const marketSubOrder = marketplaceOrder.subOrders[0];

      // A delivery note off that sub-order, so the delivery-notes JSON + HTML
      // surfaces are in the journey too — a leak can hide in a rendered
      // document as easily as in JSON.
      const deliveryNote = await prisma.deliveryNote.create({
        data: {
          deliveryNoteNumber: `DN-SWEEP-${Date.now()}`,
          subOrderId: marketSubOrder.id,
          orderId: marketplaceOrder.id,
          deliveredBy: marketSubOrder.traderId,
          deliveredAt: new Date(),
          status: 'CONFIRMED',
          items: [{ itemId: itemA.id, itemName: 'Sweep Item A', quantity: 1, unit: 'PCS' }],
          customerDetails: { name: 'Sweep Customer', address: '1 Sweep St', city: 'Cairo', phone: '01000000000' },
        },
      });

      // ---- 2. An awarded project (BOM -> offers -> accept), 2 competing suppliers ----
      await prisma.systemSetting.create({
        data: { key: 'platform_commission_rate', value: '0.25', category: 'pricing' },
      });
      await prisma.bomPattern.create({
        data: { name: `Sweep empty pattern ${Date.now()}`, isActive: true, priority: 100 },
      });
      const catDoor = await createCategory(prisma, { name: `Sweep Doors ${Date.now()}` });
      const catMachine = await createCategory(prisma, { name: `Sweep Machines ${Date.now()}` });
      const itemDoor = await createItem(prisma, {
        categoryId: catDoor.id,
        name: 'Sweep Door Model',
        brand: 'SweepBrand',
      });
      const itemMachine = await createItem(prisma, {
        categoryId: catMachine.id,
        name: 'Sweep Machine Model',
        brand: 'SweepBrand',
      });
      const projectTrader1 = await createTrader(prisma, { companyName: 'مصنع النيل للمصاعد' });
      const projectTrader2 = await createTrader(prisma, { companyName: 'شركة سيناء للمصاعد' });
      for (const [trader, doorPrice, machinePrice] of [
        [projectTrader1, 100, 200],
        [projectTrader2, 120, 250],
      ] as const) {
        await createListing(prisma, { itemId: itemDoor.id, supplierId: trader.id, supplierPrice: doorPrice, stock: 10, leadTimeDays: 5 });
        await createListing(prisma, { itemId: itemMachine.id, supplierId: trader.id, supplierPrice: machinePrice, stock: 10, leadTimeDays: 7 });
      }

      const createdProject = await http()
        .post(`${P}/projects`)
        .set(auth(customer))
        .send({
          name: 'Sweep project',
          buildingsCount: 1,
          floorsPerBuilding: 6,
          elevatorsCount: 1,
          spec: {
            capacityKg: 630,
            speedMps: 1.0,
            stops: 6,
            doorType: 'AUTOMATIC',
            machineType: 'GEARLESS',
            controlType: 'MICROPROCESSOR',
          },
        })
        .expect(201);
      const projectId = createdProject.body.id;

      await http()
        .post(`${P}/projects/${projectId}/bom-items`)
        .set(auth(customer))
        .send({ itemId: itemDoor.id, quantity: 2, unit: 'PCS', productRole: 'Landing Door' })
        .expect(201);
      await http()
        .post(`${P}/projects/${projectId}/bom-items`)
        .set(auth(customer))
        .send({ itemId: itemMachine.id, quantity: 1, unit: 'PCS', productRole: 'Traction Machine' })
        .expect(201);
      await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customer)).expect(201);
      const gen = await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customer))
        .expect(201);
      const offerId = gen.body.offers[0].id;
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customer))
        .send({ offerId })
        .expect(201);

      // ---- 3. A cabin order, assigned, with a 2-manufacturer assignment chain ----
      const cabinManufacturer1 = await createTrader(prisma, {
        companyName: 'مصنع الفيوم للكبائن',
        isCabinManufacturer: true,
      });
      const cabinManufacturer2 = await createTrader(prisma, {
        companyName: 'شركة أسوان للكبائن',
        isCabinManufacturer: true,
      });
      const cabinDesign = await prisma.cabinDesign.create({
        data: {
          userId: customer.id,
          widthMm: 1400,
          depthMm: 1400,
          heightMm: 2200,
          doorPlacements: [{ wall: 'FRONT', offsetMm: 0, widthMm: 900 }],
          estimatedPrice: 50000,
          status: 'SUBMITTED',
        },
      });
      // Distinctive per-attempt cost values inside chainSnapshot — must never
      // reach the customer, per Task 6's fix (chainSnapshot dropped outright).
      const cabinOrder = await prisma.cabinOrder.create({
        data: {
          orderNumber: `CAB-SWEEP-${Date.now()}`,
          cabinDesignId: cabinDesign.id,
          userId: customer.id,
          manufacturerId: cabinManufacturer1.id,
          status: 'CONFIRMED',
          total: 55000,
          manufacturerPrice: 45123,
          platformMarkup: 9877,
          configSnapshot: {
            dimensions: { widthMm: 1400, depthMm: 1400, heightMm: 2200 },
            lines: [],
          },
          assignmentState: 'ASSIGNED',
          chainSnapshot: [
            { manufacturerId: cabinManufacturer1.id, cost: 45123, score: 90, attemptOrder: 1 },
            { manufacturerId: cabinManufacturer2.id, cost: 48456, score: 80, attemptOrder: 2 },
          ],
        },
      });

      // ---------------------------------------------------------------
      // The sweep: hit every customer-reachable read route, capture 200s.
      // ---------------------------------------------------------------
      const captured: Array<{ url: string; body: string }> = [];
      const visit = async (url: string) => {
        const res = await http().get(url).set(auth(customer));
        if (res.status === 200) {
          captured.push({ url, body: JSON.stringify(res.body) });
        }
        return res;
      };

      // POST /orders (checkout) is itself customer-reachable and returns the
      // order it just created — the create() response is a distinct code
      // path from findAll/findOne and was found leaking the same way
      // (Order.traderId + internal cost fields never stripped there either).
      const checkoutRes = await http()
        .post(`${P}/orders`)
        .set(auth(customer))
        .send({
          items: [{ itemId: itemA.id, quantity: 1 }],
          shippingAddress: {
            name: 'Sweep Customer',
            street: '1 Sweep St',
            city: 'Cairo',
            governorate: 'Cairo',
            phone: '01000000000',
          },
        });
      expect(checkoutRes.status).toBe(201);
      captured.push({ url: `POST ${P}/orders`, body: JSON.stringify(checkoutRes.body) });

      await visit(`${P}/orders`);
      await visit(`${P}/orders/${marketplaceOrder.id}`);

      await visit(`${P}/projects`);
      await visit(`${P}/projects/${projectId}`);
      await visit(`${P}/projects/${projectId}/orders`);
      await visit(`${P}/projects/${projectId}/matching-items`);

      // Correction from the reviewer: this endpoint is customer-reachable
      // and (before this task) still returned offer.supplier.companyName
      // post-award. It must now be locked to admin — assert the 403
      // explicitly, on top of the sweep just never seeing a 200 body from it.
      const offersRes = await http().get(`${P}/projects/${projectId}/offers`).set(auth(customer));
      expect(offersRes.status).toBe(403);
      await visit(`${P}/projects/${projectId}/offers`); // no-op capture: confirms it never sneaks a 200

      await visit(`${P}/cabin/orders`);
      await visit(`${P}/cabin/orders/${cabinOrder.id}`);

      // The legacy manufacturer directory (2026-09-21): full manufacturer
      // identity used to be readable by anyone, unauthenticated. Now
      // admin-only — assert the 403 explicitly so a regression here is
      // caught even though it sits outside the rest of this journey.
      const manufacturersRes = await http()
        .get(`${P}/cabin/manufacturers`)
        .set(auth(customer));
      expect(manufacturersRes.status).toBe(403);
      await visit(`${P}/cabin/manufacturers`); // no-op capture: confirms it never sneaks a 200
      const oneManufacturerRes = await http()
        .get(`${P}/cabin/manufacturers/${cabinManufacturer1.id}`)
        .set(auth(customer));
      expect(oneManufacturerRes.status).toBe(403);

      await visit(`${P}/reviews/reviewable-orders`);

      await visit(`${P}/delivery-notes/${deliveryNote.id}`);
      await visit(`${P}/delivery-notes/${deliveryNote.id}/html`);
      await visit(`${P}/delivery-notes/sub-orders/${marketSubOrder.id}`);

      // A real journey produces a real number of captured bodies — not two.
      expect(captured.length).toBeGreaterThanOrEqual(11);

      // ---------------------------------------------------------------
      // Scan every captured body for every seeded supplier/manufacturer
      // name, and for the distinctive internal-cost values planted above.
      // ---------------------------------------------------------------
      const names = (
        await prisma.traderProfile.findMany({ select: { companyName: true } })
      ).map((t) => t.companyName);
      expect(names.length).toBeGreaterThanOrEqual(6);

      const internalCostMarkers = ['461.11', '38.89', '276.67', '23.33', '45123', '9877', '48456'];

      const leaks: string[] = [];
      for (const { url, body } of captured) {
        for (const name of names) {
          if (name && body.includes(name)) {
            leaks.push(`${url} leaked supplier name "${name}"`);
          }
        }
        for (const marker of internalCostMarkers) {
          if (body.includes(marker)) {
            leaks.push(`${url} leaked internal cost value "${marker}"`);
          }
        }
      }
      expect(leaks).toEqual([]);
    });
  });
});
