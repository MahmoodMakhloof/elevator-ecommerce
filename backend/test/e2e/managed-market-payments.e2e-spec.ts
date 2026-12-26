import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { MarketInvoiceScheduler } from '../../src/market-chat/market-invoice.scheduler';

const P = '/api/v1';
const days = (n: number) => new Date(Date.now() - n * 86_400_000);
const HOUR = 3_600_000;

/**
 * Managed market PR 2 (docs/OPEN_MARKET.md «الفاتورة والدفع داخل المحادثة», docs/MONEY.md §6) against a real MySQL:
 * invoice in the chat → customer pays Montra (wallet / receipt) → Montra confirms → trader ships → receipt (customer or
 * auto) → hold window → the trader is credited on the dues ledger; disputes; exactly-once settlement; conservation;
 * and the anonymity invariant over every customer-visible payload.
 */
describe('Managed market payments: invoice, pay, confirm, ship, settle (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let finance: TestActor;
  let customer: TestActor;
  let stranger: TestActor;
  let trader: TestActor;
  let trader2: TestActor;
  let categoryId: string;
  let requestId: string;
  let offerId: string;
  let threadId: string;
  const PHONE = '01012345678';
  const http = () => request(app.getHttpServer());

  const settings = (body: Record<string, unknown>) => http().patch(`${P}/admin/market/settings`).set(auth(admin)).send(body);
  const fund = (userId: string, balance: number) => prisma.customerWallet.upsert({ where: { userId }, create: { userId, balance }, update: { balance } });
  const balance = async (userId: string) => Number((await prisma.customerWallet.findUnique({ where: { userId } }))?.balance ?? 0);
  const secrets = () => [trader.traderProfileId!, trader.id, trader.email, PHONE, '+201012345678', `شركة النور ${PHONE}`, `slug-${PHONE}`, 'traderUserId', 'traderTotal', 'commissionPercent', 'platformDues'];
  const assertNoLeak = (body: unknown, extra: string[] = []) => {
    const raw = JSON.stringify(body);
    for (const s of [...secrets(), ...extra]) expect(raw).not.toContain(s);
  };

  const issue = (who: TestActor, over: Record<string, unknown> = {}, id = threadId) =>
    http()
      .post(`${P}/market/chat/threads/${id}/invoices`)
      .set(auth(who))
      .send({ lines: [{ name: 'ماكينة مونتناري 10 حصان', qty: 2, unitPrice: 1000 }, { name: 'لوحة تحكم', qty: 1, unitPrice: 500.5 }], deliveryFee: 100, deliveryDays: 3, terms: 'الضمان سنة', ...over });
  const mine = (who: TestActor, id = threadId) => http().get(`${P}/market/chat/threads/${id}/invoices`).set(auth(who));
  const act = (who: TestActor, invoiceId: string, action: string, body: Record<string, unknown> = {}) => http().post(`${P}/market/chat/invoices/${invoiceId}/${action}`).set(auth(who)).send(body);
  const ADDRESS = '12 شارع النصر، مدينة نصر، القاهرة';
  const adminAct = (who: TestActor, invoiceId: string, action: string, body: Record<string, unknown> = {}) => http().post(`${P}/admin/market-payments/invoices/${invoiceId}/${action}`).set(auth(who)).send(body);
  const row = (id: string) => prisma.marketInvoice.findUniqueOrThrow({ where: { id } });
  const traderBalance = async () => Number((await prisma.traderProfile.findUniqueOrThrow({ where: { id: trader.traderProfileId! } })).commissionBalance);
  const ledger = () => prisma.commissionLedgerEntry.findMany({ where: { traderId: trader.traderProfileId! }, orderBy: { createdAt: 'asc' } });
  const sch = () => app.get(MarketInvoiceScheduler);

  /** A fresh OPEN invoice (trader) → returns the customer-visible card. */
  async function openInvoice(over: Record<string, unknown> = {}) {
    const res = await issue(trader, over).expect(201);
    return res.body as { id: string };
  }
  /** wallet-pay + ship; returns invoice id (status SHIPPED). */
  async function shipped(over: Record<string, unknown> = {}) {
    const inv = await openInvoice(over);
    const r = await row(inv.id);
    await fund(customer.id, Number(r.payableTotal));
    await act(customer, inv.id, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(200);
    await act(trader, inv.id, 'ship', { note: 'خرجت مع المندوب' }).expect(200);
    return inv.id;
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    categoryId = (await prisma.category.create({ data: { name: 'Machines', nameAr: 'ماكينات', slug: `machines-pay-${process.pid}-${Date.now()}` } })).id;
    admin = await createActor(app, 'ADMIN');
    finance = await createActor(app, 'FINANCE');
    customer = await createActor(app, 'CUSTOMER', { createdAt: days(30) });
    stranger = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    for (const [t, phone] of [[trader, PHONE], [trader2, '01099887766']] as const) {
      await prisma.traderProfile.update({ where: { id: t.traderProfileId! }, data: { phone, whatsappPhone: phone, companyName: `شركة النور ${phone}`, companySlug: `slug-${phone}` } });
      await http().put(`${P}/trader/market/categories`).set(auth(t)).send({ categoryIds: [categoryId] }).expect(200);
    }
    await settings({ mode: { EG: 'MANAGED' } }).expect(200);
    const req = await http().post(`${P}/market/requests`).set(auth(customer)).send({ title: 'ماكينة مونتناري 10 حصان', description: 'مطلوب ماكينة جديدة', countryCode: 'EG', categoryId }).expect(201);
    requestId = req.body.id;
    offerId = (await http().put(`${P}/trader/market/requests/${requestId}/offer`).set(auth(trader)).send({ options: [{ label: '', price: 1000 }], deliveryDays: 2, note: 'متوفر' }).expect(200)).body.id;
    threadId = (await http().post(`${P}/market/chat/offers/${offerId}/thread`).set(auth(customer)).expect(200)).body.id;
    await prisma.systemSetting.upsert({ where: { key: 'platform_bank_details' }, update: { value: JSON.stringify({ bankName: 'CIB', iban: 'EG123', accountName: 'Montra' }) }, create: { key: 'platform_bank_details', value: JSON.stringify({ bankName: 'CIB', iban: 'EG123', accountName: 'Montra' }) } });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('the switch', () => {
    it('payment off: no invoice can be sent; OPEN requests never get invoices', async () => {
      await settings({ paymentEnabled: false }).expect(200);
      const off = await issue(trader);
      expect(off.status).toBe(409);
      expect(off.body.code).toBe('INVOICE_OFF');
      await settings({ paymentEnabled: true }).expect(200);

      // an OPEN-mode request (made before the switch) with a thread row: still no invoice
      await settings({ mode: {} }).expect(200);
      const open = await http().post(`${P}/market/requests`).set(auth(customer)).send({ title: 'قطعة مفتوحة', description: 'x', countryCode: 'EG', categoryId }).expect(201);
      const th = await prisma.marketThread.create({ data: { requestId: open.body.id, traderId: trader.traderProfileId!, customerId: customer.id, traderUserId: trader.id } });
      const res = await issue(trader, {}, th.id);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('INVOICE_NOT_MANAGED');
      await settings({ mode: { EG: 'MANAGED' } }).expect(200);
    });

    it('defaults: payment on, auto-receipt 3 days, no hold, commission 0', async () => {
      const s = await http().get(`${P}/admin/market/settings`).set(auth(admin)).expect(200);
      expect(s.body).toMatchObject({ paymentEnabled: true, autoReceiptDays: 3, holdHours: 0, commissionPercent: 0 });
    });
  });

  describe('invoice: issue, revise, withdraw', () => {
    it('only the trader issues; strangers get 404; the card is per-viewer and the customer never sees the trader', async () => {
      await issue(customer).expect(403);
      await issue(stranger).expect(404);
      await issue(trader2).expect(404);
      await issue(trader, { lines: [] }).expect(400);
      await issue(trader, { lines: [{ name: 'x', qty: 1, unitPrice: -5 }] }).expect(400);

      const res = await issue(trader).expect(201);
      expect(res.body).toMatchObject({ status: 'OPEN', total: 2600.5, deliveryFee: 100, goodsSubtotal: 2500.5, fulfilment: 'DELIVERY', can: { withdraw: true, ship: false } });
      expect(res.body.reference).toMatch(/^MI-/);
      const inv = await row(res.body.id);
      expect(Number(inv.traderTotal)).toBe(2600.5);
      expect(Number(inv.payableTotal)).toBe(2600.5); // commission 0: launches free
      expect(Number(inv.serviceFee)).toBe(0);

      const c = await mine(customer).expect(200);
      expect(c.body.items[0]).toMatchObject({ id: inv.id, status: 'OPEN', total: 2600.5, counterpart: 'تاجر #1', can: { pay: true } });
      expect(c.body.items[0].payment).toMatchObject({ walletOk: false });
      expect(c.body.items[0].payment.bankDetails).toBeTruthy();
      assertNoLeak(c.body);
      assertNoLeak((await http().get(`${P}/market/chat/invoices/${inv.id}`).set(auth(customer)).expect(200)).body);
      await http().get(`${P}/market/chat/invoices/${inv.id}`).set(auth(stranger)).expect(404);
      await http().get(`${P}/market/chat/invoices/${inv.id}`).set(auth(trader2)).expect(404);
      // the chat carries an INVOICE message; its body has no amount (each side draws its own card)
      const hist = await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=50`).set(auth(customer)).expect(200);
      const m = hist.body.items.find((x: any) => x.kind === 'INVOICE');
      expect(m).toMatchObject({ senderRole: 'TRADER', invoiceId: inv.id, body: inv.reference });
      assertNoLeak(hist.body);
    });

    it('a revision supersedes the open one; only the latest is payable; withdraw works until paid', async () => {
      const first = (await mine(customer)).body.items[0];
      const second = (await issue(trader, { lines: [{ name: 'ماكينة', qty: 1, unitPrice: 900 }], deliveryFee: 0 }).expect(201)).body;
      expect(second).toMatchObject({ total: 900, revises: true });
      expect((await row(first.id)).status).toBe('SUPERSEDED');
      expect(await prisma.marketInvoice.count({ where: { threadId, status: 'OPEN' } })).toBe(1);
      await fund(customer.id, 5000);
      expect((await act(customer, first.id, 'pay-wallet', { deliveryAddress: ADDRESS })).status).toBe(409);
      expect(await balance(customer.id)).toBe(5000);

      await act(customer, second.id, 'withdraw').expect(403);
      await act(trader2, second.id, 'withdraw').expect(404);
      await act(trader, second.id, 'withdraw').expect(200);
      expect((await row(second.id)).status).toBe('WITHDRAWN');
      expect((await act(customer, second.id, 'pay-wallet', { deliveryAddress: ADDRESS })).status).toBe(409);
    });

    it('contact details typed into lines or terms are masked and recorded as attempts', async () => {
      const res = await issue(trader, { lines: [{ name: 'ماكينة كلمني 01099887766', qty: 1, unitPrice: 100 }], terms: 'واتساب 01012345678' }).expect(201);
      const inv = await row(res.body.id);
      expect(JSON.stringify(inv.lineItems)).not.toContain('01099887766');
      expect(inv.termsNote).not.toContain('01012345678');
      expect(await prisma.marketMaskAttempt.count({ where: { userId: trader.id } })).toBeGreaterThan(0);
      await act(trader, inv.id, 'withdraw').expect(200);
    });
  });

  describe('commission: a profit switch that launches at 0 and is added once on the customer side', () => {
    it('is frozen on the invoice; the trader keeps his price and never sees the fee', async () => {
      await settings({ commissionPercent: 2.5, confirmOpen: ['market.managed.commissionPercent'] }).expect(200);
      const inv = await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 1000 }], deliveryFee: 50 });
      const r = await row(inv.id);
      expect([Number(r.goodsSubtotal), Number(r.serviceFee), Number(r.traderTotal), Number(r.payableTotal)]).toEqual([1000, 25, 1050, 1075]);
      const customerView = (await mine(customer)).body.items.find((i: any) => i.id === inv.id);
      expect(customerView).toMatchObject({ serviceFee: 25, total: 1075 });
      const traderView = (await mine(trader)).body.items.find((i: any) => i.id === inv.id);
      expect(traderView.total).toBe(1050);
      expect(JSON.stringify(traderView)).not.toMatch(/serviceFee|payableTotal|commissionPercent|platformDues/);
      // changing the switch later never reprices an issued invoice
      await settings({ commissionPercent: 10, confirmOpen: ['market.managed.commissionPercent'] }).expect(200);
      expect(Number((await row(inv.id)).payableTotal)).toBe(1075);
      await settings({ commissionPercent: 0 }).expect(200);
      await act(trader, inv.id, 'withdraw').expect(200);
    });

    it('cannot be switched on while payment through Montra is off (profit-switch prerequisite)', async () => {
      const res = await settings({ paymentEnabled: false, commissionPercent: 3, confirmOpen: ['market.managed.commissionPercent'] });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('PROFIT_SWITCH_NOT_PAYABLE');
      expect((await http().get(`${P}/admin/market/settings`).set(auth(admin)).expect(200)).body).toMatchObject({ paymentEnabled: true, commissionPercent: 0 });
    });
  });

  describe('wallet payment', () => {
    let invId: string;
    it('needs an address for delivery, then one debit; Montra holds the money; the trader sees the address only now', async () => {
      invId = (await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 1000 }], deliveryFee: 100 })).id;
      await fund(customer.id, 50);
      const poor = await act(customer, invId, 'pay-wallet', { deliveryAddress: ADDRESS });
      expect(poor.status).toBe(400);
      expect(await balance(customer.id)).toBe(50);
      expect((await row(invId)).status).toBe('OPEN');

      await fund(customer.id, 1500);
      await act(customer, invId, 'pay-wallet', {}).expect(400); // no address for a delivery
      await act(trader, invId, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(403);
      expect(((await mine(trader)).body.items.find((i: any) => i.id === invId)).deliveryAddress).toBeNull();

      // a double click / race pays once
      const [a, b] = await Promise.all([act(customer, invId, 'pay-wallet', { deliveryAddress: ADDRESS }), act(customer, invId, 'pay-wallet', { deliveryAddress: ADDRESS })]);
      expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
      expect(await balance(customer.id)).toBe(400);
      const inv = await row(invId);
      expect(inv).toMatchObject({ status: 'PAID', paymentMethod: 'WALLET' });
      expect(await prisma.walletTransaction.count({ where: { idempotencyKey: `platform-charge:${inv.chargeId}` } })).toBe(1);
      expect((await prisma.platformCharge.findUniqueOrThrow({ where: { id: inv.chargeId! } })).status).toBe('CONFIRMED');
      const t = (await mine(trader)).body.items.find((i: any) => i.id === invId);
      expect(t).toMatchObject({ status: 'PAID', awaitingMontra: false, can: { ship: true } });
      expect(t.deliveryAddress).toContain('النصر');
      // Montra's confirmation is a SYSTEM message in the thread
      const sys = await prisma.marketMessage.findMany({ where: { threadId, refId: invId, kind: 'SYSTEM' } });
      expect(sys.map((m) => m.body).join(' ')).toContain('مونترا أكدت');
      // nothing is on the trader's ledger yet: the money is held, not released
      expect(await ledger()).toHaveLength(0);
      // the payer cannot pay it again, and it is no longer editable
      expect((await act(customer, invId, 'pay-wallet', { deliveryAddress: ADDRESS })).status).toBe(409);
    });

    it('both sides were notified; the customer one names «تاجر #1», never the trader', async () => {
      const cust = await prisma.notification.findMany({ where: { userId: customer.id } });
      const trd = await prisma.notification.findMany({ where: { traderId: trader.traderProfileId! } });
      expect(cust.some((n) => /مونترا أكدت/.test(n.title + n.message))).toBe(true);
      expect(trd.some((n) => /جهّز الشحنة/.test(n.title + n.message))).toBe(true);
      assertNoLeak(cust);
    });

    it('the payer\'s generic charges screen never lists it, and the generic endpoints refuse it', async () => {
      const inv = await row(invId);
      const list = await http().get(`${P}/me/platform-charges`).set(auth(customer)).expect(200);
      expect(JSON.stringify(list.body)).not.toContain(inv.chargeId!);
      expect((await http().post(`${P}/me/platform-charges/${inv.chargeId}/pay-wallet`).set(auth(customer))).status).toBe(409);
      expect((await http().post(`${P}/admin/platform-charges/${inv.chargeId}/confirm`).set(auth(admin))).status).toBe(409);
    });
  });

  describe('bank-transfer receipt: «awaiting Montra confirmation», then Montra confirms', () => {
    let invId: string;
    it('the receipt locks the invoice; the trader is told «awaiting Montra», not «paid»', async () => {
      invId = (await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 2000 }], deliveryFee: 0 })).id;
      const url = await uploadReceipt(app, customer);
      await act(customer, invId, 'receipt', { proofImageUrl: url }).expect(400); // delivery needs an address
      const res = await act(customer, invId, 'receipt', { proofImageUrl: url, deliveryAddress: ADDRESS }).expect(200);
      expect(res.body.status).toBe('AWAITING_CONFIRMATION');
      const t = (await mine(trader)).body.items.find((i: any) => i.id === invId);
      expect(t).toMatchObject({ status: 'AWAITING_CONFIRMATION', awaitingMontra: true, can: { ship: false } });
      expect(t.deliveryAddress).toBeNull();
      expect(JSON.stringify(t)).not.toMatch(/"paidAt"|paymentConfirmedAt":"/);
      // cannot revise / withdraw / ship / pay again while Montra has not confirmed
      const rev = await issue(trader);
      expect(rev.status).toBe(409);
      expect(rev.body.code).toBe('INVOICE_PAYMENT_PENDING');
      await act(trader, invId, 'withdraw').expect(409);
      await act(trader, invId, 'ship').expect(409);
      expect((await act(customer, invId, 'pay-wallet', { deliveryAddress: ADDRESS })).status).toBe(409);
      // the admin queue shows it with the receipt and who is who (admin sees everything)
      const q = await http().get(`${P}/admin/market-payments/invoices?group=QUEUE`).set(auth(finance)).expect(200);
      expect(q.body.items[0]).toMatchObject({ id: invId, status: 'AWAITING_CONFIRMATION', payableTotal: 2000, payment: { method: 'BANK_TRANSFER' } });
      expect(q.body.items[0].payment.receiptUrl).toBeTruthy();
      expect(q.body.items[0].trader.companyName).toContain('شركة النور');
      await http().get(`${P}/admin/market-payments/invoices?group=QUEUE`).set(auth(customer)).expect(403);
      await http().get(`${P}/admin/market-payments/invoices?group=QUEUE`).set(auth(trader)).expect(403);
      const sum = await http().get(`${P}/admin/market-payments/summary`).set(auth(admin)).expect(200);
      expect(sum.body.awaitingConfirmation).toBe(1);
    });

    it('a rejected receipt reopens the invoice with the reason; a new receipt then works; Montra confirms once', async () => {
      await adminAct(customer, invId, 'confirm').expect(403);
      await adminAct(finance, invId, 'reject', { reason: '' }).expect(400);
      await adminAct(finance, invId, 'reject', { reason: 'المبلغ غير مطابق' }).expect(200);
      expect((await row(invId)).status).toBe('OPEN');
      const card = (await mine(customer)).body.items.find((i: any) => i.id === invId);
      expect(card.paymentRejectedReason).toBe('المبلغ غير مطابق');
      expect(card.can.pay).toBe(true);
      await adminAct(finance, invId, 'confirm').expect(409); // nothing awaiting

      const url2 = await uploadReceipt(app, customer);
      await act(customer, invId, 'receipt', { proofImageUrl: url2, deliveryAddress: ADDRESS }).expect(200);
      const [c1, c2] = await Promise.all([adminAct(finance, invId, 'confirm'), adminAct(admin, invId, 'confirm')]);
      expect([c1.status, c2.status].filter((x) => x === 200).length).toBeGreaterThanOrEqual(1);
      expect((await row(invId)).status).toBe('PAID');
      expect(await prisma.platformCharge.count({ where: { subjectId: invId, status: 'CONFIRMED' } })).toBe(1);
      const replay = await adminAct(admin, invId, 'confirm').expect(200);
      expect(replay.body.replayed).toBe(true);
      const t = (await mine(trader)).body.items.find((i: any) => i.id === invId);
      expect(t).toMatchObject({ status: 'PAID', awaitingMontra: false });
      expect(t.deliveryAddress).toContain('النصر');
      const sys = (await prisma.marketMessage.findMany({ where: { threadId, refId: invId, kind: 'SYSTEM' } })).map((m) => m.body).join(' | ');
      expect(sys).toMatch(/رفعت|رفع/);
      expect(sys).toContain('رفضت');
      expect(sys).toContain('أكدت');
      assertNoLeak((await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=100`).set(auth(customer)).expect(200)).body);
    });
  });

  describe('delivery and settlement', () => {
    it('ship → customer confirms → released at once (hold 0): ledger entries, conservation, exactly once', async () => {
      await settings({ commissionPercent: 2.5, confirmOpen: ['market.managed.commissionPercent'] }).expect(200);
      const id = await (async () => {
        const inv = await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 1000 }], deliveryFee: 50 });
        await fund(customer.id, 1075);
        await act(customer, inv.id, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(200);
        return inv.id;
      })();
      await settings({ commissionPercent: 0 }).expect(200);
      const before = (await ledger()).length;
      await act(customer, id, 'ship').expect(403);
      await act(customer, id, 'confirm-receipt').expect(409); // not shipped yet
      const shippedRes = await act(trader, id, 'ship', { note: 'خرجت مع المندوب' }).expect(200);
      expect(shippedRes.body).toMatchObject({ status: 'SHIPPED', shipNote: 'خرجت مع المندوب' });
      await act(trader, id, 'ship').expect(409);
      const cardC = (await mine(customer)).body.items.find((i: any) => i.id === id);
      expect(cardC.can.confirmReceipt).toBe(true);
      expect(cardC.autoReceiptAt).toBeTruthy();
      expect(new Date(cardC.autoReceiptAt).getTime() - new Date(cardC.shippedAt).getTime()).toBe(3 * 24 * HOUR);
      await act(trader, id, 'confirm-receipt').expect(403);

      const balBefore = await traderBalance();
      const [a, b] = await Promise.all([act(customer, id, 'confirm-receipt'), act(customer, id, 'confirm-receipt')]);
      expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
      const inv = await row(id);
      expect(inv).toMatchObject({ status: 'RELEASED', receivedBy: 'CUSTOMER', resolution: 'RELEASE', settlementKey: `MARKET_INVOICE_SETTLE:${id}` });
      // conservation: customer paid = trader net + platform dues + refund
      expect(Number(inv.payableTotal)).toBe(1075);
      expect([Number(inv.settledToTrader), Number(inv.platformDues), Number(inv.refundAmount)]).toEqual([1050, 25, 0]);
      // the dues ledger: DEPOSIT_PAYABLE −1075 (held for the trader), ACCRUED +25 (computePlatformDues) → Montra owes the trader 1050
      const entries = (await ledger()).slice(before);
      expect(entries.map((e) => [e.entryType, Number(e.amount)])).toEqual([['DEPOSIT_PAYABLE', -1075], ['ACCRUED', 25]]);
      expect((await traderBalance()) - balBefore).toBe(-1050);
      // a second settle (the scheduler, an admin double click) books nothing
      await sch().runOnce(new Date(Date.now() + 30 * 24 * HOUR));
      expect((await adminAct(admin, id, 'resolve', { resolution: 'RELEASE', note: 'again' }).expect(200)).body.replayed).toBe(true);
      await adminAct(admin, id, 'resolve', { resolution: 'REFUND', note: 'too late' }).expect(409); // settled: a different decision is refused
      expect((await ledger()).slice(before)).toHaveLength(2);
      // the trader reads his own price only
      const t = (await mine(trader)).body.items.find((i: any) => i.id === id);
      expect(t).toMatchObject({ status: 'RELEASED', netToTrader: 1050 });
      // Without the ids: a random one may hold any digits.
      expect(JSON.stringify(t).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'id')).not.toMatch(/platformDues|serviceFee|1075/);
      // the customer was told; the trader was told (notifications), no identity in the customer's
      assertNoLeak(await prisma.notification.findMany({ where: { userId: customer.id } }));
      assertNoLeak((await mine(customer)).body);
    });

    it('with a hold window the trader is credited only after it; before that a dispute still stops it', async () => {
      await settings({ holdHours: 24 }).expect(200);
      const id = await shipped();
      const before = (await ledger()).length;
      await act(customer, id, 'confirm-receipt').expect(200);
      let inv = await row(id);
      expect(inv.status).toBe('RECEIVED');
      expect(inv.releaseAt!.getTime() - inv.receivedAt!.getTime()).toBe(24 * HOUR);
      expect((await ledger()).length).toBe(before);
      await sch().runOnce(new Date(Date.now() + 2 * HOUR)); // too early
      expect((await row(id)).status).toBe('RECEIVED');
      const out = await sch().runOnce(new Date(Date.now() + 25 * HOUR));
      expect(out.released).toBeGreaterThanOrEqual(1);
      inv = await row(id);
      expect(inv.status).toBe('RELEASED');
      expect((await ledger()).length).toBe(before + 1); // commission 0: only the held payable
      await sch().runOnce(new Date(Date.now() + 48 * HOUR));
      expect((await ledger()).length).toBe(before + 1);

      const id2 = await shipped();
      await act(customer, id2, 'confirm-receipt').expect(200);
      await act(customer, id2, 'dispute', { reason: 'القطعة غير مطابقة للوصف' }).expect(200);
      await sch().runOnce(new Date(Date.now() + 48 * HOUR));
      expect((await row(id2)).status).toBe('DISPUTED');
      await adminAct(admin, id2, 'resolve', { resolution: 'REFUND', note: 'غير مطابقة' }).expect(200);
      await settings({ holdHours: 0 }).expect(200);
    });

    it('no confirmation and no dispute: the receipt is assumed after N days and the trader is credited', async () => {
      const id = await shipped();
      const before = (await ledger()).length;
      await sch().runOnce(new Date(Date.now() + 2 * 24 * HOUR));
      expect((await row(id)).status).toBe('SHIPPED');
      const out = await sch().runOnce(new Date(Date.now() + 4 * 24 * HOUR));
      expect(out.autoReceived).toBeGreaterThanOrEqual(1);
      const inv = await row(id);
      expect(inv).toMatchObject({ status: 'RELEASED', receivedBy: 'AUTO' });
      expect((await ledger()).length).toBe(before + 1);
      const sys = (await prisma.marketMessage.findMany({ where: { threadId, refId: id, kind: 'SYSTEM' } })).map((m) => m.body).join(' | ');
      expect(sys).toContain('تلقائيًا');
    });

    it('an unpaid invoice expires; an expired one cannot be paid', async () => {
      const inv = await openInvoice();
      await prisma.marketInvoice.update({ where: { id: inv.id }, data: { validUntil: new Date(Date.now() - 1000) } });
      const r = await act(customer, inv.id, 'pay-wallet', { deliveryAddress: ADDRESS });
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('INVOICE_EXPIRED');
      const out = await sch().runOnce();
      expect(out.expired).toBeGreaterThanOrEqual(1);
      expect((await row(inv.id)).status).toBe('EXPIRED');
    });
  });

  describe('disputes: Montra decides, and every path conserves the money', () => {
    const conserves = (inv: Awaited<ReturnType<typeof row>>) =>
      expect(Number(inv.settledToTrader) + Number(inv.platformDues) + Number(inv.refundAmount)).toBeCloseTo(Number(inv.payableTotal), 2);

    it('REFUND returns everything to the customer wallet exactly once and touches no trader ledger', async () => {
      await settings({ commissionPercent: 4, confirmOpen: ['market.managed.commissionPercent'] }).expect(200);
      const inv0 = await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 1000 }], deliveryFee: 0 });
      await settings({ commissionPercent: 0 }).expect(200);
      await fund(customer.id, 1040);
      await act(customer, inv0.id, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(200);
      expect(await balance(customer.id)).toBe(0);
      await act(trader, inv0.id, 'ship').expect(200);
      const ledgerBefore = (await ledger()).length;
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'REFUND', note: 'x' }).expect(400); // a real note is required
      await act(customer, inv0.id, 'dispute', { reason: 'لم يصل' }).expect(200);
      await act(trader, inv0.id, 'dispute', { reason: 'سبب كافي' }).expect(403);
      await adminAct(customer, inv0.id, 'resolve', { resolution: 'REFUND', note: 'ملاحظة كافية' }).expect(403);
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'PARTIAL', note: 'ملاحظة كافية' }).expect(400);
      const [x, y] = await Promise.all([adminAct(admin, inv0.id, 'resolve', { resolution: 'REFUND', note: 'تأكد عدم الشحن' }), adminAct(finance, inv0.id, 'resolve', { resolution: 'REFUND', note: 'تأكد عدم الشحن' })]);
      expect([x.status, y.status].filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);
      const inv = await row(inv0.id);
      expect(inv).toMatchObject({ status: 'REFUNDED', refundMethod: 'WALLET' });
      expect([Number(inv.settledToTrader), Number(inv.platformDues), Number(inv.refundAmount)]).toEqual([0, 0, 1040]);
      conserves(inv);
      expect(await balance(customer.id)).toBe(1040); // net zero: paid 1040, got 1040 back
      expect(await prisma.walletTransaction.count({ where: { idempotencyKey: `market-invoice-refund:${inv0.id}` } })).toBe(1);
      expect((await ledger()).length).toBe(ledgerBefore);
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'REFUND', note: 'again' }).expect(200); // idempotent replay
      expect(await balance(customer.id)).toBe(1040);
      const c = (await mine(customer)).body.items.find((i: any) => i.id === inv0.id);
      expect(c).toMatchObject({ status: 'REFUNDED', refundAmount: 1040 });
    });

    it('PARTIAL splits trader / Montra dues / refund and the ledger nets to what the trader got', async () => {
      await settings({ commissionPercent: 5, confirmOpen: ['market.managed.commissionPercent'] }).expect(200);
      const inv0 = await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 2000 }], deliveryFee: 0 });
      await settings({ commissionPercent: 0 }).expect(200);
      await fund(customer.id, 2100);
      await act(customer, inv0.id, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(200);
      await act(trader, inv0.id, 'ship').expect(200);
      await act(customer, inv0.id, 'dispute', { reason: 'ناقص قطع' }).expect(200);
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'PARTIAL', traderAmount: 2000, note: 'ملاحظة كافية' }).expect(400);
      const before = await traderBalance();
      const n0 = (await ledger()).length;
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'PARTIAL', traderAmount: 1200, note: 'ناقص قطعتين' }).expect(200);
      const inv = await row(inv0.id);
      expect(inv.status).toBe('SPLIT');
      // dues 5% of 2000 = 100 pro rata on 1200/2000 = 60; refund 2100 − 1200 − 60 = 840
      expect([Number(inv.settledToTrader), Number(inv.platformDues), Number(inv.refundAmount)]).toEqual([1200, 60, 840]);
      conserves(inv);
      expect(await balance(customer.id)).toBe(840);
      const entries = (await ledger()).slice(n0);
      expect(entries.map((e) => [e.entryType, Number(e.amount)])).toEqual([['DEPOSIT_PAYABLE', -1260], ['ACCRUED', 60]]);
      expect((await traderBalance()) - before).toBe(-1200);
      expect(Number((await mine(trader)).body.items.find((i: any) => i.id === inv0.id).netToTrader)).toBe(1200);
    });

    it('RELEASE by the admin pays the trader in full', async () => {
      const id = await shipped();
      await act(customer, id, 'dispute', { reason: 'تأخير' }).expect(200);
      const n0 = (await ledger()).length;
      await adminAct(admin, id, 'resolve', { resolution: 'RELEASE', note: 'التاجر محق' }).expect(200);
      const inv = await row(id);
      expect(inv.status).toBe('RELEASED');
      conserves(inv);
      expect((await ledger()).length).toBe(n0 + 1);
    });

    it('an admin can refund a paid order that was never shipped (no dispute needed)', async () => {
      const inv0 = await openInvoice({ lines: [{ name: 'ماكينة', qty: 1, unitPrice: 300 }], deliveryFee: 0 });
      await fund(customer.id, 300);
      await act(customer, inv0.id, 'pay-wallet', { deliveryAddress: ADDRESS }).expect(200);
      await adminAct(admin, inv0.id, 'resolve', { resolution: 'REFUND', note: 'التاجر لم يشحن' }).expect(200);
      expect(await balance(customer.id)).toBe(300);
    });
  });

  describe('the whole customer surface after all of the above leaks no trader identity', () => {
    it('invoices, history, thread, inbox, notifications and push-free views', async () => {
      assertNoLeak((await mine(customer)).body);
      assertNoLeak((await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=100`).set(auth(customer)).expect(200)).body);
      assertNoLeak((await http().get(`${P}/market/chat/threads/${threadId}`).set(auth(customer)).expect(200)).body);
      assertNoLeak((await http().get(`${P}/market/chat/threads?side=customer`).set(auth(customer)).expect(200)).body);
      assertNoLeak(await prisma.notification.findMany({ where: { userId: customer.id } }));
      assertNoLeak((await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200)).body);
      const all = await prisma.marketMessage.findMany({ where: { threadId, kind: { in: ['SYSTEM', 'INVOICE'] } } });
      assertNoLeak(all.map((m) => m.body));
    });

    it('the admin sees who is who and the held / settled totals', async () => {
      const s = await http().get(`${P}/admin/market-payments/summary`).set(auth(admin)).expect(200);
      expect(s.body.byStatus.RELEASED).toBeGreaterThanOrEqual(3);
      expect(s.body.settled[0].currency).toBe('EGP');
      const list = await http().get(`${P}/admin/market-payments/invoices?group=SETTLED`).set(auth(admin)).expect(200);
      expect(list.body.items[0].customer.id).toBe(customer.id);
      expect(list.body.items[0].trader.userId).toBe(trader.id);
    });
  });

  it('the trader dues ledger is internally consistent after every path (Σ amount = balance)', async () => {
    const entries = await ledger();
    const sum = entries.reduce((a, e) => a + Number(e.amount), 0);
    expect(Math.round(sum * 100) / 100).toBe(Math.round((await traderBalance()) * 100) / 100);
    expect(new Set(entries.map((e) => e.idempotencyKey)).size).toBe(entries.length);
  });
});
