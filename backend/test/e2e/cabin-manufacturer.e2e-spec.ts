import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  SeededCabinManufacturer,
  SeededStandardCatalog,
  seedStandardCatalog,
  PINNED,
  PINNED_STANDARD,
  DEFAULT_PRICE_BOOK,
  validStandardDesignBody,
} from '../helpers/cabin.fixtures';
import { toNumber } from '../../src/common/money.util';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Cabin manufacturer dashboard (src/cabin/cabin-manufacturer.controller.ts,
 * @Controller('cabin/manufacturer'), @Roles('CABIN_MANUFACTURER')).
 *
 * Catalog CRUD (materials/floors/door-styles), pricing profile (GET/PUT),
 * incoming orders (list/get/status). Everything is scoped to the caller's
 * own TraderProfile id, resolved from the JWT — so a manufacturer can only
 * see/mutate their own catalog and only the orders assigned to them.
 *
 * Status machine (cabin-orders.service): PENDING -> CONFIRMED -> SHIPPED ->
 * DELIVERED (terminal); any non-terminal -> CANCELLED. DELIVERED settles a
 * COD order (paymentStatus PENDING -> PAID) and accrues commission.
 *
 * NOTE: cabin orders carry a mandatory deposit (default 40%) held in escrow by
 * the platform; manufacturing (PENDING -> CONFIRMED) is gated on the deposit
 * being CONFIRMED by an admin. The deposit escrow lifecycle itself is covered in
 * deposit-escrow.e2e-spec.ts — here makeOrderFor just confirms the deposit so the
 * status-machine assertions can proceed.
 */
describe('Cabin manufacturer (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let mfgA: SeededCabinManufacturer; // primary
  let mfgB: SeededCabinManufacturer; // IDOR / cross-manufacturer
  let mfgAActor: TestActor; // CABIN_MANUFACTURER whose profile IS mfgA
  let mfgBActor: TestActor;
  let customer: TestActor;
  let admin: TestActor;
  let catalog: SeededStandardCatalog;

  /**
   * Create a real CabinOrder for `mfg` by submitting a design as `customer`.
   * Returns the order row.
   */
  const makeOrderFor = async (
    mfg: SeededCabinManufacturer,
    actor: TestActor,
    designOverrides: Record<string, any> = {},
  ) => {
    const design = await prisma.cabinDesign.create({
      data: {
        userId: actor.id,
        widthMm: 1500,
        depthMm: 1000,
        heightMm: 2100, // PASSENGER minimum (elevator-types.ts) — matches PINNED_STANDARD
        doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
        status: 'DRAFT',
        ...designOverrides,
        selections: {
          create: [
            { groupId: catalog.groups.wall, optionId: catalog.options.wall },
            { groupId: catalog.groups.ceiling, optionId: catalog.options.ceiling },
            { groupId: catalog.groups.floor, optionId: catalog.options.floor },
            { groupId: catalog.groups.door, optionId: catalog.options.door },
          ],
        },
      },
    });
    const res = await request(app.getHttpServer())
      .post(`${P}/cabin/designs/${design.id}/submit`)
      .set(auth(actor))
      .send({})
      .expect(201);

    // A deposit must be confirmed before anyone is offered the work; confirming
    // it is what starts the assignment chain.
    await request(app.getHttpServer())
      .patch(`${P}/admin/cabin/orders/${res.body.id}/confirm-deposit`)
      .set(auth(admin))
      .expect(200);

    // Both fixtures price the catalog identically, so which of them the chain
    // offers first is a tie-break, not something a test should depend on. Assign
    // deliberately instead, through the admin rescue path.
    const assigned = await request(app.getHttpServer())
      .post(`${P}/admin/cabin/orders/${res.body.id}/assign`)
      .set(auth(admin))
      .send({ manufacturerId: mfg.manufacturerId, quotedCost: PINNED_STANDARD.cost })
      .expect(201);

    return assigned.body;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');

    // Two CABIN_MANUFACTURER actors; we attach a deterministic catalog to each
    // actor's own TraderProfile so the JWT->manufacturerId resolution lines up.
    catalog = await seedStandardCatalog(prisma);
    mfgAActor = await createActor(app, 'CABIN_MANUFACTURER');
    mfgBActor = await createActor(app, 'CABIN_MANUFACTURER');
    mfgA = await attachCatalog(prisma, mfgAActor.traderProfileId!, catalog);
    mfgB = await attachCatalog(prisma, mfgBActor.traderProfileId!, catalog);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/cabin/manufacturer/materials`],
      ['post', `${P}/cabin/manufacturer/materials`],
      ['get', `${P}/cabin/manufacturer/floors`],
      ['get', `${P}/cabin/manufacturer/door-styles`],
      ['get', `${P}/cabin/manufacturer/pricing`],
      ['put', `${P}/cabin/manufacturer/pricing`],
      ['get', `${P}/cabin/manufacturer/orders`],
      ['get', `${P}/cabin/manufacturer/orders/${NIL}`],
      ['patch', `${P}/cabin/manufacturer/orders/${NIL}/status`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as ADMIN', async (method, url) => {
      await (http() as any)[method](url).set(auth(admin)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as plain TRADER (non-cabin role)', async (method, url) => {
      const trader = await createActor(app, 'TRADER');
      await (http() as any)[method](url).set(auth(trader)).expect(403);
    });
  });

  // ---------------- Legacy per-factory catalog: reads only ----------------

  describe('legacy catalog (materials / floors / door styles) is read-only', () => {
    it('lists only the caller’s own materials', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturer/materials`)
        .set(auth(mfgAActor))
        .expect(200);
      const ids = res.body.map((m: any) => m.id);
      expect(ids).toContain(mfgA.wallMaterialId);
      expect(ids).not.toContain(mfgB.wallMaterialId); // cross-manufacturer isolation
    });

    it('floors and door styles still list', async () => {
      const floors = await http().get(`${P}/cabin/manufacturer/floors`).set(auth(mfgAActor)).expect(200);
      expect(floors.body.map((f: any) => f.id)).toContain(mfgA.floorOptionId);
      const doors = await http().get(`${P}/cabin/manufacturer/door-styles`).set(auth(mfgAActor)).expect(200);
      expect(doors.body.map((d: any) => d.id)).toContain(mfgA.doorStyleId);
    });

    const writes: Array<[string, string]> = [
      ['post', 'materials'],
      ['patch', 'materials/ID'],
      ['delete', 'materials/ID'],
      ['post', 'floors'],
      ['patch', 'floors/ID'],
      ['delete', 'floors/ID'],
      ['post', 'door-styles'],
      ['patch', 'door-styles/ID'],
      ['delete', 'door-styles/ID'],
    ];

    it.each(writes)('%s %s -> 410 Gone, nothing written', async (method, path) => {
      const url = `${P}/cabin/manufacturer/${path.replace('ID', mfgA.wallMaterialId)}`;
      const before = await prisma.cabinMaterial.count();
      await (http() as any)[method](url)
        .set(auth(mfgAActor))
        .send({ kind: 'WALL', name: 'Walnut', priceModifier: 1 })
        .expect(410);
      expect(await prisma.cabinMaterial.count()).toBe(before);
    });

    it('the material itself is untouched by a PATCH', async () => {
      await http()
        .patch(`${P}/cabin/manufacturer/materials/${mfgA.wallMaterialId}`)
        .set(auth(mfgAActor))
        .send({ priceModifier: 1 })
        .expect(410);
      expect(
        toNumber(
          (await prisma.cabinMaterial.findUnique({ where: { id: mfgA.wallMaterialId } }))!
            .priceModifier,
        ),
      ).toBe(1000);
    });
  });

  // ---------------- Pricing profile + price-moves-on-change ----------------

  describe('pricing profile', () => {
    it('GET returns the caller’s own profile', async () => {
      const res = await http()
        .get(`${P}/cabin/manufacturer/pricing`)
        .set(auth(mfgAActor))
        .expect(200);
      expect(res.body.manufacturerId).toBe(mfgA.manufacturerId);
      expect(res.body.basePrice).toBe(10000);
    });

    it('PUT changes the profile AND moves a subsequent client quote', async () => {
      // Use a fresh, isolated manufacturer so we don't disturb the shared mfgA
      // catalog that other tests depend on.
      const pmActor = await createActor(app, 'CABIN_MANUFACTURER');
      const pm = await attachCatalog(prisma, pmActor.traderProfileId!);

      // Baseline quote (admin-only legacy route) == pinned total.
      const before = await http()
        .post(`${P}/cabin/manufacturers/${pm.manufacturerId}/quote`)
        .set(auth(admin))
        .send(quoteBodyFor(pm))
        .expect(201);
      expect(before.body.total).toBe(PINNED.total); // 21883.75

      // Manufacturer raises basePrice 10000 -> 15000 via the dashboard.
      await http()
        .put(`${P}/cabin/manufacturer/pricing`)
        .set(auth(pmActor))
        .send({ basePrice: 15000 })
        .expect(200);

      // Re-price via the admin legacy route: manufacturerPrice = 21350 + 5000 = 26350,
      // markup = round2(26350 * 0.04) = 1054, total = 27404.
      const after = await http()
        .post(`${P}/cabin/manufacturers/${pm.manufacturerId}/quote`)
        .set(auth(admin))
        .send(quoteBodyFor(pm))
        .expect(201);
      expect(after.body.manufacturerPrice).toBe(26350);
      expect(after.body.platformMarkup).toBe(1054);
      expect(after.body.total).toBe(27404);
      expect(after.body.total).toBeGreaterThan(before.body.total);
    });
  });

  describe('pricing profile validation', () => {
    it('PUT accepts and persists maxOpenOrders (the portal sends it on every save)', async () => {
      const actor = await createActor(app, 'CABIN_MANUFACTURER');
      await attachCatalog(prisma, actor.traderProfileId!);
      const res = await http()
        .put(`${P}/cabin/manufacturer/pricing`)
        .set(auth(actor))
        .send({ basePrice: 12000, maxOpenOrders: 3, leadTimeDays: 20 })
        .expect(200);
      expect(res.body.maxOpenOrders).toBe(3);
      const row = await prisma.cabinPricingProfile.findUnique({
        where: { manufacturerId: actor.traderProfileId! },
      });
      expect(row!.maxOpenOrders).toBe(3);
    });

    it('400: maxOpenOrders below 1', async () => {
      await http()
        .put(`${P}/cabin/manufacturer/pricing`)
        .set(auth(mfgAActor))
        .send({ maxOpenOrders: 0 })
        .expect(400);
    });

    it('400: a minimum size above the maximum, including against the saved profile', async () => {
      await http()
        .put(`${P}/cabin/manufacturer/pricing`)
        .set(auth(mfgAActor))
        .send({ minWidthMm: 2000, maxWidthMm: 1000 })
        .expect(400);
      // Saved maxHeightMm is 3000; raising only the minimum past it is refused.
      await http()
        .put(`${P}/cabin/manufacturer/pricing`)
        .set(auth(mfgAActor))
        .send({ minHeightMm: 3500 })
        .expect(400);
    });
  });

  describe('price book validation', () => {
    it('400: an offered option priced at 0 (a blank field) is refused', async () => {
      await http()
        .put(`${P}/cabin/manufacturer/price-book`)
        .set(auth(mfgAActor))
        .send({ prices: [{ optionId: catalog.options.wall, price: 0, isOffered: true }] })
        .expect(400);
      const row = await prisma.cabinManufacturerOptionPrice.findUnique({
        where: {
          manufacturerId_optionId: {
            manufacturerId: mfgA.manufacturerId,
            optionId: catalog.options.wall,
          },
        },
      });
      expect(toNumber(row!.price)).toBe(DEFAULT_PRICE_BOOK.wall);
    });

    it('a positive price saves', async () => {
      await http()
        .put(`${P}/cabin/manufacturer/price-book`)
        .set(auth(mfgAActor))
        .send({ prices: [{ optionId: catalog.options.wall, price: DEFAULT_PRICE_BOOK.wall }] })
        .expect(200);
    });
  });

  // ---------------- Incoming orders: cross-manufacturer visibility ----------------

  describe('incoming orders (cross-manufacturer isolation)', () => {
    it('a manufacturer sees ONLY orders assigned to them', async () => {
      const orderA = await makeOrderFor(mfgA, customer);
      const orderB = await makeOrderFor(mfgB, customer);

      const listA = await http()
        .get(`${P}/cabin/manufacturer/orders`)
        .set(auth(mfgAActor))
        .expect(200);
      const idsA = listA.body.map((o: any) => o.id);
      expect(idsA).toContain(orderA.id);
      expect(idsA).not.toContain(orderB.id); // B's order invisible to A
    });

    it('404 IDOR: manufacturer B cannot GET manufacturer A’s order', async () => {
      const orderA = await makeOrderFor(mfgA, customer);
      await http()
        .get(`${P}/cabin/manufacturer/orders/${orderA.id}`)
        .set(auth(mfgBActor))
        .expect(404);
      await http()
        .get(`${P}/cabin/manufacturer/orders/${orderA.id}`)
        .set(auth(mfgAActor))
        .expect(200);
    });

    it('404 IDOR: manufacturer B cannot advance manufacturer A’s order status', async () => {
      const orderA = await makeOrderFor(mfgA, customer);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${orderA.id}/status`)
        .set(auth(mfgBActor))
        .send({ status: 'SHIPPED' })
        .expect(404);
      // unchanged — assignment already moved it to CONFIRMED
      expect(
        (await prisma.cabinOrder.findUnique({ where: { id: orderA.id } }))!.status,
      ).toBe('CONFIRMED');
    });
  });

  // ---------------- What a factory may see ----------------

  describe('manufacturer order view hides platform and chain data', () => {
    const FORBIDDEN = [
      'chainSnapshot',
      'configSnapshot',
      'platformMarkup',
      'total',
      'commissionAmount',
      'commissionRate',
      'commissionAccrued',
      'assignments',
      'manufacturer',
      'user',
      'billingAddress',
    ];

    const expectSafe = (view: any, order: any) => {
      for (const key of FORBIDDEN) expect(view).not.toHaveProperty(key);
      const json = JSON.stringify(view);
      // Other factories' ids never appear anywhere in the payload.
      expect(json).not.toContain(mfgB.manufacturerId);
      // No worst-cost line amount leaks through the design lines.
      for (const line of view.design.lines) expect(line).not.toHaveProperty('amount');
      expect(view.manufacturerPrice).toBe(PINNED_STANDARD.cost);
      // Customer-side amounts never reach the factory.
      expect(view).not.toHaveProperty('depositAmount');
      expect(view).not.toHaveProperty('depositPercent');
      expect(view).not.toHaveProperty('depositPayoutAmount');
      expect(typeof view.customerPaidPlatform).toBe('boolean');
      expect(view.amountToCollectFromCustomer).toBe(
        toNumber(order.total) - toNumber(order.depositAmount),
      );
      expect(view.manufacturerOwesPlatform).toBe(0);
      expect(view.design.dimensions).toEqual({ widthMm: 1500, depthMm: 1000, heightMm: 2100 });
      expect(view.design.lines.map((l: any) => l.optionName)).toEqual(
        expect.arrayContaining(['Oak Panel', 'Carrara Marble']),
      );
      // Assigned to this factory, so it may see who to deliver to.
      expect(view.customer).not.toBeNull();
      expect(view.customer.name).toEqual(expect.any(String));
    };

    it('GET orders and GET orders/:id return the explicit manufacturer shape', async () => {
      const order = await makeOrderFor(mfgA, customer);
      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      // The raw row really does carry the other factory in its chain.
      expect(JSON.stringify(row!.chainSnapshot)).toContain(mfgB.manufacturerId);

      const one = await http()
        .get(`${P}/cabin/manufacturer/orders/${order.id}`)
        .set(auth(mfgAActor))
        .expect(200);
      expectSafe(one.body, row);

      const list = await http().get(`${P}/cabin/manufacturer/orders`).set(auth(mfgAActor)).expect(200);
      const mine = list.body.find((o: any) => o.id === order.id);
      expectSafe(mine, row);
    });

    it('a FREIGHT order freezes type, load, name and door openings and shows them to the factory, nothing more', async () => {
      const doors = [{ wall: 'FRONT', offsetMm: 250, widthMm: 1000, heightMm: 2000, opening: 'SIDE_2' }];
      const order = await makeOrderFor(mfgA, customer, {
        depthMm: 1400, // FREIGHT minimum depth
        elevatorType: 'FREIGHT',
        ratedLoadKg: 1600,
        name: 'Warehouse goods lift',
        doorPlacements: doors,
      });
      const row = await prisma.cabinOrder.findUniqueOrThrow({ where: { id: order.id } });
      const snap = row.configSnapshot as any;
      expect(snap).toMatchObject({ elevatorType: 'FREIGHT', ratedLoadKg: 1600, name: 'Warehouse goods lift' });
      expect(snap.doorPlacements).toEqual(doors);

      // The snapshot is frozen: a later edit of the design row does not move it.
      await prisma.cabinDesign.update({
        where: { id: row.cabinDesignId },
        data: { elevatorType: 'PASSENGER', ratedLoadKg: 630, name: 'changed' },
      });

      const res = await http()
        .get(`${P}/cabin/manufacturer/orders/${order.id}`)
        .set(auth(mfgAActor))
        .expect(200);
      const view = res.body;
      expect(view.design).toMatchObject({
        elevatorType: 'FREIGHT',
        ratedLoadKg: 1600,
        ratedPersons: 21,
        name: 'Warehouse goods lift',
      });
      expect(view.design.doorPlacements).toEqual(doors);

      // Nothing margin-related or about other factories / the customer account leaks.
      for (const key of FORBIDDEN) expect(view).not.toHaveProperty(key);
      for (const key of ['commissionRate', 'baseAmount', 'hasFallback', 'total', 'platformMarkup', 'userId', 'email'])
        expect(view.design).not.toHaveProperty(key);
      for (const line of view.design.lines) expect(line).not.toHaveProperty('amount');
      const json = JSON.stringify(view);
      expect(json).not.toContain(mfgB.manufacturerId);
      expect(json).not.toContain(customer.email);

      // The admin order detail carries the same frozen spec.
      const adminRes = await http().get(`${P}/admin/cabin/orders/${order.id}`).set(auth(admin)).expect(200);
      expect(adminRes.body.configSnapshot).toMatchObject({
        elevatorType: 'FREIGHT',
        ratedLoadKg: 1600,
        name: 'Warehouse goods lift',
      });
      expect(adminRes.body.configSnapshot.doorPlacements).toEqual(doors);
    });

    it('a status change answers with the same safe shape', async () => {
      const order = await makeOrderFor(mfgA, customer);
      const res = await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'SHIPPED' })
        .expect(200);
      expect(res.body).not.toHaveProperty('chainSnapshot');
      expect(res.body).not.toHaveProperty('platformMarkup');
      expect(res.body).not.toHaveProperty('total');
    });

    it('a status change notifies the customer (their portal) and the admin inbox, not everyone', async () => {
      const order = await makeOrderFor(mfgA, customer);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'SHIPPED' })
        .expect(200);
      const notes = await prisma.notification.findMany({
        where: { link: { contains: order.id }, title: 'تم شحن الكابينة' },
      });
      expect(notes).toHaveLength(2);
      expect(notes.find((n) => n.userId === customer.id)!.link).toBe(`/cabin-orders/${order.id}`);
      const adminNote = notes.find((n) => n.userId === null)!;
      expect(adminNote.traderId).toBeNull();
      expect(adminNote.link).toBe(`/dashboard/cabin-orders/${order.id}`);
    });
  });

  // ---------------- Build spec: the frozen layout, finishes resolved (design control v1) ----------------

  describe('build spec on the factory view', () => {
    it('saves a design with walls/lighting/cop, orders it, and the factory sees every finish by name', async () => {
      // The wall-finish group is the one rendered on the walls (renderSlot WALL).
      await prisma.cabinOptionGroup.update({ where: { id: catalog.groups.wall }, data: { renderSlot: 'WALL' } });
      const steel = await prisma.cabinOption.create({
        data: { groupId: catalog.groups.wall, code: 'WALL_STEEL_BUILD_SPEC', name: 'Brushed Steel', nameAr: 'استانلس مطفي', isActive: true },
      });
      const oak = catalog.options.wall;

      const layout = {
        handrail: { walls: ['BACK'], heightMm: 900 },
        mirror: { wall: 'BACK', offsetMm: 400, widthMm: 600, bottomMm: 1000, heightMm: 900 },
        featurePanel: null,
        skirtingMm: 120,
        walls: {
          BACK: { optionId: oak, split: { heightMm: 1000, lowerOptionId: steel.id }, glass: false },
          LEFT: { optionId: null, split: null, glass: true },
        },
        lighting: { temperature: 'NEUTRAL', brightness: 75, cove: true },
        cop: { buttons: 'ROUND', display: 'TFT', braille: true },
        doorFinishOptionId: steel.id,
        skirtingOptionId: oak,
      };
      const body = { ...validStandardDesignBody(catalog), copPlacement: { wall: 'RIGHT', offsetMm: 100 } };

      // A finish from another group (the floor) is refused when saved.
      const wrong = await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customer))
        .send({ ...body, layout: { ...layout, doorFinishOptionId: catalog.options.floor } })
        .expect(400);
      expect(wrong.body.message).toMatch(/door finish is not a wall finish/);

      const { body: design } = await http().post(`${P}/cabin/designs`).set(auth(customer)).send({ ...body, layout }).expect(201);
      expect(design.layout).toEqual(layout);

      // Glass where the control panel is cannot be built: refused at order time.
      await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customer))
        .send({ layout: { ...layout, walls: { ...layout.walls, RIGHT: { optionId: null, split: null, glass: true } } } })
        .expect(200);
      const glassOnCop = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(422);
      expect(glassOnCop.body.message).toMatch(/right wall cannot be glass — the control panel is on it/);
      await http().patch(`${P}/cabin/designs/${design.id}`).set(auth(customer)).send({ layout }).expect(200);

      const { body: placed } = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(201);
      await http().patch(`${P}/admin/cabin/orders/${placed.id}/confirm-deposit`).set(auth(admin)).expect(200);
      await http()
        .post(`${P}/admin/cabin/orders/${placed.id}/assign`)
        .set(auth(admin))
        .send({ manufacturerId: mfgA.manufacturerId, quotedCost: PINNED_STANDARD.cost })
        .expect(201);

      // Retiring a finish after the order does not change what the factory builds.
      await prisma.cabinOption.update({ where: { id: steel.id }, data: { isActive: false } });

      const { body: view } = await http().get(`${P}/cabin/manufacturer/orders/${placed.id}`).set(auth(mfgAActor)).expect(200);
      const oakRef = { id: oak, name: 'Oak Panel', nameAr: null };
      const steelRef = { id: steel.id, name: 'Brushed Steel', nameAr: 'استانلس مطفي' };
      expect(view.design.layout).toEqual({
        handrail: { walls: ['BACK'], heightMm: 900 },
        mirror: { wall: 'BACK', offsetMm: 400, widthMm: 600, bottomMm: 1000, heightMm: 900 },
        featurePanel: null,
        skirtingMm: 120,
        skirtingFinish: oakRef,
        doorFinish: steelRef,
        walls: {
          BACK: { finish: oakRef, split: { heightMm: 1000, lowerFinish: steelRef }, glass: false, panels: null, rail: null },
          LEFT: { finish: null, split: null, glass: true, panels: null, rail: null },
        },
        lighting: { temperature: 'NEUTRAL', brightness: 75, cove: true },
        cop: { buttons: 'ROUND', display: 'TFT', braille: true },
        // Design control v2: none set on this design.
        featurePanels: [],
        mirrors: [{ wall: 'BACK', offsetMm: 400, widthMm: 600, bottomMm: 1000, heightMm: 900 }],
        mirrorStyle: null,
        handrailStyle: null,
        ceiling: null,
        floor: null,
        carDoor: null,
        corners: null,
        landing: null,
      });
      expect(view.design.copPlacement).toEqual({ wall: 'RIGHT', offsetMm: 100, widthMm: 300 });

      // The list carries the same resolved spec; another factory sees nothing.
      const { body: list } = await http().get(`${P}/cabin/manufacturer/orders`).set(auth(mfgAActor)).expect(200);
      expect(list.find((o: any) => o.id === placed.id).design.layout.doorFinish).toEqual(steelRef);
      await http().get(`${P}/cabin/manufacturer/orders/${placed.id}`).set(auth(mfgBActor)).expect(404);
    });
  });

  describe('build spec on the factory view — design control v2', () => {
    it('saves a Pro design (panels, rails, panels list, two mirrors, styles, ceiling, floor, door, corners, landing), orders it, and the factory sees all of it by name', async () => {
      // Finish groups are found by what they render: the walls (WALL) and the floor (FLOOR).
      await prisma.cabinOptionGroup.update({ where: { id: catalog.groups.wall }, data: { renderSlot: 'WALL' } });
      await prisma.cabinOptionGroup.update({ where: { id: catalog.groups.floor }, data: { renderSlot: 'FLOOR' } });
      const gold = await prisma.cabinOption.create({
        data: { groupId: catalog.groups.wall, code: 'WALL_GOLD_PVD_V2', name: 'Gold PVD', nameAr: 'ذهبي', isActive: true },
      });
      const oak = catalog.options.wall;
      const stone = catalog.options.floor;

      const layout = {
        handrail: { walls: ['BACK'], heightMm: 900 },
        mirror: { wall: 'BACK', offsetMm: 200, widthMm: 500, bottomMm: 1000, heightMm: 900 },
        featurePanel: null,
        skirtingMm: 100,
        walls: {
          BACK: {
            optionId: null,
            split: null,
            glass: false,
            panels: { count: 3, widthMm: null, joint: 'STEEL_STRIP', jointOptionId: gold.id },
            rail: { heightMm: 1000, sizeMm: 80, optionId: gold.id },
          },
        },
        featurePanels: [
          { wall: 'BACK', offsetMm: 900, widthMm: 400, optionId: oak, led: true, bottomMm: 300, heightMm: 1500, ledEdges: { top: true, bottom: false, sides: true } },
        ],
        extraMirrors: [{ wall: 'LEFT', offsetMm: 250, widthMm: 500, bottomMm: 1000, heightMm: 900 }],
        mirrorStyle: { shape: 'ROUNDED', radiusMm: 100, frame: 'THIN_STEEL', tint: 'GREY' },
        handrailStyle: { profile: 'OVAL', diameterMm: 40, optionId: gold.id, ends: 'ROUNDED', wrapCorners: false },
        ceiling: { lights: { layout: 'SPOTS', rows: 2, cols: 3, count: 2, direction: 'ALONG_DEPTH', spotDiameterMm: 80 }, frameOptionId: gold.id, dropMm: 0 },
        floor: { borderMm: 100, borderOptionId: stone, pattern: 'DIAGONAL', sillOptionId: gold.id },
        carDoor: { style: 'PATTERN', vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: gold.id },
        corners: { profile: 'STEEL_ANGLE', optionId: gold.id },
        landing: { frame: 'WIDE', frameOptionId: gold.id, lop: { style: 'BUTTONS', side: 'RIGHT', heightMm: 1000 }, indicator: 'ARROWS', wallOptionId: oak },
      };
      const body = { ...validStandardDesignBody(catalog), copPlacement: { wall: 'RIGHT', offsetMm: 100 } };

      // The floor border is a floor finish: a wall finish there is refused when saved…
      const wrongGroup = await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customer))
        .send({ ...body, layout: { ...layout, floor: { ...layout.floor, borderOptionId: oak } } })
        .expect(400);
      expect(wrongGroup.body.message).toMatch(/floor border finish is not a floor finish/);
      // …and so is a floor finish on a wall part.
      const railStone = await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customer))
        .send({ ...body, layout: { ...layout, corners: { profile: 'STEEL_ANGLE', optionId: stone } } })
        .expect(400);
      expect(railStone.body.message).toMatch(/corner trim finish is not a wall finish/);
      // Unknown keys never get in (whitelist + forbidNonWhitelisted).
      await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customer))
        .send({ ...body, layout: { ...layout, landing: { ...layout.landing, colour: 'red' } } })
        .expect(400);

      const { body: design } = await http().post(`${P}/cabin/designs`).set(auth(customer)).send({ ...body, layout }).expect(201);
      expect(design.layout).toEqual(layout);

      // A suspended ceiling that would hit the door heads cannot be built: refused at order time.
      await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customer))
        .send({ layout: { ...layout, ceiling: { ...layout.ceiling, dropMm: 100 } } })
        .expect(200);
      const dropped = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(422);
      expect(dropped.body.message).toMatch(/suspended ceiling hits the door heads/);
      // Neither can a second mirror over the feature panel.
      await http()
        .patch(`${P}/cabin/designs/${design.id}`)
        .set(auth(customer))
        .send({ layout: { ...layout, extraMirrors: [{ wall: 'BACK', offsetMm: 950, widthMm: 300, bottomMm: 1000, heightMm: 600 }] } })
        .expect(200);
      const overPanel = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(422);
      expect(overPanel.body.message).toMatch(/mirror overlaps the feature panel/);
      await http().patch(`${P}/cabin/designs/${design.id}`).set(auth(customer)).send({ layout }).expect(200);

      const { body: placed } = await http().post(`${P}/cabin/designs/${design.id}/submit`).set(auth(customer)).send({}).expect(201);
      await http().patch(`${P}/admin/cabin/orders/${placed.id}/confirm-deposit`).set(auth(admin)).expect(200);
      await http()
        .post(`${P}/admin/cabin/orders/${placed.id}/assign`)
        .set(auth(admin))
        .send({ manufacturerId: mfgA.manufacturerId, quotedCost: PINNED_STANDARD.cost })
        .expect(201);

      const { body: view } = await http().get(`${P}/cabin/manufacturer/orders/${placed.id}`).set(auth(mfgAActor)).expect(200);
      const goldRef = { id: gold.id, name: 'Gold PVD', nameAr: 'ذهبي' };
      const oakRef = { id: oak, name: 'Oak Panel', nameAr: null };
      const l = view.design.layout;
      expect(l.walls.BACK).toEqual({
        finish: null,
        split: null,
        glass: false,
        panels: { count: 3, widthMm: null, joint: 'STEEL_STRIP', jointFinish: goldRef },
        rail: { heightMm: 1000, sizeMm: 80, finish: goldRef },
      });
      expect(l.featurePanels).toEqual([
        { wall: 'BACK', offsetMm: 900, widthMm: 400, bottomMm: 300, heightMm: 1500, led: true, ledEdges: { top: true, bottom: false, sides: true }, finish: oakRef },
      ]);
      expect(l.featurePanel).toEqual({ wall: 'BACK', offsetMm: 900, widthMm: 400, led: true, finish: oakRef });
      expect(l.mirrors).toEqual([layout.mirror, layout.extraMirrors[0]]);
      expect(l.mirrorStyle).toEqual(layout.mirrorStyle);
      expect(l.handrailStyle).toEqual({ profile: 'OVAL', diameterMm: 40, finish: goldRef, ends: 'ROUNDED', wrapCorners: false });
      expect(l.ceiling).toEqual({ lights: layout.ceiling.lights, frameFinish: goldRef, dropMm: 0 });
      expect(l.floor).toEqual({ borderMm: 100, borderFinish: expect.objectContaining({ id: stone }), pattern: 'DIAGONAL', sillFinish: goldRef });
      expect(l.floor.borderFinish.name).toEqual(expect.any(String));
      expect(l.carDoor).toEqual({ style: 'PATTERN', vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameFinish: goldRef });
      expect(l.corners).toEqual({ profile: 'STEEL_ANGLE', finish: goldRef });
      expect(l.landing).toEqual({ frame: 'WIDE', frameFinish: goldRef, lop: { style: 'BUTTONS', side: 'RIGHT', heightMm: 1000 }, indicator: 'ARROWS', wallFinish: oakRef });

      // The list carries the same spec; another factory sees nothing.
      const { body: list } = await http().get(`${P}/cabin/manufacturer/orders`).set(auth(mfgAActor)).expect(200);
      expect(list.find((o: any) => o.id === placed.id).design.layout.landing.frameFinish).toEqual(goldRef);
      await http().get(`${P}/cabin/manufacturer/orders/${placed.id}`).set(auth(mfgBActor)).expect(404);
    });
  });

  // ---------------- Status transitions + COD payment lifecycle + commission ----------------

  describe('status transitions', () => {
    it('400: an invalid transition is rejected (CONFIRMED -> DELIVERED)', async () => {
      const order = await makeOrderFor(mfgA, customer);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'DELIVERED' })
        .expect(400);
    });

    it('400: invalid status enum value', async () => {
      const order = await makeOrderFor(mfgA, customer);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'BOGUS' })
        .expect(400);
    });

    it('full happy path CONFIRMED->SHIPPED->DELIVERED records delivery & accrues commission', async () => {
      // Taking the job is the confirmation, so an assigned order starts CONFIRMED.
      const order = await makeOrderFor(mfgA, customer);
      expect(order.status).toBe('CONFIRMED');

      const step = (status: string, reason?: string) =>
        http()
          .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
          .set(auth(mfgAActor))
          .send({ status, ...(reason ? { cancellationReason: reason } : {}) })
          .expect(200);

      const shipped = (await step('SHIPPED')).body;
      expect(shipped.shippedAt).toBeTruthy();

      const delivered = (await step('DELIVERED')).body;
      expect(delivered.deliveredAt).toBeTruthy();
      // Delivery does NOT settle payment. The factory makes this call
      // themselves and collects the balance in cash the platform never sees,
      // so marking the order PAID here asserted a payment nobody had verified,
      // on the word of the party being paid. DepositEscrowService.settleDeposit
      // records PAID, when an admin reconciles the held deposit.
      expect(delivered.paymentStatus).toBe('PENDING');

      // Single margin: dues = platformMarkup, the locked customer total minus
      // the factory's frozen cost. The factory is charged nothing on top.
      const expectedMarkup = PINNED_STANDARD.total - PINNED_STANDARD.cost;
      const expectedDues = expectedMarkup;
      const dbOrder = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      expect(dbOrder!.commissionAccrued).toBe(true);
      expect(toNumber(dbOrder!.commissionAmount!)).toBeCloseTo(expectedDues, 6);

      const record = await prisma.commissionRecord.findFirst({
        where: { cabinOrderId: order.id },
      });
      expect(record).toBeTruthy();
      expect(toNumber(record!.priceMargin!)).toBeCloseTo(expectedMarkup, 6);
      expect(toNumber(record!.supplierCommission!)).toBeCloseTo(0, 6);
      expect(toNumber(record!.margin)).toBeCloseTo(expectedDues, 6);
      expect(toNumber(record!.supplierPrice)).toBe(PINNED_STANDARD.cost);
      expect(toNumber(record!.sellingPrice)).toBe(PINNED_STANDARD.total);

      // The dues are accrued on the ledger. A cabin record now has more than one
      // entry, so ask for the ACCRUED one explicitly.
      const ledger = await prisma.commissionLedgerEntry.findFirst({
        where: {
          traderId: mfgA.manufacturerId,
          commissionRecordId: record!.id,
          entryType: 'ACCRUED',
        },
      });
      expect(ledger).toBeTruthy();
      expect(toNumber(ledger!.amount)).toBeCloseTo(expectedDues, 6);

      // The deposit this suite confirmed is booked as owed to the factory, so
      // its balance shows what the platform owes it: deposit − dues.
      const payable = await prisma.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: record!.id, entryType: 'DEPOSIT_PAYABLE' },
      });
      expect(payable).toBeTruthy();
      expect(toNumber(payable!.amount)).toBeCloseTo(-toNumber(dbOrder!.depositAmount), 6);
      // Deposit booked before the dues, so the running balance never passes
      // through «you owe the platform» on an order whose deposit it holds.
      expect(payable!.createdAt.getTime()).toBeLessThan(ledger!.createdAt.getTime());
      expect(toNumber(ledger!.balanceBefore)).toBeCloseTo(toNumber(payable!.balanceAfter), 6);
    });

    it('DELIVERED is terminal — no further transition', async () => {
      const order = await makeOrderFor(mfgA, customer);
      const step = (status: string) =>
        http()
          .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
          .set(auth(mfgAActor))
          .send({ status });
      // Already CONFIRMED by the assignment.
      await step('SHIPPED').then((r) => expect(r.status).toBe(200));
      await step('DELIVERED').then((r) => expect(r.status).toBe(200));
      await step('CANCELLED').then((r) => expect(r.status).toBe(400));
    });

    it('CANCELLED records the reason and is terminal', async () => {
      const order = await makeOrderFor(mfgA, customer);
      const res = await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'CANCELLED', cancellationReason: 'Out of stock' })
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');
      expect(res.body.cancellationReason).toBe('Out of stock');
      // terminal
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'CONFIRMED' })
        .expect(400);
    });

    it('404: status on an unknown order', async () => {
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${NIL}/status`)
        .set(auth(mfgAActor))
        .send({ status: 'CONFIRMED' })
        .expect(404);
    });
  });
});

// ───────────────────────── local helpers ─────────────────────────

/**
 * Attach a deterministic cabin catalog (matching cabin.fixtures defaults) to an
 * EXISTING TraderProfile id — used so the catalog lives on the same profile the
 * CABIN_MANUFACTURER actor's JWT resolves to.
 */
async function attachCatalog(
  prisma: ReturnType<typeof getPrisma>,
  manufacturerId: string,
  catalog?: SeededStandardCatalog,
): Promise<SeededCabinManufacturer> {
  await prisma.cabinPricingProfile.create({
    data: {
      manufacturerId,
      currency: 'EGP',
      basePrice: 10000,
      pricePerCubicMeter: 1000,
      pricePerExtraDoor: 500,
      minWidthMm: 800,
      maxWidthMm: 2500,
      minDepthMm: 800,
      maxDepthMm: 3000,
      minHeightMm: 1800,
      maxHeightMm: 3000,
      leadTimeDays: 14,
      isActive: true,
    },
  });
  const wall = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'WALL', name: 'Oak Panel', priceModifier: 1000, pricePerSqM: 500, isActive: true },
  });
  const ceiling = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'CEILING', name: 'LED Ceiling', priceModifier: 500, pricePerSqM: 300, isActive: true },
  });
  const inactive = await prisma.cabinMaterial.create({
    data: { manufacturerId, kind: 'WALL', name: 'Discontinued', priceModifier: 9999, pricePerSqM: 9999, isActive: false },
  });
  const floor = await prisma.cabinFloorOption.create({
    data: { manufacturerId, isMarble: true, name: 'Carrara', priceModifier: 0, pricePerSqM: 800, isActive: true },
  });
  const door = await prisma.cabinDoorStyle.create({
    data: { manufacturerId, name: 'Center Opening', priceModifier: 200, isActive: true },
  });

  // Price book against the standard catalog — what the market pricing engine reads.
  if (catalog) {
    for (const key of ['wall', 'ceiling', 'floor', 'door'] as const) {
      await prisma.cabinManufacturerOptionPrice.create({
        data: {
          manufacturerId,
          optionId: catalog.options[key],
          price: DEFAULT_PRICE_BOOK[key],
          isOffered: true,
        },
      });
    }
  }

  return {
    manufacturerId,
    userId: '',
    wallMaterialId: wall.id,
    ceilingMaterialId: ceiling.id,
    floorOptionId: floor.id,
    doorStyleId: door.id,
    inactiveMaterialId: inactive.id,
    pricingProfileId: '',
  };
}

function quoteBodyFor(mfg: SeededCabinManufacturer) {
  return {
    widthMm: 1500,
    depthMm: 1000,
    heightMm: 2000,
    wallMaterialId: mfg.wallMaterialId,
    ceilingMaterialId: mfg.ceilingMaterialId,
    floorOptionId: mfg.floorOptionId,
    doorStyleId: mfg.doorStyleId,
    doorPlacements: [{ wall: 'FRONT', offsetMm: 300, widthMm: 900 }],
  };
}
