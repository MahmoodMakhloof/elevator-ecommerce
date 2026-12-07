import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

/**
 * One trust profile per user across the markets. The public view carries
 * ratings, verifications, confirmed deals and the count of upheld reports;
 * never contact data, reporter identities or report notes. Admin sees details.
 */
describe('Trust profile (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let trader: TestActor;
  let customer: TestActor;
  let buyer: TestActor;
  let admin: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    trader = await createActor(app, 'TRADER', { phone: '+201055550000' });
    customer = await createActor(app, 'CUSTOMER');
    buyer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');
  });

  /** The trader answered an open-market request, so it is named there (and resolves publicly). */
  async function offered() {
    const req = await prisma.partRequest.create({
      data: {
        userId: customer.id,
        reference: `PR-TP${String(process.pid % 10000).padStart(4, '0')}`,
        title: 'Machine',
        countryCode: 'EG',
        status: 'OPEN' as any,
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    });
    await prisma.partOffer.create({
      data: {
        requestId: req.id,
        traderId: trader.traderProfileId!,
        options: [{ label: 'x', price: 100 }],
        minPrice: 100,
        currency: 'EGP',
        validUntil: new Date(Date.now() + 86_400_000),
      },
    });
  }

  async function seed() {
    await offered();
    // Open-market rating (no order, no item) + a used-seller rating.
    await prisma.review.create({ data: { userId: customer.id, traderId: trader.traderProfileId!, rating: 5 } });
    await prisma.review.create({ data: { userId: buyer.id, traderId: trader.traderProfileId!, rating: 4 } });
    await prisma.usedSellerReview.create({ data: { sellerUserId: trader.id, buyerUserId: customer.id, revealId: 'reveal-1', rating: 3 } });
    // A confirmed used deal.
    await prisma.marketDeal.create({
      data: { market: 'USED', userId: customer.id, sellerUserId: trader.id, listingId: 'listing-1', outcome: 'BOUGHT', countryCode: 'EG', answeredAt: new Date() },
    });
    // One upheld and one open report against the trader.
    await prisma.marketReport.create({
      data: {
        reporterUserId: customer.id,
        reporterSide: 'CUSTOMER',
        targetType: 'TRADER',
        traderId: trader.traderProfileId!,
        reason: 'FRAUD',
        note: 'private report note',
        status: 'RESOLVED',
        action: 'MUTE_TRADER',
      },
    });
    await prisma.marketReport.create({
      data: { reporterUserId: buyer.id, reporterSide: 'CUSTOMER', targetType: 'TRADER', traderId: trader.traderProfileId!, reason: 'SPAM' },
    });
  }

  it('public profile is anonymous-readable and carries the aggregates', async () => {
    await seed();
    const res = await http().get(`${P}/trust/${trader.id}`).expect(200);
    expect(res.body.kind).toBe('TRADER');
    expect(res.body.verifications.business).toBe(true);
    expect(res.body.ratings.openMarket).toEqual({ average: 4.5, count: 2 });
    expect(res.body.ratings.used).toEqual({ average: 3, count: 1 });
    expect(res.body.ratings.overall.count).toBe(3);
    expect(res.body.deals.used).toBe(1);
    expect(res.body.deals.total).toBe(1);
    expect(res.body.reports).toEqual({ count: 1 });
  });

  it('public profile never leaks contact data, reporters or notes', async () => {
    await seed();
    const body = JSON.stringify((await http().get(`${P}/trust/${trader.id}`).expect(200)).body);
    for (const secret of [trader.email, '+201055550000', 'private report note', customer.id, buyer.id, 'asBuyer', 'reporterUserId']) {
      expect(body).not.toContain(secret);
    }
  });

  it('an empty profile is all zeros', async () => {
    const res = await http().get(`${P}/trust/${customer.id}`).expect(200);
    expect(res.body.kind).toBe('INDIVIDUAL');
    expect(res.body.ratings.overall).toEqual({ average: 0, count: 0 });
    expect(res.body.deals.total).toBe(0);
    expect(res.body.reports.count).toBe(0);
    expect(res.body.badges).toEqual([]);
  });

  // Security audit 2026-12-07: same anonymity rule as /trust/trader/:id, and customers are never named.
  it('a store-only supplier (no open-market offer) is 404 by user id', async () => {
    await http().get(`${P}/trust/${trader.id}`).expect(404);
    await offered();
    await http().get(`${P}/trust/${trader.id}`).expect(200);
  });

  it("never shows a plain customer's name", async () => {
    const res = await http().get(`${P}/trust/${customer.id}`).expect(200);
    expect(res.body.displayName).toBe('—');
  });

  it('unknown user is 404 and a non-uuid is 400', async () => {
    await http().get(`${P}/trust/00000000-0000-4000-8000-000000000000`).expect(404);
    await http().get(`${P}/trust/not-a-uuid`).expect(400);
  });

  it('a disabled account has no public profile', async () => {
    await prisma.user.update({ where: { id: customer.id }, data: { isActive: false } });
    await http().get(`${P}/trust/${customer.id}`).expect(404);
  });

  it('/trust/me needs a session and mirrors the public view', async () => {
    await http().get(`${P}/trust/me`).expect(401);
    await seed();
    const res = await http().get(`${P}/trust/me`).set(auth(trader)).expect(200);
    expect(res.body.userId).toBe(trader.id);
    expect(res.body.reports).toEqual({ count: 1 });
  });

  describe('admin view', () => {
    it('is admin-only', async () => {
      await http().get(`${P}/admin/trust/${trader.id}`).expect(401);
      await http().get(`${P}/admin/trust/${trader.id}`).set(auth(customer)).expect(403);
      await http().get(`${P}/admin/trust/${trader.id}`).set(auth(trader)).expect(403);
    });

    it('carries report details, open reports and buyer history', async () => {
      await seed();
      const res = await http().get(`${P}/admin/trust/${trader.id}`).set(auth(admin)).expect(200);
      expect(res.body.reports.upheld).toBe(1);
      expect(res.body.reports.open).toBe(1);
      expect(res.body.reports.items).toHaveLength(2);
      expect(res.body.reports.items.some((r: any) => r.note === 'private report note' && r.reporterUserId === customer.id)).toBe(true);
      const buyerSide = await http().get(`${P}/admin/trust/${customer.id}`).set(auth(admin)).expect(200);
      expect(buyerSide.body.deals.asBuyer).toBe(1);
    });
  });
});
