import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Task 11: admin publishes one Montra-branded ProjectQuote after reviewing
 * the internal supplier offers; the customer only ever sees that quote.
 *
 * Task 12: confirming the BOM now generates offers automatically (internal
 * working material — never shown to the customer), so setupConfirmedProject
 * no longer calls POST /projects/:id/generate-offers explicitly.
 */
describe('Project quotations (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;
  let trader1: TestActor; // cheaper -> rank 1
  let trader2: TestActor;

  let itemDoorId: string;
  let itemMachineId: string;

  const http = () => request(app.getHttpServer());

  const projectPayload = () => ({
    name: 'Quote project',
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

  /**
   * Create a project, add two BOM lines, and confirm the BOM. Confirming
   * the BOM generates offers internally (Task 12), so this is the whole
   * setup.
   */
  const setupConfirmedProject = async (): Promise<string> => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload())
      .expect(201);
    const id = created.body.id;

    for (const [itemId, role] of [
      [itemDoorId, 'Landing Door'],
      [itemMachineId, 'Machine'],
    ] as const) {
      await http()
        .post(`${P}/projects/${id}/bom-items`)
        .set(auth(customer))
        .send({ itemId, quantity: 2, unit: 'PCS', productRole: role })
        .expect(201);
    }

    await http().post(`${P}/projects/${id}/confirm-bom`).set(auth(customer)).expect(201);
    return id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    trader1 = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');

    await prisma.systemSetting.create({
      data: { key: 'platform_commission_rate', value: '0.25', category: 'pricing' },
    });
    // Fallback active pattern with no items -> projects start with empty BOM.
    await prisma.bomPattern.create({
      data: { name: 'Active empty pattern', isActive: true, priority: 100 },
    });

    const catDoor = await createCategory(prisma, { name: `Doors ${Date.now()}` });
    const catMachine = await createCategory(prisma, { name: `Machines ${Date.now()}` });
    itemDoorId = (
      await createItem(prisma, {
        categoryId: catDoor.id,
        name: 'Fermator 40/10 Premium',
        brand: 'Fermator',
      })
    ).id;
    itemMachineId = (
      await createItem(prisma, {
        categoryId: catMachine.id,
        name: 'Montanari MGX25 6.3kW',
        brand: 'Montanari',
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

  describe('before any quote is published', () => {
    let projectId: string;

    beforeAll(async () => {
      projectId = await setupConfirmedProject();
    });

    it('moves to PENDING_QUOTES and generates offers internally on BOM confirm', async () => {
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      expect(project?.status).toBe('PENDING_QUOTES');

      const offers = await prisma.supplierOffer.findMany({ where: { projectId } });
      expect(offers.length).toBeGreaterThan(0);
    });

    it('does not let a customer trigger offer generation', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customer))
        .expect(403);
    });

    it('lets an admin regenerate offers manually as a retry path', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(admin))
        .expect(201);

      const offers = await prisma.supplierOffer.findMany({ where: { projectId } });
      expect(offers.length).toBeGreaterThan(0);
    });

    it('hides the internal offer list from the customer', async () => {
      await http().get(`${P}/projects/${projectId}/offers`).set(auth(customer)).expect(403);
    });

    it('serves the internal offers with cost and margin to admin', async () => {
      const res = await http()
        .get(`${P}/admin/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0].supplier.companyName).toBeDefined();
      expect(res.body[0].supplierTotalPrice).toBeDefined();
      expect(res.body[0].suggestedMarginPercent).toBeDefined();
    });

    it('shows the customer nothing until admin publishes', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/quote`)
        .set(auth(customer))
        .expect(200);
      expect(res.body).toEqual({});
    });
  });

  it('publishes one Montra quote the customer can accept', async () => {
    const projectId = await setupConfirmedProject();

    const offers = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);
    const offer = offers.body[0];

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({
        offerId: offer.id,
        customerPrice: Number(offer.supplierTotalPrice) * 1.3,
        deliveryDays: 12,
      })
      .expect(201);

    const quote = await http()
      .get(`${P}/projects/${projectId}/quote`)
      .set(auth(customer))
      .expect(200);

    expect(quote.body.customerPrice).toBeDefined();
    expect(quote.body.supplierCost).toBeUndefined();
    expect(quote.body.offerId).toBeUndefined();

    await http().post(`${P}/projects/${projectId}/quote/accept`).set(auth(customer)).expect(201);

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    expect(project?.status).toBe('ORDERED');

    // acceptOffer marks the accepted quote ACCEPTED in the same transaction
    // as the award (projects.service.ts).
    const acceptedQuote = await prisma.projectQuote.findUnique({ where: { id: quote.body.id } });
    expect(acceptedQuote?.status).toBe('ACCEPTED');
  });

  it('lets the customer reject and admin re-quote', async () => {
    const projectId = await setupConfirmedProject();

    const offers = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({ offerId: offers.body[0].id, customerPrice: 999999, deliveryDays: 20 })
      .expect(201);

    const rejectRes = await http()
      .post(`${P}/projects/${projectId}/quote/reject`)
      .set(auth(customer))
      .send({ reason: 'السعر مرتفع' })
      .expect(201);

    // The reject response is the same customer-safe projection as
    // GET :id/quote — never the raw ProjectQuote row (supplierCost, offerId,
    // note, publishedById).
    expect(rejectRes.body.status).toBe('REJECTED');
    expect(rejectRes.body.supplierCost).toBeUndefined();
    expect(rejectRes.body.offerId).toBeUndefined();
    expect(rejectRes.body.note).toBeUndefined();
    expect(rejectRes.body.publishedById).toBeUndefined();

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    expect(project?.status).toBe('PENDING_QUOTES');

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({ offerId: offers.body[0].id, customerPrice: 500000, deliveryDays: 20 })
      .expect(201);

    const quotes = await prisma.projectQuote.findMany({ where: { projectId } });
    expect(quotes.map((q) => q.status).sort()).toEqual(['PUBLISHED', 'REJECTED']);
  });

  it('publish -> reject -> admin regenerate succeeds despite the rejected quote still referencing the old offer, and the admin list shows only the fresh generation', async () => {
    const projectId = await setupConfirmedProject();

    const initialOffers = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);
    const staleOfferId = initialOffers.body[0].id;

    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({
        offerId: staleOfferId,
        customerPrice: Number(initialOffers.body[0].supplierTotalPrice) * 1.3,
        deliveryDays: 12,
      })
      .expect(201);

    await http()
      .post(`${P}/projects/${projectId}/quote/reject`)
      .set(auth(customer))
      .send({ reason: 'السعر مرتفع' })
      .expect(201);

    // project_quotes.offerId is ON DELETE RESTRICT — the rejected quote
    // still references staleOfferId, so a naive deleteMany({ projectId })
    // here would 500. Regenerating must succeed cleanly.
    const regenerated = await http()
      .post(`${P}/projects/${projectId}/generate-offers`)
      .set(auth(admin))
      .expect(201);
    expect(regenerated.body.offers.length).toBeGreaterThan(0);

    // The stale offer row survives (it's the rejected quote's priced
    // trail) but is no longer current.
    const stale = await prisma.supplierOffer.findUnique({ where: { id: staleOfferId } });
    expect(stale).not.toBeNull();
    expect(stale?.isCurrent).toBe(false);

    // The admin offer list shows only the fresh generation.
    const freshOffers = await http()
      .get(`${P}/admin/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);
    expect(freshOffers.body.length).toBeGreaterThan(0);
    expect(freshOffers.body.map((o: any) => o.id)).not.toContain(staleOfferId);

    // The rejected quote's own offer trail is untouched.
    const rejectedQuote = await prisma.projectQuote.findFirst({
      where: { projectId, status: 'REJECTED' },
    });
    expect(rejectedQuote?.offerId).toBe(staleOfferId);
  });
});
