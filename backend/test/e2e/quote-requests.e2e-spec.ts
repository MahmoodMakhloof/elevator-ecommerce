import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Quote requests: a cart holding items with no price is sent to the Montra
 * team instead of checking out. The team prices it by phone, the customer
 * accepts or declines from a private link, and the platform fulfils it.
 */
describe('Quote requests (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;
  let itemA: string;
  let itemB: string;
  let hiddenItem: string;
  const http = () => request(app.getHttpServer());

  const valid = (over: Record<string, unknown> = {}) => ({
    items: [
      { itemId: itemA, quantity: 2 },
      { itemId: itemB, quantity: 1 },
    ],
    contactName: 'محمود علي',
    phone: '+20 ١٠١ ٢٣٤ ٥٦٧٨',
    governorate: 'القاهرة',
    city: 'مدينة نصر',
    address: '12 شارع عباس العقاد، الدور الثالث',
    locationUrl: 'https://maps.google.com/?q=30.05,31.33',
    notes: 'برج سكني 10 أدوار',
    paymentPreference: 'BANK_TRANSFER',
    website: '',
    ...over,
  });

  const submit = async (over: Record<string, unknown> = {}, headers: Record<string, string> = {}) => {
    const res = await http().post(`${P}/quote-requests`).set(headers).send(valid(over)).expect(201);
    const row = await prisma.quoteRequest.findUniqueOrThrow({
      where: { reference: res.body.reference },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    return { ...res.body as { reference: string; token: string }, row };
  };

  const price = (row: { id: string; items: { id: string }[] }, over: Record<string, unknown> = {}) =>
    http()
      .put(`${P}/admin/quote-requests/${row.id}/quote`)
      .set(auth(admin))
      .send({
        lines: row.items.map((i, k) => ({ id: i.id, unitPrice: 1000 + k * 500, unitCost: 700 + k * 300, sourceNote: 'مخزن العباسية' })),
        shippingFee: 150,
        deliveryDays: 3,
        validDays: 2,
        customerNote: 'السعر شامل التركيب',
        adminNotes: 'اتكلمنا مع المورد',
        ...over,
      });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    const main = await createCategory(prisma);
    const sub = await createSubCategory(prisma, main.id);
    itemA = (await createItem(prisma, { name: 'Control card', categoryId: sub.id })).id;
    itemB = (await createItem(prisma, { name: 'Door motor', categoryId: sub.id })).id;
    hiddenItem = (await createItem(prisma, { name: 'Retired part', categoryId: sub.id })).id;
    await prisma.item.update({ where: { id: hiddenItem }, data: { isActive: false } });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /quote-requests (public)', () => {
    it('takes a guest cart, snapshots the lines and tells the admins', async () => {
      const { reference, token, row } = await submit();
      expect(reference).toMatch(/^QR-[A-Z0-9]{6}$/);
      expect(token.length).toBeGreaterThanOrEqual(32);
      expect(row).toMatchObject({
        status: 'NEW',
        userId: null,
        phone: '01012345678',
        paymentPreference: 'BANK_TRANSFER',
      });
      // Only the hash is stored.
      expect(row.accessTokenHash).not.toBe(token);
      expect(row.items.map((i) => [i.itemName, i.quantity])).toEqual([
        ['Control card', 2],
        ['Door motor', 1],
      ]);

      const note = await prisma.notification.findFirst({
        where: { type: 'QUOTE_REQUEST_SUBMITTED' },
        orderBy: { createdAt: 'desc' },
      });
      expect(note).toMatchObject({ userId: null, traderId: null, link: `/dashboard/quote-requests/${row.id}` });
      expect(note!.message).toContain(reference);
    });

    it('merges the same item on two cart lines', async () => {
      const { row } = await submit({ items: [{ itemId: itemA, quantity: 1 }, { itemId: itemA, quantity: 4 }] });
      expect(row.items).toHaveLength(1);
      expect(row.items[0].quantity).toBe(5);
    });

    it('ties the request to a signed-in customer', async () => {
      const { row } = await submit({}, auth(customer));
      expect(row.userId).toBe(customer.id);
      const mine = await http().get(`${P}/quote-requests/mine`).set(auth(customer)).expect(200);
      expect(mine.body.map((r: { id: string }) => r.id)).toContain(row.id);
      expect(mine.body[0]).not.toHaveProperty('phone');
    });

    it('refuses hidden or unknown items, bad phones and empty carts', async () => {
      await http().post(`${P}/quote-requests`).send(valid({ items: [{ itemId: hiddenItem, quantity: 1 }] })).expect(400);
      await http().post(`${P}/quote-requests`).send(valid({ items: [{ itemId: NIL, quantity: 1 }] })).expect(400);
      await http().post(`${P}/quote-requests`).send(valid({ items: [] })).expect(400);
      await http().post(`${P}/quote-requests`).send(valid({ phone: '0223456789' })).expect(400);
      await http().post(`${P}/quote-requests`).send(valid({ items: [{ itemId: itemA, quantity: 0 }] })).expect(400);
      await http().post(`${P}/quote-requests`).send(valid({ locationUrl: 'javascript:alert(1)' })).expect(400);
    });

    it('offers a deposit only while the team has deposits switched on', async () => {
      const key = 'order_deposit_enabled';
      await prisma.systemSetting.upsert({ where: { key }, create: { key, value: '0' }, update: { value: '0' } });
      try {
        await http().post(`${P}/quote-requests`).send(valid({ paymentPreference: 'DEPOSIT' })).expect(400);
        await prisma.systemSetting.update({ where: { key }, data: { value: '1' } });
        const { row } = await submit({ paymentPreference: 'DEPOSIT' });
        expect(row.paymentPreference).toBe('DEPOSIT');
      } finally {
        await prisma.systemSetting.deleteMany({ where: { key: 'order_deposit_enabled' } });
      }
    });

    it('drops a bot that fills the honeypot without storing anything', async () => {
      const before = await prisma.quoteRequest.count();
      const res = await http().post(`${P}/quote-requests`).send(valid({ website: 'http://spam' })).expect(201);
      expect(res.body.reference).toMatch(/^QR-/);
      expect(await prisma.quoteRequest.count()).toBe(before);
    });
  });

  describe('customer access', () => {
    it('opens by token or by reference + mobile, and shows no prices before the quote', async () => {
      const { reference, token, row } = await submit();
      const byToken = await http().post(`${P}/quote-requests/access`).send({ token }).expect(200);
      expect(byToken.body).toMatchObject({ reference, status: 'NEW', total: null, canAccept: false, canDecline: true });
      expect(byToken.body.items[0]).toMatchObject({ name: 'Control card', quantity: 2, unitPrice: null });

      const byRef = await http()
        .post(`${P}/quote-requests/access`)
        .send({ reference: reference.toLowerCase(), phone: '01012345678' })
        .expect(200);
      expect(byRef.body.id).toBe(row.id);
    });

    it('gives the same 404 for a wrong token, a wrong mobile or someone else’s id', async () => {
      const { reference, row } = await submit();
      await http().post(`${P}/quote-requests/access`).send({ token: 'x'.repeat(32) }).expect(404);
      await http().post(`${P}/quote-requests/access`).send({ reference, phone: '01198765432' }).expect(404);
      await http().post(`${P}/quote-requests/access`).send({ id: row.id }).expect(404);
      await http().post(`${P}/quote-requests/access`).set(auth(customer)).send({ id: row.id }).expect(404);
      await http().post(`${P}/quote-requests/access`).send({}).expect(404);
    });

    it('lets the customer withdraw a request that is not priced yet', async () => {
      const { token, row } = await submit();
      const res = await http().post(`${P}/quote-requests/access/decline`).send({ token }).expect(200);
      expect(res.body.status).toBe('CANCELLED');
      await price(row).expect(409);
    });
  });

  describe('pricing and answering', () => {
    it('prices every line, hides costs from the customer, and the customer accepts', async () => {
      const { token, row } = await submit({}, auth(customer));
      const res = await price(row).expect(200);
      expect(res.body).toMatchObject({ status: 'QUOTED', shippingFee: 150, adminNotes: 'اتكلمنا مع المورد' });
      expect(res.body.totals).toMatchObject({ subtotal: 3500, total: 3650, complete: true, cost: 2400 });
      expect(res.body).not.toHaveProperty('accessTokenHash');
      expect(res.body.whatsappUrl).toMatch(/^https:\/\/wa\.me\/201012345678\?text=/);
      expect(res.body.whatsappMessage).toContain('3,650 ج.م');
      expect(res.body.customerLink).toContain(`/quote/track?ref=${row.reference}`);

      const view = await http().post(`${P}/quote-requests/access`).send({ token }).expect(200);
      expect(view.body).toMatchObject({ status: 'QUOTED', subtotal: 3500, shippingFee: 150, total: 3650, canAccept: true });
      expect(view.body.items[1]).toMatchObject({ unitPrice: 1500, lineTotal: 1500 });
      const raw = JSON.stringify(view.body);
      expect(raw).not.toContain('unitCost');
      expect(raw).not.toContain('مخزن العباسية');
      expect(raw).not.toContain('اتكلمنا مع المورد');

      // The signed-in customer is told in-app.
      const told = await prisma.notification.findFirst({ where: { userId: customer.id, type: 'QUOTE_REQUEST_ANSWERED' } });
      expect(told?.link).toBe(`/quote/track?ref=${row.reference}`);

      const accepted = await http().post(`${P}/quote-requests/access/accept`).send({ token }).expect(200);
      expect(accepted.body.status).toBe('ACCEPTED');
      // Accepted: no more re-pricing, declining or accepting twice.
      await price(row).expect(409);
      await http().post(`${P}/quote-requests/access/decline`).send({ token }).expect(409);
      await http().post(`${P}/quote-requests/access/accept`).send({ token }).expect(409);
    });

    it('requires a price for every line and checks the margin floor', async () => {
      const { row } = await submit();
      await price(row, { lines: [{ id: row.items[0].id, unitPrice: 100 }] }).expect(400);
      await price(row, { lines: row.items.map((i) => ({ id: i.id, unitPrice: 0 })) }).expect(400);
      const low = await price(row, { lines: row.items.map((i) => ({ id: i.id, unitPrice: 100, unitCost: 99 })) }).expect(400);
      expect(low.body.code).toBe('QUOTE_MARGIN_BELOW_FLOOR');
      await price(row, {
        lines: row.items.map((i) => ({ id: i.id, unitPrice: 100, unitCost: 99 })),
        confirmLowMargin: true,
      }).expect(200);
    });

    it('refuses to accept an expired quote', async () => {
      const { token, row } = await submit();
      await price(row).expect(200);
      await prisma.quoteRequest.update({ where: { id: row.id }, data: { validUntil: new Date(Date.now() - 1000) } });
      const view = await http().post(`${P}/quote-requests/access`).send({ token }).expect(200);
      expect(view.body).toMatchObject({ expired: true, canAccept: false });
      await http().post(`${P}/quote-requests/access/accept`).send({ token }).expect(409);
    });

    it('a declined quote can be priced again', async () => {
      const { token, row } = await submit();
      await price(row).expect(200);
      const declined = await http()
        .post(`${P}/quote-requests/access/decline`)
        .send({ token, reason: 'السعر عالي' })
        .expect(200);
      expect(declined.body.status).toBe('DECLINED');
      const after = await prisma.quoteRequest.findUniqueOrThrow({ where: { id: row.id } });
      expect(after.declineReason).toBe('السعر عالي');
      const again = await price(row, { shippingFee: 0 }).expect(200);
      expect(again.body.status).toBe('QUOTED');
    });
  });

  describe('fulfilment (admin)', () => {
    it('walks an accepted order to delivery and records the payment', async () => {
      const { row } = await submit();
      await price(row).expect(200);
      // Paid before acceptance is refused.
      await http().patch(`${P}/admin/quote-requests/${row.id}/payment`).set(auth(admin)).send({ paid: true }).expect(409);
      // Accepted on the phone.
      await http().patch(`${P}/admin/quote-requests/${row.id}/status`).set(auth(admin)).send({ status: 'ACCEPTED' }).expect(200);
      await http().patch(`${P}/admin/quote-requests/${row.id}/status`).set(auth(admin)).send({ status: 'SHIPPED' }).expect(409);
      for (const status of ['PREPARING', 'SHIPPED', 'DELIVERED']) {
        await http().patch(`${P}/admin/quote-requests/${row.id}/status`).set(auth(admin)).send({ status }).expect(200);
      }
      const paid = await http().patch(`${P}/admin/quote-requests/${row.id}/payment`).set(auth(admin)).send({ paid: true }).expect(200);
      expect(paid.body.paidAt).toBeTruthy();
      await http().patch(`${P}/admin/quote-requests/${row.id}/status`).set(auth(admin)).send({ status: 'CANCELLED' }).expect(409);
    });

    it('lists with counts and search, and keeps notes', async () => {
      const { reference, row } = await submit({ contactName: 'سارة حسن', phone: '01234567890' });
      const list = await http().get(`${P}/admin/quote-requests`).query({ search: 'سارة' }).set(auth(admin)).expect(200);
      expect(list.body.data.map((r: { reference: string }) => r.reference)).toEqual([reference]);
      expect(list.body.counts.NEW).toBeGreaterThan(0);
      const byPhone = await http().get(`${P}/admin/quote-requests`).query({ search: '01234567890' }).set(auth(admin)).expect(200);
      expect(byPhone.body.data).toHaveLength(1);
      const noted = await http()
        .patch(`${P}/admin/quote-requests/${row.id}/notes`)
        .set(auth(admin))
        .send({ adminNotes: 'كلمتها الساعة 3' })
        .expect(200);
      expect(noted.body.adminNotes).toBe('كلمتها الساعة 3');
      await http().get(`${P}/admin/quote-requests/${NIL}`).set(auth(admin)).expect(404);
    });

    it('is admin-only', async () => {
      await http().get(`${P}/admin/quote-requests`).expect(401);
      await http().get(`${P}/admin/quote-requests`).set(auth(customer)).expect(403);
      await http().get(`${P}/admin/quote-requests`).set(auth(trader)).expect(403);
      await http().get(`${P}/quote-requests/mine`).expect(401);
    });
  });
});
