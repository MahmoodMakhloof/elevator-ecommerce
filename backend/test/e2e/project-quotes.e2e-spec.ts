import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';
import { round2, sum } from '../../src/common/money.util';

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

    // Admin re-prices while the first quotation is on the customer's screen:
    // accepting the one they saw is refused, not silently swapped.
    await http()
      .post(`${P}/admin/projects/${projectId}/quote`)
      .set(auth(admin))
      .send({ offerId: offer.id, customerPrice: Number(offer.supplierTotalPrice) * 1.6, deliveryDays: 12 })
      .expect(201);
    const stale = await http()
      .post(`${P}/projects/${projectId}/quote/accept`)
      .set(auth(customer))
      .send({ quoteId: quote.body.id })
      .expect(409);
    expect(stale.body.code).toBe('QUOTE_CHANGED');
    expect((await prisma.project.findUnique({ where: { id: projectId } }))?.status).not.toBe('ORDERED');
    // A missing quote id is a validation error, never "whatever is published".
    await http().post(`${P}/projects/${projectId}/quote/accept`).set(auth(customer)).send({}).expect(400);

    await http().post(`${P}/projects/${projectId}/quote/accept`).set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) }).expect(201);

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    expect(project?.status).toBe('ORDERED');

    // acceptOffer marks the accepted quote ACCEPTED in the same transaction
    // as the award (projects.service.ts).
    // The re-priced quotation is the one accepted; the first one is superseded.
    const acceptedQuote = await prisma.projectQuote.findFirst({ where: { projectId, status: 'ACCEPTED' } });
    expect(acceptedQuote).not.toBeNull();
    expect((await prisma.projectQuote.findUnique({ where: { id: quote.body.id } }))?.status).toBe('SUPERSEDED');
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

    // Task 19: admin needs the full quote history (newest first) on the
    // project detail endpoint, including the customer's rejection reason,
    // so they can re-quote sensibly. Admin-only — never on the customer view.
    const detail = await http()
      .get(`${P}/admin/projects/${projectId}`)
      .set(auth(admin))
      .expect(200);
    expect(detail.body.quotes).toHaveLength(2);
    expect(detail.body.quotes.map((q: any) => q.status)).toEqual(['PUBLISHED', 'REJECTED']);
    const rejected = detail.body.quotes.find((q: any) => q.status === 'REJECTED');
    expect(rejected.rejectionReason).toBe('السعر مرتفع');
    expect(rejected.customerPrice).toBeDefined();
    expect(rejected.supplierCost).toBeDefined();
    expect(rejected.publishedBy?.name).toBeDefined();
    const published = detail.body.quotes.find((q: any) => q.status === 'PUBLISHED');
    expect(Number(published.customerPrice)).toBe(500000);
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

  /**
   * Task 14: the whole quotation lifecycle in one run — confirm-bom's
   * automatic offer generation, admin's cost/margin guardrails, the
   * customer-safe quote projection (before and after a re-quote), a
   * reject, a re-quote, and a final accept whose money must reconcile
   * exactly to the PUBLISHED quote's price (never the offer's own price).
   *
   * Prices are rounded to 2dp before being sent, using the server's own
   * Decimal-based round2 (never float Math.round, which can diverge from
   * the server's ROUND_HALF_UP on an x.xx5 boundary): the DB column is
   * Decimal(19,4) but scaleToTarget (projects.service.ts) rounds the
   * award target to 2dp before distributing it across order lines, so an
   * unrounded customerPrice would make the money-reconciliation assertion
   * below flaky by a few ten-thousandths. All money assertions below
   * compare exact Decimal values (via toFixed strings) — never
   * toBeCloseTo — so a one-cent regression in the remainder logic fails
   * the test.
   */
  const CUSTOMER_QUOTE_KEYS = ['id', 'customerPrice', 'deliveryDays', 'publishedAt', 'status'].sort();

  it('walks the whole lifecycle: confirm → publish → reject → re-quote → accept', async () => {
    const id = await setupConfirmedProject();
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('PENDING_QUOTES');

    const offers = await http().get(`${P}/admin/projects/${id}/offers`).set(auth(admin)).expect(200);
    const offerId = offers.body[0].id;
    // Read the offer straight from Prisma (a real Prisma.Decimal, not the
    // HTTP JSON projection) so every price computed from it below is exact.
    const offerRow = await prisma.supplierOffer.findUniqueOrThrow({ where: { id: offerId } });
    const cost = offerRow.supplierTotalPrice!;
    const offerLines = await prisma.supplierOfferItem.findMany({ where: { offerId } });

    // too cheap → refused (below supplier cost)
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: round2(cost.minus(1)).toNumber(), deliveryDays: 10 })
      .expect(400);

    // below the margin floor (default 10%) without confirmation → refused
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: round2(cost.mul(1.01)).toNumber(), deliveryDays: 10 })
      .expect(400);

    // published
    const firstCustomerPrice = round2(cost.mul(1.4));
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: firstCustomerPrice.toNumber(), deliveryDays: 10 })
      .expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('QUOTED');

    // Customer-safe projection only — no supplierCost, offerId, note,
    // publishedById, or supplier identity of any kind.
    const publishedQuote = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
    expect(Object.keys(publishedQuote.body).sort()).toEqual(CUSTOMER_QUOTE_KEYS);
    expect(publishedQuote.body.customerPrice.toFixed(2)).toBe(firstCustomerPrice.toFixed(2));
    expect(publishedQuote.body.status).toBe('PUBLISHED');

    // The customer's project view never carries offers, even at QUOTED.
    const projectView = await http().get(`${P}/projects/${id}`).set(auth(customer)).expect(200);
    expect(projectView.body.offers).toEqual([]);

    // rejected → back to the queue
    const rejectRes = await http()
      .post(`${P}/projects/${id}/quote/reject`)
      .set(auth(customer))
      .send({ reason: 'غالي' })
      .expect(201);
    expect(Object.keys(rejectRes.body).sort()).toEqual(CUSTOMER_QUOTE_KEYS);
    expect(rejectRes.body.status).toBe('REJECTED');
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('PENDING_QUOTES');

    const rejectedQuoteRow = await prisma.projectQuote.findUnique({ where: { id: publishedQuote.body.id } });
    expect(rejectedQuoteRow?.status).toBe('REJECTED');
    expect(rejectedQuoteRow?.rejectionReason).toBe('غالي');

    // re-quoted and accepted
    const secondCustomerPrice = round2(cost.mul(1.2));
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: secondCustomerPrice.toNumber(), deliveryDays: 14 })
      .expect(201);

    const publishedAgain = await prisma.projectQuote.findMany({
      where: { projectId: id, status: 'PUBLISHED' },
    });
    expect(publishedAgain).toHaveLength(1);
    const secondQuoteId = publishedAgain[0].id;

    // The re-quote gets the same customer-safe shape as the first publish.
    const requotedView = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
    expect(Object.keys(requotedView.body).sort()).toEqual(CUSTOMER_QUOTE_KEYS);
    expect(requotedView.body.id).toBe(secondQuoteId);
    expect(requotedView.body.customerPrice.toFixed(2)).toBe(secondCustomerPrice.toFixed(2));

    await http().post(`${P}/projects/${id}/quote/accept`).set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, id) }).expect(201);

    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('ORDERED');
    const quotesAfterAccept = await prisma.projectQuote.findMany({ where: { projectId: id } });
    const acceptedQuotes = quotesAfterAccept.filter((q) => q.status === 'ACCEPTED');
    expect(acceptedQuotes).toHaveLength(1);
    expect(acceptedQuotes[0].id).toBe(secondQuoteId);
    expect(quotesAfterAccept.filter((q) => q.status === 'PUBLISHED')).toHaveLength(0);

    // Money ruling: the award bills the PUBLISHED (accepted) quote's price
    // exactly, never the offer's own totalPrice. Sum every ProjectOrder's
    // total (composite offers create one order per supplier) as a Decimal
    // and assert it equals the accepted quote's own customerPrice, read
    // back from the DB, to the cent — not toBeCloseTo. scaleToTarget
    // (money.util.ts) guarantees this is exact, so a one-cent regression
    // in its remainder logic must fail this assertion.
    const projectOrders = await prisma.projectOrder.findMany({
      where: { projectId: id },
      include: { items: true },
    });
    expect(projectOrders.length).toBeGreaterThan(0);
    const orderedTotal = sum(projectOrders.map((o) => o.total));
    expect(orderedTotal.toFixed(2)).toBe(acceptedQuotes[0].customerPrice.toFixed(2));
    expect(acceptedQuotes[0].customerPrice.toFixed(2)).toBe(secondCustomerPrice.toFixed(2));

    // Supplier-side item prices equal the offer's supplier cost exactly —
    // unchanged by the customer-facing markup — for every line on every
    // order. Compared as Decimal(19,4) strings, not toBeCloseTo.
    const offerLineByItemId = new Map(offerLines.map((l) => [l.itemId, l]));
    for (const order of projectOrders) {
      for (const item of order.items) {
        const offerLine = offerLineByItemId.get(item.itemId);
        expect(offerLine).toBeDefined();
        expect(item.unitPrice.toFixed(4)).toBe(offerLine!.supplierUnitPrice!.toFixed(4));
        expect(item.totalPrice.toFixed(4)).toBe(offerLine!.supplierTotalPrice!.toFixed(4));
      }
    }

    // publishing after award is refused
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: round2(cost.mul(1.5)).toNumber(), deliveryDays: 14 })
      .expect(409);
  });

  /**
   * A fully-cancelled award used to be a dead end. publish() counted
   * CANCELLED project orders (every other guard on this branch filters them
   * out), the cancellation reverted the project to QUOTED while its quote
   * stayed ACCEPTED, and requireProjectMutable counted cancelled rows too —
   * so the customer saw "طلبك دخل التنفيذ" for an order that no longer
   * existed, admin got a 409 on every re-publish, and the customer could
   * not even edit the BOM to reset it. Only a DB edit got you out.
   */
  it('a fully-cancelled award returns the project to the queue and can be re-quoted', async () => {
    const id = await setupConfirmedProject();

    const offers = await http().get(`${P}/admin/projects/${id}/offers`).set(auth(admin)).expect(200);
    const offerId = offers.body[0].id;
    const offerRow = await prisma.supplierOffer.findUniqueOrThrow({ where: { id: offerId } });
    const cost = offerRow.supplierTotalPrice!;

    const firstPrice = round2(cost.mul(1.3));
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId, customerPrice: firstPrice.toNumber(), deliveryDays: 10 })
      .expect(201);
    await http().post(`${P}/projects/${id}/quote/accept`).set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, id) }).expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('ORDERED');

    // Cancel every awarded order — the supplier walking away from the job.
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

    // The award is void: back into admin's queue, no assigned trader, and
    // the accepted quote superseded so the customer is not told an order is
    // in production.
    const afterCancel = await prisma.project.findUnique({ where: { id } });
    expect(afterCancel?.status).toBe('PENDING_QUOTES');
    expect(afterCancel?.assignedTraderId).toBeNull();
    expect(
      await prisma.projectQuote.count({ where: { projectId: id, status: 'ACCEPTED' } }),
    ).toBe(0);
    const emptyQuote = await http().get(`${P}/projects/${id}/quote`).set(auth(customer)).expect(200);
    expect(emptyQuote.body.id).toBeUndefined();

    // The customer can edit the BOM again (requireProjectMutable counts live
    // orders only) — the pre-flight used to throw here before
    // revertToDraft's own lenient re-check was ever reached.
    await http().post(`${P}/projects/${id}/unconfirm-bom`).set(auth(customer)).expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('DRAFT');
    await http().post(`${P}/projects/${id}/confirm-bom`).set(auth(customer)).expect(201);

    // ... and admin can re-quote it from the regenerated offers.
    const freshOffers = await http()
      .get(`${P}/admin/projects/${id}/offers`)
      .set(auth(admin))
      .expect(200);
    const freshOfferId = freshOffers.body[0].id;
    const freshCost = (
      await prisma.supplierOffer.findUniqueOrThrow({ where: { id: freshOfferId } })
    ).supplierTotalPrice!;
    const secondPrice = round2(freshCost.mul(1.35));
    await http()
      .post(`${P}/admin/projects/${id}/quote`)
      .set(auth(admin))
      .send({ offerId: freshOfferId, customerPrice: secondPrice.toNumber(), deliveryDays: 12 })
      .expect(201);

    await http().post(`${P}/projects/${id}/quote/accept`).set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, id) }).expect(201);
    expect((await prisma.project.findUnique({ where: { id } }))?.status).toBe('ORDERED');

    const quotes = await prisma.projectQuote.findMany({ where: { projectId: id } });
    const accepted = quotes.filter((q) => q.status === 'ACCEPTED');
    expect(accepted).toHaveLength(1);
    expect(accepted[0].customerPrice.toFixed(2)).toBe(secondPrice.toFixed(2));
    expect(quotes.filter((q) => q.status === 'PUBLISHED')).toHaveLength(0);

    const liveOrders = await prisma.projectOrder.findMany({
      where: { projectId: id, status: { not: 'CANCELLED' } },
    });
    expect(liveOrders.length).toBeGreaterThan(0);
    expect(sum(liveOrders.map((o) => o.total)).toFixed(2)).toBe(secondPrice.toFixed(2));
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
