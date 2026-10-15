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
import { seedCabinCatalogContent } from '../../prisma/seed-cabin-catalog-content';
import { seedCabinStudio } from '../../prisma/seed-cabin-studio';
import { seedCabinLibrary, LIBRARY } from '../../prisma/seed-cabin-library';
import { STUDIO_PRICING_BOUNDS } from '../../prisma/seed-cabin';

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

    // A cleared name is stored as null, never "" (POST and PATCH alike).
    const cleared = await http()
      .patch(`${P}/cabin/designs/${res.body.id}`)
      .set(auth(customer))
      .send({ name: '   ' })
      .expect(200);
    expect(cleared.body.name).toBeNull();
    const blank = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send({ ...validStandardDesignBody(catalog), name: '' })
      .expect(201);
    expect(blank.body.name).toBeNull();
  });

  it('two concurrent share requests hand out the same link', async () => {
    const created = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send(validStandardDesignBody(catalog))
      .expect(201);
    const [a, b] = await Promise.all([
      http().post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)),
      http().post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)),
    ]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.token).toBe(b.body.token);
    const row = await prisma.cabinDesign.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(row.shareToken).toBe(a.body.token);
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

  it('saves the fixtures layout, shares it, and rejects a malformed one', async () => {
    const layout = {
      handrail: { walls: ['BACK', 'LEFT'], heightMm: 900 },
      mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
      featurePanel: { wall: 'LEFT', offsetMm: 300, widthMm: 600, optionId: null, led: true },
      skirtingMm: 120,
    };
    const created = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send({ ...validStandardDesignBody(catalog), layout })
      .expect(201);
    expect(created.body.layout).toEqual(layout);
    const { body: share } = await http().post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)).expect(201);
    const pub = await http().get(`${P}/cabin/shared/${share.token}`).expect(200);
    expect(pub.body.layout).toEqual(layout);

    await http().post(`${P}/cabin/quote`).send({ ...validStandardDesignBody(catalog), layout }).expect(201);
    await http()
      .post(`${P}/cabin/quote`)
      .send({ ...validStandardDesignBody(catalog), layout: { ...layout, handrail: { walls: ['ROOF'], heightMm: 900 } } })
      .expect(400);
    await http()
      .post(`${P}/cabin/quote`)
      .send({ ...validStandardDesignBody(catalog), layout: { ...layout, skirtingMm: 900 } })
      .expect(400);
    await http()
      .post(`${P}/cabin/quote`)
      .send({ ...validStandardDesignBody(catalog), layout: { ...layout, handrail: { walls: ['BACK', 'BACK'], heightMm: 900 } } })
      .expect(400);
  });

  it('a null layout clears a saved placement back to Montra\'s default', async () => {
    const layout = { handrail: { walls: ['BACK'], heightMm: 900 }, mirror: null, featurePanel: null, skirtingMm: 100 };
    const created = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send({ ...validStandardDesignBody(catalog), layout: null })
      .expect(201);
    expect(created.body.layout).toBeNull();

    await http().patch(`${P}/cabin/designs/${created.body.id}`).set(auth(customer)).send({ layout }).expect(200);
    const cleared = await http()
      .patch(`${P}/cabin/designs/${created.body.id}`)
      .set(auth(customer))
      .send({ layout: null })
      .expect(200);
    expect(cleared.body.layout).toBeNull();
    await http().post(`${P}/cabin/quote`).send({ ...validStandardDesignBody(catalog), layout: null }).expect(201);
  });

  it('refuses to order a layout that cannot be built, and orders once it is fixed', async () => {
    const mirror = { wall: 'BACK', offsetMm: 5000, widthMm: 700, bottomMm: 960, heightMm: 1000 };
    const layout = { handrail: { walls: [], heightMm: 900 }, mirror, featurePanel: null, skirtingMm: 100 };
    const { body: design } = await http()
      .post(`${P}/cabin/designs`)
      .set(auth(customer))
      .send({ ...validStandardDesignBody(catalog), layout })
      .expect(201);
    const off = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(422);
    expect(off.body.message).toMatch(/mirror does not fit/);

    // An unknown finish is refused when it is saved…
    const fakeFinish = { wall: 'LEFT', offsetMm: 300, widthMm: 400, optionId: '00000000-0000-4000-8000-000000000000', led: false };
    const refused = await http()
      .patch(`${P}/cabin/designs/${design.id}`)
      .set(auth(customer))
      .send({ layout: { ...layout, mirror: null, featurePanel: fakeFinish } })
      .expect(400);
    expect(refused.body.message).toMatch(/feature panel finish is not a wall finish/);
    // …and again at order time, for a draft saved before the check (or a finish retired since).
    await prisma.cabinDesign.update({
      where: { id: design.id },
      data: { layout: { ...layout, mirror: null, featurePanel: fakeFinish } as any },
    });
    const bad = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(422);
    expect(bad.body.message).toMatch(/not a wall finish/);

    await http().patch(`${P}/cabin/designs/${design.id}`).set(auth(customer)).send({ layout: null }).expect(200);
    await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(201);
  });

  it('an admin turns a share link into a reference design; others cannot', async () => {
    const admin = await createActor(app, 'ADMIN');
    const body = { ...validStandardDesignBody(catalog), name: 'Lobby idea', elevatorType: 'PASSENGER', ratedLoadKg: 630 };
    const created = await http().post(`${P}/cabin/designs`).set(auth(customer)).send(body).expect(201);
    const { body: share } = await http().post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)).expect(201);

    await http().post(`${P}/admin/cabin/models/from-shared/${share.token}`).set(auth(customer)).send({ code: 'REF_FROM_SHARE', name: 'X' }).expect(403);

    const res = await http()
      .post(`${P}/admin/cabin/models/from-shared/${share.token}`)
      .set(auth(admin))
      .send({ code: 'REF_FROM_SHARE', name: 'From a share', nameAr: 'من مشاركة', styleCode: 'MODERN', isFeatured: true })
      .expect(201);
    expect(res.body).toMatchObject({
      code: 'REF_FROM_SHARE',
      elevatorType: 'PASSENGER',
      ratedLoadKg: 630,
      widthMm: created.body.widthMm,
      styleCode: 'MODERN',
      isFeatured: true,
    });
    expect(res.body.modelOptions.map((o: any) => o.optionId).sort()).toEqual(body.optionIds.slice().sort());
    expect(JSON.stringify(res.body)).not.toContain(customer.email);
    expect(JSON.stringify(res.body)).not.toContain(customer.id);

    await http()
      .post(`${P}/admin/cabin/models/from-shared/${share.token}`)
      .set(auth(admin))
      .send({ code: 'REF_FROM_SHARE', name: 'Again' })
      .expect(409);
    await http().post(`${P}/admin/cabin/models/from-shared/not-a-token`).set(auth(admin)).send({ code: 'REF_BAD', name: 'X' }).expect(404);
    await http().post(`${P}/admin/cabin/models/from-shared/${share.token}`).set(auth(admin)).send({ code: 'bad code', name: 'X' }).expect(400);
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

/**
 * Task 4 (seed-cabin-studio.ts) regression coverage: the reference designs it
 * seeds must actually quote — every group renderSlot != NONE, every option
 * has an appearance, and (importantly) every new option it adds is priced for
 * at least one manufacturer, or a customer picking it would 422.
 *
 * Runs the real seed-cabin-catalog-content.ts + seed-cabin-studio.ts against a
 * dedicated manufacturer, in its own describe block so it does not share
 * state with the minimal 4-group fixture above. The manufacturer's pricing
 * profile bounds come from `STUDIO_PRICING_BOUNDS` (seed-cabin.ts, derived
 * from ELEVATOR_TYPES) — the SAME constant the real demo manufacturer is
 * seeded with — so a future narrowing of that derivation (or of an elevator
 * type's own limits) would fail this quote check, not just the real seed.
 */
describe('Cabin studio seed data (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    const user = await prisma.user.create({
      data: {
        email: 'studio-seed-mfg@test.local',
        password: 'not-a-real-hash',
        name: 'Studio Seed Manufacturer',
        role: 'CABIN_MANUFACTURER',
        isActive: true,
      },
    });
    const manufacturer = await prisma.traderProfile.create({
      data: {
        userId: user.id,
        companyName: 'Studio Seed Manufacturer Co',
        companySlug: 'studio-seed-manufacturer-co',
        isVerified: true,
        isActive: true,
        isCabinManufacturer: true,
      },
    });
    // Same bounds the real demo manufacturer (seed-cabin.ts) is seeded with —
    // derived from ELEVATOR_TYPES, not hand-picked here, so this check would
    // have caught the real bug: seed-cabin.ts's old hardcoded 900-2400mm depth
    // cap 422'd the featured FRT_INDUSTRIAL_PALLET design (F2000, depth 2700mm).
    await prisma.cabinPricingProfile.create({
      data: {
        manufacturerId: manufacturer.id,
        currency: 'EGP',
        basePrice: 10000,
        pricePerCubicMeter: 1000,
        pricePerExtraDoor: 500,
        leadTimeDays: 14,
        maxOpenOrders: 50,
        isActive: true,
        ...STUDIO_PRICING_BOUNDS,
      },
    });

    await seedCabinCatalogContent(prisma, { disconnect: false });
    await seedCabinStudio(prisma, { disconnect: false });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('every active option group renders onto a slot', async () => {
    const groups = await prisma.cabinOptionGroup.findMany({ where: { isActive: true } });
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.every((g: any) => g.renderSlot !== 'NONE')).toBe(true);
  });

  it('every active option carries an appearance colorHex', async () => {
    const options = await prisma.cabinOption.findMany({ where: { isActive: true } });
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((o: any) => !!(o.specs && (o.specs as any).colorHex))).toBe(true);
  });

  it('seeds at least 15 reference designs with an elevator type', async () => {
    const count = await prisma.cabinModel.count();
    expect(count).toBeGreaterThanOrEqual(15);
  });

  it('quotes every featured reference design without a 422 (new options are priced)', async () => {
    const featured = await prisma.cabinModel.findMany({
      where: { isFeatured: true },
      include: { modelOptions: true },
    });
    expect(featured.length).toBeGreaterThan(0);

    for (const model of featured as any[]) {
      const res = await http()
        .post(`${P}/cabin/quote`)
        .send({
          widthMm: model.widthMm,
          depthMm: model.depthMm,
          heightMm: model.heightMm,
          doorPlacements: model.defaultDoorPlacements,
          optionIds: model.modelOptions.map((o: any) => o.optionId),
          elevatorType: model.elevatorType,
        });
      expect(res.status).toBe(201);
    }
  });

  it("preserves an admin-added specs key across a seedCabinStudio re-run", async () => {
    const option = await prisma.cabinOption.findFirstOrThrow({
      where: { group: { code: 'WALL_MATERIAL' }, code: 'PAINTED_STEEL' },
    });
    const specsBefore = (option.specs as Record<string, unknown>) ?? {};
    expect(specsBefore.colorHex).toBeTruthy(); // sanity: appearance already merged

    await prisma.cabinOption.update({
      where: { id: option.id },
      data: { specs: { ...specsBefore, adminNote: 'do-not-remove' } },
    });

    await seedCabinStudio(prisma, { disconnect: false });

    const after = await prisma.cabinOption.findUniqueOrThrow({ where: { id: option.id } });
    const specsAfter = after.specs as Record<string, unknown>;
    expect(specsAfter.adminNote).toBe('do-not-remove');
    expect(specsAfter.colorHex).toBeTruthy(); // the merge itself still ran
  });

  it('a re-run leaves an admin-curated reference model exactly as the admin left it', async () => {
    const model = await prisma.cabinModel.findUniqueOrThrow({
      where: { code: 'PAX_MODERN_GRAPHITE' },
      include: { modelOptions: true },
    });
    expect(model.isFeatured).toBe(true); // sanity: seeded featured + active
    expect(model.isActive).toBe(true);
    const keptOption = model.modelOptions[0];

    // Admin deactivates, unfeatures, renames, resizes and trims its picks.
    await prisma.cabinModelOption.deleteMany({ where: { modelId: model.id, id: { not: keptOption.id } } });
    await prisma.cabinModel.update({
      where: { id: model.id },
      data: {
        isActive: false,
        isFeatured: false,
        name: 'Admin name',
        nameAr: 'اسم المشرف',
        description: 'Admin copy',
        widthMm: model.widthMm - 100,
        styleCode: 'CLASSIC',
      },
    });
    const curated = await prisma.cabinModel.findUniqueOrThrow({ where: { id: model.id } });

    const summary = await seedCabinStudio(prisma, { disconnect: false });
    expect(summary.modelsCreated).toBe(0);

    const after = await prisma.cabinModel.findUniqueOrThrow({
      where: { id: model.id },
      include: { modelOptions: true },
    });
    const { updatedAt: _a, modelOptions, ...afterFields } = after as any;
    const { updatedAt: _b, ...curatedFields } = curated as any;
    expect(afterFields).toEqual(curatedFields);
    expect(modelOptions.map((o: any) => o.id)).toEqual([keptOption.id]);
  });

  it('a re-run only fills a null styleCode / ratedLoadKg on an existing reference model', async () => {
    const model = await prisma.cabinModel.findUniqueOrThrow({ where: { code: 'BED_CARE_STANDARD' } });
    await prisma.cabinModel.update({
      where: { id: model.id },
      data: { styleCode: null, ratedLoadKg: null, isActive: false },
    });
    await seedCabinStudio(prisma, { disconnect: false });
    const after = await prisma.cabinModel.findUniqueOrThrow({ where: { id: model.id } });
    expect(after.styleCode).toBe(model.styleCode);
    expect(after.ratedLoadKg).toBe(model.ratedLoadKg);
    expect(after.isActive).toBe(false);
  });
});

/**
 * The materials & references library (prisma/seed-cabin-library.ts): it runs on
 * top of the studio seed, every option it adds is priced, every reference it
 * adds quotes, and a re-run changes nothing an admin curated.
 */
describe('Cabin library seed data (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    const user = await prisma.user.create({
      data: { email: 'library-mfg@test.local', password: 'x', name: 'Library Manufacturer', role: 'CABIN_MANUFACTURER', isActive: true },
    });
    const manufacturer = await prisma.traderProfile.create({
      data: {
        userId: user.id,
        companyName: 'Library Manufacturer Co',
        companySlug: 'library-manufacturer-co',
        isVerified: true,
        isActive: true,
        isCabinManufacturer: true,
      },
    });
    await prisma.cabinPricingProfile.create({
      data: {
        manufacturerId: manufacturer.id,
        currency: 'EGP',
        basePrice: 10000,
        pricePerCubicMeter: 1000,
        pricePerExtraDoor: 500,
        leadTimeDays: 14,
        maxOpenOrders: 50,
        isActive: true,
        ...STUDIO_PRICING_BOUNDS,
      },
    });
    await seedCabinCatalogContent(prisma, { disconnect: false });
    await seedCabinStudio(prisma, { disconnect: false });
    await seedCabinLibrary(prisma, { disconnect: false });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('adds every library option with a generated look, and prices each one', async () => {
    const codes = LIBRARY.NEW_OPTIONS.map((o) => o.code);
    const options = await prisma.cabinOption.findMany({ where: { code: { in: codes } }, include: { manufacturerPrices: true } as any });
    expect(options).toHaveLength(codes.length);
    for (const o of options as any[]) {
      expect({ code: o.code, category: !!o.specs.category, generated: !!o.specs.procedural?.family, priced: o.manufacturerPrices.length > 0 }).toEqual({
        code: o.code,
        category: true,
        generated: true,
        priced: true,
      });
    }
    expect(options.filter((o: any) => o.specs.ceilingPattern).length).toBe(24);
  });

  it('upgrades the standard finishes and drops the shared stock photos', async () => {
    const carrara = await prisma.cabinOption.findFirstOrThrow({ where: { code: 'CARRARA_MARBLE' } });
    const specs = carrara.specs as any;
    expect(specs.procedural.family).toBe('MARBLE');
    expect(specs.textureUrl).toBeUndefined();
  });

  it('quotes every library reference design', async () => {
    const refs = await prisma.cabinModel.findMany({
      where: { code: { in: LIBRARY.REFERENCES.map((r) => r.code) } },
      include: { modelOptions: true },
    });
    expect(refs).toHaveLength(LIBRARY.REFERENCES.length);
    for (const model of refs as any[]) {
      const res = await http().post(`${P}/cabin/quote`).send({
        widthMm: model.widthMm,
        depthMm: model.depthMm,
        heightMm: model.heightMm,
        doorPlacements: model.defaultDoorPlacements,
        optionIds: model.modelOptions.map((o: any) => o.optionId),
        elevatorType: model.elevatorType,
      });
      expect({ code: model.code, status: res.status, error: res.status === 201 ? null : res.body }).toEqual({
        code: model.code,
        status: 201,
        error: null,
      });
    }
  });

  it('a re-run keeps admin edits: names, uploaded photos, looks, prices and curated references', async () => {
    const option = await prisma.cabinOption.findFirstOrThrow({ where: { code: 'FLR_CALACATTA' } });
    const edited = { ...(option.specs as any), colorHex: '#123456', tileMm: 1200, textureUrl: 'https://cdn.example/calacatta.webp' };
    await prisma.cabinOption.update({ where: { id: option.id }, data: { name: 'Admin name', specs: edited } });
    const carrara = await prisma.cabinOption.findFirstOrThrow({ where: { code: 'CARRARA_MARBLE' } });
    const carraraLook = { ...(carrara.specs as any), procedural: { ...(carrara.specs as any).procedural, seed: 999 } };
    await prisma.cabinOption.update({ where: { id: carrara.id }, data: { specs: carraraLook } });
    const price = await prisma.cabinManufacturerOptionPrice.findFirstOrThrow({ where: { optionId: option.id } });
    await prisma.cabinManufacturerOptionPrice.update({ where: { id: price.id }, data: { price: 4321 } });
    const ref = await prisma.cabinModel.findUniqueOrThrow({ where: { code: 'PAX_ISLAMIC_GOLD' } });
    await prisma.cabinModel.update({ where: { id: ref.id }, data: { isActive: false, name: 'Curated' } });

    const summary = await seedCabinLibrary(prisma, { disconnect: false });
    expect(summary.optionsCreated).toBe(0);
    expect(summary.pricesCreated).toBe(0);
    expect(summary.referencesCreated).toBe(0);

    const after = await prisma.cabinOption.findUniqueOrThrow({ where: { id: option.id } });
    expect(after.name).toBe('Admin name');
    expect(after.specs).toEqual(edited);
    expect((await prisma.cabinOption.findUniqueOrThrow({ where: { id: carrara.id } })).specs).toEqual(carraraLook);
    expect(Number((await prisma.cabinManufacturerOptionPrice.findUniqueOrThrow({ where: { id: price.id } })).price)).toBe(4321);
    const refAfter = await prisma.cabinModel.findUniqueOrThrow({ where: { id: ref.id } });
    expect(refAfter.isActive).toBe(false);
    expect(refAfter.name).toBe('Curated');
  });

  it('re-running the catalog-content seeder no longer deletes library finishes', async () => {
    const before = await prisma.cabinOption.count({ where: { code: { in: LIBRARY.NEW_OPTIONS.map((o) => o.code) } } });
    await seedCabinCatalogContent(prisma, { disconnect: false });
    const after = await prisma.cabinOption.count({ where: { code: { in: LIBRARY.NEW_OPTIONS.map((o) => o.code) } } });
    expect(after).toBe(before);
  });
});
