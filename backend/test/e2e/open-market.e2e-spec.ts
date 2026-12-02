import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

/**
 * Open market happy path (docs/OPEN_MARKET.md), against the real database:
 * customer posts a request → the interested traders of that country (and the
 * ones exporting to it) get it → a trader answers with several prices → the
 * customer compares, reveals the trader's contact → rates the trader once the
 * rating window opens.
 *
 * truncateAll seeds geo_countries (only Egypt enabled), like the migration.
 * Tests run in order and share state (see app.factory.ts).
 */
describe('Open market (e2e)', () => {
  let app: INestApplication;
  let customer: TestActor;
  let stranger: TestActor;
  let trader: TestActor; // Egypt, interested in the category
  let exporter: TestActor; // Saudi Arabia, exports to Egypt
  let farTrader: TestActor; // Saudi Arabia, same category, no export
  let idleTrader: TestActor; // Egypt, no categories: receives nothing
  let admin: TestActor;
  let categoryId: string;
  let requestId: string;
  let offerId: string;

  const http = () => request(app.getHttpServer());
  const days = (n: number) => new Date(Date.now() - n * 86_400_000);

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);

    const category = await prisma.category.create({
      data: { name: 'Machines', nameAr: 'ماكينات', slug: `machines-${process.pid}-${Date.now()}` },
    });
    categoryId = category.id;

    // Accounts older than the rating "new account" window, so the rating counts.
    customer = await createActor(app, 'CUSTOMER', { createdAt: days(30) });
    stranger = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    exporter = await createActor(app, 'TRADER');
    farTrader = await createActor(app, 'TRADER');
    idleTrader = await createActor(app, 'TRADER');

    await prisma.traderProfile.update({
      where: { id: trader.traderProfileId! },
      data: { phone: '01012345678', whatsappPhone: '01112223333' },
    });
    await prisma.traderProfile.update({ where: { id: exporter.traderProfileId! }, data: { countryCode: 'SA' } });
    await prisma.traderProfile.update({ where: { id: farTrader.traderProfileId! }, data: { countryCode: 'SA' } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('traders choose their categories (and export countries)', async () => {
    for (const t of [trader, exporter, farTrader]) {
      const res = await http().put(`${P}/trader/market/categories`).set(auth(t)).send({ categoryIds: [categoryId] }).expect(200);
      expect(res.body.map((c: any) => c.id)).toEqual([categoryId]);
    }
    const countries = await http().put(`${P}/trader/market/countries`).set(auth(exporter)).send({ countryCodes: ['EG'] }).expect(200);
    expect(countries.body).toEqual({ home: 'SA', exportsTo: ['EG'] });

    await http().put(`${P}/trader/market/countries`).set(auth(exporter)).send({ countryCodes: ['XX'] }).expect(400);
    await http().put(`${P}/trader/market/categories`).set(auth(customer)).send({ categoryIds: [categoryId] }).expect(403);
  });

  it('refuses a request for a country Montra is not open in', async () => {
    await http()
      .post(`${P}/market/requests`)
      .set(auth(customer))
      .send({ title: 'ماكينة مونتناري 10 حصان', countryCode: 'SA', categoryId })
      .expect(400);
  });

  it('customer posts a request: it reaches the Egyptian trader and the exporter only', async () => {
    const res = await http()
      .post(`${P}/market/requests`)
      .set(auth(customer))
      .send({
        title: 'ماكينة مونتناري 10 حصان',
        description: 'مطلوب ماكينة جديدة بضمان',
        countryCode: 'eg',
        city: 'منوف',
        categoryId,
        specs: { horsepower: 10, agentOnly: true },
        source: 'WEB',
      })
      .expect(201);
    expect(res.body.reference).toMatch(/^PR-[A-HJ-NP-Z2-9]{6}$/);
    expect(res.body.countryCode).toBe('EG');
    expect(res.body.tradersNotified).toBe(2);
    requestId = res.body.id;

    const dispatched = await getPrisma(app).partRequestDispatch.findMany({ where: { requestId }, select: { traderId: true } });
    expect(dispatched.map((d) => d.traderId).sort()).toEqual([trader.traderProfileId, exporter.traderProfileId].sort());

    // The admin sees it among the requests still without offers.
    const admins = await http().get(`${P}/admin/part-requests?noOffers=true`).set(auth(admin)).expect(200);
    expect(admins.body.items.map((r: any) => r.id)).toContain(requestId);
  });

  it('the trader sees it in the inbox, opens it (marked seen) and never sees who asked', async () => {
    const inbox = await http().get(`${P}/trader/market/requests?tab=new`).set(auth(trader)).expect(200);
    expect(inbox.body.items.map((r: any) => r.id)).toContain(requestId);

    const res = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
    expect(res.body.id).toBe(requestId);
    expect(res.body.requester).toMatchObject({ proType: null, companyName: null });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(customer.email);
    expect(raw).not.toContain(customer.id);

    const dispatch = await getPrisma(app).partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId, traderId: trader.traderProfileId! } },
    });
    expect(dispatch?.seenAt).toBeTruthy();

    // Not dispatched: 404 for the far trader and the trader without categories.
    await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(farTrader)).expect(404);
    await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(idleTrader)).expect(404);
  });

  it('the trader offers several prices, rounded to the request currency', async () => {
    const res = await http()
      .put(`${P}/trader/market/requests/${requestId}/offer`)
      .set(auth(trader))
      .send({
        options: [
          { label: 'سرعة واحدة', price: 85000.555 },
          { label: 'سرعتين', price: 99000 },
        ],
        isAgent: true,
        origin: 'إيطالي',
        warrantyMonths: 12,
        deliveryDays: 2,
      })
      .expect(200);
    offerId = res.body.id;
    expect(offerId).toBeTruthy();
    expect(res.body.currency).toBe('EGP');
    expect(Number(res.body.minPrice)).toBeCloseTo(85000.56, 2);

    // The far trader cannot answer a request that was not sent to them.
    await http()
      .put(`${P}/trader/market/requests/${requestId}/offer`)
      .set(auth(farTrader))
      .send({ options: [{ price: 1 }] })
      .expect(404);
  });

  it('the customer compares offers without the trader\'s numbers', async () => {
    const res = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
    expect(res.body.offersCount).toBe(1);
    expect(res.body.offers).toHaveLength(1);
    const offer = res.body.offers[0];
    expect(offer.id).toBe(offerId);
    expect(offer.contacted).toBe(false);
    expect(offer.options.map((o: any) => Number(o.price))).toEqual([85000.56, 99000]);
    expect(offer.trader.id).toBe(trader.traderProfileId);
    expect(JSON.stringify(offer)).not.toContain('1012345678');

    // Someone else's request is not visible.
    await http().get(`${P}/market/requests/${requestId}`).set(auth(stranger)).expect(404);
  });

  it('rating is only possible after contacting the trader', async () => {
    await http().post(`${P}/market/offers/${offerId}/review`).set(auth(customer)).send({ rating: 5 }).expect(403);
  });

  it('the customer reveals the trader\'s phone and WhatsApp (recorded once)', async () => {
    const res = await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(200);
    expect(res.body.phone).toBe('+201012345678');
    expect(res.body.whatsapp).toBe('+201112223333');
    expect(res.body.whatsappUrl).toBe('https://wa.me/201112223333');
    expect(res.body.trader.id).toBe(trader.traderProfileId);

    // A second tap is fine and still one reveal.
    await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(200);
    const reveals = await getPrisma(app).partOfferContactReveal.count({ where: { offerId } });
    expect(reveals).toBe(1);

    // Only the request owner can reveal.
    await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(stranger)).expect(404);

    const detail = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
    expect(detail.body.offers[0].contacted).toBe(true);
  });

  it('rates the trader once the rating window opens, once per offer', async () => {
    // Right after the reveal it is too soon (a competitor cannot post and rate at once).
    await http().post(`${P}/market/offers/${offerId}/review`).set(auth(customer)).send({ rating: 5 }).expect(403);

    // Two days later.
    await getPrisma(app).partOfferContactReveal.updateMany({ where: { offerId }, data: { createdAt: days(2) } });
    const res = await http()
      .post(`${P}/market/offers/${offerId}/review`)
      .set(auth(customer))
      .send({ rating: 5, comment: 'تاجر محترم والقطعة أصلية' })
      .expect(201);
    expect(res.body.rated).toBe(true);

    await http().post(`${P}/market/offers/${offerId}/review`).set(auth(customer)).send({ rating: 1 }).expect(409);
    await http().post(`${P}/market/offers/${offerId}/review`).set(auth(customer)).send({ rating: 6 }).expect(400);

    const profile = await getPrisma(app).traderProfile.findUniqueOrThrow({ where: { id: trader.traderProfileId! } });
    expect(Number(profile.rating)).toBe(5);
  });

  it('closing the request stops new offers', async () => {
    const res = await http().post(`${P}/market/requests/${requestId}/close`).set(auth(customer)).expect(200);
    expect(res.body).toEqual({ id: requestId, status: 'CLOSED' });
    await http()
      .put(`${P}/trader/market/requests/${requestId}/offer`)
      .set(auth(exporter))
      .send({ options: [{ price: 80000 }] })
      .expect(409);
    await http().post(`${P}/market/requests/${requestId}/close`).set(auth(customer)).expect(404);
  });

  it('requires a signed-in user', async () => {
    await http().post(`${P}/market/requests`).send({ title: 'x', countryCode: 'EG' }).expect(401);
    await http().get(`${P}/trader/market/requests`).expect(401);
  });
});
