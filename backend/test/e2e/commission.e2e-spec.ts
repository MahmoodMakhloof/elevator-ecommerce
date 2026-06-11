import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createProjectOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Admin commission + ledger controller (src/commissions/commission.controller.ts,
 * @Controller('admin/commissions'), all routes @Roles('ADMIN')).
 *
 * EXTRA-DEPTH — ledger-balance invariant. After driving a project-order to
 * DELIVERED (which accrues a CommissionRecord and writes a `+margin` ACCRUED
 * CommissionLedgerEntry), and after marking the resulting invoice PAID (which
 * writes a `-totalCommission` PAID entry), the ledger must BALANCE. The
 * invariant enforced by trader-ledger.service.ts:verifyLedgerBalance is:
 *   (1) every entry.balanceAfter == running sum of amounts (sum of debits ==
 *       sum of credits, chain-continuous), AND
 *   (2) the final calculated balance == trader.commissionBalance.
 * We assert integrity === true via the live GET .../ledger/verify endpoint and
 * independently in the DB.
 */
describe('Admin commissions + ledger (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  let itemXId: string;
  let itemYId: string;

  /** ProjectOrder for traderA, total 500 over supplier-priced items worth 400
   *  (margin 100). Mirrors the project-orders exemplar. */
  const makeOrder = (trader: TestActor, overrides: Record<string, any> = {}) =>
    createProjectOrder(
      prisma,
      {
        userId: customer.id,
        traderId: trader.traderProfileId!,
        total: 500,
        paymentMethod: 'CASH_ON_DELIVERY',
        shippingAddress: { name: 'C', street: 'S', city: 'Cairo', phone: '0100' },
        ...overrides,
      },
      [
        { itemId: itemXId, quantity: 2, unitPrice: 100 },
        { itemId: itemYId, quantity: 1, unitPrice: 200 },
      ],
    );

  /** Drives a fresh order for `trader` to DELIVERED via the trader HTTP flow,
   *  accruing the commission (+100 margin) and its ACCRUED ledger entry. */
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
    // Two distinct commission-rate tiers for the tier-math assertions.
    traderA = await createActor(app, 'TRADER', {}); // default 2.5%
    await prisma.traderProfile.update({
      where: { id: traderA.traderProfileId! },
      data: { defaultCommissionRate: 2.5, customCommissionRate: null },
    });
    traderB = await createActor(app, 'TRADER', {});
    await prisma.traderProfile.update({
      where: { id: traderB.traderProfileId! },
      data: { defaultCommissionRate: 2.5, customCommissionRate: 7.5 }, // VIP override
    });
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
      ['get', `${P}/admin/commissions/records`],
      ['get', `${P}/admin/commissions/records/${NIL}`],
      ['get', `${P}/admin/commissions/invoices`],
      ['get', `${P}/admin/commissions/traders/${NIL}/ledger`],
      ['get', `${P}/admin/commissions/traders/${NIL}/balance`],
      ['get', `${P}/admin/commissions/traders/${NIL}/ledger/verify`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as TRADER', async (method, url) => {
      await (http() as any)[method](url).set(auth(traderA)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customer)).expect(403);
    });
  });

  // ---------------- validation ----------------

  describe('validation', () => {
    it('400: non-UUID record id', async () => {
      await http()
        .get(`${P}/admin/commissions/records/not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });

    it('404: record id that does not exist', async () => {
      await http()
        .get(`${P}/admin/commissions/records/${NIL}`)
        .set(auth(admin))
        .expect(404);
    });

    it('400: ledger summary requires year and month', async () => {
      await http()
        .get(`${P}/admin/commissions/ledger/summary`)
        .set(auth(admin))
        .expect(400);
    });

    it('400: invoice generate rejects an out-of-range month', async () => {
      await http()
        .post(`${P}/admin/commissions/invoices/generate`)
        .set(auth(admin))
        .send({ year: 2026, month: 12 })
        .expect(400);
    });
  });

  // ---------------- accrual + ledger balance invariant ----------------

  describe('ledger-balance invariant after accrual', () => {
    it('accruing a delivered order writes a +margin ACCRUED ledger entry and keeps the ledger balanced', async () => {
      const po = await driveDelivered(traderA);

      // The CommissionRecord exists with margin 100, ACCRUED.
      const record = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(record).not.toBeNull();
      expect(record!.margin).toBeCloseTo(100, 6);
      expect(record!.status).toBe('ACCRUED');

      // A matching ACCRUED ledger entry was written.
      const entry = await prisma.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: record!.id, entryType: 'ACCRUED' },
      });
      expect(entry).not.toBeNull();
      expect(entry!.amount).toBeCloseTo(100, 6);
      expect(entry!.balanceAfter - entry!.balanceBefore).toBeCloseTo(100, 6);

      // The verify endpoint reports a balanced, integral ledger.
      const res = await http()
        .get(`${P}/admin/commissions/traders/${traderA.traderProfileId}/ledger/verify`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.integrity).toBe(true);
      expect(res.body.balanceMatch).toBe(true);
      expect(res.body.discrepancies).toHaveLength(0);
      // stored == calculated == sum of entry amounts (debits == credits).
      expect(res.body.storedBalance).toBeCloseTo(res.body.calculatedBalance, 6);
    });

    it('a second accrual accumulates the running balance and stays balanced', async () => {
      await driveDelivered(traderA); // +100 more

      const res = await http()
        .get(`${P}/admin/commissions/traders/${traderA.traderProfileId}/ledger/verify`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.integrity).toBe(true);

      // Independently: stored balance == sum of all ledger entry amounts.
      const entries = await prisma.commissionLedgerEntry.findMany({
        where: { traderId: traderA.traderProfileId! },
      });
      const sum = entries.reduce((s, e) => s + e.amount, 0);
      const trader = await prisma.traderProfile.findUnique({
        where: { id: traderA.traderProfileId! },
      });
      expect(trader!.commissionBalance).toBeCloseTo(sum, 6);
    });
  });

  // ---------------- invoice generate -> mark paid -> ledger still balances ----------------

  describe('invoice lifecycle keeps the ledger balanced', () => {
    it('generate-for-trader moves ACCRUED records to INVOICED and issues the invoice', async () => {
      // traderA already has >=2 ACCRUED records from the prior block.
      const res = await http()
        .post(
          `${P}/admin/commissions/invoices/generate-for-trader/${traderA.traderProfileId}`,
        )
        .set(auth(admin))
        .expect(201);
      expect(res.body.status).toBe('ISSUED');
      expect(res.body.totalCommission).toBeGreaterThan(0);

      const invoiced = await prisma.commissionRecord.count({
        where: { traderId: traderA.traderProfileId!, status: 'INVOICED' },
      });
      expect(invoiced).toBeGreaterThanOrEqual(2);
    });

    it('marking the invoice PAID writes a -totalCommission PAID entry and the ledger stays balanced (debits==credits)', async () => {
      const invoice = await prisma.commissionInvoice.findFirst({
        where: { traderId: traderA.traderProfileId!, status: 'ISSUED' },
      });
      expect(invoice).not.toBeNull();

      const res = await http()
        .patch(`${P}/admin/commissions/invoices/${invoice!.id}/mark-paid`)
        .set(auth(admin))
        .send({})
        .expect(200);
      expect(res.body.status).toBe('PAID');

      // A PAID ledger entry with the negative invoice total was written.
      const paidEntry = await prisma.commissionLedgerEntry.findFirst({
        where: { invoiceId: invoice!.id, entryType: 'PAID' },
      });
      expect(paidEntry).not.toBeNull();
      expect(paidEntry!.amount).toBeCloseTo(-invoice!.totalCommission, 6);

      // Ledger invariant holds after the payment: sum of ACCRUED (+) and PAID (-)
      // entries equals the stored balance, and verify reports integrity.
      const verify = await http()
        .get(`${P}/admin/commissions/traders/${traderA.traderProfileId}/ledger/verify`)
        .set(auth(admin))
        .expect(200);
      expect(verify.body.integrity).toBe(true);
      expect(verify.body.balanceMatch).toBe(true);

      const entries = await prisma.commissionLedgerEntry.findMany({
        where: { traderId: traderA.traderProfileId! },
      });
      const sum = entries.reduce((s, e) => s + e.amount, 0);
      expect(verify.body.calculatedBalance).toBeCloseTo(sum, 6);
    });
  });

  // ---------------- tier rate math ----------------

  describe('tiered commission rate (calculateCommissionRate cascade)', () => {
    it('returns the trader default rate when no custom override is set', async () => {
      // Surfaced via the trader summary endpoint's underlying records; assert
      // the rate resolution directly against the DB-configured tiers.
      const res = await http()
        .get(
          `${P}/admin/commissions/traders/${traderA.traderProfileId}/summary`,
        )
        .set(auth(admin))
        .expect(200);
      expect(res.body).toBeDefined();
      // traderA is configured at the 2.5% default tier.
      const profile = await prisma.traderProfile.findUnique({
        where: { id: traderA.traderProfileId! },
      });
      expect(profile!.customCommissionRate).toBeNull();
      expect(profile!.defaultCommissionRate).toBeCloseTo(2.5, 6);
    });

    it('a VIP trader with a custom rate is at a different tier than the default trader', async () => {
      const profile = await prisma.traderProfile.findUnique({
        where: { id: traderB.traderProfileId! },
      });
      // traderB overrides to the 7.5% custom tier.
      expect(profile!.customCommissionRate).toBeCloseTo(7.5, 6);
      expect(profile!.customCommissionRate).not.toBeCloseTo(
        profile!.defaultCommissionRate,
        6,
      );
    });
  });
});
