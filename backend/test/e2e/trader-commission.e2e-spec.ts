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
      ['get', `${P}/trader/commissions/records`],
      ['get', `${P}/trader/commissions/records/${NIL}`],
      ['get', `${P}/trader/commissions/invoices`],
      ['get', `${P}/trader/commissions/invoices/${NIL}`],
      ['get', `${P}/trader/commissions/ledger`],
      ['get', `${P}/trader/commissions/balance`],
      ['get', `${P}/trader/commissions/ledger-entries`],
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
    it('GET /records returns the trader’s own commission summary', async () => {
      await driveDelivered(traderA);
      const res = await http()
        .get(`${P}/trader/commissions/records`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.totalAccrued).toBeGreaterThan(0);
      expect(Array.isArray(res.body.records)).toBe(true);
      // Every returned record belongs to traderA.
      for (const r of res.body.records) {
        expect(r.traderId).toBe(traderA.traderProfileId);
      }
    });

    it('GET /balance and /ledger-entries are scoped to the calling trader', async () => {
      const bal = await http()
        .get(`${P}/trader/commissions/balance`)
        .set(auth(traderA))
        .expect(200);
      expect(bal.body).toBeDefined();

      const entries = await http()
        .get(`${P}/trader/commissions/ledger-entries`)
        .set(auth(traderA))
        .expect(200);
      const list = Array.isArray(entries.body) ? entries.body : entries.body.entries;
      for (const e of list ?? []) {
        expect(e.traderId).toBe(traderA.traderProfileId);
      }
    });
  });

  // ---------------- IDOR: trader B cannot read trader A's data ----------------

  describe('financial IDOR: cross-trader access is denied', () => {
    it('404: trader B cannot read trader A’s commission record by id', async () => {
      await driveDelivered(traderA);
      const record = await prisma.commissionRecord.findFirst({
        where: { traderId: traderA.traderProfileId! },
      });
      expect(record).not.toBeNull();

      // Owner can read it.
      await http()
        .get(`${P}/trader/commissions/records/${record!.id}`)
        .set(auth(traderA))
        .expect(200);

      // Trader B is denied with not-found semantics.
      await http()
        .get(`${P}/trader/commissions/records/${record!.id}`)
        .set(auth(traderB))
        .expect(404);
    });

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

    it('a fresh trader with no commissions sees an empty/zero summary', async () => {
      const res = await http()
        .get(`${P}/trader/commissions/records`)
        .set(auth(traderB))
        .expect(200);
      // traderB never had an order delivered → no accrued commission.
      expect(res.body.totalAccrued ?? 0).toBe(0);
    });
  });
});
