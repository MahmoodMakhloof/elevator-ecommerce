import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';
import { round2 } from '../../src/common/money.util';
import {
  expectAwardingRetired,
  legacyAcceptQuote,
  legacyRejectQuote,
  withLegacyAwarding,
} from '../helpers/legacy-awarding';

const P = '/api/v1';

/**
 * Montra quotations on projects (ProjectQuote).
 *
 * Until 2026-11-30 admin published one Montra-branded quote per project from
 * internal supplier offers and the customer accepted or rejected it. That
 * managed awarding is retired (docs/BOM_TOOL.md, managed-awarding.ts):
 * confirming the BOM no longer generates offers, and publish / accept /
 * reject answer 410 PROJECT_AWARDING_RETIRED. Quotes published before the
 * retirement are still read (GET /projects/:id/quote for the customer,
 * GET /admin/projects/:id for admin), so the "legacy history" block builds
 * them through the retired service code (test hook) and keeps their
 * customer-safe projection under test.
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
   * Create a project, add two BOM lines, and confirm the BOM. Under the
   * legacy hook confirming also generated the internal offers.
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

  const CUSTOMER_QUOTE_KEYS = ['id', 'customerPrice', 'deliveryDays', 'publishedAt', 'status'].sort();

  describe('after the retirement (free BOM tool)', () => {
    let projectId: string;

    beforeAll(async () => {
      projectId = await setupConfirmedProject();
    });

    it('confirming the BOM keeps the project DRAFT and generates no offers', async () => {
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      expect(project?.bomConfirmedAt).not.toBeNull();
      expect(project?.status).toBe('DRAFT');
      expect(await prisma.supplierOffer.count({ where: { projectId } })).toBe(0);
    });

    it('does not let a customer trigger offer generation (403), and admin gets 410', async () => {
      await http()
        .post(`${P}/projects/${projectId}/generate-offers`)
        .set(auth(customer))
        .expect(403);
      expectAwardingRetired(
        await http().post(`${P}/projects/${projectId}/generate-offers`).set(auth(admin)),
      );
      expect(await prisma.supplierOffer.count({ where: { projectId } })).toBe(0);
    });

    it('hides the internal offer list from the customer; admin reads an empty list', async () => {
      await http().get(`${P}/projects/${projectId}/offers`).set(auth(customer)).expect(403);
      const res = await http()
        .get(`${P}/admin/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('admin publish, customer accept and reject all answer 410 and write nothing', async () => {
      const NIL = '00000000-0000-0000-0000-000000000000';
      expectAwardingRetired(
        await http()
          .post(`${P}/admin/projects/${projectId}/quote`)
          .set(auth(admin))
          .send({ offerId: NIL, customerPrice: 1000, deliveryDays: 10 }),
      );
      expectAwardingRetired(
        await http()
          .post(`${P}/projects/${projectId}/quote/accept`)
          .set(auth(customer))
          .send({ quoteId: NIL }),
      );
      expectAwardingRetired(
        await http()
          .post(`${P}/projects/${projectId}/quote/reject`)
          .set(auth(customer))
          .send({ reason: 'السعر مرتفع' }),
      );
      expect(await prisma.projectQuote.count({ where: { projectId } })).toBe(0);
      expect(await prisma.projectOrder.count({ where: { projectId } })).toBe(0);
      expect((await prisma.project.findUnique({ where: { id: projectId } }))?.status).toBe('DRAFT');
    });

    it('GET /projects/:id/quote stays readable and shows nothing', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/quote`)
        .set(auth(customer))
        .expect(200);
      expect(res.body).toEqual({});
    });
  });

  describe('legacy history: quotes published before the retirement', () => {
    /** Confirms (offers generated) and publishes a quote at cost x markup, the pre-retirement way. */
    const legacyQuotedProject = async (markup: number) =>
      withLegacyAwarding(async () => {
        const id = await setupConfirmedProject();
        const offers = await http().get(`${P}/admin/projects/${id}/offers`).set(auth(admin)).expect(200);
        expect(offers.body.length).toBeGreaterThan(0);
        const offerId: string = offers.body[0].id;
        const offerRow = await prisma.supplierOffer.findUniqueOrThrow({ where: { id: offerId } });
        const price = round2(offerRow.supplierTotalPrice!.mul(markup));
        await http()
          .post(`${P}/admin/projects/${id}/quote`)
          .set(auth(admin))
          .send({ offerId, customerPrice: price.toNumber(), deliveryDays: 10 })
          .expect(201);
        return { id, price };
      });

    it('the customer reads only the customer-safe projection of a published quote', async () => {
      const { id, price } = await legacyQuotedProject(1.4);
      expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('QUOTED');

      const quote = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
      expect(Object.keys(quote.body).sort()).toEqual(CUSTOMER_QUOTE_KEYS);
      expect(quote.body.customerPrice.toFixed(2)).toBe(price.toFixed(2));
      expect(quote.body.status).toBe('PUBLISHED');
      expect(quote.body.supplierCost).toBeUndefined();
      expect(quote.body.offerId).toBeUndefined();

      // The customer's project view never carries offers, even at QUOTED.
      const projectView = await http().get(`${P}/projects/${id}`).set(auth(customer)).expect(200);
      expect(projectView.body.offers).toEqual([]);

      // The customer can no longer act on it: accept is 410, nothing awarded.
      expectAwardingRetired(
        await http()
          .post(`${P}/projects/${id}/quote/accept`)
          .set(auth(customer))
          .send({ quoteId: quote.body.id }),
      );
      expect(await prisma.projectOrder.count({ where: { projectId: id } })).toBe(0);
    });

    it('a rejected quote: customer-safe reject projection, admin keeps the full history', async () => {
      const { id } = await legacyQuotedProject(1.3);

      const rejected = await legacyRejectQuote(app, id, customer.id, 'السعر مرتفع');
      // Same customer-safe projection as GET :id/quote — never the raw row.
      expect(Object.keys(rejected).sort()).toEqual(CUSTOMER_QUOTE_KEYS);
      expect(rejected.status).toBe('REJECTED');

      // Admin needs the quote history (newest first) with the rejection
      // reason; admin-only — never on the customer view.
      const detail = await http()
        .get(`${P}/admin/projects/${id}`)
        .set(auth(admin))
        .expect(200);
      expect(detail.body.quotes).toHaveLength(1);
      const row = detail.body.quotes[0];
      expect(row.status).toBe('REJECTED');
      expect(row.rejectionReason).toBe('السعر مرتفع');
      expect(row.customerPrice).toBeDefined();
      expect(row.supplierCost).toBeDefined();
      expect(row.publishedBy?.name).toBeDefined();

      // The customer quote route shows nothing for a rejected quote.
      const view = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
      expect(view.body).toEqual({});
    });

    /**
     * A historical award whose orders the supplier cancels (the trader still
     * fulfils/cancels project orders that already exist): the accepted quote
     * is superseded so the customer is not told an order is in production,
     * and the customer can edit the BOM again.
     */
    it('a fully-cancelled historical award frees the project for the BOM tool', async () => {
      const { id } = await legacyQuotedProject(1.3);
      await legacyAcceptQuote(app, id, customer.id, await publishedQuoteId(prisma, id));
      expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('ORDERED');

      const awarded = await prisma.projectOrder.findMany({ where: { projectId: id } });
      expect(awarded.length).toBeGreaterThan(0);
      const traderActorByProfileId = new Map(
        [trader1, trader2].map((t) => [t.traderProfileId!, t]),
      );
      for (const order of awarded) {
        const traderActor = traderActorByProfileId.get(order.traderId);
        expect(traderActor).toBeDefined();
        await http()
          .patch(`${P}/trader/project-orders/${order.id}/status`)
          .set(auth(traderActor!))
          .send({ status: 'CANCELLED' })
          .expect(200);
      }

      const afterCancel = await prisma.project.findUnique({ where: { id } });
      expect(afterCancel?.status).not.toBe('ORDERED');
      expect(afterCancel?.assignedTraderId).toBeNull();
      expect(
        await prisma.projectQuote.count({ where: { projectId: id, status: 'ACCEPTED' } }),
      ).toBe(0);
      const emptyQuote = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
      expect(emptyQuote.body.id).toBeUndefined();

      // Editable again (requireProjectMutable counts live orders only), and
      // re-confirming is the free tool's confirm: DRAFT, no new offers.
      await http().post(`${P}/projects/${id}/unconfirm-bom`).set(auth(customer)).expect(201);
      expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('DRAFT');
      const offersBefore = await prisma.supplierOffer.count({ where: { projectId: id, isCurrent: true } });
      await http().post(`${P}/projects/${id}/confirm-bom`).set(auth(customer)).expect(201);
      const reconfirmed = await prisma.project.findUnique({ where: { id } });
      expect(reconfirmed?.status).toBe('DRAFT');
      expect(reconfirmed?.bomConfirmedAt).not.toBeNull();
      expect(await prisma.supplierOffer.count({ where: { projectId: id, isCurrent: true } })).toBe(offersBefore);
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
