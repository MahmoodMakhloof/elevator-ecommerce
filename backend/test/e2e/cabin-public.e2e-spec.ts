import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  seedCabinManufacturer,
  SeededCabinManufacturer,
  validQuoteBody,
} from '../helpers/cabin.fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Public Design-Your-Cabin endpoints (src/cabin/cabin-public.controller.ts,
 * @Controller('cabin')).
 *
 *   GET  /cabin/manufacturers               (admin only, 2026-09-21 — was public)
 *   GET  /cabin/manufacturers/:id           (admin only, 2026-09-21 — was public)
 *   GET  /cabin/manufacturers/:id/catalog   (admin only, 2026-09-22 — was public)
 *   POST /cabin/manufacturers/:id/quote     (admin only, 2026-09-25 — was public)
 *
 * The GET-manufacturer routes returned the manufacturer's full identity
 * (companyName, logo, city, governorate) to anyone, unauthenticated — the
 * same disintermediation leak Task 1 closed on GET /traders. Locked to
 * ADMIN the same way (see supplier-anonymity.e2e-spec.ts). The catalog
 * route embeds that same identity block beside the materials, so it was
 * locked down with them (2026-09-22). The quote route carries no identity but
 * returns manufacturerPrice/platformMarkup/commissionRate, so it followed
 * (2026-09-25). We seed minimal Cabin* rows via prisma directly (NOT
 * the full seed-cabin.ts).
 */
describe('Cabin public (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let mfg: SeededCabinManufacturer;
  let inactiveMfgId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    mfg = await seedCabinManufacturer(prisma, { companyName: 'Cairo Cabins' });

    // An inactive (or non-cabin) manufacturer must be invisible to the public.
    const inactive = await seedCabinManufacturer(prisma, {
      companyName: 'Hidden Cabins',
      isActive: false,
    });
    inactiveMfgId = inactive.manufacturerId;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- GET /cabin/manufacturers* (admin only, 2026-09-21) ----------------

  describe('GET /cabin/manufacturers', () => {
    it('401: rejects an anonymous listing (used to be public)', async () => {
      await http().get(`${P}/cabin/manufacturers`).expect(401);
    });

    it('403: rejects a customer listing', async () => {
      await http().get(`${P}/cabin/manufacturers`).set(auth(customer)).expect(403);
    });

    it('200: admin lists active cabin manufacturers', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      const ids = res.body.map((m: any) => m.id);
      expect(ids).toContain(mfg.manufacturerId);
      // Inactive manufacturer hidden
      expect(ids).not.toContain(inactiveMfgId);
      const me = res.body.find((m: any) => m.id === mfg.manufacturerId);
      expect(me.companyName).toBe('Cairo Cabins');
      expect(me.cabinPricingProfile).toBeTruthy();
    });
  });

  describe('GET /cabin/manufacturers/:id', () => {
    it('401: rejects an anonymous read (used to be public)', async () => {
      await http().get(`${P}/cabin/manufacturers/${mfg.manufacturerId}`).expect(401);
    });

    it('403: rejects a customer read', async () => {
      await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}`)
        .set(auth(customer))
        .expect(403);
    });

    it('400: id not a UUID', async () => {
      await http()
        .get(`${P}/cabin/manufacturers/not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });

    it('404: unknown / inactive manufacturer', async () => {
      await http().get(`${P}/cabin/manufacturers/${NIL}`).set(auth(admin)).expect(404);
      await http()
        .get(`${P}/cabin/manufacturers/${inactiveMfgId}`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: admin gets the manufacturer with its pricing profile', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(mfg.manufacturerId);
      expect(res.body.cabinPricingProfile.basePrice).toBe(10000);
    });
  });

  describe('GET /cabin/manufacturers/:id/catalog', () => {
    it('401: anonymous — the response embeds the manufacturer identity block', async () => {
      await http().get(`${P}/cabin/manufacturers/${mfg.manufacturerId}/catalog`).expect(401);
    });

    it('403: a customer may not read it', async () => {
      await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}/catalog`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: unknown manufacturer', async () => {
      await http().get(`${P}/cabin/manufacturers/${NIL}/catalog`).set(auth(admin)).expect(404);
    });

    it('reads materials/floors/door-styles lists for admin', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}/catalog`)
        .set(auth(admin))
        .expect(200);

      // Wall vs ceiling split
      expect(res.body.wallMaterials.map((m: any) => m.id)).toContain(mfg.wallMaterialId);
      expect(res.body.ceilingMaterials.map((m: any) => m.id)).toContain(mfg.ceilingMaterialId);
      // Floors
      expect(res.body.floorOptions.map((f: any) => f.id)).toContain(mfg.floorOptionId);
      // Door styles
      expect(res.body.doorStyles.map((d: any) => d.id)).toContain(mfg.doorStyleId);
      // Pricing
      expect(res.body.pricing.basePrice).toBe(10000);
      // Inactive rows excluded
      expect(res.body.wallMaterials.map((m: any) => m.id)).not.toContain(
        mfg.inactiveMaterialId,
      );
    });
  });

  // ---------------- POST /cabin/manufacturers/:id/quote ----------------

  describe('POST /cabin/manufacturers/:id/quote', () => {
    it('401 without a token (the internal cost split is admin-only)', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .send(validQuoteBody(mfg))
        .expect(401);
    });

    it('403 for a customer', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .set(auth(customer))
        .send(validQuoteBody(mfg))
        .expect(403);
    });

    it('400: id not a UUID', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/not-a-uuid/quote`)
        .set(auth(admin))
        .send(validQuoteBody(mfg))
        .expect(400);
    });

    it('400: invalid body (doorPlacements not an array)', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .set(auth(admin))
        .send({ ...validQuoteBody(mfg), doorPlacements: 'nope' })
        .expect(400);
    });

    it('404: unknown manufacturer', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${NIL}/quote`)
        .set(auth(admin))
        .send(validQuoteBody(mfg))
        .expect(404);
    });

    it('400: dimensions out of the manufacturer bounds', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .set(auth(admin))
        .send({ ...validQuoteBody(mfg), widthMm: 100 })
        .expect(400);
    });

    it('returns the authoritative price to an admin — exact pinned number', async () => {
      const res = await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .set(auth(admin))
        .send(validQuoteBody(mfg))
        .expect(201);

      // See cabin.fixtures: 1500x1000x2000, 1 door, commission 4%.
      expect(res.body.manufacturerPrice).toBe(21350);
      expect(res.body.commissionRate).toBe(4);
      expect(res.body.platformMarkup).toBe(854);
      expect(res.body.total).toBe(22204);
      expect(res.body.currency).toBe('EGP');
      expect(res.body.breakdown).toEqual({
        base: 13000,
        wall: 6000,
        ceiling: 950,
        floor: 1200,
        doors: 200,
      });
    });

    it('rejects a selection that belongs to a different manufacturer (anti-tamper)', async () => {
      const other = await seedCabinManufacturer(prisma, { companyName: 'Other Cabins' });
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .set(auth(admin))
        .send({ ...validQuoteBody(mfg), wallMaterialId: other.wallMaterialId })
        .expect(400);
    });
  });
});
