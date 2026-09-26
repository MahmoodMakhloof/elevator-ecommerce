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
} from '../helpers/cabin.fixtures';

const P = '/api/v1';

/**
 * Montra Cabin Studio — elevator-type-aware quote/design fields
 * (src/cabin/elevator-types.ts, cabin-public.controller.ts, cabin-designs.service.ts).
 *
 * Covers: GET /cabin/elevator-types, the elevatorType/ratedLoadKg/opening fields on
 * quote + design bodies, the 422 designProblem message, and GET /cabin/models
 * type/style filtering.
 *
 * NOTE on fixtures: `validStandardDesignBody` (seedStandardCatalog +
 * seedPricedManufacturer) is what the public /cabin/quote and /cabin/designs
 * endpoints actually validate against (optionIds against the standard
 * catalog) — `validQuoteBody`/`seedCabinManufacturer` build the legacy
 * per-manufacturer body (wallMaterialId etc.) for the admin-only
 * /cabin/manufacturers/:id/quote route and don't fit CabinMarketQuoteDto.
 */
describe('Cabin studio (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let catalog: SeededStandardCatalog;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    catalog = await seedStandardCatalog(prisma);
    await seedPricedManufacturer(prisma, catalog);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('GET /cabin/elevator-types lists the four types', async () => {
    const res = await http().get(`${P}/cabin/elevator-types`).expect(200);
    expect(res.body.map((t: any) => t.code)).toEqual(['PASSENGER', 'BED', 'FREIGHT', 'HOME']);
  });

  it('quotes an old payload with no type as PASSENGER', async () => {
    await http().post(`${P}/cabin/quote`).send(validStandardDesignBody(catalog)).expect(201);
  });

  it('422s a HOME design wider than a home lift allows, naming width', async () => {
    const body = { ...validStandardDesignBody(catalog), elevatorType: 'HOME', widthMm: 2000 };
    const res = await http().post(`${P}/cabin/quote`).send(body).expect(422);
    expect(res.body.message).toMatch(/width/i);
  });

  it('accepts door opening + height and saves type, load and name on a design', async () => {
    const body: any = {
      ...validStandardDesignBody(catalog),
      elevatorType: 'PASSENGER',
      ratedLoadKg: 630,
      name: 'Tower A',
    };
    // Door leaf height must clear DOOR_HEADROOM_MM (100mm) under the 2100mm
    // cabin ceiling this fixture uses, so 2000 (not the cabin's own 2100) is
    // the tallest door that still validates.
    body.doorPlacements = body.doorPlacements.map((d: any) => ({
      ...d,
      opening: 'SIDE_2',
      heightMm: 2000,
    }));
    const res = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send(body)
      .expect(201);
    expect(res.body).toMatchObject({ elevatorType: 'PASSENGER', ratedLoadKg: 630, name: 'Tower A' });
    expect(res.body.doorPlacements[0].opening).toBe('SIDE_2');

    const upd = await http()
      .patch(`${P}/cabin/designs/${res.body.id}`)
      .set(auth(customer))
      .send({ name: 'Tower B' })
      .expect(200);
    expect(upd.body.name).toBe('Tower B');
  });

  it('filters models by type and style', async () => {
    await prisma.cabinModel.create({
      data: {
        code: 'T_BED',
        name: 'Bed',
        widthMm: 1200,
        depthMm: 2300,
        heightMm: 2300,
        defaultDoorPlacements: [],
        elevatorType: 'BED',
        styleCode: 'HEALTHCARE',
      },
    });
    const res = await http().get(`${P}/cabin/models?type=BED&style=HEALTHCARE`).expect(200);
    expect(res.body.every((m: any) => m.elevatorType === 'BED')).toBe(true);
    expect(res.body.some((m: any) => m.code === 'T_BED')).toBe(true);
  });

  // ── Share links (Task 3: src/cabin/cabin-share.ts) ──

  it('shares, fetches publicly without owner/price, and revokes', async () => {
    const created = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send({ ...validStandardDesignBody(catalog), name: 'Share me' })
      .expect(201);
    const s1 = await http()
      .post(`${P}/cabin/designs/${created.body.id}/share`)
      .set(auth(customer))
      .expect(201);
    const s2 = await http()
      .post(`${P}/cabin/designs/${created.body.id}/share`)
      .set(auth(customer))
      .expect(201);
    expect(s2.body.token).toBe(s1.body.token);

    const pub = await http().get(`${P}/cabin/shared/${s1.body.token}`).expect(200);
    expect(pub.body.name).toBe('Share me');
    for (const k of ['userId', 'user', 'estimatedPrice', 'manufacturerId', 'shareToken', 'id']) {
      expect(pub.body).not.toHaveProperty(k);
    }

    await http()
      .delete(`${P}/cabin/designs/${created.body.id}/share`)
      .set(auth(customer))
      .expect(200);
    await http().get(`${P}/cabin/shared/${s1.body.token}`).expect(404);
  });

  it("another customer cannot share someone else's design", async () => {
    const created = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send(validStandardDesignBody(catalog))
      .expect(201);
    const other = await createActor(app, 'CUSTOMER');
    await http()
      .post(`${P}/cabin/designs/${created.body.id}/share`)
      .set(auth(other))
      .expect(404);
  });

  it('404s on a malformed token', async () => {
    await http().get(`${P}/cabin/shared/not-a-token`).expect(404);
  });
});
