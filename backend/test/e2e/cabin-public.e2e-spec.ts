import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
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
 * @Controller('cabin'), NO auth guards).
 *
 *   GET  /cabin/manufacturers
 *   GET  /cabin/manufacturers/:id
 *   GET  /cabin/manufacturers/:id/catalog   (materials/floors/door-styles lists)
 *   POST /cabin/manufacturers/:id/quote     (authoritative price)
 *
 * Catalog/quote require NO token. We seed minimal Cabin* rows via prisma
 * directly (NOT the full seed-cabin.ts).
 */
describe('Cabin public (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let mfg: SeededCabinManufacturer;
  let inactiveMfgId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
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

  // ---------------- No-auth reads ----------------

  describe('GET /cabin/manufacturers', () => {
    it('lists active cabin manufacturers WITHOUT a token', async () => {
      const res = await http().get(`${P}/cabin/manufacturers`).expect(200);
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
    it('400: id not a UUID', async () => {
      await http().get(`${P}/cabin/manufacturers/not-a-uuid`).expect(400);
    });

    it('404: unknown / inactive manufacturer', async () => {
      await http().get(`${P}/cabin/manufacturers/${NIL}`).expect(404);
      await http().get(`${P}/cabin/manufacturers/${inactiveMfgId}`).expect(404);
    });

    it('returns the manufacturer with its pricing profile (no token)', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}`)
        .expect(200);
      expect(res.body.id).toBe(mfg.manufacturerId);
      expect(res.body.cabinPricingProfile.basePrice).toBe(10000);
    });
  });

  describe('GET /cabin/manufacturers/:id/catalog', () => {
    it('404: unknown manufacturer', async () => {
      await http().get(`${P}/cabin/manufacturers/${NIL}/catalog`).expect(404);
    });

    it('reads materials/floors/door-styles lists WITHOUT a token', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturers/${mfg.manufacturerId}/catalog`)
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
    it('400: id not a UUID', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/not-a-uuid/quote`)
        .send(validQuoteBody(mfg))
        .expect(400);
    });

    it('400: invalid body (doorPlacements not an array)', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .send({ ...validQuoteBody(mfg), doorPlacements: 'nope' })
        .expect(400);
    });

    it('404: unknown manufacturer', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${NIL}/quote`)
        .send(validQuoteBody(mfg))
        .expect(404);
    });

    it('400: dimensions out of the manufacturer bounds', async () => {
      await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .send({ ...validQuoteBody(mfg), widthMm: 100 })
        .expect(400);
    });

    it('returns the authoritative price (no token) — exact pinned number', async () => {
      const res = await http()
        .post(`${P}/cabin/manufacturers/${mfg.manufacturerId}/quote`)
        .send(validQuoteBody(mfg))
        .expect(201);

      // See cabin.fixtures: 1500x1000x2000, 1 door, commission 2.5%.
      expect(res.body.manufacturerPrice).toBe(21350);
      expect(res.body.commissionRate).toBe(2.5);
      expect(res.body.platformMarkup).toBe(533.75);
      expect(res.body.total).toBe(21883.75);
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
        .send({ ...validQuoteBody(mfg), wallMaterialId: other.wallMaterialId })
        .expect(400);
    });
  });
});
