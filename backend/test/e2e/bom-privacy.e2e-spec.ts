import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';
import { legacyAcceptQuote, withLegacyAwarding } from '../helpers/legacy-awarding';

const P = '/api/v1';

/**
 * Disintermediation guard (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
 *
 * Before a project is awarded, the customer must NOT see:
 * - brand/model/specs of the catalog items resolved for BOM lines,
 * - supplier identities (or ids) behind offers,
 * - per-line offer prices or the platform's internal supplier costs.
 * Awarding the project unlocks BOM detail and per-line prices, but never the
 * awarded supplier's identity (2026-09-20 — customers only ever see Montra).
 * Admin endpoints are never masked, and the admin gets a
 * circumvention-signals report.
 *
 * Montra-managed awarding (offers → quote → accept) is retired since
 * 2026-11-30 (410, docs/BOM_TOOL.md), but projects offered/awarded before
 * then are still read through these routes. The offers and awards here are
 * built through the retired service code (../helpers/legacy-awarding.ts) so
 * the guard keeps covering that history.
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

  /**
   * Create project + BOM (generic roles) + confirm. Before the retirement,
   * confirming the BOM generated offers internally (legacy hook on for that
   * call); offers are fetched back via the admin-only offers route.
   */
  const setupQuotedProject = async () => {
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
    await withLegacyAwarding(() =>
      http()
        .post(`${P}/projects/${projectId}/confirm-bom`)
        .set(auth(customer))
        .expect(201)
        .then(() => undefined),
    );
    const adminOffers = await http()
      .get(`${P}/projects/${projectId}/offers`)
      .set(auth(admin))
      .expect(200);
    return { projectId, offers: adminOffers.body };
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
      ({ projectId } = await setupQuotedProject());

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

    it('GET /projects/:id carries no offers at all for the customer (2026-09-21)', async () => {
      // Offers are Montra's internal working material now — not even an
      // anonymized view reaches the customer. They read
      // GET /projects/:id/quote for the one published Montra quotation
      // instead (ProjectQuotesService); admin reads the internal offers via
      // the admin-only route, asserted below.
      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);
      expect(res.body.offers).toEqual([]);
      // No trader company name anywhere in the payload
      expect(JSON.stringify(res.body)).not.toContain('Test Co');
    });

    it('GET /projects/:id/offers is admin-only (2026-09-21): a customer gets 403, even pre-award', async () => {
      await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customer))
        .expect(403);
    });

    it('admin reads the same offers unmasked', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);

      const offer = res.body[0];
      expect(offer.supplier.companyName).toBeTruthy();
      expect(offer.supplierTotalPrice).toBeGreaterThan(0);
      expect(offer.items[0].unitPrice).toBeGreaterThan(0);
      expect(offer.items[0].supplierUnitPrice).toBeGreaterThan(0);
    });
  });

  describe('post-award reveal', () => {
    let projectId: string;
    let offerId: string;

    it('accepting the offer reveals item identity but never the awarded supplier', async () => {
      const setup = await setupQuotedProject();
      projectId = setup.projectId;
      offerId = setup.offers[0].id;

      // Admin picks and publishes the Montra quote; the customer accepts
      // that quote, not a caller-chosen offerId (2026-09-20 rewrite).
      const adminOffers = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);
      const adminOffer = adminOffers.body.find((o: any) => o.id === offerId);
      await withLegacyAwarding(async () => {
        await http()
          .post(`${P}/admin/projects/${projectId}/quote`)
          .set(auth(admin))
          .send({
            offerId,
            customerPrice: Number(adminOffer.supplierTotalPrice) * 1.3,
            deliveryDays: 10,
          })
          .expect(201);
      });

      // The accept route is 410 now; the award is built the legacy way.
      await legacyAcceptQuote(app, projectId, customer.id, await publishedQuoteId(prisma, projectId));

      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      // BOM unmasked
      const machineLine = res.body.bomItems.find(
        (b: any) => b.itemId === itemMachineId,
      );
      expect(machineLine.item.masked).toBeUndefined();
      expect(machineLine.item.name).toBe('Montanari MGX25 6.3kW');
      expect(machineLine.item.brand).toBe('Montanari');

      // Orders exist, but the awarded supplier is never revealed — identity
      // never unlocks, even once the project is awarded.
      expect(res.body.projectOrders.length).toBeGreaterThan(0);
      expect(res.body.assignedTrader).toBeUndefined();
      expect(res.body.assignedTraderId).toBeUndefined();
      for (const order of res.body.projectOrders) {
        expect(order.trader).toBeUndefined();
        expect(order.traderId).toBeUndefined();
      }
    });

    it('still unlocks BOM detail and per-line prices after award', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      const line = res.body.projectOrders?.[0]?.items?.[0];
      expect(line?.unitPrice).toBeDefined();
      expect(line?.supplierUnitPrice).toBeUndefined();
    });

    it('GET /projects/:id/orders never reveals the awarded supplier either', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/orders`)
        .set(auth(customer))
        .expect(200);

      expect(res.body.length).toBeGreaterThan(0);
      for (const order of res.body) {
        expect(order.trader).toBeUndefined();
        expect(order.traderId).toBeUndefined();
      }
    });

    it('GET /projects/:id never names any trader anywhere in the body, and still carries no offers post-award', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}`)
        .set(auth(customer))
        .expect(200);

      // Whole-body string search, not just a key check: no seeded trader's
      // real company name may appear anywhere in a revealed project payload.
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(trader1CompanyName);
      expect(body).not.toContain(trader2CompanyName);

      // Offers stay empty for the customer even after award — per-line
      // price visibility post-award is carried by projectOrders instead
      // (asserted in 'still unlocks BOM detail and per-line prices after
      // award' above), never by the raw internal offers.
      expect(res.body.offers).toEqual([]);
    });

    it('GET /projects/:id/offers stays admin-only after award too (2026-09-21): customer gets 403', async () => {
      // Before this fix, this exact route returned `offer.supplier.companyName`
      // to the customer post-award via stripInternalOfferCosts (which strips
      // costs but keeps `offer.supplier`) — the one embedded-offers path
      // (GET /projects/:id) had already been fixed to null it out, but this
      // standalone endpoint had not. Closing it is simpler and safer than
      // teaching it a third masking function: admin already has full,
      // unmasked access below, and no customer-safe use of this route exists.
      await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(customer))
        .expect(403);
    });

    it('admin still reads full supplier identity, line prices, and internal costs on GET /offers after award', async () => {
      const res = await http()
        .get(`${P}/projects/${projectId}/offers`)
        .set(auth(admin))
        .expect(200);

      const offer = res.body.find((o: any) => o.id === offerId);
      expect(offer.supplier.companyName).toContain('Test Co');
      // public-safe supplier shape only
      expect(offer.supplier.commissionBalance).toBeUndefined();
      expect(offer.items[0].unitPrice).toBeGreaterThan(0);
      // admin keeps the internal cost trail too (unlike the closed-off
      // customer path, which never gets supplierTotalPrice/supplierUnitPrice)
      expect(offer.supplierTotalPrice).toBeGreaterThan(0);
      expect(offer.items[0].supplierUnitPrice).toBeGreaterThan(0);
    });
  });

  describe('GET /admin/projects/disintermediation-signals', () => {
    it('403: customers cannot read the report', async () => {
      await http()
        .get(`${P}/admin/projects/disintermediation-signals`)
        .set(auth(customer))
        .expect(403);
    });

    it('reports projects abandoned after offers and post-award cancellation rates', async () => {
      // A fresh quoted-but-never-ordered project = abandoned candidate.
      const { projectId: abandonedId } = await setupQuotedProject();

      // Cancel an awarded order to trip the supplier cancellation signal.
      const cancelledOrder = await prisma.projectOrder.findFirst({
        orderBy: { createdAt: 'asc' },
      });
      await prisma.projectOrder.update({
        where: { id: cancelledOrder!.id },
        data: { status: 'CANCELLED' },
      });

      const res = await http()
        .get(
          `${P}/admin/projects/disintermediation-signals?staleDays=0&minOrders=1`,
        )
        .set(auth(admin))
        .expect(200);

      const abandoned = res.body.abandonedAfterOffers.find(
        (entry: any) => entry.projectId === abandonedId,
      );
      expect(abandoned).toBeDefined();
      expect(abandoned.customer.id).toBe(customer.id);
      expect(abandoned.offersCount).toBeGreaterThan(0);
      expect(abandoned.bestOfferTotal).toBeGreaterThan(0);

      // Awarded (ORDERED) projects never count as abandoned.
      const abandonedIds = res.body.abandonedAfterOffers.map(
        (entry: any) => entry.projectId,
      );
      const orderedProjects = await prisma.project.findMany({
        where: { status: 'ORDERED' },
        select: { id: true },
      });
      for (const ordered of orderedProjects) {
        expect(abandonedIds).not.toContain(ordered.id);
      }

      const flagged = res.body.flaggedSuppliers.find(
        (s: any) => s.trader.id === cancelledOrder!.traderId,
      );
      expect(flagged).toBeDefined();
      expect(flagged.cancelledOrders).toBeGreaterThanOrEqual(1);
      expect(flagged.cancellationRate).toBeGreaterThanOrEqual(0.3);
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
