import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  seedCabinManufacturer,
  SeededCabinManufacturer,
  validDesignBody,
  validQuoteBody,
  PINNED,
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
 * The submit flow re-quotes server-side (never trusts a client price) and
 * snapshots the breakdown onto the order.
 */
describe('Cabin client (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customerA: TestActor;
  let customerB: TestActor; // IDOR actor
  let admin: TestActor;
  let mfg: SeededCabinManufacturer;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    mfg = await seedCabinManufacturer(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Create a DRAFT design owned by customerA via the API. */
  const createDesignA = async (body = validDesignBody(mfg)) => {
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
    it('400: missing manufacturerId', async () => {
      const { manufacturerId, ...rest } = validDesignBody(mfg);
      await http().post(`${P}/cabin/designs`).set(auth(customerA)).send(rest).expect(400);
    });

    it('400: invalid manufacturer (non-cabin / unknown)', async () => {
      await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customerA))
        .send({ ...validDesignBody(mfg), manufacturerId: NIL })
        .expect(400);
    });

    it('creates a DRAFT owned by the caller with a server-side estimate', async () => {
      const design = await createDesignA();
      expect(design.userId).toBe(customerA.id);
      expect(design.status).toBe('DRAFT');
      // estimate == the authoritative quote total
      expect(Number(design.estimatedPrice)).toBe(PINNED.total);

      const row = await prisma.cabinDesign.findUnique({ where: { id: design.id } });
      expect(row!.userId).toBe(customerA.id);
      expect(row!.status).toBe('DRAFT');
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
      expect(res.body.estimatedPrice).toBeGreaterThan(PINNED.total);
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
      expect(res.body.manufacturerId).toBe(mfg.manufacturerId);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.orderNumber).toMatch(/^CAB-\d{4}-\d+-[A-Z0-9]{9}$/);

      // Authoritative price snapshot — exactly the pinned quote.
      expect(Number(res.body.manufacturerPrice)).toBe(PINNED.manufacturerPrice);
      expect(Number(res.body.platformMarkup)).toBe(PINNED.platformMarkup);
      expect(Number(res.body.total)).toBe(PINNED.total);
      expect(Number(res.body.commissionRate)).toBe(PINNED.commissionRate);

      // DB-verified order + snapshot + design flipped to SUBMITTED.
      const order = await prisma.cabinOrder.findUnique({ where: { id: res.body.id } });
      expect(Number(order!.manufacturerPrice)).toBe(PINNED.manufacturerPrice);
      expect(Number(order!.total)).toBe(PINNED.total);
      expect((order!.configSnapshot as any).breakdown).toEqual(PINNED.breakdown);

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
      await http().get(`${P}/cabin/orders/${order.id}`).set(auth(customerA)).expect(200);

      // listMyOrders scoping
      const listB = await http().get(`${P}/cabin/orders`).set(auth(customerB)).expect(200);
      expect(listB.body.map((o: any) => o.id)).not.toContain(order.id);
    });

    it('404: unknown order id', async () => {
      await http().get(`${P}/cabin/orders/${NIL}`).set(auth(customerA)).expect(404);
    });
  });

  // ---------------- Pricing consistency (client estimate == service quote) ----------------

  describe('pricing consistency', () => {
    it('the design estimate equals the unit-tested pricing service number', async () => {
      // Mirror of CabinPricingService.quote for the pinned config — the same
      // number the public quote endpoint and the order snapshot use.
      const design = await createDesignA(validDesignBody(mfg));
      expect(Number(design.estimatedPrice)).toBe(PINNED.total);

      // And the public quote endpoint agrees byte-for-byte.
      const quote = await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .send(validQuoteBody(mfg))
        .expect(201);
      expect(Number(quote.body.total)).toBe(Number(design.estimatedPrice));
    });
  });
});
