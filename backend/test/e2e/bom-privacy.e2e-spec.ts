import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Disintermediation guard (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
 *
 * The customer's project payload shows catalog material names but never the
 * brand/model/specs or raw catalog ids of the items resolved for BOM lines,
 * and never a supplier. Montra-managed awarding is removed (docs/ARCHIVE.md):
 * a project awarded before (status ORDERED) shows raw ids but never its
 * legacy awarded supplier; the retired routes answer 410.
 */
describe('BOM privacy / disintermediation guard (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;
  let trader1: TestActor; // cheaper — rank 1
  let trader2: TestActor;
  let trader1CompanyName: string;
  let trader2CompanyName: string;

  let itemDoorId: string;
  let itemMachineId: string;

  const projectPayload = () => ({
    name: 'Privacy project',
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 1,
    spec: {
      capacityKg: 630,
      speedMps: 1.0,
      stops: 6,
      doorType: 'AUTOMATIC',
      machineType: 'GEARLESS',
      controlType: 'MICROPROCESSOR',
    },
  });

  const http = () => request(app.getHttpServer());

  /** Create project + BOM (generic roles) + confirm. */
  const setupProject = async () => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload())
      .expect(201);
    const projectId = created.body.id;
    await http()
      .post(`${P}/projects/${projectId}/bom-items`)
      .set(auth(customer))
      .send({
        itemId: itemDoorId,
        quantity: 2,
        unit: 'PCS',
        productRole: 'Landing Door',
      })
      .expect(201);
    await http()
      .post(`${P}/projects/${projectId}/bom-items`)
      .set(auth(customer))
      .send({
        itemId: itemMachineId,
        quantity: 1,
        unit: 'PCS',
        productRole: 'Traction Machine 6.3kW',
      })
      .expect(201);
    await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customer)).expect(201);
    return { projectId };
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    trader1 = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    trader1CompanyName = (
      await prisma.traderProfile.findUniqueOrThrow({
        where: { id: trader1.traderProfileId! },
      })
    ).companyName;
    trader2CompanyName = (
      await prisma.traderProfile.findUniqueOrThrow({
        where: { id: trader2.traderProfileId! },
      })
    ).companyName;

    await prisma.systemSetting.create({
      data: { key: 'platform_commission_rate', value: '0.25', category: 'pricing' },
    });
    // Fallback active pattern with no items -> projects start with empty BOM.
    await prisma.bomPattern.create({
      data: { name: 'Active empty pattern', isActive: true, priority: 100 },
    });

    const catDoor = await createCategory(prisma, { name: `Doors ${Date.now()}` });
    const catMachine = await createCategory(prisma, {
      name: `Machines ${Date.now()}`,
    });
    itemDoorId = (
      await createItem(prisma, {
        categoryId: catDoor.id,
        name: 'Fermator 40/10 Premium',
        brand: 'Fermator',
        specifications: { partNumber: 'F-40-10-P' },
      })
    ).id;
    itemMachineId = (
      await createItem(prisma, {
        categoryId: catMachine.id,
        name: 'Montanari MGX25 6.3kW',
        brand: 'Montanari',
        specifications: { partNumber: 'MGX25-63' },
      })
    ).id;

    for (const [trader, doorPrice, machinePrice] of [
      [trader1, 100, 200],
      [trader2, 120, 250],
    ] as const) {
      await createListing(prisma, {
        itemId: itemDoorId,
        supplierId: trader.traderProfileId!,
        supplierPrice: doorPrice,
        stock: 10,
        leadTimeDays: 5,
      });
      await createListing(prisma, {
        itemId: itemMachineId,
        supplierId: trader.traderProfileId!,
        supplierPrice: machinePrice,
        stock: 10,
        leadTimeDays: 7,
      });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('pre-award masking', () => {
    let projectId: string;

    it('GET /projects/:id shows material names while hiding supplier internals', async () => {
      ({ projectId } = await setupProject());

      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      for (const bomItem of res.body.bomItems) {
        expect(bomItem.item.masked).toBe(false);
        expect(bomItem.item.name).toBeTruthy();
        expect(bomItem.item.brand).toBeUndefined();
        expect(bomItem.item.specifications).toBeUndefined();
        expect(bomItem.item.description).toBeUndefined();
        // category survives so the table can still group lines
        expect(bomItem.item.category?.name).toBeTruthy();
      }
      const names = JSON.stringify(res.body.bomItems);
      expect(names).toContain('Fermator');
      expect(names).toContain('Montanari');
    });

    it('GET /projects/:id names no supplier and carries no offers / orders', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);
      expect(res.body.offers).toBeUndefined();
      expect(res.body.projectOrders).toBeUndefined();
      const json = JSON.stringify(res.body);
      expect(json).not.toContain(trader1CompanyName);
      expect(json).not.toContain(trader2CompanyName);
    });

    it('the retired offers route answers 410 for everyone', async () => {
      for (const actor of [customer, admin]) {
        const res = await http().get(`${P}/projects/${projectId}/offers`).set(auth(actor));
        expect(res.status).toBe(410);
        expect(res.body.code).toBe('PROJECT_AWARDING_RETIRED');
      }
    });
  });

  describe('a project awarded before the removal (ORDERED)', () => {
    it('reveals raw catalog ids but never the legacy awarded supplier, and stays read-only', async () => {
      const { projectId } = await setupProject();
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'ORDERED', assignedTraderId: trader1.traderProfileId! },
      });

      const res = await http().get(`${P}/projects/${projectId}`).set(auth(customer)).expect(200);
      expect(res.body.assignedTraderId).toBeUndefined();
      expect(res.body.assignedTrader).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain(trader1CompanyName);
      expect(res.body.bomItems.map((b: any) => b.itemId).sort()).toEqual([itemDoorId, itemMachineId].sort());

      await http()
        .post(`${P}/projects/${projectId}/unconfirm-bom`)
        .set(auth(customer))
        .expect(400);
    });
  });
});
