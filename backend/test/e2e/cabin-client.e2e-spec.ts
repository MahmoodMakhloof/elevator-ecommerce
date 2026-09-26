import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  seedStandardCatalog,
  seedPricedManufacturer,
  validStandardDesignBody,
  SeededStandardCatalog,
  PINNED_STANDARD,
} from '../helpers/cabin.fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Customer-facing Design-Your-Cabin (src/cabin/cabin-client.controller.ts,
 * @Controller('cabin'), @Roles('CUSTOMER')).
 *
 *   POST   /cabin/designs
 *   GET    /cabin/designs            (mine)
 *   GET    /cabin/designs/:id        (mine — IDOR-scoped)
 *   PATCH  /cabin/designs/:id        (DRAFT only)
 *   DELETE /cabin/designs/:id        (DRAFT only)
 *   POST   /cabin/designs/:id/submit -> creates a CabinOrder
 *   GET    /cabin/orders             (mine)
 *   GET    /cabin/orders/:id         (mine — IDOR-scoped)
 *
 * Designs carry no manufacturer: the customer designs against the one standard
 * catalog, the submit flow re-quotes against the whole market, and the assignment
 * chain picks a factory only after the deposit is settled.
 */
describe('Cabin client (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customerA: TestActor;
  let customerB: TestActor; // IDOR actor
  let admin: TestActor;
  let catalog: SeededStandardCatalog;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    catalog = await seedStandardCatalog(prisma);
    // Two factories can build it, so every design here has a real chain.
    await seedPricedManufacturer(prisma, catalog);
    await seedPricedManufacturer(prisma, catalog);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Create a DRAFT design owned by customerA via the API. */
  const createDesignA = async (body: any = validStandardDesignBody(catalog)) => {
    const res = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customerA))
      .send(body)
      .expect(201);
    return res.body;
  };

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['post', `${P}/cabin/designs`],
      ['get', `${P}/cabin/designs`],
      ['get', `${P}/cabin/designs/${NIL}`],
      ['patch', `${P}/cabin/designs/${NIL}`],
      ['delete', `${P}/cabin/designs/${NIL}`],
      ['post', `${P}/cabin/designs/${NIL}/submit`],
      ['get', `${P}/cabin/orders`],
      ['get', `${P}/cabin/orders/${NIL}`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as ADMIN (wrong role)', async (method, url) => {
      await (http() as any)[method](url).set(auth(admin)).expect(403);
    });
  });

  // ---------------- POST /cabin/designs ----------------

  describe('POST /cabin/designs', () => {
    it('400: dimensions missing and no model to supply them', async () => {
      const { widthMm, depthMm, heightMm, ...rest } = validStandardDesignBody(catalog);
      await http().post(`${P}/cabin/designs`).set(auth(customerA)).send(rest).expect(400);
    });

    it('400: an option id that is not in the standard catalog', async () => {
      await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customerA))
        .send({ ...validStandardDesignBody(catalog), optionIds: [NIL] })
        .expect(400);
    });

    it('creates a DRAFT owned by the caller with a server-side estimate', async () => {
      const design = await createDesignA();
      expect(design.userId).toBe(customerA.id);
      expect(design.status).toBe('DRAFT');
      expect(Number(design.estimatedPrice)).toBe(PINNED_STANDARD.total);

      const row = await prisma.cabinDesign.findUnique({ where: { id: design.id } });
      expect(row!.userId).toBe(customerA.id);
      expect(row!.status).toBe('DRAFT');
    });

    it('records no manufacturer — the chain decides that after payment', async () => {
      const design = await createDesignA();
      const row = await prisma.cabinDesign.findUnique({ where: { id: design.id } });
      expect(row!.manufacturerId).toBeNull();
    });

    it('stores each selection against its group', async () => {
      const design = await createDesignA();
      const selections = await prisma.cabinDesignSelection.findMany({
        where: { designId: design.id },
      });
      expect(selections).toHaveLength(4);
      expect(selections.map((s) => s.optionId).sort()).toEqual(
        [...validStandardDesignBody(catalog).optionIds].sort(),
      );
    });
  });

  // ---------------- GET /cabin/designs(/:id) + IDOR ----------------

  describe('GET /cabin/designs/:id (IDOR-scoped)', () => {
    it('owner reads their own design', async () => {
      const design = await createDesignA();
      const res = await http()
        .get(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.id).toBe(design.id);
    });

    it('404 IDOR: customer B cannot READ customer A’s design', async () => {
      const design = await createDesignA();
      await http()
        .get(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerB))
        .expect(404);
    });

    it('listMyDesigns only returns the caller’s designs', async () => {
      const design = await createDesignA();
      const resB = await http().get(`${P}/cabin/designs`).set(auth(customerB)).expect(200);
      expect(resB.body.map((d: any) => d.id)).not.toContain(design.id);
    });
  });

  // ---------------- PATCH /cabin/designs/:id + IDOR ----------------

  describe('PATCH /cabin/designs/:id (IDOR-scoped, DRAFT only)', () => {
    it('404 IDOR: customer B cannot UPDATE customer A’s design', async () => {
      const design = await createDesignA();
      await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerB))
        .send({ widthMm: 1600 })
        .expect(404);
    });

    it('owner updates a draft and the estimate is recomputed', async () => {
      const design = await createDesignA();
      // Grow width 1500 -> 2000: volume & wallArea increase, estimate must move up.
      const res = await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerA))
        .send({ widthMm: 2000 })
        .expect(200);
      expect(res.body.widthMm).toBe(2000);
      expect(res.body.estimatedPrice).toBeGreaterThan(PINNED_STANDARD.total);
    });
  });

  // ---------------- DELETE /cabin/designs/:id + IDOR ----------------

  describe('DELETE /cabin/designs/:id (IDOR-scoped, DRAFT only)', () => {
    it('404 IDOR: customer B cannot DELETE customer A’s design', async () => {
      const design = await createDesignA();
      await http()
        .delete(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerB))
        .expect(404);
      // Still present
      expect(await prisma.cabinDesign.findUnique({ where: { id: design.id } })).toBeTruthy();
    });

    it('owner deletes their own draft', async () => {
      const design = await createDesignA();
      await http()
        .delete(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(await prisma.cabinDesign.findUnique({ where: { id: design.id } })).toBeNull();
    });
  });

  // ---------------- POST /cabin/designs/:id/submit -> CabinOrder ----------------

  describe('POST /cabin/designs/:id/submit', () => {
    it('404 IDOR: customer B cannot submit customer A’s design', async () => {
      const design = await createDesignA();
      await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customerB))
        .send({ notes: 'mine now' })
        .expect(404);
    });

    it('creates a CabinOrder with the server-side price snapshot (DB-verified)', async () => {
      const design = await createDesignA();
      const res = await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customerA))
        .send({ notes: 'Please deliver to site' })
        .expect(201);

      expect(res.body.userId).toBe(customerA.id);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.orderNumber).toMatch(/^CAB-\d{4}-\d+-[A-Z0-9]{9}$/);

      // Locked customer price, computed server-side from the market.
      expect(Number(res.body.total)).toBe(PINNED_STANDARD.total);

      // Nobody is assigned yet, so nothing is owed to anyone. manufacturerId is
      // never shown to the customer at all — assigned or not, it is identity.
      expect(res.body.manufacturerId).toBeUndefined();
      // The factory-assignment state is internal (2026-09-25 audit): hidden
      // from the customer, but the order starts unassigned.
      expect(res.body.assignmentState).toBeUndefined();
      const stored = await prisma.cabinOrder.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(stored.assignmentState).toBe('NOT_STARTED');
      // Customer-safe: the factory price and platform markup are never returned.
      expect(res.body).not.toHaveProperty('manufacturerPrice');
      expect(res.body).not.toHaveProperty('platformMarkup');
      expect(res.body).not.toHaveProperty('chainSnapshot');
      expect(res.body.configSnapshot).not.toHaveProperty('commissionRate');

      // DB-verified order + frozen chain + design flipped to SUBMITTED.
      const order = await prisma.cabinOrder.findUnique({ where: { id: res.body.id } });
      expect(Number(order!.total)).toBe(PINNED_STANDARD.total);
      expect((order!.configSnapshot as any).baseAmount).toBe(PINNED_STANDARD.baseAmount);
      expect(Array.isArray(order!.chainSnapshot)).toBe(true);
      expect((order!.chainSnapshot as any[]).length).toBeGreaterThan(0);

      const updatedDesign = await prisma.cabinDesign.findUnique({ where: { id: design.id } });
      expect(updatedDesign!.status).toBe('SUBMITTED');
    });

    it('400: a design can only be submitted once', async () => {
      const design = await createDesignA();
      await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customerA))
        .send({})
        .expect(201);
      await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customerA))
        .send({})
        .expect(400);
    });

    it('400: a SUBMITTED design can no longer be edited or deleted', async () => {
      const design = await createDesignA();
      await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customerA))
        .send({})
        .expect(201);
      await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerA))
        .send({ widthMm: 1700 })
        .expect(400);
      await http()
        .delete(`${P}/cabin/designs/${design.id}`)
        .set(auth(customerA))
        .expect(400);
    });
  });

  // ---------------- GET /cabin/orders(/:id) + IDOR ----------------

  describe('GET /cabin/orders/:id (IDOR-scoped)', () => {
    it('404 IDOR: customer B cannot read customer A’s order', async () => {
      const design = await createDesignA();
      const order = (
        await http()
          .post(`${P}/cabin/designs/${design.id}/submit`)
          .set(auth(customerA))
          .send({})
          .expect(201)
      ).body;

      await http().get(`${P}/cabin/orders/${order.id}`).set(auth(customerB)).expect(404);
      const mine = await http().get(`${P}/cabin/orders/${order.id}`).set(auth(customerA)).expect(200);
      for (const key of ['manufacturerPrice', 'platformMarkup', 'chainSnapshot', 'commissionRate', 'commissionAmount']) {
        expect(mine.body).not.toHaveProperty(key);
      }

      // listMyOrders scoping
      const listB = await http().get(`${P}/cabin/orders`).set(auth(customerB)).expect(200);
      expect(listB.body.map((o: any) => o.id)).not.toContain(order.id);
    });

    it('404: unknown order id', async () => {
      await http().get(`${P}/cabin/orders/${NIL}`).set(auth(customerA)).expect(404);
    });

    it('does not name the manufacturer to the customer', async () => {
      const manufacturerCompanyName = 'Redacted Cabin Factory';
      const mfg = await seedPricedManufacturer(prisma, catalog, {
        trader: { companyName: manufacturerCompanyName },
      });

      const design = await createDesignA();
      const submitted = (
        await http()
          .post(`${P}/cabin/designs/${design.id}/submit`)
          .set(auth(customerA))
          .send({})
          .expect(201)
      ).body;
      const cabinOrderId = submitted.id;

      // Simulate the assignment chain having handed the job to a factory —
      // the field this test protects only carries data once an order is
      // actually assigned.
      await prisma.cabinOrder.update({
        where: { id: cabinOrderId },
        data: { manufacturerId: mfg.manufacturerId },
      });

      const res = await http()
        .get(`${P}/cabin/orders/${cabinOrderId}`)
        .set(auth(customerA))
        .expect(200);

      expect(res.body.manufacturer).toBeUndefined();
      expect(res.body.manufacturerId).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain(manufacturerCompanyName);
    });

    it('does not leak the internal assignment chain (manufacturer costs/scores) to the customer', async () => {
      const design = await createDesignA();
      const submitted = (
        await http()
          .post(`${P}/cabin/designs/${design.id}/submit`)
          .set(auth(customerA))
          .send({})
          .expect(201)
      ).body;

      // The persisted row still carries the full chain — every factory tried,
      // each with Montra's internal cost for that attempt — proving this is
      // hidden from the customer, not simply lost.
      const persisted = await prisma.cabinOrder.findUnique({ where: { id: submitted.id } });
      const chain = persisted!.chainSnapshot as any[];
      expect(Array.isArray(chain)).toBe(true);
      expect(chain.length).toBeGreaterThan(0);
      expect(chain[0].cost).toBe(PINNED_STANDARD.cost);

      // Neither the submit response nor a subsequent read carries the chain
      // itself, nor the internal cost figure it holds.
      expect(submitted.chainSnapshot).toBeUndefined();
      expect(JSON.stringify(submitted)).not.toContain(String(PINNED_STANDARD.cost));

      const res = await http()
        .get(`${P}/cabin/orders/${submitted.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.chainSnapshot).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain(String(PINNED_STANDARD.cost));

      // listMyOrders must hide it too.
      const list = await http().get(`${P}/cabin/orders`).set(auth(customerA)).expect(200);
      expect(JSON.stringify(list.body)).not.toContain(String(PINNED_STANDARD.cost));
      for (const o of list.body) expect(o.chainSnapshot).toBeUndefined();
    });
  });

  // ---------------- Pricing consistency (client estimate == service quote) ----------------

  describe('pricing consistency', () => {
    it('the draft estimate matches the public quote for the same design', async () => {
      const design = await createDesignA();
      expect(Number(design.estimatedPrice)).toBe(PINNED_STANDARD.total);

      const quote = await http()
        .post(`${P}/cabin/quote`)
        .send(validStandardDesignBody(catalog))
        .expect(201);
      expect(Number(quote.body.total)).toBe(Number(design.estimatedPrice));
    });

    it('the public quote never names a manufacturer', async () => {
      const quote = await http()
        .post(`${P}/cabin/quote`)
        .send(validStandardDesignBody(catalog))
        .expect(201);

      expect(quote.body).not.toHaveProperty('chain');
      expect(quote.body).not.toHaveProperty('platformMarkup');
      expect(JSON.stringify(quote.body)).not.toContain('Priced Cabin Co');
    });

    it('422 names the option no factory offers, so the customer knows what to change', async () => {
      const orphanGroup = await prisma.cabinOptionGroup.create({
        data: { code: 'LIGHTING', name: 'Lighting', pricingBasis: 'FLAT', isActive: true },
      });
      const orphanOption = await prisma.cabinOption.create({
        data: { groupId: orphanGroup.id, code: 'NEON', name: 'Neon Strip', isActive: true },
      });

      const res = await http()
        .post(`${P}/cabin/quote`)
        .send({
          ...validStandardDesignBody(catalog),
          optionIds: [...validStandardDesignBody(catalog).optionIds, orphanOption.id],
        })
        .expect(422);

      expect(res.body.message).toContain('Neon Strip');

      await prisma.cabinOption.delete({ where: { id: orphanOption.id } });
      await prisma.cabinOptionGroup.delete({ where: { id: orphanGroup.id } });
    });
  });
});
