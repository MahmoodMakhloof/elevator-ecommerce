import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { createCategory, createSubCategory, createItem, createListing, createSection, createTrader } from '../helpers/fixtures';
import { postOrder } from '../helpers/orders.helper';
import { legacyAcceptQuote, withLegacyAwarding } from '../helpers/legacy-awarding';

import { InvoiceService } from '../../src/payments/invoice.service';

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
    // Orders must resolve a destination section (governorate coverage).
    await createSection(prisma, { name: 'Cairo' });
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
      // Planted internal-cost markers. A plain substring scan over a JSON
      // body full of UUIDs (hex digits, no ".") and Date.now()-derived
      // numbers (plain integers, no ".") has a real chance of a short,
      // integer-only marker (e.g. "9877") turning up by accident inside one
      // of those — the gate would then fail on a coincidence, not a real
      // leak. Every marker here is 5+ digits with a distinctive decimal
      // fraction, so an accidental substring match is not realistically
      // possible: nothing else in these responses formats a number with a
      // "." except an actual currency amount, and no other planted or
      // generated amount shares these digits.
      // ---------------------------------------------------------------
      const SUB1_INTERNAL = 461117.34;
      const SUB1_MARGIN = 38912.71;
      const SUB2_INTERNAL = 276634.58;
      const SUB2_MARGIN = 23391.47;
      const CABIN_MFG_PRICE = 512347.66; // also chainSnapshot[0].cost — the accepted attempt
      const CABIN_MARKUP = 98771.83;
      const CABIN_CHAIN_COST_REJECTED = 534567.29; // chainSnapshot[1].cost — the attempt that never won
      // Planted directly on the awarded project's ProjectOrder after
      // accept-offer (the real accept flow computes its own commission from
      // the offer/quote prices, which won't land on a marker-shaped number)
      // — see ProjectOrder.commissionRate/commissionAmount below.
      const PROJECT_COMMISSION_RATE = 71834.29;
      const PROJECT_COMMISSION_AMOUNT = 219456.87;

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
              // supplierTotalPrice on project offers). Every planted value
              // below is 5+ digits with a non-trivial decimal fraction
              // (SUB1_INTERNAL_MARKER etc.) so a plain substring scan can
              // never collide by chance with a UUID (hex, no ".") or a
              // Date.now() epoch millis (integer, no ".") elsewhere in the
              // response — see the marker constants below the fixtures.
              { traderId: marketTrader1.id, status: 'DELIVERED', total: 500, internalPrice: SUB1_INTERNAL, adminMargin: SUB1_MARGIN },
              { traderId: marketTrader2.id, status: 'DELIVERED', total: 300, internalPrice: SUB2_INTERNAL, adminMargin: SUB2_MARGIN },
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
      // Montra-managed awarding is retired (410 since 2026-11-30, docs/BOM_TOOL.md),
      // but projects awarded before that are still served to the customer —
      // so the award is built through the retired service code (test hook),
      // and every read the customer can still make is swept below.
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
      // Legacy: confirming the BOM generated offers internally; admin
      // published a Montra quote; the customer accepted it.
      const acceptBody = await withLegacyAwarding(async () => {
        await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customer)).expect(201);
        const adminOffers = await http()
          .get(`${P}/admin/projects/${projectId}/offers`)
          .set(auth(admin))
          .expect(200);
        const adminOffer = adminOffers.body[0];
        expect(adminOffer).toBeDefined();
        await http()
          .post(`${P}/admin/projects/${projectId}/quote`)
          .set(auth(admin))
          .send({
            offerId: adminOffer.id,
            customerPrice: Math.round(Number(adminOffer.supplierTotalPrice) * 1.3),
            deliveryDays: 10,
          })
          .expect(201);
        return legacyAcceptQuote(app, projectId, customer.id, await publishedQuoteId(prisma, projectId));
      });
      expect(await prisma.projectOrder.count({ where: { projectId } })).toBeGreaterThan(0);

      // The accept flow computes its own commissionRate/commissionAmount
      // from the offer and published-quote prices, so it won't naturally
      // land on a marker-shaped number. Overwrite the awarded ProjectOrder
      // row directly so the sweep can actually detect a leak of Montra's
      // margin on top of the supplier's price (the finding this round of
      // fixes closes: stripAwardedSupplier used to drop only trader/
      // traderId, leaving commissionRate/commissionAmount/commissionAccrued
      // — all in INTERNAL_COST_FIELDS — untouched on GET /projects/:id and
      // GET /projects/:id/orders).
      await prisma.projectOrder.updateMany({
        where: { projectId },
        data: { commissionRate: PROJECT_COMMISSION_RATE, commissionAmount: PROJECT_COMMISSION_AMOUNT },
      });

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
          total: 555000,
          manufacturerPrice: CABIN_MFG_PRICE,
          platformMarkup: CABIN_MARKUP,
          configSnapshot: {
            dimensions: { widthMm: 1400, depthMm: 1400, heightMm: 2200 },
            lines: [],
          },
          assignmentState: 'ASSIGNED',
          chainSnapshot: [
            { manufacturerId: cabinManufacturer1.id, cost: CABIN_MFG_PRICE, score: 90, attemptOrder: 1 },
            { manufacturerId: cabinManufacturer2.id, cost: CABIN_CHAIN_COST_REJECTED, score: 80, attemptOrder: 2 },
          ],
        },
      });

      // ---------------------------------------------------------------
      // The sweep: hit every customer-reachable read route. Each call
      // states the status it expects and asserts it — a route that starts
      // answering with something other than what's declared here fails the
      // test loudly, instead of just quietly falling out of the scan (which
      // is what capturing only "whatever came back as 200" let happen).
      // Only a 200 body is scanned; a 403 has nothing in it to leak, but the
      // assertion itself is the regression guard for that route.
      // ---------------------------------------------------------------
      const captured: Array<{ url: string; body: string }> = [];
      const visit = async (url: string, expectedStatus = 200) => {
        const res = await http().get(url).set(auth(customer));
        // Compare as an object so a mismatch names the route in the diff —
        // a bare toBe() only prints the two numbers, and this sweep visits
        // enough routes that the line number alone is easy to misread.
        expect({ url, status: res.status }).toEqual({ url, status: expectedStatus });
        if (expectedStatus === 200) {
          captured.push({ url, body: JSON.stringify(res.body) });
        }
        return res;
      };

      // POST /orders (checkout) is itself customer-reachable and returns the
      // order it just created — the create() response is a distinct code
      // path from findAll/findOne and was found leaking the same way
      // (Order.traderId + internal cost fields never stripped there either).
      const checkoutRes = await postOrder(app, customer, [{ itemId: itemA.id, quantity: 1 }], {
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
      await visit(`${P}/projects/${projectId}/quote`);
      await visit(`${P}/projects/${projectId}/matching-items`);

      // Correction from the reviewer: this endpoint is customer-reachable
      // and (before this task) still returned offer.supplier.companyName
      // post-award. It must now be locked to admin.
      await visit(`${P}/projects/${projectId}/offers`, 403);

      await visit(`${P}/cabin/orders`);
      await visit(`${P}/cabin/orders/${cabinOrder.id}`);

      // The legacy manufacturer directory (2026-09-21): full manufacturer
      // identity used to be readable by anyone, unauthenticated. Now
      // admin-only.
      await visit(`${P}/cabin/manufacturers`, 403);
      await visit(`${P}/cabin/manufacturers/${cabinManufacturer1.id}`, 403);
      // 2026-09-22: the catalog route was still @Public() and embedded the
      // same manufacturer identity block (companyName, logo, city,
      // governorate) beside the materials. Closed to ADMIN with its
      // siblings.
      await visit(`${P}/cabin/manufacturers/${cabinManufacturer1.id}/catalog`, 403);

      await visit(`${P}/reviews/reviewable-orders`);

      await visit(`${P}/delivery-notes/${deliveryNote.id}`);
      await visit(`${P}/delivery-notes/${deliveryNote.id}/html`);
      await visit(`${P}/delivery-notes/sub-orders/${marketSubOrder.id}`);

      // ---- 2026-09-25 audit: customer routes the sweep used to skip ----
      // Each of these answered a customer with a raw row (supplier name,
      // email, margin, cost) until the audit fixes; the sweep never visited
      // them, which is how the leaks survived.
      await visit(`${P}/sub-orders/${marketSubOrder.id}`);
      await visit(`${P}/sub-orders/order/${marketplaceOrder.id}`);

      // Invoices: issue one for the two-supplier order so the planted
      // markers are actually in the invoice's source rows.
      const invoice = await app.get(InvoiceService).createInvoiceForOrder(marketplaceOrder.id);
      await visit(`${P}/invoices`);
      await visit(`${P}/invoices/${invoice.id}`);
      await visit(`${P}/invoices/public/${invoice.id}`);

      // Write endpoints answer with a body too — the audit found each of
      // these echoing the raw row back. The accept route is retired (410)
      // and its body is scanned as such; the payload the award produced
      // back then (the same service result) is scanned as well.
      const acceptRes = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) });
      expect({ route: 'accept-offer', status: acceptRes.status }).toEqual({ route: 'accept-offer', status: 410 });
      captured.push({ url: `POST ${P}/projects/:id/accept-offer`, body: JSON.stringify(acceptRes.body) });
      captured.push({ url: `legacy acceptOffer result`, body: JSON.stringify(acceptBody) });

      const heldOrder = await prisma.order.create({
        data: {
          orderNumber: `SWEEP-HELD-${Date.now()}`,
          userId: customer.id,
          traderId: marketTrader1.id,
          status: 'PENDING',
          paymentMethod: 'BANK_TRANSFER',
          total: 1000,
          depositStatus: 'PENDING',
          depositPercent: 1,
          depositAmount: 1000,
          internalSupplierPrice: SUB1_INTERNAL,
          adminMargin: SUB1_MARGIN,
        },
      });
      const receiptRes = await http()
        .post(`${P}/orders/${heldOrder.id}/payment-receipt`)
        .set(auth(customer))
        .send({ receiptUrl: await uploadReceipt(app, customer), reference: 'TRX-SWEEP-1' });
      expect({ route: 'payment-receipt', status: receiptRes.status }).toEqual({ route: 'payment-receipt', status: 201 });
      captured.push({ url: `POST ${P}/orders/:id/payment-receipt`, body: JSON.stringify(receiptRes.body) });

      await prisma.cabinOrder.update({ where: { id: cabinOrder.id }, data: { depositStatus: 'PENDING' } });
      const depositRes = await http()
        .post(`${P}/cabin/orders/${cabinOrder.id}/deposit-receipt`)
        .set(auth(customer))
        .send({ receiptUrl: await uploadReceipt(app, customer), reference: 'TRX-SWEEP-2' });
      expect({ route: 'deposit-receipt', status: depositRes.status }).toEqual({ route: 'deposit-receipt', status: 201 });
      captured.push({ url: `POST ${P}/cabin/orders/:id/deposit-receipt`, body: JSON.stringify(depositRes.body) });

      const ackRes = await http()
        .post(`${P}/delivery-notes/${deliveryNote.id}/acknowledge`)
        .set(auth(customer))
        .send({});
      expect({ route: 'acknowledge', status: ackRes.status < 300 }).toEqual({ route: 'acknowledge', status: true });
      captured.push({ url: `POST ${P}/delivery-notes/:id/acknowledge`, body: JSON.stringify(ackRes.body) });

      // Exact, not a loose floor: 13 calls above expect 200/201 (POST /orders,
      // GET /orders, /orders/:id, /projects, /projects/:id, /projects/:id/orders,
      // /projects/:id/matching-items, /cabin/orders, /cabin/orders/:id,
      // /reviews/reviewable-orders, /delivery-notes/:id, /delivery-notes/:id/html,
      // /delivery-notes/sub-orders/:id) and the 4 admin-only routes (offers,
      // manufacturers x2, manufacturer catalog) assert 403 without adding to
      // `captured`. Each
      // route's status is now asserted individually by `visit`, so this is a
      // belt-and-suspenders check that nobody silently removed a call above
      // rather than the sweep's only defense — but it should be exact, not a
      // floor that a dropped route could still clear.
      // 13 original routes + GET /projects/:id/quote (history) + 5 audit reads
      // (2 sub-order, 3 invoice) + 4 write responses + the legacy accept result.
      expect(captured.length).toBe(24);

      // ---------------------------------------------------------------
      // Scan every captured body for every seeded supplier/manufacturer
      // name, and for the distinctive internal-cost values planted above.
      // ---------------------------------------------------------------
      const names = (
        await prisma.traderProfile.findMany({ select: { companyName: true } })
      ).map((t) => t.companyName);
      expect(names.length).toBeGreaterThanOrEqual(6);

      // Kept in sync with the fixture values planted above — a marker here
      // that doesn't match the exact literal string a planted Decimal/number
      // serializes to would silently stop the sweep from catching a real
      // leak of that field.
      const internalCostMarkers = [
        String(SUB1_INTERNAL),
        String(SUB1_MARGIN),
        String(SUB2_INTERNAL),
        String(SUB2_MARGIN),
        String(CABIN_MFG_PRICE),
        String(CABIN_MARKUP),
        String(CABIN_CHAIN_COST_REJECTED),
        String(PROJECT_COMMISSION_RATE),
        String(PROJECT_COMMISSION_AMOUNT),
      ];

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

/** The quotation currently published for a project (what the customer sees), or a nil id. */
async function publishedQuoteId(prisma: any, projectId: string): Promise<string> {
  const q = await prisma.projectQuote.findFirst({
    where: { projectId, status: 'PUBLISHED' },
    orderBy: { publishedAt: 'desc' },
    select: { id: true },
  });
  return q?.id ?? '00000000-0000-0000-0000-000000000000';
}
