import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';

const P = '/api/v1';
const days = (n: number) => new Date(Date.now() - n * 86_400_000);

/**
 * Managed market mode (docs/OPEN_MARKET.md «وضع السوق», docs/MONEY.md §6), against a real MySQL:
 * OPEN stays the default and unchanged; MANAGED shows every trader offer as Montra's at cost + margin,
 * hides every trader identity at the API boundary, refuses the contact reveal, takes the customer's
 * payment (wallet or receipt → admin confirms), and books the trader's cost exactly once on delivery.
 */
describe('Managed market mode (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let other: TestActor;
  let trader: TestActor;
  let trader2: TestActor;
  let categoryId: string;
  const http = () => request(app.getHttpServer());

  const setMode = (mode: Record<string, string>) => http().patch(`${P}/admin/market/settings`).set(auth(admin)).send({ mode });
  const post = (who: TestActor, over: Record<string, unknown> = {}) =>
    http()
      .post(`${P}/market/requests`)
      .set(auth(who))
      .send({ title: 'ماكينة مونتناري 10 حصان', description: 'مطلوب ماكينة جديدة', countryCode: 'EG', categoryId, ...over });
  const offer = (who: TestActor, requestId: string, price: number) =>
    http().put(`${P}/trader/market/requests/${requestId}/offer`).set(auth(who)).send({ options: [{ label: '', price }], deliveryDays: 2, note: 'متوفر' });
  const fund = (userId: string, balance: number) => prisma.customerWallet.upsert({ where: { userId }, create: { userId, balance }, update: { balance } });

  /** Every string a customer must never be able to read about a trader. */
  const traderSecrets = (t: TestActor, extra: string[] = []) => [t.traderProfileId!, t.id, t.email, ...extra];
  const assertNoLeak = (body: unknown, secrets: string[]) => {
    const raw = JSON.stringify(body);
    for (const s of secrets) expect(raw).not.toContain(s);
    expect(raw).not.toMatch(/costAmount|marginAmount|sellAmount|createdByAdminId|companySlug/);
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    categoryId = (await prisma.category.create({ data: { name: 'Machines', nameAr: 'ماكينات', slug: `machines-${process.pid}-${Date.now()}` } })).id;
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER', { createdAt: days(30) });
    other = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    for (const [t, phone] of [[trader, '01012345678'], [trader2, '01099887766']] as const) {
      await prisma.traderProfile.update({ where: { id: t.traderProfileId! }, data: { phone, whatsappPhone: phone, companyName: `شركة الأمل ${phone}` } });
      await http().put(`${P}/trader/market/categories`).set(auth(t)).send({ categoryIds: [categoryId] }).expect(200);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('OPEN is the default and unchanged', () => {
    let requestId: string;
    let offerId: string;

    it('stamps OPEN, shows the trader, and the contact reveal works', async () => {
      const res = await post(customer).expect(201);
      requestId = res.body.id;
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: requestId } })).mode).toBe('OPEN');
      offerId = (await offer(trader, requestId, 1000).expect(200)).body.id;

      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(view.body.mode).toBe('OPEN');
      expect(view.body.managedOrder).toBeNull();
      expect(view.body.offers[0].trader.id).toBe(trader.traderProfileId);
      expect(Number(view.body.offers[0].minPrice)).toBe(1000);
      const contact = await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(200);
      expect(contact.body.phone).toBe('+201012345678');
      // «اطلب عبر مونترا» is for managed offers only.
      await http().post(`${P}/market/offers/${offerId}/order`).set(auth(customer)).expect(409);
    });
  });

  describe('the switch', () => {
    it('refuses MANAGED while the country has no margin, then accepts it', async () => {
      const res = await setMode({ EG: 'MANAGED' }).expect(400);
      expect(res.body.code).toBe('MANAGED_NEEDS_MARGIN');
      await http().patch(`${P}/admin/market/settings`).set(auth(admin)).send({ conciergeMarginPercent: { EG: 10 } }).expect(200);
      const ok = await setMode({ EG: 'MANAGED' }).expect(200);
      expect(ok.body.mode).toEqual({ EG: 'MANAGED' });
      const summary = await http().get(`${P}/admin/managed-market/summary?countryCode=EG`).set(auth(admin)).expect(200);
      expect(summary.body).toMatchObject({ mode: 'MANAGED', marginPercent: 10, openRequests: { OPEN: 1, MANAGED: 0 } });
      // The margin cannot be removed from under a managed country.
      await http().patch(`${P}/admin/market/settings`).set(auth(admin)).send({ conciergeMarginPercent: {} }).expect(400);
    });
  });

  describe('MANAGED: the customer never sees the trader', () => {
    let requestId: string;
    let offerId: string;
    let dealId: string;
    let chargeId: string;

    it('stamps MANAGED, refuses a multi-line quote, and the OPEN request stays OPEN', async () => {
      const res = await post(customer).expect(201);
      requestId = res.body.id;
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: requestId } })).mode).toBe('MANAGED');
      const multi = await post(customer, { lines: [{ kind: 'PART', name: 'أ' }, { kind: 'PART', name: 'ب' }] }).expect(400);
      expect(multi.body.code).toBe('MANAGED_MULTI_LINE');
      const first = await prisma.partRequest.findFirstOrThrow({ where: { mode: 'OPEN' } });
      expect(first.mode).toBe('OPEN');
    });

    it('the trader offers their own price (one price only) and reads only their own numbers', async () => {
      const two = await http()
        .put(`${P}/trader/market/requests/${requestId}/offer`)
        .set(auth(trader))
        .send({ options: [{ label: 'أ', price: 900 }, { label: 'ب', price: 1000 }] })
        .expect(400);
      expect(two.body.code).toBe('MANAGED_ONE_PRICE');

      const res = await offer(trader, requestId, 1000).expect(200);
      offerId = res.body.id;
      expect(Number(res.body.minPrice)).toBe(1000);
      expect(JSON.stringify(res.body)).not.toMatch(/1100|sellAmount|marginAmount|costAmount/);

      const detail = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
      expect(detail.body).toMatchObject({ mode: 'MANAGED', managed: true });
      expect(Number(detail.body.myOffer.minPrice)).toBe(1000);
      expect(JSON.stringify(detail.body)).not.toMatch(/1100|sellAmount|marginAmount|costAmount/);
      const inbox = await http().get(`${P}/trader/market/requests?tab=offered`).set(auth(trader)).expect(200);
      expect(inbox.body.items.find((r: any) => r.id === requestId)).toMatchObject({ mode: 'MANAGED' });
      expect(JSON.stringify(inbox.body)).not.toMatch(/1100/);
    });

    it('the customer sees a Montra offer at cost + margin, with no trader anywhere in the payload', async () => {
      const secrets = traderSecrets(trader, ['شركة الأمل', '01012345678', '1012345678', '01099887766']);
      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      const o = view.body.offers[0];
      expect(view.body.mode).toBe('MANAGED');
      expect(Number(o.minPrice)).toBe(1100);
      expect(o.options.map((x: any) => Number(x.price))).toEqual([1100]);
      expect(o).toMatchObject({ montra: true, managed: true, traderId: 'montra', contact: null });
      expect(o.trader).toMatchObject({ id: 'montra', companyName: 'مونترا', rating: 0, logo: null });
      assertNoLeak(view.body, secrets);

      const list = await http().get(`${P}/market/requests`).set(auth(customer)).expect(200);
      assertNoLeak(list.body, secrets);
      expect(JSON.stringify(list.body)).toContain('1100');

      // The customer notice for the new offer names no trader either.
      const notices = await prisma.notification.findMany({ where: { userId: customer.id } });
      assertNoLeak(notices, secrets);
    });

    it('refuses the contact reveal with a code, and nobody else can order it', async () => {
      const res = await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(409);
      expect(res.body.code).toBe('MANAGED_NO_CONTACT');
      expect(await prisma.partOfferContactReveal.count({ where: { offerId } })).toBe(0);
      await http().post(`${P}/market/offers/${offerId}/order`).set(auth(other)).expect(404);
      await http().post(`${P}/market/offers/${offerId}/order`).set(auth(trader)).expect(404);
    });

    it('a price change keeps both histories apart: the customer sees Montra, the trader sees their own', async () => {
      await offer(trader, requestId, 1200).expect(200);
      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(Number(view.body.offers[0].minPrice)).toBe(1320);
      expect(Number(view.body.offers[0].previousMinPrice)).toBe(1100);
      const notices = await prisma.notification.findMany({ where: { userId: customer.id } });
      assertNoLeak(notices, traderSecrets(trader, ['شركة الأمل']));
      const detail = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
      expect(Number(detail.body.myOffer.previousMinPrice)).toBe(1000);
      expect(JSON.stringify(detail.body)).not.toMatch(/1320|1100/);
      await offer(trader, requestId, 1000).expect(200);
    });

    it('«اطلب عبر مونترا» creates one order and one invoice (idempotent), at the sell price', async () => {
      const first = await http().post(`${P}/market/offers/${offerId}/order`).set(auth(customer)).expect(200);
      const again = await http().post(`${P}/market/offers/${offerId}/order`).set(auth(customer)).expect(200);
      expect(again.body.dealId).toBe(first.body.dealId);
      dealId = first.body.dealId;
      chargeId = first.body.payment.chargeId;
      expect(first.body).toMatchObject({ amount: 1100, currency: 'EGP', fulfilmentStatus: 'PENDING_PICKUP', payment: { status: 'UNPAID' } });
      expect(await prisma.marketDeal.count({ where: { requestId } })).toBe(1);
      expect(await prisma.platformCharge.count({ where: { subjectId: dealId } })).toBe(1);
      const deal = await prisma.marketDeal.findUniqueOrThrow({ where: { id: dealId } });
      expect(deal).toMatchObject({ managed: true, source: 'CONCIERGE', paymentStatus: 'UNPAID', traderId: trader.traderProfileId });
      expect([Number(deal.costAmount), Number(deal.sellAmount), Number(deal.marginAmount)]).toEqual([1000, 1100, 100]);

      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(view.body.managedOrder).toMatchObject({ dealId, amount: 1100, payment: { status: 'UNPAID' } });
      assertNoLeak(view.body, traderSecrets(trader, ['شركة الأمل', '01012345678']));
      // Montra's number only, after the order.
      expect(view.body.offers[0].contacted).toBe(true);
      // The invoice the customer pays names no trader.
      const mine = await http().get(`${P}/me/platform-charges`).set(auth(customer)).expect(200);
      assertNoLeak(mine.body, traderSecrets(trader, ['شركة الأمل']));
    });

    it('the trader sees the order and what Montra will owe them, never the customer price', async () => {
      const detail = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
      expect(detail.body.myOffer.managedDeal).toMatchObject({ managed: true, amount: 1000, customerPaid: false, payable: 'PENDING_DELIVERY' });
      expect(JSON.stringify(detail.body)).not.toMatch(/1100|1320|sellAmount|marginAmount/);
      // The price is settled once ordered.
      const edit = await offer(trader, requestId, 900).expect(409);
      expect(edit.body.code).toBe('MANAGED_LOCKED');
      await http().delete(`${P}/trader/market/requests/${requestId}/offer`).set(auth(trader)).expect(409);
    });

    it('nothing moves before the customer has paid', async () => {
      const res = await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'PICKED_UP' }).expect(409);
      expect(res.body.code).toBe('PAYMENT_REQUIRED');
      const concierge = await http().patch(`${P}/admin/concierge/deals/${dealId}`).set(auth(admin)).send({ status: 'PICKED_UP' }).expect(409);
      expect(concierge.body.code).toBe('USE_MANAGED_QUEUE');
      const queue = await http().get(`${P}/admin/managed-market/deals?queue=AWAITING_PAYMENT`).set(auth(admin)).expect(200);
      expect(queue.body.items.map((d: any) => d.id)).toContain(dealId);
      expect(queue.body.items[0]).toMatchObject({ costAmount: 1000, sellAmount: 1100, marginAmount: 100, settlement: { status: 'ON_DELIVERY' } });
    });

    it('pays from the wallet: one debit, the order is PAID in the same transaction, a replay charges nothing', async () => {
      await fund(customer.id, 5000);
      // Only the payer can pay it.
      await http().post(`${P}/me/platform-charges/${chargeId}/pay-wallet`).set(auth(other)).expect(404);
      await http().post(`${P}/me/platform-charges/${chargeId}/pay-wallet`).set(auth(customer)).expect(200);
      await http().post(`${P}/me/platform-charges/${chargeId}/pay-wallet`).set(auth(customer)).expect(200);
      expect(Number((await prisma.customerWallet.findUniqueOrThrow({ where: { userId: customer.id } })).balance)).toBe(3900);
      expect(await prisma.walletTransaction.count({ where: { idempotencyKey: `platform-charge:${chargeId}` } })).toBe(1);
      expect(await prisma.marketDeal.findUniqueOrThrow({ where: { id: dealId } })).toMatchObject({ paymentStatus: 'PAID' });
      const view = await http().get(`${P}/market/requests/${requestId}/managed-order`).set(auth(customer)).expect(200);
      expect(view.body.payment).toMatchObject({ status: 'PAID', method: 'WALLET' });
      const queue = await http().get(`${P}/admin/managed-market/deals?queue=AWAITING_PICKUP`).set(auth(admin)).expect(200);
      expect(queue.body.items.map((d: any) => d.id)).toContain(dealId);
      // It cannot be cancelled by the customer any more.
      await http().post(`${P}/market/requests/${requestId}/managed-order/cancel`).set(auth(customer)).expect(409);
    });

    it('delivery books the trader cost exactly once and it shows in their statement and position', async () => {
      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'DELIVERED' }).expect(400); // must be picked up first
      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'PICKED_UP' }).expect(200);
      expect(await prisma.commissionLedgerEntry.count({ where: { traderId: trader.traderProfileId! } })).toBe(0);

      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'DELIVERED' }).expect(200);
      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'DELIVERED' }).expect(400); // replay: no second entry
      const entries = await prisma.commissionLedgerEntry.findMany({ where: { traderId: trader.traderProfileId! } });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ entryType: 'DEPOSIT_PAYABLE', idempotencyKey: `DEPOSIT_PAYABLE:managed:${dealId}` });
      expect(Number(entries[0].amount)).toBe(-1000);
      expect(Number((await prisma.traderProfile.findUniqueOrThrow({ where: { id: trader.traderProfileId! } })).commissionBalance)).toBe(-1000);
      expect(await prisma.marketDeal.findUniqueOrThrow({ where: { id: dealId } })).toMatchObject({ fulfilmentStatus: 'DELIVERED', payableBookedAt: expect.any(Date) });

      const position = await http().get(`${P}/trader/commissions/position`).set(auth(trader)).expect(200);
      expect(JSON.stringify(position.body)).toContain('1000');
      expect(JSON.stringify(position.body)).not.toMatch(/1100/);
      const statement = await http().get(`${P}/trader/commissions/statement`).set(auth(trader)).expect(200);
      expect(JSON.stringify(statement.body)).toContain('HELD_MONEY_CREDITED');
      const detail = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
      expect(detail.body.myOffer.managedDeal).toMatchObject({ fulfilmentStatus: 'DELIVERED', payable: 'BOOKED', amount: 1000 });

      const queue = await http().get(`${P}/admin/managed-market/deals?queue=DELIVERED`).set(auth(admin)).expect(200);
      expect(queue.body.items[0].settlement).toMatchObject({ status: 'BOOKED', amount: 1000, traderOwedNow: 1000 });
      expect(queue.body.totals.EGP).toMatchObject({ sell: 1100, cost: 1000, margin: 100 });
    });
  });

  describe('MANAGED: bank-transfer receipt path, switching and concierge', () => {
    let requestId: string;
    let offerId: string;
    let dealId: string;
    let chargeId: string;

    it('orders, attaches a receipt, a rejected receipt keeps the order UNPAID, a confirmed one pays it', async () => {
      requestId = (await post(customer, { title: 'حساس مستوى' }).expect(201)).body.id;
      offerId = (await offer(trader2, requestId, 500).expect(200)).body.id;
      const ordered = await http().post(`${P}/market/offers/${offerId}/order`).set(auth(customer)).expect(200);
      dealId = ordered.body.dealId;
      chargeId = ordered.body.payment.chargeId;
      expect(ordered.body.amount).toBe(550);

      const receipt = await uploadReceipt(app, customer);
      await http().post(`${P}/me/platform-charges/${chargeId}/receipt`).set(auth(customer)).send({ proofImageUrl: receipt }).expect(200);
      let view = await http().get(`${P}/market/requests/${requestId}/managed-order`).set(auth(customer)).expect(200);
      expect(view.body.payment).toMatchObject({ status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER' });
      const inbox = await http().get(`${P}/admin/ops-inbox`).set(auth(admin)).expect(200);
      expect(JSON.stringify(inbox.body)).toContain('platformCharges');
      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'PICKED_UP' }).expect(409);

      await http().post(`${P}/admin/platform-charges/${chargeId}/reject`).set(auth(admin)).send({ reason: 'الإيصال غير واضح' }).expect(200);
      view = await http().get(`${P}/market/requests/${requestId}/managed-order`).set(auth(customer)).expect(200);
      expect(view.body.payment).toMatchObject({ status: 'UNPAID', rejectionReason: 'الإيصال غير واضح' });

      const receipt2 = await uploadReceipt(app, customer);
      await http().post(`${P}/me/platform-charges/${chargeId}/receipt`).set(auth(customer)).send({ proofImageUrl: receipt2 }).expect(200);
      await http().post(`${P}/admin/platform-charges/${chargeId}/confirm`).set(auth(admin)).expect(200);
      expect(await prisma.marketDeal.findUniqueOrThrow({ where: { id: dealId } })).toMatchObject({ paymentStatus: 'PAID' });

      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'PICKED_UP' }).expect(200);
      await http().patch(`${P}/admin/managed-market/deals/${dealId}`).set(auth(admin)).send({ status: 'DELIVERED' }).expect(200);
      const entries = await prisma.commissionLedgerEntry.findMany({ where: { traderId: trader2.traderProfileId!, entryType: 'DEPOSIT_PAYABLE' } });
      expect(entries).toHaveLength(1);
      expect(Number(entries[0].amount)).toBe(-500);
    });

    it('an unpaid order can be switched to another offer and withdrawn; a paid one is locked', async () => {
      const r = (await post(customer, { title: 'كونتاكتور' }).expect(201)).body.id;
      const a = (await offer(trader, r, 200).expect(200)).body.id;
      const b = (await offer(trader2, r, 150).expect(200)).body.id;
      const first = await http().post(`${P}/market/offers/${a}/order`).set(auth(customer)).expect(200);
      const second = await http().post(`${P}/market/offers/${b}/order`).set(auth(customer)).expect(200);
      expect(second.body.dealId).toBe(first.body.dealId);
      expect(second.body.amount).toBe(165);
      expect((await prisma.platformCharge.findUniqueOrThrow({ where: { id: first.body.payment.chargeId } })).status).toBe('CANCELLED');
      expect(await prisma.marketDeal.findUniqueOrThrow({ where: { id: second.body.dealId } })).toMatchObject({ traderId: trader2.traderProfileId });
      const cancelled = await http().post(`${P}/market/requests/${r}/managed-order/cancel`).set(auth(customer)).expect(200);
      expect(cancelled.body.fulfilmentStatus).toBe('CANCELLED');
      expect(await prisma.platformCharge.count({ where: { subjectId: first.body.dealId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } } })).toBe(0);
      expect(await prisma.commissionLedgerEntry.count({ where: { traderId: trader2.traderProfileId!, idempotencyKey: { contains: second.body.dealId } } })).toBe(0);
    });

    it('switching the mode mid-flight changes nothing for requests already posted', async () => {
      const before = { id: (await post(customer, { title: 'قاطع' }).expect(201)).body.id as string };
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: before.id } })).mode).toBe('MANAGED');
      await setMode({ EG: 'OPEN' }).expect(200);
      const r = (await post(customer, { title: 'مفتاح حد' }).expect(201)).body.id;
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: r } })).mode).toBe('OPEN');
      // A managed request posted before the switch keeps hiding its traders and refuses the reveal.
      const o = (await offer(trader, before.id, 300).expect(200)).body.id;
      const view = await http().get(`${P}/market/requests/${before.id}`).set(auth(customer)).expect(200);
      expect(view.body.mode).toBe('MANAGED');
      expect(view.body.offers.find((x: any) => x.id === o)).toMatchObject({ montra: true, traderId: 'montra' });
      assertNoLeak(view.body, traderSecrets(trader, ['شركة الأمل']));
      await http().post(`${P}/market/offers/${o}/contact`).set(auth(customer)).expect(409);
      // …and the new OPEN request works the old way.
      const oo = (await offer(trader, r, 80).expect(200)).body.id;
      await http().post(`${P}/market/offers/${oo}/contact`).set(auth(customer)).expect(200);
      await setMode({ EG: 'MANAGED' }).expect(200);
    });

    it('manual concierge offers keep working on a managed request', async () => {
      await http().patch(`${P}/admin/market/settings`).set(auth(admin)).send({ conciergeEnabled: { EG: true }, conciergeContactPhone: { EG: '+201000000000' } }).expect(200);
      const r = (await post(customer, { title: 'ريليه' }).expect(201)).body.id;
      const res = await http()
        .post(`${P}/admin/concierge/offers`)
        .set(auth(admin))
        .send({ requestId: r, traderId: trader2.traderProfileId, display: 'MONTRA', price: 100, traderConsent: true })
        .expect(201);
      const contact = await http().post(`${P}/market/offers/${res.body.id}/contact`).set(auth(customer)).expect(200);
      expect(contact.body).toMatchObject({ montra: true, phone: '+201000000000' });
      expect(await prisma.marketDeal.findUniqueOrThrow({ where: { requestId: r } })).toMatchObject({ managed: false, source: 'CONCIERGE', fulfilmentStatus: 'PENDING_PICKUP' });
      assertNoLeak(contact.body, traderSecrets(trader2, ['شركة الأمل']));
    });
  });
});
