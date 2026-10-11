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
import { toNumber } from '../../src/common/money.util';
import { sealItemToken } from '../../src/projects/item-token.util';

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
  let admin: TestActor;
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
    admin = await createActor(app, 'ADMIN');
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
      ['get', `${P}/projects/${NIL}/orders`],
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
    it('400: spec missing', async () => {
      const { spec: _s, ...rest } = projectPayload();
      await http().post(`${P}/projects`).set(auth(customerA)).send(rest).expect(400);

      const orphans = await prisma.project.count({
        where: { installerId: customerA.id, specifications: { none: {} } },
      });
      expect(orphans).toBe(0);
    });

    it('201: doorOriginPreference accepted by the DTO is persisted', async () => {
      const res = await http()
        .post(`${P}/projects`)
        .set(auth(customerA))
        .send(projectPayload({}, { doorOriginPreference: 'EGYPT' }))
        .expect(201);
      expect(res.body.specifications[0].doorOriginPreference).toBe('EGYPT');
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
        // Customer payloads carry the project-scoped opaque token, never the
        // raw catalog id (disintermediation guard). The token is deterministic
        // per (project, item), so equality still proves the AUTOMATIC rule won.
        itemId: sealItemToken(body.id, itemAutoDoorId),
        requiredAttributes: { grade: 'A', control: 'MICROPROCESSOR', floors: 6 },
      });
      expect(JSON.stringify(body.bomItems)).not.toContain(itemAutoDoorId);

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
      expect(door.itemId).toBe(sealItemToken(body.id, itemManualDoorId));
      // The DB row keeps the raw id — only the payload is tokenized.
      const dbRow = await getPrisma(app).billOfMaterialItem.findFirst({
        where: { projectId: body.id, category: 'DOOR' },
      });
      expect(dbRow!.itemId).toBe(itemManualDoorId);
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
      expect(res.body.projectOrders).toEqual([]);
    });
  });

  // ---------------- GET /projects/:id/orders ----------------

  describe('GET /projects/:id/orders', () => {
    it('404: project without an order', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/orders`).set(auth(customerA)).expect(404);
    });

    it('404 IDOR: another customer cannot probe the orders', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/orders`).set(auth(customerB)).expect(404);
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

    it('201: adding a BOM item clears a previous confirmation and reverts to DRAFT', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);
      expect((await prisma.project.findUnique({ where: { id: p.id } }))?.status).toBe(
        'PENDING_QUOTES',
      );

      await apiAddBomItem(customerA, p.id, { itemId: itemMachineId });
      const after = await prisma.project.findUnique({ where: { id: p.id } });
      expect(after!.bomConfirmedAt).toBeNull();
      expect(after!.status).toBe('DRAFT');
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

    it('201: confirm sets bomConfirmedAt and moves to PENDING_QUOTES; unconfirm clears it and returns to DRAFT', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });

      const confirmed = await http()
        .post(`${P}/projects/${p.id}/confirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(confirmed.body.bomConfirmedAt).not.toBeNull();
      expect(confirmed.body.status).toBe('PENDING_QUOTES');

      const unconfirmed = await http()
        .post(`${P}/projects/${p.id}/unconfirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(unconfirmed.body.bomConfirmedAt).toBeNull();
      expect(unconfirmed.body.status).toBe('DRAFT');
    });

    it('unconfirming a QUOTED project returns it to DRAFT and supersedes its PUBLISHED quote', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 1 });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const adminOffers = await http()
        .get(`${P}/projects/${p.id}/offers`)
        .set(auth(admin))
        .expect(200);
      const offer = adminOffers.body[0];
      await http()
        .post(`${P}/admin/projects/${p.id}/quote`)
        .set(auth(admin))
        .send({
          offerId: offer.id,
          customerPrice: Number(offer.supplierTotalPrice) * 1.3,
          deliveryDays: 10,
        })
        .expect(201);

      const quoted = await prisma.project.findUnique({ where: { id: p.id } });
      expect(quoted?.status).toBe('QUOTED');

      await http().post(`${P}/projects/${p.id}/unconfirm-bom`).set(auth(customerA)).expect(201);

      const reverted = await prisma.project.findUnique({ where: { id: p.id } });
      expect(reverted?.status).toBe('DRAFT');
      expect(reverted?.bomConfirmedAt).toBeNull();

      // The published quote was priced for the BOM that just got
      // invalidated — it must never be left live and inconsistent.
      const quote = await prisma.projectQuote.findFirst({ where: { projectId: p.id } });
      expect(quote?.status).toBe('SUPERSEDED');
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

    it('200: returns scored matches with supplier listings hidden, marked-up price, masked identity', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 2 });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const res = await http()
        .get(`${P}/projects/${p.id}/matching-items`)
        .set(auth(customerA))
        .expect(200);

      expect(res.body.projectId).toBe(p.id);
      expect(res.body.totalBomItems).toBe(1);
      // Candidates expose a project-scoped opaque token as their id — the raw
      // catalog id must never appear pre-award.
      expect(JSON.stringify(res.body.matchingItems)).not.toContain(itemDoorId);
      const door = res.body.matchingItems.find(
        (m: any) => m.id === sealItemToken(p.id, itemDoorId),
      );
      expect(door).toBeDefined();
      expect(door.matchScore).toBeGreaterThan(0);
      expect(door.supplierListings).toBeUndefined(); // supplier details hidden
      // The customer sees the same price the public catalogue shows for this
      // item (pricing engine). It used to be min supplier price x 1.25, which
      // let a customer back out the supplier's cost (2026-09-25 audit).
      const catalog = await http().get(`${P}/client/items/${itemDoorId}`).expect(200);
      expect(Number(door.finalPrice)).toBeCloseTo(Number(catalog.body.finalPrice), 2);
      expect(Number(door.finalPrice)).not.toBeCloseTo(62.5, 2);
      expect(door.stockAvailability.isAvailable).toBe(true);
      // Catalog names remain visible; supplier identity and real ids stay hidden.
      expect(door.masked).toBe(false);
      expect(door.name).toBeTruthy();
      expect(door.brand).toBeUndefined();
      expect(door.specifications).toBeUndefined();
    });
  });

  // ---------------- generate-offers / offers ----------------

  describe('offers', () => {
    it('POST generate-offers is admin-only (2026-09-21): a customer gets 403', async () => {
      await http()
        .post(`${P}/projects/${NIL}/generate-offers`)
        .set(auth(customerA))
        .expect(403);
    });

    it('POST generate-offers 404: nonexistent project (admin)', async () => {
      await http()
        .post(`${P}/projects/${NIL}/generate-offers`)
        .set(auth(admin))
        .expect(404);
    });

    it('GET offers is admin-only (2026-09-21): a customer gets 403, existing project or not', async () => {
      await http().get(`${P}/projects/${NIL}/offers`).set(auth(customerA)).expect(403);
    });

    it('GET offers 404: nonexistent project (admin)', async () => {
      await http().get(`${P}/projects/${NIL}/offers`).set(auth(admin)).expect(404);
    });

    it('400: cannot generate offers before BOM confirmation (admin, manual retry path)', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(admin))
        .expect(400);
    });

    it('400: BOM items without a selected item block offer generation (admin, manual retry path)', async () => {
      // The rich pattern's MACHINE line has no selection rule -> itemId null.
      // confirm-bom's internal auto-generation fails silently (caught +
      // logged) for the same reason; the project just sits in
      // PENDING_QUOTES until admin retries by hand.
      const p = await apiCreateProject(customerA, { patternId: richPatternId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);
      const res = await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(admin))
        .expect(400);
      expect(res.body.message).toMatch(/من غير صنف محدد/);
    });

    it('generate-offers is admin-only regardless of project ownership', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      // Even the project owner is blocked — offer generation is internal
      // working material now, not a customer action.
      await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerA))
        .expect(403);
      // A non-owner customer is blocked the same way.
      await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(customerB))
        .expect(403);
    });

    it('IDOR: admin can regenerate offers for a project they do not own', async () => {
      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const res = await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(admin))
        .expect(201);

      // A single-line BOM every stocking supplier covers in full: no
      // unfulfillable items, full coverage. (Admin's manual retry path is
      // now the only place this response is ever observed — the customer
      // route was closed in Task 12.)
      expect(res.body.unfulfillableItems).toEqual([]);
      expect(res.body.offers.length).toBeGreaterThan(0);
      for (const offer of res.body.offers) {
        expect(offer.coverageRatio).toBe(1);
      }
    });

    it('IDOR: non-owner cannot read offers (403 — no customer can, admin-only route)', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/offers`).set(auth(customerB)).expect(403);
    });

    it('IDOR: admin reads offers for any project, but still 404s on a nonexistent one', async () => {
      const p = await apiCreateProject(customerA);
      await http().get(`${P}/projects/${p.id}/offers`).set(auth(admin)).expect(200);
    });

    it('offers exclude non-ACTIVE listings and deactivated suppliers', async () => {
      const deadTrader = await createTrader(prisma, { isActive: false });
      await createListing(prisma, {
        itemId: itemDoorId, supplierId: deadTrader.id,
        supplierPrice: 1, stock: 100, leadTimeDays: 1,
      });
      const inactiveListingTrader = await createTrader(prisma);
      await createListing(prisma, {
        itemId: itemDoorId, supplierId: inactiveListingTrader.id,
        supplierPrice: 2, stock: 100, leadTimeDays: 1, status: 'INACTIVE',
      });

      const p = await apiCreateProject(customerA);
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 1 });
      // Confirming the BOM generates offers internally (Task 12) — no
      // separate generate-offers call needed.
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      // Supplier ids are anonymized in the customer response — assert on the
      // persisted offers instead.
      const stored = await prisma.supplierOffer.findMany({
        where: { projectId: p.id },
      });
      const supplierIds = stored.map((o) => o.supplierId);
      expect(supplierIds).not.toContain(deadTrader.id);
      expect(supplierIds).not.toContain(inactiveListingTrader.id);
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

    it('offers cannot be generated before the BOM is confirmed (admin, manual retry path)', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(admin))
        .expect(400);
    });

    it('customer confirms the BOM, which generates offers internally (Task 12) and moves to PENDING_QUOTES', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/confirm-bom`)
        .set(auth(customerA))
        .expect(201);
      expect(res.body.bomConfirmedAt).not.toBeNull();
      expect(res.body.status).toBe('PENDING_QUOTES');
      // No offer or supplier data reaches the customer via this response —
      // offers are Montra's internal working material.
      expect(res.body.offers).toBeUndefined();
      expect(res.body.supplierTotalPrice).toBeUndefined();
    });

    it('two competing ranked offers were generated with the 25% platform markup (internal — admin/accounting view)', async () => {
      // Offers never reach the customer response; assert on the persisted
      // offers instead, the same way admin/accounting would read them.
      const stored = await prisma.supplierOffer.findMany({
        where: { projectId },
        orderBy: { rank: 'asc' },
        include: { items: true },
      });
      expect(stored).toHaveLength(2); // trader3 lacks the machine -> excluded

      // Rank 1: trader1 — supplier total 2*100 + 200 = 400; client 400*1.25 = 500
      expect(stored[0].supplierId).toBe(trader1.traderProfileId);
      expect(toNumber(stored[0].supplierTotalPrice)).toBeCloseTo(400, 6);
      expect(toNumber(stored[0].totalPrice)).toBeCloseTo(500, 6);
      expect(stored[0].deliveryEstimateDays).toBe(7); // max lead time of its items
      expect(stored[0].coverageRatio).toBe(1);
      const storedDoorLine = stored[0].items.find(
        (i) => i.bomItemId === bomDoorId,
      )!;
      expect(toNumber(storedDoorLine.supplierUnitPrice)).toBeCloseTo(100, 6);
      expect(toNumber(storedDoorLine.unitPrice)).toBeCloseTo(125, 6); // marked-up client price
      expect(toNumber(storedDoorLine.totalPrice)).toBeCloseTo(250, 6);

      // Rank 2: trader2 — supplier total 2*120 + 250 = 490; client 612.5
      expect(stored[1].supplierId).toBe(trader2.traderProfileId);
      expect(toNumber(stored[1].supplierTotalPrice)).toBeCloseTo(490, 6);
      expect(toNumber(stored[1].totalPrice)).toBeCloseTo(612.5, 6);
      expect(stored[1].deliveryEstimateDays).toBe(3);

      winningOfferId = stored[0].id;
      losingOfferId = stored[1].id;
    });

    it('the ranked offers are readable by admin (GET /offers is admin-only, 2026-09-21)', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.map((o: any) => o.id)).toEqual([winningOfferId, losingOfferId]);

      // The owning customer gets 403 on this route regardless.
      await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customerA))
        .expect(403);
    });

    it('400: accept-offer refuses until admin has published a Montra quote', async () => {
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(400);
    });

    it('admin publishes the Montra quote for the winning offer', async () => {
      await http()
        .post(`${P}/admin/projects/${projectId}/quote`)
        .set(auth(admin))
        .send({ offerId: winningOfferId, customerPrice: 650, deliveryDays: 10 })
        .expect(201);
    });

    it('404 IDOR: another customer cannot accept the quote on this project', async () => {
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerB))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(404);
    });

    // Which supplier fulfils the accepted quote is admin-decided (the
    // published ProjectQuote), not caller-supplied, since the 2026-09-20
    // supplier-anonymity rewrite — a body offerId (legacy frontend-client
    // shape) is accepted but ignored. The old "foreign offerId" IDOR vector
    // this used to guard against no longer exists by construction.
    it('customer accepts the rank-1 offer: order + commission persisted, project awarded', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ offerId: 'some-unrelated-offer-id', quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(201);

      expect(res.body.success).toBe(true);
      // Billed at the PUBLISHED quote price (650), not the offer's own
      // markup total (500) — admin priced this quote independently (spec
      // Decision 2 / "New model"; fix round 1).
      expect(toNumber(res.body.order.total)).toBeCloseTo(650, 6);
      expect(res.body.order.status).toBe('PENDING');
      expect(res.body.order.orderNumber).toMatch(/^PRJ-\d{4}-\d{13}-\d{3}-[A-Z0-9]{5}$/);
      expect(res.body.project.status).toBe('ORDERED');
      // The awarded supplier is never revealed to the customer, even in the
      // accept-offer response itself (privacy: project-privacy.ts).
      expect(res.body.project.assignedTraderId).toBeUndefined();
      expect(res.body.project.assignedTrader).toBeUndefined();
      expect(res.body.order.trader).toBeUndefined();

      // Commission engine in the acceptance path (projects.service.acceptOffer):
      // commissionAmount = publishedPrice - supplierTotal = 650 - 400 = 250
      // commissionRate   = 250 / 400 * 100 = 62.5 (%)
      const order = await prisma.projectOrder.findUnique({
        where: { id: res.body.order.id },
        include: { items: true },
      });
      expect(order!.traderId).toBe(trader1.traderProfileId);
      expect(toNumber(order!.total)).toBeCloseTo(650, 6);
      expect(toNumber(order!.commissionAmount)).toBeCloseTo(250, 6);
      expect(toNumber(order!.commissionRate)).toBeCloseTo(62.5, 6);
      expect(order!.commissionAccrued).toBe(false); // accrues only on delivery

      // Order items are stored at SUPPLIER prices (trader-facing payout
      // basis) — unchanged by the customer-side re-price. Supplier dues
      // never move because admin priced the customer differently.
      const doorItem = order!.items.find((i: any) => i.itemId === itemDoorId);
      expect(doorItem).toMatchObject({ quantity: 2 });
      expect(toNumber(doorItem!.unitPrice)).toBeCloseTo(100, 6);
      expect(toNumber(doorItem!.totalPrice)).toBeCloseTo(200, 6);
      const machineItem = order!.items.find((i: any) => i.itemId === itemMachineId);
      expect(toNumber(machineItem!.unitPrice)).toBeCloseTo(200, 6);
      expect(toNumber(machineItem!.totalPrice)).toBeCloseTo(200, 6);
      // The two lines' (published, client-side) totals sum to exactly the
      // published price — no cent lost or gained to rounding.
      expect(toNumber(order!.total)).toBe(650);

      const project = await prisma.project.findUnique({ where: { id: projectId } });
      expect(project!.status).toBe('ORDERED');
      expect(project!.assignedTraderId).toBe(trader1.traderProfileId);
      const projectOrders = await prisma.projectOrder.findMany({ where: { projectId } });
      expect(projectOrders.map((o) => o.id)).toEqual([order!.id]);

      // The awarded supplier is notified of the new project order.
      const awardNote = await prisma.notification.findFirst({
        where: {
          traderId: trader1.traderProfileId!,
          link: `/dashboard/project-orders/${order!.id}`,
        },
      });
      expect(awardNote).not.toBeNull();
    });

    it('GET /projects/:id/orders now returns the created order', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/orders`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].orderNumber).toMatch(/^PRJ-\d{4}-\d{13}-\d{3}-[A-Z0-9]{5}$/);
      expect(res.body[0].items).toHaveLength(2);
      // The awarded supplier is never revealed to the customer.
      expect(res.body[0].trader).toBeUndefined();
      expect(res.body[0].traderId).toBeUndefined();
      // Nor is Montra's margin on top of what the supplier is owed — the
      // previous test proved the DB row carries commissionAmount 250 /
      // commissionRate 62.5 (INTERNAL_COST_FIELDS, supplier-privacy.ts).
      expect(res.body[0].commissionRate).toBeUndefined();
      expect(res.body[0].commissionAmount).toBeUndefined();
      expect(res.body[0].commissionAccrued).toBeUndefined();
    });

    /**
     * ProjectOrderItem rows are stored at SUPPLIER prices while
     * ProjectOrder.total is the marked-up customer price, so the raw rows used
     * to show the customer a list of supplier costs under a bigger total —
     * the platform's margin, line by line. The customer payload now carries
     * customer prices that add up to the total; the trader and admin payloads
     * are unchanged.
     */
    describe('customer project-order lines add up and hide supplier cost', () => {
      // Fixture arithmetic: supplier 2x100 + 1x200 = 400; admin published the
      // Montra quote at 650. Customer lines split 650 by supplier value
      // (200 : 200): door 325, machine 325. Sum = 650 = order total.
      const assertCustomerOrderShape = (order: any) => {
        expect(toNumber(order.total)).toBe(650);

        const lineSum = order.items.reduce(
          (acc: number, item: any) => acc + toNumber(item.totalPrice),
          0,
        );
        expect(lineSum).toBe(toNumber(order.total));

        const doorLine = order.items.find((i: any) => i.itemId === itemDoorId);
        expect(toNumber(doorLine.quantity)).toBe(2);
        expect(toNumber(doorLine.unitPrice)).toBe(162.5);
        expect(toNumber(doorLine.totalPrice)).toBe(325);
        const machineLine = order.items.find((i: any) => i.itemId === itemMachineId);
        expect(toNumber(machineLine.unitPrice)).toBe(325);
        expect(toNumber(machineLine.totalPrice)).toBe(325);

        // Nothing that reveals what the platform pays or earns.
        expect(order.commissionAmount).toBeUndefined();
        expect(order.commissionRate).toBeUndefined();
        expect(order.supplierTotal).toBeUndefined();
        for (const item of order.items) {
          expect(item.supplierPrice).toBeUndefined();
          expect(item.supplierUnitPrice).toBeUndefined();
          expect(item.supplierSubtotal).toBeUndefined();
          expect(item.supplierTotalPrice).toBeUndefined();
        }
      };

      it('GET /projects/:id/orders: lines sum to the total, no supplier price or margin', async () => {
        const res = await http()
          .get(`${P}/projects/${projectId}/orders`)
          .set(auth(customerA))
          .expect(200);
        expect(res.body).toHaveLength(1);
        assertCustomerOrderShape(res.body[0]);
      });

      it('GET /projects/:id: the embedded projectOrders get the same treatment', async () => {
        const res = await http()
          .get(`${P}/projects/${projectId}`)
          .set(auth(customerA))
          .expect(200);
        expect(res.body.projectOrders).toHaveLength(1);
        assertCustomerOrderShape(res.body.projectOrders[0]);
      });

      it('the trader still sees supplier prices on the same order', async () => {
        const order = await prisma.projectOrder.findFirst({ where: { projectId } });
        const res = await http()
          .get(`${P}/trader/project-orders/${order!.id}`)
          .set(auth(trader1))
          .expect(200);

        // Supplier total, not the customer total.
        expect(toNumber(res.body.total)).toBeCloseTo(400, 6);
        expect(toNumber(res.body.supplierTotal)).toBeCloseTo(400, 6);
        const doorLine = res.body.items.find((i: any) => i.itemId === itemDoorId);
        expect(toNumber(doorLine.supplierPrice)).toBeCloseTo(100, 6);
        expect(toNumber(doorLine.supplierSubtotal)).toBeCloseTo(200, 6);
        expect(res.body.commissionAmount).toBeUndefined();
      });

      it('the admin view is unchanged: customer total, commission and supplier lines', async () => {
        const admin = await createActor(app, 'ADMIN');
        const res = await http()
          .get(`${P}/admin/projects/${projectId}`)
          .set(auth(admin))
          .expect(200);

        const order = res.body.orders?.[0] ?? res.body.projectOrders?.[0];
        expect(order).toBeDefined();
        expect(toNumber(order.total)).toBeCloseTo(650, 6);
        expect(toNumber(order.commissionAmount)).toBeCloseTo(250, 6);
        expect(toNumber(order.commissionRate)).toBeCloseTo(62.5, 6);
        const doorLine = order.items.find((i: any) => i.itemId === itemDoorId);
        expect(toNumber(doorLine.unitPrice)).toBeCloseTo(100, 6);
        expect(toNumber(doorLine.totalPrice)).toBeCloseTo(200, 6);
      });
    });

    it('GET /projects/:id also drops the commission fields from the embedded projectOrders', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.projectOrders).toHaveLength(1);
      const order = res.body.projectOrders[0];
      expect(order.trader).toBeUndefined();
      expect(order.traderId).toBeUndefined();
      expect(order.commissionRate).toBeUndefined();
      expect(order.commissionAmount).toBeUndefined();
      expect(order.commissionAccrued).toBeUndefined();
    });

    it('400: owner cannot accept a second time once awarded', async () => {
      // The quote flipped PUBLISHED -> ACCEPTED on the first accept, so the
      // pre-flight "is there a published quote" lookup now finds nothing —
      // the awarded-guard message from the transaction is unreachable a
      // second time.
      const res = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(400);
      expect(res.body.message).toMatch(/لا يوجد عرض سعر منشور/);
    });

    it('400: re-confirming the BOM on an awarded project is rejected and its status never changes', async () => {
      const before = await prisma.project.findUnique({ where: { id: projectId } });
      expect(before?.status).toBe('ORDERED');

      await http()
        .post(`${P}/projects/${projectId}/confirm-bom`)
        .set(auth(customerA))
        .expect(400);

      const after = await prisma.project.findUnique({ where: { id: projectId } });
      expect(after?.status).toBe('ORDERED');
      expect(after?.updatedAt).toEqual(before?.updatedAt);
    });

    it('losing offer remains recorded; winner identified via the project award', async () => {
      // SupplierOffer has no status column — per the real flow the losing
      // offer simply stays ranked #2 while the award lives on the project.
      // (admin-only view — GET /offers is locked to customers, 2026-09-21)
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toHaveLength(2);
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      const winner = res.body.find((o: any) => o.supplierId === project!.assignedTraderId);
      expect(winner.id).toBe(winningOfferId);
    });

    it('400: offers cannot be regenerated on an awarded project (admin, manual retry path)', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(admin))
        .expect(400);

      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.map((o: any) => o.id)).toContain(winningOfferId);
    });
  });

  // ---------------- Composite offers: no single supplier covers the BOM ----------------

  describe('composite offer lifecycle: BOM split across suppliers', () => {
    let trader4: TestActor; // stocks only the rail item
    let itemRailId: string;
    let projectId: string;
    let compositeOfferId: string;

    beforeAll(async () => {
      trader4 = await createActor(app, 'TRADER');
      const catRail = await createCategory(prisma, { name: `Guide Rails ${Date.now()}` });
      itemRailId = (await createItem(prisma, { categoryId: catRail.id })).id;
      // Only trader4 stocks the rail; nobody who stocks the machine has it.
      await createListing(prisma, {
        itemId: itemRailId, supplierId: trader4.traderProfileId!,
        supplierPrice: 60, stock: 10, leadTimeDays: 4,
      });
    });

    it('generates a single COMPOSITE offer when only the union covers the BOM', async () => {
      const p = await apiCreateProject(customerA, { name: 'Composite project' });
      projectId = p.id;
      await apiAddBomItem(customerA, projectId, { itemId: itemMachineId, quantity: 1 });
      await apiAddBomItem(customerA, projectId, { itemId: itemRailId, quantity: 2 });
      // Confirming the BOM generates offers internally (Task 12) — no
      // separate generate-offers call needed.
      await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customerA)).expect(201);

      // Offers never reach the customer; read them back the way
      // admin/accounting would, via the admin-only offers route.
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toHaveLength(1);
      const offer = res.body[0];
      compositeOfferId = offer.id;

      expect(offer.type).toBe('COMPOSITE');
      expect(offer.supplierId).toBeNull();
      expect(offer.supplierCount).toBe(2);
      expect(offer.rank).toBe(1);
      expect(offer.coverageRatio).toBe(1);
      // machine from trader1 (cheapest: 200) + rail x2 from trader4 (60 each)
      // supplier total 320 -> client total 320 * 1.25 = 400
      expect(offer.totalPrice).toBeCloseTo(400, 6);
      // Admin keeps the internal cost trail (= platform margin).
      expect(offer.supplierTotalPrice).toBeCloseTo(320, 6);
      expect(offer.deliveryEstimateDays).toBe(7); // machine lead time dominates

      // The real per-line supplier assignment persists on the stored offer
      // items.
      const storedLines = await prisma.supplierOfferItem.findMany({
        where: { offerId: offer.id },
      });
      const machineLine = storedLines.find((i) => i.itemId === itemMachineId)!;
      const railLine = storedLines.find((i) => i.itemId === itemRailId)!;
      expect(machineLine.supplierId).toBe(trader1.traderProfileId);
      expect(railLine.supplierId).toBe(trader4.traderProfileId);
      expect(railLine.quantity).toBe(2);

      // The customer's own view of the same (composite) project carries no
      // offers or supplier data at all — not even anonymized. This is the
      // general findOne behavior (2026-09-21), exercised here on a
      // multi-supplier composite offer specifically.
      const customerView = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customerA))
        .expect(200);
      expect(customerView.body.offers).toEqual([]);
      const customerBody = JSON.stringify(customerView.body);
      expect(customerBody).not.toContain(trader1.traderProfileId);
      expect(customerBody).not.toContain(trader4.traderProfileId);
    });

    it('admin publishes the Montra quote for the composite offer', async () => {
      await http()
        .post(`${P}/admin/projects/${projectId}/quote`)
        .set(auth(admin))
        .send({ offerId: compositeOfferId, customerPrice: 500, deliveryDays: 10 })
        .expect(201);
    });

    it('accepting the composite offer creates one ProjectOrder per supplier', async () => {
      const res = await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.orders).toHaveLength(2);
      expect(res.body.project.status).toBe('ORDERED');
      // The awarded supplier(s) are never revealed to the customer — not
      // even the composite-award "no single trader" null used to convey.
      expect(res.body.project.assignedTraderId).toBeUndefined();
      expect(res.body.orders.every((o: any) => o.trader === undefined)).toBe(
        true,
      );

      const orders = await prisma.projectOrder.findMany({
        where: { projectId },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      });
      expect(orders).toHaveLength(2);
      // Distinct sequential order numbers
      expect(new Set(orders.map((o) => o.orderNumber)).size).toBe(2);

      const machineOrder = orders.find((o) => o.traderId === trader1.traderProfileId)!;
      const railOrder = orders.find((o) => o.traderId === trader4.traderProfileId)!;

      // Per-order totals are billed at the PUBLISHED quote price (500), not
      // the composite offer's own markup total (400) — scaled proportionally
      // per line (ratio 500/400 = 1.25) so the two orders still sum to
      // exactly what was published, not what the offer computed.
      // machine: published 250*1.25=312.5, supplier 200 -> commission 112.5
      expect(toNumber(machineOrder.total)).toBeCloseTo(312.5, 6);
      expect(toNumber(machineOrder.commissionAmount)).toBeCloseTo(112.5, 6);
      expect(toNumber(machineOrder.commissionRate)).toBeCloseTo(56.25, 6);
      expect(machineOrder.items).toHaveLength(1);
      // Supplier dues are untouched by the customer-side re-price.
      expect(toNumber(machineOrder.items[0].unitPrice)).toBeCloseTo(200, 6);

      // rail x2: published 150*1.25=187.5, supplier 120 -> commission 67.5
      expect(toNumber(railOrder.total)).toBeCloseTo(187.5, 6);
      expect(toNumber(railOrder.commissionAmount)).toBeCloseTo(67.5, 6);
      expect(railOrder.items[0].quantity).toBe(2);
      expect(toNumber(railOrder.items[0].unitPrice)).toBeCloseTo(60, 6);

      // The two per-supplier orders sum to exactly the published price —
      // no cent lost or gained to rounding across the split.
      expect(toNumber(machineOrder.total) + toNumber(railOrder.total)).toBe(500);
    });

    it('GET /projects/:id/orders returns both per-supplier orders without naming either supplier', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/orders`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body).toHaveLength(2);
      for (const order of res.body) {
        expect(order.trader).toBeUndefined();
        expect(order.traderId).toBeUndefined();
        // Neither per-supplier order's commission — the DB rows carry
        // commissionAmount 112.5 and 67.5 (asserted above) — reaches the
        // customer.
        expect(order.commissionRate).toBeUndefined();
        expect(order.commissionAmount).toBeUndefined();
        expect(order.commissionAccrued).toBeUndefined();
      }
      // Still distinguishable as two separate per-supplier orders by total.
      const totals = res.body.map((o: any) => toNumber(o.total)).sort((a: number, b: number) => a - b);
      expect(totals[0]).toBeCloseTo(187.5, 6);
      expect(totals[1]).toBeCloseTo(312.5, 6);
    });

    it('400: cannot accept again once the composite award exists', async () => {
      await http()
        .post(`${P}/projects/${projectId}/accept-offer`)
        .set(auth(customerA))
        .send({ offerId: compositeOfferId, quoteId: await publishedQuoteId(prisma, projectId) })
        .expect(400);
    });

    it('rejects acceptance when supplier stock dropped below the offer quantities', async () => {
      // Fresh project needing the rail; drain trader4's stock after the offer.
      const p = await apiCreateProject(customerA, { name: 'Stale composite' });
      await apiAddBomItem(customerA, p.id, { itemId: itemMachineId, quantity: 1 });
      await apiAddBomItem(customerA, p.id, { itemId: itemRailId, quantity: 2 });
      // Confirming the BOM generates offers internally (Task 12) — no
      // separate generate-offers call needed.
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      const adminOffers = await http()
        .get(`${P}/admin/projects/${p.id}/offers`)
        .set(auth(admin))
        .expect(200);
      const adminOffer = adminOffers.body[0];
      const offerId = adminOffer.id;
      await http()
        .post(`${P}/admin/projects/${p.id}/quote`)
        .set(auth(admin))
        .send({
          offerId,
          customerPrice: Number(adminOffer.supplierTotalPrice) * 1.3,
          deliveryDays: 10,
        })
        .expect(201);

      await prisma.supplierListing.updateMany({
        where: { supplierId: trader4.traderProfileId!, itemId: itemRailId },
        data: { stock: 1 },
      });

      const res = await http()
        .post(`${P}/projects/${p.id}/accept-offer`)
        .set(auth(customerA))
        .send({ quoteId: await publishedQuoteId(prisma, p.id) })
        .expect(400);
      expect(res.body.message).toMatch(/no longer available/);

      // No partial award was committed
      expect(
        await prisma.projectOrder.count({ where: { projectId: p.id } }),
      ).toBe(0);

      // restore for any later suites
      await prisma.supplierListing.updateMany({
        where: { supplierId: trader4.traderProfileId!, itemId: itemRailId },
        data: { stock: 10 },
      });
    });

    it('reports unfulfillable items when even the union cannot cover the BOM', async () => {
      const catOrphan = await createCategory(prisma, { name: `Orphans ${Date.now()}` });
      const orphanItemId = (await createItem(prisma, { categoryId: catOrphan.id })).id;

      const p = await apiCreateProject(customerA, { name: 'Unfulfillable' });
      await apiAddBomItem(customerA, p.id, { itemId: itemDoorId, quantity: 1 });
      await apiAddBomItem(customerA, p.id, { itemId: orphanItemId, quantity: 3 });
      await http().post(`${P}/projects/${p.id}/confirm-bom`).set(auth(customerA)).expect(201);

      // Auto-generation on confirm-bom fails to cover the BOM and is caught
      // silently inside confirmBom; use the admin manual-retry path to
      // observe the unfulfillableItems report directly.
      const res = await http()
        .post(`${P}/projects/${p.id}/generate-offers`)
        .set(auth(admin))
        .expect(201);

      expect(res.body.offers).toEqual([]);
      expect(res.body.unfulfillableItems).toHaveLength(1);
      expect(res.body.unfulfillableItems[0]).toMatchObject({
        quantity: 3,
      });

      // The project stays in PENDING_QUOTES rather than reverting to DRAFT —
      // it remains visible in admin's queue for manual handling.
      const project = await prisma.project.findUnique({ where: { id: p.id } });
      expect(project?.status).toBe('PENDING_QUOTES');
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
