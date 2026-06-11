import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createCategory,
  createItem,
  createListing,
  createTrader,
} from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Customer-facing RFQ projects (src/projects/projects.controller.ts).
 *
 * Real flow per the code: customer creates a project (BOM auto-generated from
 * a BomPattern when one applies), edits/confirms the BOM, then the SYSTEM
 * generates ranked supplier offers from supplier listings (traders do not
 * submit offers manually — competing offers come from competing listings).
 * Accepting an offer creates a ProjectOrder priced at the SUPPLIER prices,
 * with the platform markup recorded as commissionAmount/commissionRate on
 * the order (commission = client total - supplier total).
 *
 * Suite-wide fixtures:
 * - platform_commission_rate system setting = 0.25 (so client price = supplier
 *   price * 1.25 — chosen for exact float math).
 * - An ACTIVE BomPattern with NO items (priority 100): this is the fallback
 *   pattern for projects created without patternId, and generates zero BOM
 *   items, keeping ordinary project creation deterministic.
 * - An INACTIVE "rich" pattern used only via explicit patternId to exercise
 *   formula/rules-driven BOM generation.
 */
describe('Projects (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customerA: TestActor;
  let customerB: TestActor;
  let trader1: TestActor; // cheaper supplier overall — wins rank 1
  let trader2: TestActor; // pricier, faster
  let trader3: TestActor; // only stocks the door item — never a full offer

  let itemDoorId: string;
  let itemMachineId: string;
  let itemAutoDoorId: string;
  let itemManualDoorId: string;
  let richPatternId: string;

  const spec = (over: Record<string, any> = {}) => ({
    capacityKg: 630,
    speedMps: 1.0,
    stops: 6,
    doorType: 'AUTOMATIC',
    machineType: 'GEARLESS',
    controlType: 'MICROPROCESSOR',
    ...over,
  });

  const projectPayload = (
    over: Record<string, any> = {},
    specOver: Record<string, any> = {},
  ) => ({
    name: 'Test RFQ Project',
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 2,
    spec: spec(specOver),
    ...over,
  });

  /** POST /projects as `actor`, returns response body (asserts 201). */
  const apiCreateProject = async (
    actor: TestActor,
    over: Record<string, any> = {},
    specOver: Record<string, any> = {},
  ) => {
    const res = await request(app.getHttpServer())
      .post(`${P}/projects`)
      .set(auth(actor))
      .send(projectPayload(over, specOver))
      .expect(201);
    return res.body;
  };

  /** Adds a BOM item via the API and returns it. */
  const apiAddBomItem = async (
    actor: TestActor,
    projectId: string,
    body: Record<string, any>,
  ) => {
    const res = await request(app.getHttpServer())
      .post(`${P}/projects/${projectId}/bom-items`)
      .set(auth(actor))
      .send({ unit: 'PCS', quantity: 1, ...body })
      .expect(201);
    return res.body;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    trader1 = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    trader3 = await createActor(app, 'TRADER');

    // Deterministic platform markup: 25%.
    await prisma.systemSetting.create({
      data: { key: 'platform_commission_rate', value: '0.25', category: 'pricing' },
    });

    // Fallback active pattern with no items -> ordinary projects get no BOM.
    await prisma.bomPattern.create({
      data: { name: 'Active empty pattern', isActive: true, priority: 100 },
    });

    const catDoor = await createCategory(prisma, {
      name: `Elevator Doors ${Date.now()}`,
    });
    const catMachine = await createCategory(prisma, {
      name: `Traction Machines ${Date.now()}`,
    });
    itemDoorId = (await createItem(prisma, { categoryId: catDoor.id })).id;
    itemMachineId = (await createItem(prisma, { categoryId: catMachine.id })).id;
    itemAutoDoorId = (await createItem(prisma, { categoryId: catDoor.id })).id;
    itemManualDoorId = (await createItem(prisma, { categoryId: catDoor.id })).id;

    // Inactive pattern, only used through explicit patternId.
    const rich = await prisma.bomPattern.create({
      data: {
        name: 'Rich inactive pattern',
        isActive: false,
        priority: 0,
        items: {
          create: [
            {
              bomCategory: 'DOOR',
              label: 'Landing Doors',
              productRole: 'landing-door',
              quantityFormula: 'stops * elevatorsCount',
              unit: 'PCS',
              requiredAttributes: { grade: 'A' },
              itemSelectionRules: [
                { when: { doorType: 'AUTOMATIC' }, useItemId: itemAutoDoorId },
                { default: true, useItemId: itemManualDoorId },
              ],
              attributesFormula: { control: '=controlType', floors: '=stops' },
            },
            {
              bomCategory: 'MACHINE',
              productRole: 'machine',
              quantityFormula: 'elevatorsCount',
              unit: 'PCS',
            },
            {
              bomCategory: 'CABLE',
              productRole: 'never-generated-zero',
              quantityFormula: '0',
              unit: 'M',
            },
            {
              bomCategory: 'ACCESSORY',
              productRole: 'never-generated-invalid',
              quantityFormula: 'stops *',
              unit: 'PCS',
            },
          ],
        },
      },
    });
    richPatternId = rich.id;

    // Supplier listings powering offers/matching.
    await createListing(prisma, {
      itemId: itemDoorId, supplierId: trader1.traderProfileId!,
      supplierPrice: 100, stock: 10, leadTimeDays: 5,
    });
    await createListing(prisma, {
      itemId: itemMachineId, supplierId: trader1.traderProfileId!,
      supplierPrice: 200, stock: 5, leadTimeDays: 7,
    });
    await createListing(prisma, {
      itemId: itemDoorId, supplierId: trader2.traderProfileId!,
      supplierPrice: 120, stock: 10, leadTimeDays: 2,
    });
    await createListing(prisma, {
      itemId: itemMachineId, supplierId: trader2.traderProfileId!,
      supplierPrice: 250, stock: 5, leadTimeDays: 3,
    });
    // trader3 stocks only the door — cheapest, but can never cover the BOM.
    await createListing(prisma, {
      itemId: itemDoorId, supplierId: trader3.traderProfileId!,
      supplierPrice: 50, stock: 10, leadTimeDays: 1,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth ----------------

  describe('auth', () => {
    const routes: Array<[string, string]> = [
      ['post', `${P}/projects`],
      ['get', `${P}/projects`],
      ['get', `${P}/projects/patterns/active`],
      ['get', `${P}/projects/${NIL}`],
      ['get', `${P}/projects/${NIL}/order`],
      ['patch', `${P}/projects/${NIL}`],
      ['delete', `${P}/projects/${NIL}`],
      ['post', `${P}/projects/${NIL}/generate-offers`],
      ['get', `${P}/projects/${NIL}/offers`],
      ['post', `${P}/projects/${NIL}/bom-items`],
      ['put', `${P}/projects/${NIL}/bom-items/${NIL}`],
      ['delete', `${P}/projects/${NIL}/bom-items/${NIL}`],
      ['post', `${P}/projects/${NIL}/confirm-bom`],
      ['post', `${P}/projects/${NIL}/unconfirm-bom`],
      ['get', `${P}/projects/${NIL}/matching-items`],
      ['post', `${P}/projects/${NIL}/accept-offer`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });
  });

  // ---------------- POST /projects ----------------

  describe('POST /projects', () => {
    // BUG: src/projects/dto/create-project.dto.ts:137-139 — `spec` has
    // @ValidateNested but no @IsDefined/@IsNotEmptyObject, and class-validator
    // skips undefined properties. A payload without `spec` passes validation,
    // then projects.service.create:50 dereferences spec.capacityKg -> 500.
    // Worse, the Project row was already inserted (line 41), so every such
    // request leaks an orphan DRAFT project with no specification. Correct
    // behavior: 400 from validation, nothing persisted.
    it.skip('400: spec missing (currently 500 + orphan project row)', async () => {
      const { spec: _s, ...rest } = projectPayload();
      await http().post(`${P}/projects`).set(auth(customerA)).send(rest).expect(400);

      const orphans = await prisma.project.count({
        where: { installerId: customerA.id, specifications: { none: {} } },
      });
      expect(orphans).toBe(0);
    });

    // BUG: src/projects/dto/create-project.dto.ts:20-24 (OriginPreferenceEnum
    // = LOCAL | IMPORTED | ANY) vs prisma/schema.prisma:105-112
    // (OriginPreference = EGYPT | TURKEY | CHINA | EUROPE | ITALY | OTHER).
    // The two enums share NO values: every origin preference the API validator
    // accepts is rejected by the database (PrismaClientValidationError -> 400
    // "Invalid data provided."), again after the Project row was created ->
    // orphan row. It is impossible to persist any origin preference. Correct
    // behavior: a DTO-valid value round-trips to 201 with the value stored.
    it.skip('201: doorOriginPreference accepted by the DTO is persisted (currently always 400)', async () => {
      const res = await http()
        .post(`${P}/projects`)
        .set(auth(customerA))
        .send(projectPayload({}, { doorOriginPreference: 'LOCAL' }))
        .expect(201);
      expect(res.body.specifications[0].doorOriginPreference).toBe('LOCAL');
    });

    it.each([
      ['stops below 2', {}, { stops: 1 }],
      ['capacityKg below 100', {}, { capacityKg: 50 }],
      ['invalid doorType', {}, { doorType: 'REVOLVING' }],
    ])('400: %s', async (_label, over, specOver) => {
      await http()
        .post(`${P}/projects`)
        .set(auth(customerA))
        .send(projectPayload(over as any, specOver as any))
        .expect(400);
    });

    it('400: elevatorsCount below 1', async () => {
      await http()
        .post(`${P}/projects`)
        .set(auth(customerA))
        .send(projectPayload({ elevatorsCount: 0 }))
        .expect(400);
    });

    it('201: creates DRAFT project with persisted spec (no BOM from empty pattern)', async () => {
      const body = await apiCreateProject(customerA, { name: 'Plain project' });
      expect(body.status).toBe('DRAFT');
      expect(body.name).toBe('Plain project');
      expect(body.bomConfirmedAt).toBeNull();
      expect(body.specifications).toHaveLength(1);
      expect(body.specifications[0]).toMatchObject({
        elevatorIndex: 0,
        capacityKg: 630,
        stops: 6,
        doorType: 'AUTOMATIC',
      });
      expect(body.bomItems).toEqual([]);
      expect(body.offers).toEqual([]);
    });

    it('201: explicit pattern generates BOM via formulas, selection rules and attribute formulas', async () => {
      const body = await apiCreateProject(customerA, {
        name: 'Patterned project',
        patternId: richPatternId,
      });

      // zero-quantity and invalid-formula pattern lines are skipped
      expect(body.bomItems).toHaveLength(2);

      const door = body.bomItems.find((b: any) => b.category === 'DOOR');
      expect(door).toMatchObject({
        productRole: 'Landing Doors', // label wins over productRole
        quantity: 12, // stops(6) * elevatorsCount(2)
        unit: 'PCS',
        itemId: itemAutoDoorId, // doorType AUTOMATIC rule matched
        requiredAttributes: { grade: 'A', control: 'MICROPROCESSOR', floors: 6 },
      });

      const machine = body.bomItems.find((b: any) => b.category === 'MACHINE');
      expect(machine).toMatchObject({ quantity: 2, itemId: null });
    });

    it('201: default selection rule applies when no condition matches', async () => {
      const body = await apiCreateProject(
        customerA,
        { name: 'Default-rule project', patternId: richPatternId },
        { doorType: 'SEMI_AUTOMATIC' },
      );
      const door = body.bomItems.find((b: any) => b.category === 'DOOR');
      expect(door.itemId).toBe(itemManualDoorId);
    });
  });

  // ---------------- GET /projects ----------------

  describe('GET /projects', () => {
    it('200: lists only the caller’s projects', async () => {
      const customerC = await createActor(app, 'CUSTOMER');
      const mine = await apiCreateProject(customerC, { name: 'Only mine' });

      const res = await http().get(`${P}/projects`).set(auth(customerC)).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(mine.id);
    });
  });

  // ---------------- GET /projects/patterns/active ----------------

  describe('GET /projects/patterns/active', () => {
    it('200: any authenticated role sees only active patterns', async () => {
      const res = await http()
        .get(`${P}/projects/patterns/active`)
        .set(auth(trader1))
        .expect(200);
      const names = res.body.map((p: any) => p.name);
      expect(names).toContain('Active empty pattern');
      expect(names).not.toContain('Rich inactive pattern');
    });
  });

  // ---------------- GET /projects/:id ----------------

  describe('GET /projects/:id', () => {
    it('404: nonexistent project', async () => {
      await http().get(`${P}/projects/${NIL}`).set(auth(customerA)).expect(404);
    });

    it('404 IDOR: another customer cannot read the project', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}`).set(auth(customerB)).expect(404);
    });

    it('200: owner reads project with specs/bom/offers', async () => {
      const p = await apiCreateProject(customerA, { name: 'Read me' });
      const res = await http().get(`${P}/projects/${p.id}`).set(auth(customerA)).expect(200);
      expect(res.body.id).toBe(p.id);
      expect(res.body.specifications).toHaveLength(1);
      expect(res.body.offers).toEqual([]);
      expect(res.body.projectOrder).toBeNull();
    });
  });

  // ---------------- GET /projects/:id/order ----------------

  describe('GET /projects/:id/order', () => {
    it('404: project without an order', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/order`).set(auth(customerA)).expect(404);
    });

    it('404 IDOR: another customer cannot probe the order', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/order`).set(auth(customerB)).expect(404);
    });
  });

  // ---------------- PATCH /projects/:id ----------------

  describe('PATCH /projects/:id', () => {
    it('404 IDOR: another customer cannot update', async () => {
      const p = await apiCreateProject(customerA);
      await http()
        .patch(`${P}/projects/${p.id}`)
        .set(auth(customerB))
        .send({ name: 'hijack' })
        .expect(404);
    });

    it('200: renames without touching the spec or BOM', async () => {
      const p = await apiCreateProject(customerA, {
        name: 'Before rename',
        patternId: richPatternId,
      });
      const res = await http()
        .patch(`${P}/projects/${p.id}`)
        .set(auth(customerA))
        .send({ name: 'After rename' })
        .expect(200);
      expect(res.body.name).toBe('After rename');
      expect(res.body.bomItems).toHaveLength(2); // untouched
    });

    it('200: spec change regenerates the BOM with new formula results', async () => {
      const p = await apiCreateProject(customerA, { patternId: richPatternId });
      const oldDoor = p.bomItems.find((b: any) => b.category === 'DOOR');
      expect(oldDoor.quantity).toBe(12);

      const res = await http()
        .patch(`${P}/projects/${p.id}`)
        .set(auth(customerA))
        .send({ spec: spec({ stops: 8 }) })
        .expect(200);

      const door = res.body.bomItems.find((b: any) => b.category === 'DOOR');
      expect(door.quantity).toBe(16); // 8 stops * 2 elevators
      expect(door.id).not.toBe(oldDoor.id); // BOM was rebuilt, not edited
      expect(door.requiredAttributes.floors).toBe(8);
      expect(res.body.specifications[0].stops).toBe(8);
    });
  });

  // ---------------- DELETE /projects/:id ----------------

  describe('DELETE /projects/:id', () => {
    it('404 IDOR: another customer cannot delete', async () => {
      const p = await apiCreateProject(customerA);
      await http().delete(`${P}/projects/${p.id}`).set(auth(customerB)).expect(404);
      await http().get(`${P}/projects/${p.id}`).set(auth(customerA)).expect(200);
    });

    it('200: owner deletes; project is gone', async () => {
      const p = await apiCreateProject(customerA);
      const res = await http()
        .delete(`${P}/projects/${p.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body).toEqual({ success: true });
      await http().get(`${P}/projects/${p.id}`).set(auth(customerA)).expect(404);
    });
  });

  // ---------------- BOM item CRUD ----------------

  describe('BOM items', () => {
    it('404 IDOR: cannot add a BOM item to someone else’s project', async () => {
      const p = await apiCreateProject(customerA);
      await http()
        .post(`${P}/projects/${p.id}/bom-items`)
        .set(auth(customerB))
        .send({ itemId: itemDoorId, quantity: 1, unit: 'PCS' })
        .expect(404);
    });

    it('400: nonexistent item id', async () => {
      const p = await apiCreateProject(customerA);
      await http()
        .post(`${P}/projects/${p.id}/bom-items`)
        .set(auth(customerA))
        .send({ itemId: NIL, quantity: 1, unit: 'PCS' })
        .expect(400);
    });

    it.each([
      ['quantity 0', { itemId: 'x', quantity: 0, unit: 'PCS' }],
      ['bad unit', { itemId: 'x', quantity: 1, unit: 'TONS' }],
      ['itemId missing', { quantity: 1, unit: 'PCS' }],
    ])('400: %s', async (_label, body) => {
      const p = await apiCreateProject(customerA);
      await http()
        .post(`${P}/projects/${p.id}/bom-items`)
        .set(auth(customerA))
        .send(body)
        .expect(400);
    });

    it('201: derives category from item category name and productRole from item name', async () => {
      const p = await apiCreateProject(customerA);
      const bom = await apiAddBomItem(customerA, p.id, {
        itemId: itemDoorId,
        quantity: 3,
      });
      expect(bom.category).toBe('DOOR'); // "Elevator Doors ..." contains DOOR
      expect(bom.productRole).toBe(bom.item.name);
      expect(bom.quantity).toBe(3);
    });

    it('201: adding a BOM item clears a previous confirmation', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      await apiAddBomItem(customerA, p.id, { itemId: itemMachineId });
      const after = await prisma.project.findUnique({ where: { id: p.id } });
      expect(after!.bomConfirmedAt).toBeNull();
    });

    it('PUT 404: BOM item from a different project', async () => {
      const p1 = await apiCreateProject(customerA);
      const p2 = await apiCreateProject(customerA);
      const bom = await apiAddBomItem(customerA, p1.id, { itemId: itemDoorId });
      await http()
        .put(`${P}/projects/${p2.id}/bom-items/${bom.id}`)
        .set(auth(customerA))
        .send({ quantity: 5 })
        .expect(404);
    });

    it('PUT 404 IDOR: another customer cannot update the BOM item', async () => {
      const p = await apiCreateProject(customerA);
      const bom = await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http()
        .put(`${P}/projects/${p.id}/bom-items/${bom.id}`)
        .set(auth(customerB))
        .send({ quantity: 5 })
        .expect(404);
    });

    it('PUT 200: updates quantity and clears confirmation', async () => {
      const p = await apiCreateProject(customerA);
      const bom = await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const res = await http()
        .put(`${P}/projects/${p.id}/bom-items/${bom.id}`)
        .set(auth(customerA))
        .send({ quantity: 7 })
        .expect(200);
      expect(res.body.quantity).toBe(7);

      const after = await prisma.project.findUnique({ where: { id: p.id } });
      expect(after!.bomConfirmedAt).toBeNull();
    });

    it('DELETE 404: BOM item not found in project', async () => {
      const p = await apiCreateProject(customerA);
      await http()
        .delete(`${P}/projects/${p.id}/bom-items/${NIL}`)
        .set(auth(customerA))
        .expect(404);
    });

    it('DELETE 200: removes the BOM item', async () => {
      const p = await apiCreateProject(customerA);
      const bom = await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      const res = await http()
        .delete(`${P}/projects/${p.id}/bom-items/${bom.id}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body).toEqual({ success: true });
      expect(
        await prisma.billOfMaterialItem.findUnique({ where: { id: bom.id } }),
      ).toBeNull();
    });
  });

  // ---------------- confirm / unconfirm BOM ----------------

  describe('confirm-bom / unconfirm-bom', () => {
    it('400: cannot confirm an empty BOM', async () => {
      const p = await apiCreateProject(customerA);
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(400);
    });

    it('404 IDOR: another customer cannot confirm/unconfirm', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerB)).expect(404);
      await http().post(`${P}/projects/${p.id}/unconfirm-bom`).set(auth(customerB)).expect(404);
    });

    it('201: confirm sets bomConfirmedAt; unconfirm clears it', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });

      const confirmed = await http()
        .post(`${P}/projects/${p.id}/confirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(confirmed.body.bomConfirmedAt).not.toBeNull();

      const unconfirmed = await http()
        .post(`${P}/projects/${p.id}/unconfirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(unconfirmed.body.bomConfirmedAt).toBeNull();
    });
  });

  // ---------------- GET /projects/:id/matching-items ----------------

  describe('GET /projects/:id/matching-items', () => {
    it('400: BOM not confirmed', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http()
        .get(`${P}/projects/${p.id}/matching-items`)
        .set(auth(customerA))
        .expect(400);
    });

    it('404 IDOR: another customer cannot browse matches', async () => {
      const p = await apiCreateProject(customerA);
      await http()
        .get(`${P}/projects/${p.id}/matching-items`)
        .set(auth(customerB))
        .expect(404);
    });

    it('200: returns scored matches with supplier listings hidden and min price exposed', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 2 });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const res = await http()
        .get(`${P}/projects/${p.id}/matching-items`)
        .set(auth(customerA))
        .expect(200);

      expect(res.body.projectId).toBe(p.id);
      expect(res.body.totalBomItems).toBe(1);
      const door = res.body.matchingItems.find((m: any) => m.id === itemDoorId);
      expect(door).toBeDefined();
      expect(door.matchScore).toBeGreaterThan(0);
      expect(door.supplierListings).toBeUndefined(); // supplier details hidden
      expect(door.finalPrice).toBe(50); // min supplier price (trader3)
      expect(door.stockAvailability.isAvailable).toBe(true);
    });
  });

  // ---------------- generate-offers / offers ----------------

  describe('offers', () => {
    it('POST generate-offers 404: nonexistent project', async () => {
      await http()
        .post(`${P}/projects/${NIL}/generate-offers`)
        .set(auth(customerA))
        .expect(404);
    });

    it('GET offers 404: nonexistent project', async () => {
      await http().get(`${P}/projects/${NIL}/offers`).set(auth(customerA)).expect(404);
    });

    it('400: cannot generate offers before BOM confirmation', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerA))
        .expect(400);
    });

    it('400: BOM items without a selected item block offer generation', async () => {
      // The rich pattern's MACHINE line has no selection rule -> itemId null.
      const p = await apiCreateProject(customerA, { patternId: richPatternId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);
      const res = await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerA))
        .expect(400);
      expect(res.body.message).toMatch(/don't have an item selected/);
    });

    // BUG: src/projects/projects.controller.ts:81-86 + offers.service.ts:12 —
    // generateOffers never receives/validates the caller, so ANY authenticated
    // user can trigger offer generation on someone else's project (and, since
    // generation starts by deleting existing offers, destroy them). Correct
    // behavior: 404 for a non-owner, like every other project route.
    it.skip('IDOR: non-owner cannot generate offers (currently allowed & destructive)', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerB))
        .expect(404);
    });

    // BUG: src/projects/projects.controller.ts:88-92 + offers.service.ts:259 —
    // getOffers has no ownership check: any authenticated user can read another
    // customer's offers, INCLUDING internal supplier prices
    // (supplierTotalPrice/supplierUnitPrice) and supplier identities that the
    // platform deliberately hides from clients. Correct behavior: 404.
    it.skip('IDOR: non-owner cannot read offers (currently leaks supplier pricing)', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/offers`).set(auth(customerB)).expect(404);
    });

    // BUG: src/projects/offers.service.ts:78-86 — the supplier listing query
    // filters only by itemId + stock; it ignores listing.status and the
    // supplier's isActive/isVerified flags. PAUSED/INACTIVE listings and
    // deactivated or unverified suppliers can therefore win RFQ offers (the
    // same supplier-eligibility class fixed for orders/pricing in d8c9021/
    // 04e416a). Correct behavior: only ACTIVE listings of active+verified
    // suppliers participate.
    it.skip('offers exclude non-ACTIVE listings and deactivated suppliers (currently included)', async () => {
      const deadTrader = await createTrader(prisma, { isActive: false });
      await createListing(prisma, {
        itemId: itemDoorId, supplierId: deadTrader.id,
        supplierPrice: 1, stock: 100, leadTimeDays: 1,
      });
      const pausedTrader = await createTrader(prisma);
      await createListing(prisma, {
        itemId: itemDoorId, supplierId: pausedTrader.id,
        supplierPrice: 2, stock: 100, leadTimeDays: 1, status: 'PAUSED',
      });

      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 1 });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);
      const res = await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerA))
        .expect(201);

      const supplierIds = res.body.map((o: any) => o.supplierId);
      expect(supplierIds).not.toContain(deadTrader.id);
      expect(supplierIds).not.toContain(pausedTrader.id);
    });
  });

  // ---------------- Full RFQ lifecycle ----------------

  describe('full lifecycle: create -> BOM -> competing offers -> accept', () => {
    let projectId: string;
    let bomDoorId: string;
    let winningOfferId: string; // trader1, cheaper
    let losingOfferId: string; // trader2

    it('customer creates a DRAFT project', async () => {
      const p = await apiCreateProject(customerA, { name: 'Lifecycle project' });
      projectId = p.id;
      expect(p.status).toBe('DRAFT');
      expect(p.bomItems).toEqual([]);
    });

    it('customer composes the BOM (door x2, machine x1)', async () => {
      const door = await apiAddBomItem(customerA, projectId, {
        itemId: itemDoorId,
        quantity: 2,
      });
      bomDoorId = door.id;
      await apiAddBomItem(customerA, projectId, { itemId: itemMachineId, quantity: 1 });
    });

    it('offers cannot be generated before the BOM is confirmed', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customerA))
        .expect(400);
    });

    it('customer confirms the BOM', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/confirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(res.body.bomConfirmedAt).not.toBeNull();
    });

    it('system generates two competing ranked offers with the 25% platform markup', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customerA))
        .expect(201);

      expect(res.body).toHaveLength(2); // trader3 lacks the machine -> excluded

      const [first, second] = res.body;
      // Rank 1: trader1 — supplier total 2*100 + 200 = 400; client 400*1.25 = 500
      expect(first.rank).toBe(1);
      expect(first.supplierId).toBe(trader1.traderProfileId);
      expect(first.totalPrice).toBeCloseTo(500, 6);
      expect(first.supplierTotalPrice).toBeCloseTo(400, 6);
      expect(first.deliveryEstimateDays).toBe(7); // max lead time of its items
      expect(first.coverageRatio).toBe(1);

      const doorLine = first.items.find((i: any) => i.bomItemId === bomDoorId);
      expect(doorLine.quantity).toBe(2);
      expect(doorLine.supplierUnitPrice).toBeCloseTo(100, 6);
      expect(doorLine.unitPrice).toBeCloseTo(125, 6); // marked-up client price
      expect(doorLine.totalPrice).toBeCloseTo(250, 6);

      // Rank 2: trader2 — supplier total 2*120 + 250 = 490; client 612.5
      expect(second.rank).toBe(2);
      expect(second.supplierId).toBe(trader2.traderProfileId);
      expect(second.totalPrice).toBeCloseTo(612.5, 6);
      expect(second.supplierTotalPrice).toBeCloseTo(490, 6);
      expect(second.deliveryEstimateDays).toBe(3);

      winningOfferId = first.id;
      losingOfferId = second.id;
    });

    it('owner reads the ranked offers back', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.map((o: any) => o.id)).toEqual([winningOfferId, losingOfferId]);
    });

    it('400: accept-offer requires an offerId', async () => {
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({})
        .expect(400);
    });

    it('404 IDOR: another customer cannot accept an offer on this project', async () => {
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerB))
        .send({ offerId: winningOfferId })
        .expect(404);
    });

    it('404: cannot accept an offer that belongs to a different project', async () => {
      const other = await apiCreateProject(customerA);
      const foreignOffer = await prisma.supplierOffer.create({
        data: {
          projectId: other.id,
          supplierId: trader1.traderProfileId!,
          totalPrice: 100,
          supplierTotalPrice: 80,
          availabilityScore: 100,
          coverageRatio: 1,
          deliveryEstimateDays: 1,
          rank: 1,
        },
      });
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ offerId: foreignOffer.id })
        .expect(404);
    });

    it('customer accepts the rank-1 offer: order + commission persisted, project awarded', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ offerId: winningOfferId })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.order.total).toBeCloseTo(500, 6);
      expect(res.body.order.status).toBe('PENDING');
      expect(res.body.order.orderNumber).toMatch(/^PRJ-\d{4}-\d{6}$/);
      expect(res.body.project.status).toBe('ORDERED');
      expect(res.body.project.assignedTraderId).toBe(trader1.traderProfileId);

      // Commission engine in the acceptance path (projects.service.acceptOffer):
      // commissionAmount = clientTotal - supplierTotal = 500 - 400 = 100
      // commissionRate   = 100 / 400 * 100 = 25 (%)
      const order = await prisma.projectOrder.findUnique({
        where: { id: res.body.order.id },
        include: { items: true },
      });
      expect(order!.traderId).toBe(trader1.traderProfileId);
      expect(order!.total).toBeCloseTo(500, 6);
      expect(order!.commissionAmount).toBeCloseTo(100, 6);
      expect(order!.commissionRate).toBeCloseTo(25, 6);
      expect(order!.commissionAccrued).toBe(false); // accrues only on delivery

      // Order items are stored at SUPPLIER prices (trader-facing payout basis)
      const doorItem = order!.items.find((i: any) => i.itemId === itemDoorId);
      expect(doorItem).toMatchObject({ quantity: 2 });
      expect(doorItem!.unitPrice).toBeCloseTo(100, 6);
      expect(doorItem!.totalPrice).toBeCloseTo(200, 6);
      const machineItem = order!.items.find((i: any) => i.itemId === itemMachineId);
      expect(machineItem!.unitPrice).toBeCloseTo(200, 6);

      const project = await prisma.project.findUnique({ where: { id: projectId } });
      expect(project!.status).toBe('ORDERED');
      expect(project!.assignedTraderId).toBe(trader1.traderProfileId);
      expect(project!.projectOrderId).toBe(order!.id);
    });

    it('GET /projects/:id/order now returns the created order', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/order`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.orderNumber).toMatch(/^PRJ-\d{4}-\d{6}$/);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.trader.id).toBe(trader1.traderProfileId);
    });

    it('400: owner cannot accept a second offer once awarded', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ offerId: losingOfferId })
        .expect(400);
      expect(res.body.message).toMatch(/already has an accepted offer/);
    });

    it('losing offer remains recorded; winner identified via the project award', async () => {
      // SupplierOffer has no status column — per the real flow the losing
      // offer simply stays ranked #2 while the award lives on the project.
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body).toHaveLength(2);
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      const winner = res.body.find((o: any) => o.supplierId === project!.assignedTraderId);
      expect(winner.id).toBe(winningOfferId);
    });

    // BUG: src/projects/offers.service.ts:28-44,202-204 — generateOffers only
    // checks bomConfirmedAt; it can be re-run on an ORDERED/awarded project,
    // where it first DELETES all historical offers (including the accepted
    // one's pricing trail) and re-creates fresh ones. Correct behavior: 400
    // once the project has a projectOrderId/ORDERED status.
    it.skip('400: offers cannot be regenerated on an awarded project (currently wipes history)', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customerA))
        .expect(400);

      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.map((o: any) => o.id)).toContain(winningOfferId);
    });
  });
});
