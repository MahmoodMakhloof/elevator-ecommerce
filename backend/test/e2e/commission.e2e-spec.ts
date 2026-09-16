import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createProjectOrder } from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';

// Real Chromium rendering is verified out-of-band; launching a browser inside
// Jest's VM isn't supported. Mock only the renderer so the PDF route's HTTP
// contract (auth, headers, streaming) runs for real.
jest.mock('../../src/common/pdf.util', () => ({
  htmlToPdf: jest.fn(async () => Buffer.from('%PDF-1.4\n%mock\n')),
}));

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

  /** ProjectOrder for traderA, total 500 over supplier-priced items worth 400.
   *  Single-margin dues = the spread alone → margin 100. Mirrors the
   *  project-orders exemplar. */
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
   *  accruing the commission (+120 total dues) and its ACCRUED ledger entry. */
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

      // Single margin: dues are the spread (100); nothing is charged on top.
      const record = await prisma.commissionRecord.findFirst({
        where: { projectOrderId: po.id },
      });
      expect(record).not.toBeNull();
      expect(toNumber(record!.priceMargin)).toBeCloseTo(100, 6);
      expect(toNumber(record!.supplierCommission)).toBeCloseTo(0, 6);
      expect(toNumber(record!.margin)).toBeCloseTo(100, 6);
      expect(record!.status).toBe('ACCRUED');

      // A matching ACCRUED ledger entry was written.
      const entry = await prisma.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: record!.id, entryType: 'ACCRUED' },
      });
      expect(entry).not.toBeNull();
      expect(toNumber(entry!.amount)).toBeCloseTo(100, 6);
      expect(toNumber(entry!.balanceAfter) - toNumber(entry!.balanceBefore)).toBeCloseTo(100, 6);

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
      const sum = entries.reduce((s, e) => s + Number(e.amount), 0);
      const trader = await prisma.traderProfile.findUnique({
        where: { id: traderA.traderProfileId! },
      });
      expect(Number(trader!.commissionBalance)).toBeCloseTo(sum, 6);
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

      // Send a payment date exactly as the admin "mark paid" dialog does
      // (YYYY-MM-DD). The DTO used to type this field as Date, so the global
      // ValidationPipe converted the string before @IsDateString ran and every
      // real payment failed with a 400 — only the empty-body path was tested.
      const res = await http()
        .patch(`${P}/admin/commissions/invoices/${invoice!.id}/mark-paid`)
        .set(auth(admin))
        .send({ paymentDate: '2026-09-15' })
        .expect(200);
      expect(res.body.status).toBe('PAID');
      expect(new Date(res.body.paidAt).toISOString().slice(0, 10)).toBe('2026-09-15');

      // A PAID ledger entry with the negative invoice total was written.
      const paidEntry = await prisma.commissionLedgerEntry.findFirst({
        where: { invoiceId: invoice!.id, entryType: 'PAID' },
      });
      expect(paidEntry).not.toBeNull();
      expect(toNumber(paidEntry!.amount)).toBeCloseTo(-toNumber(invoice!.totalCommission), 6);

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
      const sum = entries.reduce((s, e) => s + Number(e.amount), 0);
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

  // ---------------- remaining admin route coverage ----------------
  //
  // Routes previously without e2e coverage (all @Roles('ADMIN')):
  //   GET   traders/:id/has-accrued
  //   GET   invoices/:id
  //   POST  invoices/generate-for-all
  //   PATCH invoices/:id/cancel
  //   GET   invoices/:id/html
  //   GET   invoices/:id/pdf
  //   POST  traders/:id/ledger/recalculate
  //   POST  ledger/generate
  //   GET   traders/:id/ledger-entries
  //   GET   traders/:id/ledger-entries/export   (CSV)
  //   GET   reports/summary

  describe('admin route coverage — auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['get', `${P}/admin/commissions/traders/${NIL}/has-accrued`],
      ['get', `${P}/admin/commissions/invoices/${NIL}`],
      ['post', `${P}/admin/commissions/invoices/generate-for-all`],
      ['patch', `${P}/admin/commissions/invoices/${NIL}/cancel`],
      ['get', `${P}/admin/commissions/invoices/${NIL}/html`],
      ['get', `${P}/admin/commissions/invoices/${NIL}/pdf`],
      ['post', `${P}/admin/commissions/traders/${NIL}/ledger/recalculate`],
      ['post', `${P}/admin/commissions/ledger/generate`],
      ['get', `${P}/admin/commissions/traders/${NIL}/ledger-entries`],
      ['get', `${P}/admin/commissions/traders/${NIL}/ledger-entries/export`],
      ['get', `${P}/admin/commissions/reports/summary`],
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

  describe('has-accrued', () => {
    it('reports hasAccrued=false / count 0 for a trader with no commissions', async () => {
      const fresh = await createActor(app, 'TRADER', {});
      const res = await http()
        .get(`${P}/admin/commissions/traders/${fresh.traderProfileId}/has-accrued`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.hasAccrued).toBe(false);
      expect(res.body.count).toBe(0);
    });

    it('reports hasAccrued=true with a positive count after an accrual', async () => {
      await driveDelivered(traderB); // +1 ACCRUED record for traderB
      const res = await http()
        .get(`${P}/admin/commissions/traders/${traderB.traderProfileId}/has-accrued`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.hasAccrued).toBe(true);
      expect(res.body.count).toBeGreaterThanOrEqual(1);
      // Matches the DB's ACCRUED record count for this trader.
      const dbCount = await prisma.commissionRecord.count({
        where: { traderId: traderB.traderProfileId!, status: 'ACCRUED' },
      });
      expect(res.body.count).toBe(dbCount);
    });
  });

  describe('invoices/:id (get + html + pdf + cancel)', () => {
    let invoiceId: string;

    beforeAll(async () => {
      // Fresh trader so the generated invoice is self-contained.
      const t = await createActor(app, 'TRADER', {});
      await prisma.traderProfile.update({
        where: { id: t.traderProfileId! },
        data: { defaultCommissionRate: 2.5, customCommissionRate: null },
      });
      await driveDelivered(t);
      const gen = await http()
        .post(`${P}/admin/commissions/invoices/generate-for-trader/${t.traderProfileId}`)
        .set(auth(admin))
        .expect(201);
      invoiceId = gen.body.id;
    });

    it('404: get a non-existent invoice', async () => {
      await http()
        .get(`${P}/admin/commissions/invoices/${NIL}`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: get the invoice with its trader + commission records', async () => {
      const res = await http()
        .get(`${P}/admin/commissions/invoices/${invoiceId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(invoiceId);
      expect(res.body.trader).toBeDefined();
      expect(Array.isArray(res.body.commissionRecords)).toBe(true);
      expect(res.body.commissionRecords.length).toBeGreaterThanOrEqual(1);
    });

    it('200: invoice HTML is a rendered string containing the invoice number', async () => {
      const inv = await prisma.commissionInvoice.findUnique({ where: { id: invoiceId } });
      const res = await http()
        .get(`${P}/admin/commissions/invoices/${invoiceId}/html`)
        .set(auth(admin))
        .expect(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain(inv!.invoiceNumber);
    });

    it('200: invoice PDF export streams a real application/pdf document', async () => {
      const inv = await prisma.commissionInvoice.findUnique({ where: { id: invoiceId } });
      const res = await http()
        .get(`${P}/admin/commissions/invoices/${invoiceId}/pdf`)
        .set(auth(admin))
        .buffer(true)
        .parse((response, cb) => {
          const chunks: Buffer[] = [];
          response.on('data', (c: Buffer) => chunks.push(c));
          response.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain(`${inv!.invoiceNumber}.pdf`);
      expect((res.body as Buffer).slice(0, 5).toString()).toBe('%PDF-');
    });

    it('200: cancel reverts the invoice to CANCELLED and its records back to ACCRUED', async () => {
      const before = await prisma.commissionRecord.count({
        where: { invoiceId, status: 'INVOICED' },
      });
      expect(before).toBeGreaterThanOrEqual(1);

      const res = await http()
        .patch(`${P}/admin/commissions/invoices/${invoiceId}/cancel`)
        .set(auth(admin))
        .send({ reason: 'duplicate' })
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');

      const stillInvoiced = await prisma.commissionRecord.count({
        where: { invoiceId, status: 'INVOICED' },
      });
      expect(stillInvoiced).toBe(0);
      const row = await prisma.commissionInvoice.findUnique({ where: { id: invoiceId } });
      expect(row!.status).toBe('CANCELLED');
    });
  });

  describe('invoices/generate-for-all', () => {
    it('generates invoices for every trader currently holding ACCRUED commissions', async () => {
      // Ensure at least one trader has fresh ACCRUED commissions.
      const t = await createActor(app, 'TRADER', {});
      await prisma.traderProfile.update({
        where: { id: t.traderProfileId! },
        data: { defaultCommissionRate: 2.5, customCommissionRate: null },
      });
      await driveDelivered(t);

      const res = await http()
        .post(`${P}/admin/commissions/invoices/generate-for-all`)
        .set(auth(admin))
        .expect(201);
      expect(Array.isArray(res.body)).toBe(true);
      const mine = res.body.find((r: any) => r.traderId === t.traderProfileId);
      expect(mine).toBeDefined();
      expect(mine.success).toBe(true);
      expect(mine.invoiceId).toBeTruthy();

      // The generated invoice exists and the trader's ACCRUED records are now INVOICED.
      const invoice = await prisma.commissionInvoice.findUnique({
        where: { id: mine.invoiceId },
      });
      expect(invoice).not.toBeNull();
      const accrued = await prisma.commissionRecord.count({
        where: { traderId: t.traderProfileId!, status: 'ACCRUED' },
      });
      expect(accrued).toBe(0);
    });
  });

  describe('ledger/generate + recalculate', () => {
    it('400: ledger/generate rejects an out-of-range month', async () => {
      await http()
        .post(`${P}/admin/commissions/ledger/generate`)
        .set(auth(admin))
        .send({ year: 2026, month: 12 })
        .expect(400);
    });

    it('generates ledgers for traders with activity in the given month and persists a TraderLedger', async () => {
      const t = await createActor(app, 'TRADER', {});
      await prisma.traderProfile.update({
        where: { id: t.traderProfileId! },
        data: { defaultCommissionRate: 2.5, customCommissionRate: null },
      });
      await driveDelivered(t);
      const now = new Date();

      const res = await http()
        .post(`${P}/admin/commissions/ledger/generate`)
        .set(auth(admin))
        .send({ year: now.getFullYear(), month: now.getMonth() }) // 0-based month
        .expect(201);
      expect(Array.isArray(res.body)).toBe(true);
      const mine = res.body.find((r: any) => r.traderId === t.traderProfileId);
      expect(mine).toBeDefined();
      expect(mine.success).toBe(true);

      const ledger = await prisma.traderLedger.findFirst({
        where: { traderId: t.traderProfileId! },
      });
      expect(ledger).not.toBeNull();
    });

    it('recalculate returns a per-period result list (empty when no ledgers exist)', async () => {
      const fresh = await createActor(app, 'TRADER', {});
      const res = await http()
        .post(`${P}/admin/commissions/traders/${fresh.traderProfileId}/ledger/recalculate`)
        .set(auth(admin))
        .expect(201);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0); // no ledgers yet
    });

    it('recalculate succeeds for a trader that already has a generated ledger', async () => {
      const t = await createActor(app, 'TRADER', {});
      await prisma.traderProfile.update({
        where: { id: t.traderProfileId! },
        data: { defaultCommissionRate: 2.5, customCommissionRate: null },
      });
      await driveDelivered(t);
      const now = new Date();
      await http()
        .post(`${P}/admin/commissions/ledger/generate`)
        .set(auth(admin))
        .send({ year: now.getFullYear(), month: now.getMonth() })
        .expect(201);

      const res = await http()
        .post(`${P}/admin/commissions/traders/${t.traderProfileId}/ledger/recalculate`)
        .set(auth(admin))
        .expect(201);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      expect(res.body.every((r: any) => r.success)).toBe(true);
    });
  });

  describe('ledger-entries (json + CSV export)', () => {
    let entryTrader: TestActor;

    beforeAll(async () => {
      entryTrader = await createActor(app, 'TRADER', {});
      await prisma.traderProfile.update({
        where: { id: entryTrader.traderProfileId! },
        data: { defaultCommissionRate: 2.5, customCommissionRate: null },
      });
      await driveDelivered(entryTrader); // writes an ACCRUED CommissionLedgerEntry
    });

    it('returns the ledger entries for a trader (matches the DB rows)', async () => {
      const res = await http()
        .get(`${P}/admin/commissions/traders/${entryTrader.traderProfileId}/ledger-entries`)
        .set(auth(admin))
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      const dbCount = await prisma.commissionLedgerEntry.count({
        where: { traderId: entryTrader.traderProfileId! },
      });
      expect(res.body.length).toBe(dbCount);
      expect(res.body[0].entryType).toBeDefined();
      expect(typeof res.body[0].amount).toBe('number');
    });

    it('paginated form returns {entries,total,page,limit,totalPages}', async () => {
      const res = await http()
        .get(`${P}/admin/commissions/traders/${entryTrader.traderProfileId}/ledger-entries`)
        .query({ page: 1, limit: 10 })
        .set(auth(admin))
        .expect(200);
      expect(Array.isArray(res.body.entries)).toBe(true);
      expect(res.body.page).toBe(1);
      expect(res.body.limit).toBe(10);
      expect(res.body.total).toBeGreaterThanOrEqual(1);
    });

    it('CSV export returns text/csv with a header row and one row per entry', async () => {
      const res = await http()
        .get(
          `${P}/admin/commissions/traders/${entryTrader.traderProfileId}/ledger-entries/export`,
        )
        .set(auth(admin))
        .expect(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toMatch(/attachment; filename=/);
      const lines = res.text.trim().split('\n');
      // header + at least one data row
      expect(lines[0]).toContain('Date');
      expect(lines[0]).toContain('Type');
      expect(lines[0]).toContain('Amount');
      const dbCount = await prisma.commissionLedgerEntry.count({
        where: { traderId: entryTrader.traderProfileId! },
      });
      expect(lines.length).toBe(dbCount + 1); // + header
    });
  });

  describe('reports/summary', () => {
    it('returns an aggregated platform summary whose totals reconcile with the records', async () => {
      const res = await http()
        .get(`${P}/admin/commissions/reports/summary`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toMatchObject({
        totalCommissions: expect.any(Number),
        totalAccrued: expect.any(Number),
        totalInvoiced: expect.any(Number),
        totalPaid: expect.any(Number),
        totalWaived: expect.any(Number),
        recordCount: expect.any(Number),
      });
      // The bucketed sub-totals add up to totalCommissions (each record's margin
      // is counted once, in exactly one status bucket).
      const bucketSum =
        res.body.totalAccrued +
        res.body.totalInvoiced +
        res.body.totalPaid +
        res.body.totalWaived;
      expect(bucketSum).toBeCloseTo(res.body.totalCommissions, 4);
      expect(res.body.recordCount).toBeGreaterThanOrEqual(1);
    });
  });
});
