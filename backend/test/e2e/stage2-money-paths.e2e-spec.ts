import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { PlatformChargeIssuerService } from '../../src/platform-charges/platform-charge-issuer.service';

const P = '/api/v1';
const DAY = 86_400_000;

/**
 * Stage 2 money paths against a real MySQL (docs/MONEY.md §3–4):
 *  - the reusable «المورّد يدفع لمونترا» path: used-market featured and maintenance-contract
 *    commission — issue (idempotent), pay by wallet or receipt, admin confirms, entitlement;
 *  - the profit-switch guards (never on without a price; typed, logged confirmation to open early);
 *  - the readiness panel and the deal-signal split.
 */
describe('Stage 2 money paths (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let seller: TestActor;
  let other: TestActor;
  let usedCategoryId: string;
  let seq = 0;
  const http = () => request(app.getHttpServer());

  const setting = (key: string, value: string) =>
    prisma.systemSetting.upsert({ where: { key }, create: { key, value, category: 'test' }, update: { value } });

  const fund = (userId: string, balance: number) =>
    prisma.customerWallet.upsert({ where: { userId }, create: { userId, balance }, update: { balance } });

  async function listing(sellerId: string, over: Record<string, unknown> = {}) {
    seq += 1;
    return prisma.usedListing.create({
      data: {
        reference: `UL-S2-${process.pid}-${seq}`,
        sellerUserId: sellerId,
        title: 'Door operator',
        categoryId: usedCategoryId,
        quantity: 1,
        priceMode: 'FIXED',
        price: 500,
        currency: 'EGP',
        currencyDecimals: 2,
        countryCode: 'EG',
        images: ['https://example.test/uploads/a.jpg'],
        status: 'ACTIVE',
        publishedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * DAY),
        ...over,
      } as any,
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    seller = await createActor(app, 'CUSTOMER');
    other = await createActor(app, 'CUSTOMER');
    usedCategoryId = (await prisma.usedCategory.create({ data: { slug: `s2-${process.pid}`, nameAr: 'أبواب', nameEn: 'Doors' } })).id;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  // ── used-market featuring ──────────────────────────────────────────────────
  describe('used-market featuring: seller pays Montra', () => {
    let listingId: string;

    beforeAll(async () => {
      listingId = (await listing(seller.id)).id;
    });

    it('is refused while the switch is off, and while there is no price', async () => {
      const off = await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(409);
      expect(off.body.code ?? off.body.message?.code).toBe('FEATURED_OFF');
      await setting('usedMarket.featuredEnabled', '1');
      const noPrice = await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(409);
      expect(noPrice.body.code ?? noPrice.body.message?.code).toBe('FEATURED_NO_PRICE');
    });

    it('issues one invoice; a second click returns the same open invoice', async () => {
      await setting('usedMarket.featuredPrice', '50');
      await setting('usedMarket.featuredDays', '7');
      const a = await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(201);
      expect(a.body.charge).toMatchObject({ kind: 'USED_FEATURED', status: 'PENDING', amount: 50, currency: 'EGP', canCancel: true });
      const b = await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(201);
      expect(b.body.charge.id).toBe(a.body.charge.id);
      expect(await prisma.platformCharge.count({ where: { subjectId: listingId } })).toBe(1);
    });

    it("nobody else can feature, read or pay someone's listing or invoice", async () => {
      await http().post(`${P}/me/platform-charges/used-featured`).set(auth(other)).send({ listingId }).expect(404);
      const c = await prisma.platformCharge.findFirstOrThrow({ where: { subjectId: listingId } });
      await http().get(`${P}/me/platform-charges/${c.id}`).set(auth(other)).expect(404);
      await http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(other)).expect(404);
      await http().post(`${P}/me/platform-charges/${c.id}/receipt`).set(auth(other)).send({ proofImageUrl: 'x' }).expect(404);
    });

    it('bank transfer: receipt → admin confirms once → listing featured for the paid days; replay changes nothing', async () => {
      const c = await prisma.platformCharge.findFirstOrThrow({ where: { subjectId: listingId } });
      // Confirm before any receipt: refused.
      await http().post(`${P}/admin/platform-charges/${c.id}/confirm`).set(auth(admin)).expect(409);
      const url = await uploadReceipt(app, seller);
      const r = await http().post(`${P}/me/platform-charges/${c.id}/receipt`).set(auth(seller)).send({ proofImageUrl: url }).expect(200);
      expect(r.body).toMatchObject({ status: 'RECEIPT_SUBMITTED', hasReceipt: true });

      // The receipt backs one invoice only.
      const second = (await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(201)).body.charge;
      expect(second.id).toBe(c.id); // still open: same invoice
      const q = await http().get(`${P}/admin/platform-charges`).set(auth(admin)).expect(200);
      expect(q.body.items.map((i: any) => i.id)).toContain(c.id);
      expect(q.body.items[0].payer.id).toBe(seller.id);

      const before = Date.now();
      await http().post(`${P}/admin/platform-charges/${c.id}/confirm`).set(auth(admin)).expect(200);
      const row = await prisma.platformCharge.findUniqueOrThrow({ where: { id: c.id } });
      expect(row).toMatchObject({ status: 'CONFIRMED', method: 'BANK_TRANSFER', reviewedById: admin.id });
      const l1 = await prisma.usedListing.findUniqueOrThrow({ where: { id: listingId } });
      expect(l1.featuredUntil!.getTime()).toBeGreaterThanOrEqual(before + 7 * DAY - 5_000);
      expect(l1.featuredUntil!.getTime()).toBeLessThanOrEqual(Date.now() + 7 * DAY + 5_000);

      // A second confirm is refused and moves nothing.
      await http().post(`${P}/admin/platform-charges/${c.id}/confirm`).set(auth(admin)).expect(409);
      const l2 = await prisma.usedListing.findUniqueOrThrow({ where: { id: listingId } });
      expect(l2.featuredUntil!.getTime()).toBe(l1.featuredUntil!.getTime());
      // Audit trail.
      expect(await prisma.activityLog.count({ where: { entityType: 'platform_charge', entityId: c.id, action: 'confirmed' } })).toBe(1);
      // The same receipt cannot back another invoice.
      const next = (await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId }).expect(201)).body.charge;
      expect(next.id).not.toBe(c.id);
      await http().post(`${P}/me/platform-charges/${next.id}/receipt`).set(auth(seller)).send({ proofImageUrl: url }).expect(409);
    });

    it('a rejected receipt sends the invoice back to unpaid with the reason, and a new receipt works', async () => {
      const open = await prisma.platformCharge.findFirstOrThrow({ where: { subjectId: listingId, status: 'PENDING' } });
      const url = await uploadReceipt(app, seller);
      await http().post(`${P}/me/platform-charges/${open.id}/receipt`).set(auth(seller)).send({ proofImageUrl: url }).expect(200);
      await http().post(`${P}/admin/platform-charges/${open.id}/reject`).set(auth(admin)).send({ reason: 'x' }).expect(400);
      await http().post(`${P}/admin/platform-charges/${open.id}/reject`).set(auth(admin)).send({ reason: 'المبلغ غير مطابق' }).expect(200);
      const back = await http().get(`${P}/me/platform-charges/${open.id}`).set(auth(seller)).expect(200);
      expect(back.body).toMatchObject({ status: 'PENDING', hasReceipt: false, rejectionReason: 'المبلغ غير مطابق' });
      const url2 = await uploadReceipt(app, seller);
      await http().post(`${P}/me/platform-charges/${open.id}/receipt`).set(auth(seller)).send({ proofImageUrl: url2 }).expect(200);
      const again = await http().get(`${P}/me/platform-charges/${open.id}`).set(auth(seller)).expect(200);
      expect(again.body).toMatchObject({ status: 'RECEIPT_SUBMITTED', rejectionReason: null });
      // Waive it: a decision, with a reason; final.
      await http().post(`${P}/admin/platform-charges/${open.id}/void`).set(auth(admin)).send({ reason: 'تنازل' }).expect(200);
      await http().post(`${P}/admin/platform-charges/${open.id}/confirm`).set(auth(admin)).expect(409);
    });

    it('wallet: one debit, ledger key per invoice, entitlement in the same transaction; replay and a race pay once', async () => {
      const l = await listing(seller.id);
      const c = (await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId: l.id }).expect(201)).body.charge;
      await fund(seller.id, 40);
      const poor = await http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(seller)).expect(400);
      expect(poor.body.code ?? poor.body.message?.code).toBe('WALLET_INSUFFICIENT');
      expect((await prisma.platformCharge.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('PENDING');
      expect((await prisma.usedListing.findUniqueOrThrow({ where: { id: l.id } })).featuredUntil).toBeNull();

      await fund(seller.id, 500);
      const [x, y] = await Promise.all([
        http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(seller)),
        http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(seller)),
      ]);
      expect([x.status, y.status].filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);
      await http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(seller)).expect(200); // replay is harmless
      const wallet = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: seller.id } });
      expect(Number(wallet.balance)).toBe(450);
      const entries = await prisma.walletTransaction.findMany({ where: { idempotencyKey: `platform-charge:${c.id}` } });
      expect(entries).toHaveLength(1);
      expect(Number(entries[0].amount)).toBe(50);
      const row = await prisma.platformCharge.findUniqueOrThrow({ where: { id: c.id } });
      expect(row).toMatchObject({ status: 'CONFIRMED', method: 'WALLET', walletTxId: entries[0].id });
      const featured = (await prisma.usedListing.findUniqueOrThrow({ where: { id: l.id } })).featuredUntil!;
      expect(featured.getTime()).toBeGreaterThan(Date.now() + 6 * DAY);
    });

    it('only an unpaid featuring request can be withdrawn by the payer', async () => {
      const l = await listing(seller.id);
      const c = (await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId: l.id }).expect(201)).body.charge;
      await http().post(`${P}/me/platform-charges/${c.id}/cancel`).set(auth(seller)).expect(200);
      await http().post(`${P}/me/platform-charges/${c.id}/cancel`).set(auth(seller)).expect(409);
      await http().post(`${P}/me/platform-charges/${c.id}/pay-wallet`).set(auth(seller)).expect(409);
    });

    it("an expired or someone else's listing cannot be featured", async () => {
      const expired = await listing(seller.id, { expiresAt: new Date(Date.now() - DAY) });
      await http().post(`${P}/me/platform-charges/used-featured`).set(auth(seller)).send({ listingId: expired.id }).expect(409);
    });
  });

  // ── contract commission ────────────────────────────────────────────────────
  describe('maintenance-contract commission: provider pays Montra', () => {
    let provider: TestActor;
    let providerProfileId: string;
    let customerId: string;

    async function contract(over: Record<string, unknown> = {}) {
      seq += 1;
      return prisma.serviceContract.create({
        data: {
          reference: `SC-S2${process.pid % 1000}${seq}`,
          providerId: providerProfileId,
          customerId,
          elevatorsCount: 2,
          buildingAddress: 'x',
          countryCode: 'EG',
          monthlyPrice: 2000,
          currency: 'EGP',
          currencyDecimals: 2,
          visitsPerMonth: 1,
          months: 3,
          startDate: new Date(Date.now() - 40 * DAY),
          endDate: new Date(Date.now() + 50 * DAY),
          billing: 'IN_APP',
          commissionPercent: 5,
          status: 'ACTIVE',
          acceptedAt: new Date(Date.now() - 41 * DAY),
          ...over,
        } as any,
      });
    }

    beforeAll(async () => {
      provider = await createActor(app, 'CUSTOMER', { proType: 'TECHNICIAN' });
      customerId = (await createActor(app, 'CUSTOMER')).id;
      providerProfileId = (
        await prisma.serviceProviderProfile.create({ data: { userId: provider.id, kind: 'TECHNICIAN', displayName: 'فني', countryCode: 'EG' } })
      ).id;
    });

    it('bills each started month once; re-running the job (or two instances) creates nothing twice', async () => {
      const c = await contract();
      const offPlatform = await contract({ billing: 'OFF_PLATFORM', commissionPercent: null });
      const proposed = await contract({ status: 'PROPOSED', acceptedAt: null });
      const issuer = app.get(PlatformChargeIssuerService);
      const first = await issuer.issueContractCommissions();
      expect(first.created).toBe(2); // month 0 and month 1 have started (40 days in)
      const again = await Promise.all([issuer.issueContractCommissions(), issuer.issueContractCommissions()]);
      expect(again.reduce((n, r) => n + r.created, 0)).toBe(0);
      const rows = await prisma.platformCharge.findMany({ where: { subjectId: c.id }, orderBy: { periodIndex: 'asc' } });
      expect(rows.map((r) => r.periodIndex)).toEqual([0, 1]);
      expect(rows.map((r) => Number(r.amount))).toEqual([100, 100]); // 5% of 2000
      expect(rows.every((r) => r.payerUserId === provider.id && r.currency === 'EGP' && r.status === 'PENDING')).toBe(true);
      expect(rows[0].dueAt).not.toBeNull();
      expect(await prisma.platformCharge.count({ where: { subjectId: { in: [offPlatform.id, proposed.id] } } })).toBe(0);
    });

    it('the provider sees the bill and the open total, with no margin or rate shown', async () => {
      const res = await http().get(`${P}/me/platform-charges`).set(auth(provider)).expect(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.open).toEqual([{ currency: 'EGP', count: 2, total: 200 }]);
      expect(JSON.stringify(res.body)).not.toMatch(/commissionPercent|percent|margin/i);
      const other2 = await http().get(`${P}/me/platform-charges`).set(auth(other)).expect(200);
      expect(other2.body.items.filter((i: any) => i.kind === 'CONTRACT_COMMISSION')).toHaveLength(0);
    });

    it('paying settles the bill by wallet (nothing is granted), a commission bill cannot be withdrawn, admin can waive one', async () => {
      const [m0, m1] = await prisma.platformCharge.findMany({ where: { payerUserId: provider.id }, orderBy: { periodIndex: 'asc' } });
      await http().post(`${P}/me/platform-charges/${m0.id}/cancel`).set(auth(provider)).expect(409);
      await fund(provider.id, 150);
      await http().post(`${P}/me/platform-charges/${m0.id}/pay-wallet`).set(auth(provider)).expect(200);
      expect(Number((await prisma.customerWallet.findUniqueOrThrow({ where: { userId: provider.id } })).balance)).toBe(50);
      await http().post(`${P}/me/platform-charges/${m1.id}/pay-wallet`).set(auth(provider)).expect(400); // 50 < 100
      await http().post(`${P}/admin/platform-charges/${m1.id}/void`).set(auth(admin)).send({ reason: 'تنازل ودّي' }).expect(200);
      const list = await http().get(`${P}/me/platform-charges`).set(auth(provider)).expect(200);
      expect(list.body.items.map((i: any) => i.status)).toEqual(['CONFIRMED']); // the waived one is hidden by default
      expect(list.body.open).toEqual([]);
    });

    it('a cancelled contract is billed only for the months that began before the cancellation', async () => {
      const c = await contract({ status: 'CANCELLED', cancelledAt: new Date(Date.now() - 30 * DAY), startDate: new Date(Date.now() - 40 * DAY) });
      await app.get(PlatformChargeIssuerService).issueContractCommissions();
      expect(await prisma.platformCharge.count({ where: { subjectId: c.id } })).toBe(1); // month 0 only
    });

    it('the frozen percent is what is billed, not today\'s setting', async () => {
      await setting('providers.contractCommissionPercent', '50');
      const c = await contract({ commissionPercent: 10, startDate: new Date(Date.now() - 1 * DAY), months: 1 });
      await app.get(PlatformChargeIssuerService).issueContractCommissions();
      const rows = await prisma.platformCharge.findMany({ where: { subjectId: c.id } });
      expect(rows.map((r) => Number(r.amount))).toEqual([200]); // 10% of 2000
      await setting('providers.contractCommissionPercent', '5');
    });

    it('the summary reports receivable and collected per kind and currency', async () => {
      const s = await http().get(`${P}/admin/platform-charges/summary`).set(auth(admin)).expect(200);
      const confirmed = s.body.rows.find((r: any) => r.kind === 'CONTRACT_COMMISSION' && r.status === 'CONFIRMED');
      expect(confirmed).toMatchObject({ currency: 'EGP', count: 1, total: 100 });
      await http().get(`${P}/admin/platform-charges/summary`).set(auth(seller)).expect(403);
    });
  });

  // ── switch guards ──────────────────────────────────────────────────────────
  describe('profit-switch guards through the admin settings screen', () => {
    const patch = (values: Record<string, string>, confirmOpen?: string[]) =>
      http().patch(`${P}/admin/settings/all`).set(auth(admin)).send({ values, ...(confirmOpen ? { confirmOpen } : {}) });
    const stored = async (key: string) => (await prisma.systemSetting.findUnique({ where: { key } }))?.value;

    beforeAll(async () => {
      await prisma.systemSetting.deleteMany({ where: { key: { in: ['usedMarket.featuredEnabled', 'usedMarket.featuredPrice', 'usedMarket.featuredDays'] } } });
      await prisma.activityLog.deleteMany({ where: { entityType: 'profit_switch' } });
    });

    it('refuses a switch with no way to pay, and writes nothing', async () => {
      const res = await patch({ 'usedMarket.featuredEnabled': '1' }).expect(400);
      expect(JSON.stringify(res.body)).toContain('usedMarket.featuredPrice');
      expect(await stored('usedMarket.featuredEnabled')).toBeUndefined();
      const phase = await patch({ 'market.phase': 'QUOTA' }).expect(400);
      expect(JSON.stringify(phase.body)).toContain('market.subscriptionPrices');
      await patch({ 'providers.phase': 'SUBSCRIPTION' }).expect(400);
      await patch({ 'providers.contractBilling': '1', 'providers.contractCommissionPercent': '0' }).expect(400);
    });

    it('with a price it still needs a typed confirmation while the date is locked, then opens and is logged', async () => {
      const values = { 'usedMarket.featuredEnabled': '1', 'usedMarket.featuredPrice': '50', 'usedMarket.featuredDays': '7' };
      const need = await patch(values).expect(409);
      expect(JSON.stringify(need.body)).toContain('MONETIZATION_CONFIRMATION_REQUIRED');
      expect(await stored('usedMarket.featuredEnabled')).toBeUndefined();
      await patch(values, ['market.featuredEnabled']).expect(409); // the wrong phrase is not enough
      await patch(values, ['usedMarket.featuredEnabled']).expect(200);
      expect(await stored('usedMarket.featuredEnabled')).toBe('1');
      const log = await prisma.activityLog.findFirstOrThrow({ where: { entityType: 'profit_switch', action: 'profit_switch_opened_override' } });
      expect(log.userId).toBe(admin.id);
      expect(JSON.stringify(log.metadata)).toContain('usedMarket.featuredEnabled');
    });

    it('closing is free and logged; clearing the price of a switch that is on is refused', async () => {
      await patch({ 'usedMarket.featuredPrice': '0' }).expect(400);
      await patch({ 'usedMarket.featuredEnabled': '0' }).expect(200);
      expect(await prisma.activityLog.count({ where: { entityType: 'profit_switch', action: 'profit_switch_closed' } })).toBe(1);
    });

    it('an unrelated edit and the default state are never blocked', async () => {
      await patch({ 'market.freeOffersPerMonth': '25' }).expect(200);
    });

    it('tender fees: a fee is the price, but opening still needs the confirmation before the date', async () => {
      await patch({ 'tenders.entryFee': '100' }).expect(409);
      await patch({ 'tenders.entryFee': '100' }, ['tenders.entryFee']).expect(200);
      await patch({ 'tenders.entryFee': '0' }).expect(200);
    });

    it('the earliest open date is validated, and the deal reward is small and capped', async () => {
      await patch({ 'monetization.earliestOpenDate': '2027-02-30' }).expect(400);
      await patch({ 'monetization.earliestOpenDate': '2027-09-01' }).expect(200);
      await patch({ 'dealReward.amounts': '{"EG":1000}' }).expect(400);
      await patch({ 'dealReward.monthlyCap': '50' }).expect(400);
      await patch({ 'dealReward.amounts': '{"EG":5}', 'dealReward.monthlyCap': '5' }).expect(200);
      await patch({ 'dealReward.amounts': '{}' }).expect(200);
      await patch({ 'monetization.earliestOpenDate': '' }).expect(200);
    });
  });

  // ── readiness ──────────────────────────────────────────────────────────────
  describe('readiness panel', () => {
    it('is admin only', async () => {
      await http().get(`${P}/admin/monetization/readiness`).set(auth(seller)).expect(403);
      await http().get(`${P}/admin/monetization/readiness`).expect(401);
    });

    it('with no data: everything locked, gates say "no data", opt-in switches come first', async () => {
      const res = await http().get(`${P}/admin/monetization/readiness`).set(auth(admin)).expect(200);
      expect(res.body.dateSet).toBe(false);
      expect(res.body.switches).toHaveLength(10);
      expect(res.body.switches.every((s: any) => s.ready === false && s.isOn === false)).toBe(true);
      const byId = (id: string) => res.body.switches.find((s: any) => s.id === id);
      expect(byId('market.phase:QUOTA').payable).toBe(false); // empty price map
      expect(byId('tenders.entryFee').payable).toBe(true);
      expect(byId('services.jobCommissionEnabled').payable).toBe(false); // percent is 0 until the owner sets it
      const gate = (id: string) => res.body.gates.find((g: any) => g.id === id);
      expect(gate('firstOffer').status).toBe('NO_DATA');
      expect(gate('responseRate').status).toBe('NO_DATA');
      expect(res.body.recommendedOrder.slice(0, 2).sort()).toEqual(['market.featuredEnabled', 'tenders.entryFee']);
      expect(res.body.recommendedOrder[res.body.recommendedOrder.length - 2]).toBe('market.phase:SUBSCRIPTION');
      expect(res.body.recommendedOrder[res.body.recommendedOrder.length - 1]).toBe('tenders.creationFee');
    });

    it('turns "ready" only with the date reached, healthy gates and a price', async () => {
      await setting('monetization.earliestOpenDate', '2020-01-01');
      await setting('usedMarket.featuredPrice', '50');
      await setting('monetization.gate.minSample', '1');
      const res = await http().get(`${P}/admin/monetization/readiness`).set(auth(admin)).expect(200);
      const used = res.body.switches.find((s: any) => s.id === 'usedMarket.featuredEnabled');
      // Its only gate is the ops SLA; with an empty inbox and nothing overdue it passes.
      expect(used.dateOk).toBe(true);
      expect(used.payable).toBe(true);
      expect(['ALL_PASS', 'NO_DATA']).toContain(used.gateStatus);
      await setting('monetization.earliestOpenDate', '');
    });
  });

  // ── readiness with real data ──────────────────────────────────────────────
  describe('readiness gates measure what already exists', () => {
    it('first-offer time, response rate and deal coverage come from requests, dispatches and deals; ops SLA from the inbox', async () => {
      await prisma.marketDeal.deleteMany({});
      await prisma.partOfferContactReveal.deleteMany({});
      await prisma.partOffer.deleteMany({});
      await prisma.partRequestDispatch.deleteMany({});
      await prisma.partRequest.deleteMany({});
      await setting('monetization.gate.minSample', '5');
      await setting('monetization.earliestOpenDate', '2020-01-01');
      const customer = await createActor(app, 'CUSTOMER');
      const traders = [await createActor(app, 'TRADER'), await createActor(app, 'TRADER')];
      const base = Date.now() - 3 * DAY;
      // 8 requests, 2 dispatches each; trader 0 answers every one 10 minutes after the request, trader 1 never.
      const offers: string[] = [];
      const requests: string[] = [];
      for (let i = 0; i < 8; i++) {
        const at = new Date(base + i * 60_000);
        const req = await prisma.partRequest.create({
          data: { userId: customer.id, reference: `PR-G${process.pid % 1000}${i}`, title: 'x', countryCode: 'EG', status: 'OPEN' as any, createdAt: at, expiresAt: new Date(Date.now() + 7 * DAY) },
        });
        requests.push(req.id);
        for (const t of traders) await prisma.partRequestDispatch.create({ data: { requestId: req.id, traderId: t.traderProfileId!, createdAt: at } });
        const offer = await prisma.partOffer.create({
          data: { requestId: req.id, traderId: traders[0].traderProfileId!, options: [{ label: 'x', price: 10 }], minPrice: 10, currency: 'EGP', validUntil: new Date(Date.now() + DAY), createdAt: new Date(at.getTime() + 10 * 60_000) },
        });
        offers.push(offer.id);
      }
      const read = async () => (await http().get(`${P}/admin/monetization/readiness`).set(auth(admin)).expect(200)).body;
      const gate = (body: any, id: string) => body.gates.find((g: any) => g.id === id);

      let res = await read();
      expect(gate(res, 'firstOffer')).toMatchObject({ status: 'PASS', value: 10, sample: 8 });
      expect(gate(res, 'responseRate')).toMatchObject({ status: 'PASS', value: 50, sample: 16 }); // 8 of 16 answered, floor 40
      expect(gate(res, 'dealCoverage').status).toBe('NO_DATA'); // one active trader is below the sample floor

      // Thresholds are settings: tighten them and the same numbers fail.
      await setting('monetization.gate.minResponseRatePct', '60');
      await setting('monetization.gate.maxFirstOfferMedianMinutes', '5');
      res = await read();
      expect(gate(res, 'responseRate').status).toBe('FAIL');
      expect(gate(res, 'firstOffer').status).toBe('FAIL');
      const quota = res.switches.find((s: any) => s.id === 'market.phase:QUOTA');
      expect(quota.gateStatus).toBe('SOME_FAIL');
      expect(quota.ready).toBe(false);
      await setting('monetization.gate.minResponseRatePct', '40');
      await setting('monetization.gate.maxFirstOfferMedianMinutes', '60');

      // Deal coverage: 6 active traders (trader 0 plus 5 more with an offer), then 1 and 2 with a confirmed deal.
      const more: TestActor[] = [];
      for (let i = 0; i < 5; i++) more.push(await createActor(app, 'TRADER'));
      const extra: Array<{ reqId: string; offerId: string; trader: TestActor }> = [];
      for (let i = 0; i < 5; i++) {
        const req = await prisma.partRequest.create({
          data: { userId: customer.id, reference: `PR-H${process.pid % 1000}${i}`, title: 'x', countryCode: 'EG', status: 'OPEN' as any, expiresAt: new Date(Date.now() + 7 * DAY) },
        });
        const offer = await prisma.partOffer.create({
          data: { requestId: req.id, traderId: more[i].traderProfileId!, options: [{ label: 'x', price: 10 }], minPrice: 10, currency: 'EGP', validUntil: new Date(Date.now() + DAY) },
        });
        extra.push({ reqId: req.id, offerId: offer.id, trader: more[i] });
      }
      const bought = (requestId: string, offerId: string, traderId: string) =>
        prisma.marketDeal.create({ data: { market: 'OPEN', userId: customer.id, requestId, offerId, traderId, outcome: 'BOUGHT', countryCode: 'EG', answeredAt: new Date() } as any });
      await bought(requests[0], offers[0], traders[0].traderProfileId!);
      res = await read();
      expect(gate(res, 'dealCoverage')).toMatchObject({ status: 'FAIL', sample: 6 }); // 1 of 6 = 16.7% < 20%
      await bought(extra[0].reqId, extra[0].offerId, extra[0].trader.traderProfileId!);
      res = await read();
      expect(gate(res, 'dealCoverage')).toMatchObject({ status: 'PASS', value: 33.3 }); // 2 of 6

      // Ops SLA: a receipt that has waited past approvals.slaHours (24 h) trips the gate, and a fresh one does not.
      expect(gate(res, 'opsSla').status).toBe('PASS');
      const stuck = await prisma.platformCharge.create({
        data: {
          kind: 'USED_FEATURED', payerUserId: seller.id, subjectType: 'UsedListing', subjectId: 'g', description: 'x', amount: 10, currency: 'EGP',
          status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER', referenceCode: `UF-GATE${process.pid % 100}`, idempotencyKey: `gate:${process.pid}`, proofImageUrl: '/r.png',
        },
      });
      await prisma.$executeRaw`UPDATE platform_charges SET updatedAt = ${new Date(Date.now() - 3 * DAY)} WHERE id = ${stuck.id}`;
      res = await read();
      expect(gate(res, 'opsSla')).toMatchObject({ status: 'FAIL', value: 1 });
      expect(res.gateMetrics.opsOverdueKeys).toContain('platformCharges');
      await prisma.platformCharge.delete({ where: { id: stuck.id } });
      await setting('monetization.earliestOpenDate', '');
    });
  });

  // ── ops inbox ──────────────────────────────────────────────────────────────
  it('the ops inbox counts waiting receipts of the new queues (featured placements had none before)', async () => {
    const empty = await http().get(`${P}/admin/ops-inbox`).set(auth(admin)).expect(200);
    expect(empty.body.items.find((i: any) => i.key === 'platformCharges')).toMatchObject({ count: 0 });
    await prisma.platformCharge.create({
      data: {
        kind: 'USED_FEATURED', payerUserId: seller.id, subjectType: 'UsedListing', subjectId: 'x', description: 'x', amount: 10, currency: 'EGP',
        status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER', referenceCode: `UF-INBOX${process.pid % 100}`, idempotencyKey: `inbox:${process.pid}`, proofImageUrl: '/r.png',
      },
    });
    const trader = await createActor(app, 'TRADER');
    const cat = await prisma.category.create({ data: { name: 'c', slug: `c-${process.pid}` } });
    await prisma.marketFeaturedPlacement.create({
      data: { traderId: trader.traderProfileId!, categoryId: cat.id, countryCode: 'EG', months: 1, amount: 300, currency: 'EGP', method: 'BANK_TRANSFER', status: 'RECEIPT_SUBMITTED', referenceCode: `MF-INBOX${process.pid % 100}` },
    });
    const res = await http().get(`${P}/admin/ops-inbox`).set(auth(admin)).expect(200);
    const byKey = Object.fromEntries(res.body.items.map((i: any) => [i.key, i.count]));
    expect(byKey.platformCharges).toBe(1);
    expect(byKey.marketFeatured).toBe(1);
  });

  // ── deal signals ───────────────────────────────────────────────────────────
  describe('deal signals (audit B-4): self-reported, corroborated and inferred stay apart', () => {
    it('is honest and zero-safe on an empty window', async () => {
      await prisma.marketDeal.deleteMany({});
      const res = await http().get(`${P}/admin/monetization/deal-signals`).set(auth(admin)).query({ days: 30 }).expect(200);
      expect(res.body).toMatchObject({ selfReported: 0, inferredTraderOnly: 0, lowerBound: 0, upperBound: 0, answerRatePct: null });
    });

    it('splits a seeded month', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      const t = [] as TestActor[];
      for (let i = 0; i < 6; i++) t.push(await createActor(app, 'TRADER'));
      const mk = async (i: number) => {
        const req = await prisma.partRequest.create({
          data: { userId: customer.id, reference: `PR-S2${process.pid % 1000}${i}`, title: 'Machine', countryCode: 'EG', status: 'OPEN' as any, expiresAt: new Date(Date.now() + 7 * DAY) },
        });
        const offer = await prisma.partOffer.create({
          data: { requestId: req.id, traderId: t[i].traderProfileId!, options: [{ label: 'x', price: 100 }], minPrice: 100, currency: 'EGP', validUntil: new Date(Date.now() + DAY) },
        });
        return { req, offer };
      };
      const reveal = (offerId: string, extra: Record<string, unknown> = {}) =>
        prisma.partOfferContactReveal.create({ data: { offerId, userId: customer.id, ...extra } });
      const deal = (r: { req: { id: string }; offer: { id: string } }, i: number, extra: Record<string, unknown> = {}) =>
        prisma.marketDeal.create({
          data: { market: 'OPEN', userId: customer.id, requestId: r.req.id, offerId: r.offer.id, traderId: t[i].traderProfileId!, outcome: 'BOUGHT', amount: 100, currency: 'EGP', countryCode: 'EG', answeredAt: new Date(), ...extra } as any,
        });
      const now = new Date();
      const A = await mk(0); await reveal(A.offer.id, { traderOutcome: 'SOLD', traderReportedAt: now }); await deal(A, 0); // corroborated
      const B = await mk(1); await reveal(B.offer.id); await deal(B, 1, { amount: null }); // customer only
      const C = await mk(2); await reveal(C.offer.id, { traderOutcome: 'SOLD', traderReportedAt: now }); // trader only: inferred
      const D = await mk(3); await reveal(D.offer.id, { traderOutcome: 'NOT_SOLD', traderReportedAt: now }); await deal(D, 3); // disputed
      await mk(4).then((E) => reveal(E.offer.id)); // no signal at all
      const F = await mk(5); await deal(F, 5, { source: 'CONCIERGE' }); // Montra-fulfilled

      const res = await http().get(`${P}/admin/monetization/deal-signals`).set(auth(admin)).query({ days: 30 }).expect(200);
      expect(res.body).toMatchObject({
        selfReported: 3,
        selfReportedWithAmount: 2,
        corroborated: 1,
        disputed: 1,
        selfOnly: 1,
        inferredTraderOnly: 1,
        montraFulfilled: 1,
        reveals: 5,
        revealsNoSignal: 1,
        lowerBound: 3,
        upperBound: 4,
        answerRatePct: 60,
      });
    });
  });
});
