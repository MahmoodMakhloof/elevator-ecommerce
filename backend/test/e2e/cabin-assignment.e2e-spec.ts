import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  seedStandardCatalog,
  validStandardDesignBody,
  SeededStandardCatalog,
  DEFAULT_PRICE_BOOK,
} from '../helpers/cabin.fixtures';

const P = '/api/v1';

/**
 * The whole point of the feature, end to end against a real database:
 *
 *   a customer designs against the standard catalog
 *   → the engine prices it across every factory that can build it
 *   → the customer price is locked from the WORST cost in the chain
 *   → the deposit is confirmed, which offers the job to the best factory
 *   → that factory refuses
 *   → the next one is offered it automatically and accepts
 *   → the customer's price never moved, and the platform still made money
 *
 * That last line is the claim the buffer design exists to make true.
 */
describe('Cabin assignment chain (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let admin: TestActor;
  let catalog: SeededStandardCatalog;

  /** Cheapest factory — wins the chain. */
  let cheapActor: TestActor;
  /** Dearer factory — the fallback, and the one that sets the customer price. */
  let dearActor: TestActor;

  const CHEAP_WALL = 500; // → wall line 5,000, cost 19,850
  const DEAR_WALL = 550; //  → wall line 5,500, cost 20,350  (+2.5%, inside the 15% spread)

  const CHEAP_COST = 19850;
  const DEAR_COST = 20350;
  /** Built from the WORST cost in the chain, plus the 4% cabin rate. */
  const CUSTOMER_TOTAL = 21164;

  const http = () => request(app.getHttpServer());

  /** Give an existing CABIN_MANUFACTURER actor a profile and a price book. */
  const priceBookFor = async (actor: TestActor, wallRate: number) => {
    const manufacturerId = actor.traderProfileId!;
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
        maxOpenOrders: 10,
        isActive: true,
      },
    });
    const rates = { ...DEFAULT_PRICE_BOOK, wall: wallRate };
    for (const key of ['wall', 'ceiling', 'floor', 'door'] as const) {
      await prisma.cabinManufacturerOptionPrice.create({
        data: {
          manufacturerId,
          optionId: catalog.options[key],
          price: rates[key],
          isOffered: true,
        },
      });
    }
    return manufacturerId;
  };

  /** Design → order → deposit confirmed (which starts the chain). */
  const placeFundedOrder = async () => {
    const design = (
      await http()
        .post(`${P}/cabin/designs`)
        .set(auth(customer))
        .send(validStandardDesignBody(catalog))
        .expect(201)
    ).body;

    const order = (
      await http()
        .post(`${P}/cabin/designs/${design.id}/submit`)
        .set(auth(customer))
        .send({})
        .expect(201)
    ).body;

    await http()
      .patch(`${P}/admin/cabin/orders/${order.id}/confirm-deposit`)
      .set(auth(admin))
      .expect(200);

    return order;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);

    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    catalog = await seedStandardCatalog(prisma);

    cheapActor = await createActor(app, 'CABIN_MANUFACTURER');
    dearActor = await createActor(app, 'CABIN_MANUFACTURER');
    await priceBookFor(cheapActor, CHEAP_WALL);
    await priceBookFor(dearActor, DEAR_WALL);
  });

  afterAll(async () => {
    await app.close();
  });

  // ───────────────────────── pricing across the market ─────────────────────────

  describe('pricing', () => {
    it('prices the design from the worst cost in the chain, not the winner', async () => {
      const quote = await http()
        .post(`${P}/cabin/quote`)
        .send(validStandardDesignBody(catalog))
        .expect(201);

      expect(Number(quote.body.total)).toBe(CUSTOMER_TOTAL);
    });

    it('freezes the whole chain onto the order at placement', async () => {
      const order = await placeFundedOrder();
      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      const chain = row!.chainSnapshot as any[];

      expect(chain).toHaveLength(2);
      // Cheapest scores best, so it is offered the job first.
      expect(Number(chain[0].cost)).toBe(CHEAP_COST);
      expect(Number(chain[1].cost)).toBe(DEAR_COST);
    });
  });

  // ───────────────────────── the chain in motion ─────────────────────────

  describe('offer, refuse, reassign', () => {
    it('offers a funded order to the best-scored factory', async () => {
      const order = await placeFundedOrder();

      const offered = await http()
        .get(`${P}/cabin/manufacturer/orders/offered`)
        .set(auth(cheapActor))
        .expect(200);

      const mine = offered.body.find((o: any) => o.order.id === order.id);
      expect(mine).toBeTruthy();
      expect(Number(mine.yourPrice)).toBe(CHEAP_COST);
      expect(mine.respondBy).toBeTruthy();
    });

    it('does not offer it to the fallback while the first still holds it', async () => {
      const order = await placeFundedOrder();

      const offered = await http()
        .get(`${P}/cabin/manufacturer/orders/offered`)
        .set(auth(dearActor))
        .expect(200);

      expect(offered.body.map((o: any) => o.order.id)).not.toContain(order.id);
    });

    it('403: a factory cannot accept an order it was never offered', async () => {
      const order = await placeFundedOrder();
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
        .set(auth(dearActor))
        .expect(403);
    });

    it('moves the job to the next factory when the first refuses', async () => {
      const order = await placeFundedOrder();

      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(cheapActor))
        .send({ reason: 'No stainless stock this month' })
        .expect(200);

      const offered = await http()
        .get(`${P}/cabin/manufacturer/orders/offered`)
        .set(auth(dearActor))
        .expect(200);

      const mine = offered.body.find((o: any) => o.order.id === order.id);
      expect(mine).toBeTruthy();
      expect(Number(mine.yourPrice)).toBe(DEAR_COST);
    });

    it('costs the refusing factory reliability score', async () => {
      const before = (
        await prisma.traderProfile.findUnique({ where: { id: cheapActor.traderProfileId! } })
      )!.reliabilityScore;

      const order = await placeFundedOrder();
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(cheapActor))
        .send({ reason: 'too busy' })
        .expect(200);

      const after = (
        await prisma.traderProfile.findUnique({ where: { id: cheapActor.traderProfileId! } })
      )!.reliabilityScore;
      expect(after).toBeLessThan(before);
    });

    it('the customer price never moves, and the margin survives the reassignment', async () => {
      const order = await placeFundedOrder();
      expect(Number(order.total)).toBe(CUSTOMER_TOTAL);

      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(cheapActor))
        .send({ reason: 'cannot take it' })
        .expect(200);

      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
        .set(auth(dearActor))
        .expect(200);

      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });

      // The whole design goal, in three assertions.
      expect(Number(row!.total)).toBe(CUSTOMER_TOTAL); // customer unaffected
      expect(Number(row!.manufacturerPrice)).toBe(DEAR_COST); // pricier factory paid its own cost
      expect(Number(row!.platformMarkup)).toBe(CUSTOMER_TOTAL - DEAR_COST); // still positive
      expect(Number(row!.platformMarkup)).toBeGreaterThan(0);

      expect(row!.manufacturerId).toBe(dearActor.traderProfileId);
      expect(row!.assignmentState).toBe('ASSIGNED');
      expect(row!.status).toBe('CONFIRMED');
    });

    it('keeps the full offer trail, refusal reason included', async () => {
      const order = await placeFundedOrder();
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(cheapActor))
        .send({ reason: 'machine down' })
        .expect(200);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
        .set(auth(dearActor))
        .expect(200);

      const trail = await prisma.cabinOrderAssignment.findMany({
        where: { cabinOrderId: order.id },
        orderBy: { attemptOrder: 'asc' },
      });

      expect(trail).toHaveLength(2);
      expect(trail[0]).toMatchObject({ status: 'REJECTED', rejectionReason: 'machine down' });
      expect(trail[1].status).toBe('ACCEPTED');
    });

    it('escalates to an admin once every factory has refused', async () => {
      const order = await placeFundedOrder();

      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(cheapActor))
        .send({ reason: 'no' })
        .expect(200);
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
        .set(auth(dearActor))
        .send({ reason: 'also no' })
        .expect(200);

      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      expect(row!.assignmentState).toBe('ESCALATED');
      expect(row!.manufacturerId).toBeNull();
      // The customer is still owed exactly what they agreed to pay.
      expect(Number(row!.total)).toBe(CUSTOMER_TOTAL);
    });

    it('an admin can rescue an escalated order, margin in view', async () => {
      const order = await placeFundedOrder();
      for (const actor of [cheapActor, dearActor]) {
        await http()
          .patch(`${P}/cabin/manufacturer/orders/${order.id}/reject`)
          .set(auth(actor))
          .send({ reason: 'no capacity' })
          .expect(200);
      }

      await http()
        .post(`${P}/admin/cabin/orders/${order.id}/assign`)
        .set(auth(admin))
        .send({ manufacturerId: cheapActor.traderProfileId, quotedCost: CHEAP_COST })
        .expect(201);

      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      expect(row!.manufacturerId).toBe(cheapActor.traderProfileId);
      expect(row!.assignmentState).toBe('ASSIGNED');
      expect(Number(row!.manufacturerPrice)).toBe(CHEAP_COST);
      expect(Number(row!.total)).toBe(CUSTOMER_TOTAL);
    });
  });

  // ───────────────────────── cancelling before anyone takes it ─────────────────────────

  describe('cancelling an untaken order', () => {
    it('an admin can cancel a funded order no factory has accepted', async () => {
      const order = await placeFundedOrder();

      await http()
        .post(`${P}/admin/cabin/orders/${order.id}/cancel`)
        .set(auth(admin))
        .send({ reason: 'customer changed their mind' })
        .expect(201);

      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      expect(row!.status).toBe('CANCELLED');
      // Nothing was built, so the deposit is refundable rather than forfeit.
      expect(row!.cancelledFromStatus).toBe('PENDING');
    });

    it('withdraws the live offer, so the factory can no longer accept it', async () => {
      const order = await placeFundedOrder();

      await http()
        .post(`${P}/admin/cabin/orders/${order.id}/cancel`)
        .set(auth(admin))
        .send({ reason: 'cancelled' })
        .expect(201);

      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
        .set(auth(cheapActor))
        .expect(403);
    });

    it('refuses once a factory has taken the job — that is theirs to cancel', async () => {
      const order = await placeFundedOrder();
      await http()
        .patch(`${P}/cabin/manufacturer/orders/${order.id}/accept`)
        .set(auth(cheapActor))
        .expect(200);

      await http()
        .post(`${P}/admin/cabin/orders/${order.id}/cancel`)
        .set(auth(admin))
        .send({ reason: 'too late' })
        .expect(400);
    });
  });

  // ───────────────────────── the deposit gate ─────────────────────────

  describe('deposit gate', () => {
    it('offers nothing until the deposit is confirmed', async () => {
      const design = (
        await http()
          .post(`${P}/cabin/designs`)
          .set(auth(customer))
          .send(validStandardDesignBody(catalog))
          .expect(201)
      ).body;
      const order = (
        await http()
          .post(`${P}/cabin/designs/${design.id}/submit`)
          .set(auth(customer))
          .send({})
          .expect(201)
      ).body;

      const row = await prisma.cabinOrder.findUnique({ where: { id: order.id } });
      expect(row!.assignmentState).toBe('NOT_STARTED');

      const offered = await http()
        .get(`${P}/cabin/manufacturer/orders/offered`)
        .set(auth(cheapActor))
        .expect(200);
      expect(offered.body.map((o: any) => o.order.id)).not.toContain(order.id);
    });
  });
});
