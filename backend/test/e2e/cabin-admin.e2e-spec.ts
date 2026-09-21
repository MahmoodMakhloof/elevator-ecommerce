import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedCabinManufacturer, SeededCabinManufacturer } from '../helpers/cabin.fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Admin oversight of cabin manufacturers + all cabin orders
 * (src/cabin/cabin-admin.controller.ts, @Controller('admin/cabin'),
 * @Roles('ADMIN')). READ-ONLY: this controller exposes NO pricing/materials
 * CRUD (catalog + pricing CRUD live on the manufacturer dashboard) and NO
 * manufacturer assignment — orders are bound to their manufacturer at submit.
 *
 *   GET /admin/cabin/manufacturers
 *   GET /admin/cabin/orders            (?manufacturerId, ?status filters)
 *   GET /admin/cabin/orders/:id
 */
describe('Cabin admin (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let mfgA: SeededCabinManufacturer;
  let mfgB: SeededCabinManufacturer;
  let orderAId: string;
  let orderBId: string;

  /** Seed a CabinOrder directly for `mfg` (no HTTP needed for admin reads). */
  const seedOrder = async (
    mfg: SeededCabinManufacturer,
    overrides: Record<string, any> = {},
  ) => {
    const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const design = await prisma.cabinDesign.create({
      data: {
        userId: customer.id,
        manufacturerId: mfg.manufacturerId,
        widthMm: 1500,
        depthMm: 1000,
        heightMm: 2000,
        doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
        status: 'SUBMITTED',
      },
    });
    return prisma.cabinOrder.create({
      data: {
        orderNumber: `CAB-TEST-${n}`,
        cabinDesignId: design.id,
        userId: customer.id,
        manufacturerId: mfg.manufacturerId,
        status: 'PENDING',
        paymentStatus: 'PENDING',
        manufacturerPrice: 21350,
        platformMarkup: 533.75,
        total: 21883.75,
        currency: 'EGP',
        configSnapshot: {},
        ...overrides,
      },
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    mfgA = await seedCabinManufacturer(prisma, { companyName: 'Alpha Cabins' });
    mfgB = await seedCabinManufacturer(prisma, { companyName: 'Beta Cabins' });
    orderAId = (await seedOrder(mfgA, { status: 'PENDING' })).id;
    orderBId = (await seedOrder(mfgB, { status: 'DELIVERED' })).id;
  });

  afterAll(async () => {
    await app.close();
  });

  // Force a fresh TCP connection per request. This admin suite fires many tiny,
  // fast GETs back-to-back; without this, supertest can reuse a keep-alive
  // socket the server has just closed and intermittently throw ECONNRESET
  // ("socket hang up"). Connection:close sidesteps the keep-alive race —
  // there is no endpoint bug here (the same reads pass in isolation).
  const http = () => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set('Connection', 'close'),
  });

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/admin/cabin/manufacturers`],
      ['get', `${P}/admin/cabin/orders`],
      ['get', `${P}/admin/cabin/orders/${NIL}`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await http().get(url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await http().get(url).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as CABIN_MANUFACTURER', async (method, url) => {
      const mfgActor = await createActor(app, 'CABIN_MANUFACTURER');
      await http().get(url).set(auth(mfgActor)).expect(403);
    });
  });

  // ---------------- GET /admin/cabin/manufacturers ----------------

  describe('GET /admin/cabin/manufacturers', () => {
    it('lists cabin manufacturers', async () => {
      const res = await http()
        .get(`${P}/admin/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((m: any) => m.id);
      expect(ids).toContain(mfgA.manufacturerId);
      expect(ids).toContain(mfgB.manufacturerId);
    });
  });

  // ---------------- GET /admin/cabin/orders (+ filters) ----------------

  describe('GET /admin/cabin/orders', () => {
    it('lists ALL cabin orders across manufacturers (no scoping)', async () => {
      const res = await http().get(`${P}/admin/cabin/orders`).set(auth(admin)).expect(200);
      const ids = res.body.map((o: any) => o.id);
      expect(ids).toContain(orderAId);
      expect(ids).toContain(orderBId);
    });

    it('filters by manufacturerId', async () => {
      const res = await http()
        .get(`${P}/admin/cabin/orders?manufacturerId=${mfgA.manufacturerId}`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((o: any) => o.id);
      expect(ids).toContain(orderAId);
      expect(ids).not.toContain(orderBId);
    });

    it('filters by status', async () => {
      const res = await http()
        .get(`${P}/admin/cabin/orders?status=DELIVERED`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((o: any) => o.id);
      expect(ids).toContain(orderBId); // DELIVERED
      expect(ids).not.toContain(orderAId); // PENDING
    });
  });

  // ---------------- GET /admin/cabin/orders/:id ----------------

  describe('GET /admin/cabin/orders/:id', () => {
    it('400: id not a UUID', async () => {
      await http().get(`${P}/admin/cabin/orders/not-a-uuid`).set(auth(admin)).expect(400);
    });

    it('404: unknown order', async () => {
      await http().get(`${P}/admin/cabin/orders/${NIL}`).set(auth(admin)).expect(404);
    });

    it('admin can read ANY manufacturer’s order (no IDOR scoping)', async () => {
      const a = await http()
        .get(`${P}/admin/cabin/orders/${orderAId}`)
        .set(auth(admin))
        .expect(200);
      expect(a.body.id).toBe(orderAId);
      expect(a.body.manufacturer.id).toBe(mfgA.manufacturerId);

      const b = await http()
        .get(`${P}/admin/cabin/orders/${orderBId}`)
        .set(auth(admin))
        .expect(200);
      expect(b.body.id).toBe(orderBId);
    });
  });

  // ---------------- Manufacturer management ----------------

  describe('manufacturer management', () => {
    const send = (method: 'post' | 'patch' | 'delete', url: string) =>
      request(app.getHttpServer())[method](url).set('Connection', 'close');

    it('lists factories that the customer-eligibility filter hides (2026-09-21: that filter now sits behind GET /cabin/manufacturers, admin-only)', async () => {
      const hidden = await seedCabinManufacturer(prisma, {
        companyName: 'Hidden Cabins',
        isVerified: false,
      });

      const adminList = await http()
        .get(`${P}/admin/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);
      // GET /cabin/manufacturers is admin-only now (2026-09-21 — was public),
      // but its eligibility filter (PUBLIC_MANUFACTURER_WHERE: active,
      // verified, priced) is unchanged — this is what a customer would have
      // seen, still asserted here, just as an admin caller.
      const filteredList = await http()
        .get(`${P}/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);

      expect(adminList.body.map((m: any) => m.id)).toContain(hidden.manufacturerId);
      expect(filteredList.body.map((m: any) => m.id)).not.toContain(hidden.manufacturerId);

      const row = adminList.body.find((m: any) => m.id === hidden.manufacturerId);
      expect(row.publiclyVisible).toBe(false);
      expect(row.visibilityBlockers).toContain('not verified');
    });

    it('creates a factory that stays hidden until verified and priced', async () => {
      const stamp = Date.now();
      const created = await send('post', `${P}/admin/cabin/manufacturers`)
        .set(auth(admin))
        .send({
          name: 'Factory Owner',
          email: `factory-${stamp}@test.local`,
          password: 'password123',
          phone: '01000000000',
          companyName: `Factory ${stamp}`,
        })
        .expect(201);

      expect(created.body.token).toBeUndefined();
      const id = created.body.traderProfile.id;

      await send('patch', `${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .send({ isVerified: true })
        .expect(200);

      // Verified but unpriced: still cannot quote, so still hidden.
      const beforePricing = await http()
        .get(`${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .expect(200);
      expect(beforePricing.body.publiclyVisible).toBe(false);
      expect(beforePricing.body.visibilityBlockers).toContain('no active pricing profile');

      await prisma.cabinPricingProfile.create({ data: { manufacturerId: id } });

      const afterPricing = await http()
        .get(`${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .expect(200);
      expect(afterPricing.body.publiclyVisible).toBe(true);

      const filteredList = await http()
        .get(`${P}/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);
      expect(filteredList.body.map((m: any) => m.id)).toContain(id);
    });

    it('deletes a factory with no orders, and refuses one with orders', async () => {
      const spare = await seedCabinManufacturer(prisma, { companyName: 'Spare Cabins' });

      await send('delete', `${P}/admin/cabin/manufacturers/${spare.manufacturerId}`)
        .set(auth(admin))
        .expect(200);
      await http()
        .get(`${P}/admin/cabin/manufacturers/${spare.manufacturerId}`)
        .set(auth(admin))
        .expect(404);

      const blocked = await send('delete', `${P}/admin/cabin/manufacturers/${mfgA.manufacturerId}`)
        .set(auth(admin))
        .expect(409);
      expect(String(blocked.body.message)).toMatch(/order/i);
    });

    it('404s for an id that is not a cabin manufacturer', async () => {
      await http().get(`${P}/admin/cabin/manufacturers/${NIL}`).set(auth(admin)).expect(404);
    });

    it('rejects non-admin callers on the write routes', async () => {
      await send('post', `${P}/admin/cabin/manufacturers`)
        .set(auth(customer))
        .send({})
        .expect(403);
      await send('post', `${P}/admin/cabin/manufacturers`).send({}).expect(401);
    });
  });
});
