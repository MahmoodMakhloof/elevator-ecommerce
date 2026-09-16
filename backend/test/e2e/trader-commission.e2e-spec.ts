import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createProjectOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Trader-facing commission controller (src/commissions/trader-commission.controller.ts,
 * @Controller('trader/commissions'), @Roles('TRADER','CABIN_MANUFACTURER')).
 *
 * EXTRA-DEPTH — financial IDOR. A trader must see ONLY their own commissions,
 * invoices and ledger. The controller derives the traderId from the JWT (never
 * from the URL) and getCommissionRecord/getInvoice re-check ownership, throwing
 * 404 on mismatch. We assert trader B cannot read trader A's record/invoice.
 */
describe('Trader commissions (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  let itemXId: string;
  let itemYId: string;

  const makeOrder = (trader: TestActor) =>
    createProjectOrder(
      prisma,
      {
        userId: customer.id,
        traderId: trader.traderProfileId!,
        total: 500,
        paymentMethod: 'CASH_ON_DELIVERY',
        shippingAddress: { name: 'C', street: 'S', city: 'Cairo', phone: '0100' },
      },
      [
        { itemId: itemXId, quantity: 2, unitPrice: 100 },
        { itemId: itemYId, quantity: 1, unitPrice: 200 },
      ],
    );

  const driveDelivered = async (trader: TestActor) => {
    const po = await makeOrder(trader);
    for (const status of ['CONFIRMED', 'SHIPPED', 'DELIVERED']) {
      await http()
        .patch(`${P}/trader/project-orders/${po.id}/status`)
        .set(auth(trader))
        .send({ status })
        .expect(200);
    }
    return po;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    itemXId = (await createItem(prisma)).id;
    itemYId = (await createItem(prisma)).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/trader/commissions/position`],
      ['get', `${P}/trader/commissions/statement`],
      ['get', `${P}/trader/commissions/invoices`],
      ['get', `${P}/trader/commissions/invoices/${NIL}`],
      ['get', `${P}/trader/commissions/invoices/${NIL}/pdf`],
      ['get', `${P}/trader/commissions/ledger`],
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
  });

  // ---------------- own data only ----------------

  describe('a trader sees only their own commissions', () => {
    it('GET /position and /statement are scoped to the calling trader', async () => {
      await driveDelivered(traderA);
      const pos = await http().get(`${P}/trader/commissions/position`).set(auth(traderA)).expect(200);
      expect(pos.body.youOwePlatform).toBeGreaterThan(0);
      expect(pos.body.netDirection).toBe('YOU_OWE_PLATFORM');

      const statement = await http().get(`${P}/trader/commissions/statement`).set(auth(traderA)).expect(200);
      const ownIds = (
        await prisma.commissionLedgerEntry.findMany({ where: { traderId: traderA.traderProfileId! }, select: { id: true } })
      ).map((e) => e.id);
      expect(statement.body.entries.length).toBeGreaterThan(0);
      for (const e of statement.body.entries) expect(ownIds).toContain(e.id);
      expect(statement.body.entries.some((e: any) => e.type === 'DUES_ADDED')).toBe(true);
    });

    it('the legacy margin-carrying routes are gone', async () => {
      for (const url of ['records', `records/${NIL}`, 'balance', 'ledger-entries']) {
        await http().get(`${P}/trader/commissions/${url}`).set(auth(traderA)).expect(404);
      }
    });
  });

  // ---------------- IDOR: trader B cannot read trader A's data ----------------

  describe('financial IDOR: cross-trader access is denied', () => {
    it('404: trader B cannot read trader A’s commission invoice by id', async () => {
      // Generate an invoice for traderA via the admin endpoint.
      await driveDelivered(traderA);
      await http()
        .post(
          `${P}/admin/commissions/invoices/generate-for-trader/${traderA.traderProfileId}`,
        )
        .set(auth(admin))
        .expect(201);
      const invoice = await prisma.commissionInvoice.findFirst({
        where: { traderId: traderA.traderProfileId! },
      });
      expect(invoice).not.toBeNull();

      // Owner can read it.
      await http()
        .get(`${P}/trader/commissions/invoices/${invoice!.id}`)
        .set(auth(traderA))
        .expect(200);

      // Trader B is denied.
      await http()
        .get(`${P}/trader/commissions/invoices/${invoice!.id}`)
        .set(auth(traderB))
        .expect(404);
    });

    it('a fresh trader with no commissions sees a settled position and an empty statement', async () => {
      const res = await http().get(`${P}/trader/commissions/position`).set(auth(traderB)).expect(200);
      expect(res.body).toMatchObject({ youOwePlatform: 0, platformOwesYou: 0, netDirection: 'SETTLED' });
      const statement = await http().get(`${P}/trader/commissions/statement`).set(auth(traderB)).expect(200);
      expect(statement.body.total).toBe(0);
    });
  });
});
