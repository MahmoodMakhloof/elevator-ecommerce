import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { CHAT, DELETE_REFS, PHONE, RELEASE_REFS } from '../../src/superadmin/footprint/refs';
import { MODELS } from '../../src/superadmin/footprint/schema';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { TestActor, auth, createActor } from '../helpers/auth.helper';
import { describeDangling, findDanglingReferences } from '../helpers/dangling.helper';
import { truncateAll } from '../helpers/db.helper';
import { Row, delegate, makeRow } from '../helpers/row.factory';

/**
 * A permanent delete leaves nothing of the account in the tables that name it
 * without a foreign key, and the clean-up finds the same rows when an older
 * delete left them. Every column of superadmin/footprint/refs.ts gets a row
 * here (row.factory), so a table added to that list is covered by itself.
 */
const P = '/api/v1';
type Prisma = ReturnType<typeof getPrisma>;

interface Account {
  userId: string;
  traderId: string | null;
  email: string;
  phone: string;
  /** For each model a loose column can point at, an id that disappears with the account. */
  things: Record<string, string>;
  /** Rows of other accounts that named one of those things. */
  released: Array<{ model: string; column: string; key: string }>;
}

let phones = 0;

/** An account that did everything: customer, technician, seller, bidder and, if asked, supplier. */
async function seedAccount(prisma: Prisma, opts: { trader?: boolean } = {}): Promise<Account> {
  const phone = `+20101000${String(1000 + ++phones)}`;
  const make = (model: string, values: Row = {}) => makeRow(prisma, model, values);
  const user = await make('User', { email: `gone-${phones}@test.local`, role: opts.trader ? 'TRADER' : 'CUSTOMER', loginPhone: phone });
  const me = user.id;
  const trader = opts.trader ? await make('TraderProfile', { userId: me, companyName: `Gone Co ${phones}` }) : null;
  const provider = await make('ServiceProviderProfile', { userId: me });
  const ask = await make('PartRequest', { userId: me });
  const deal = await make('MarketDeal', { userId: me, requestId: ask.id });
  const entry = await make('TenderParticipant', { userId: me });
  const chat = await make('WhatsAppConversation', { phone: phone.slice(1) });
  const things: Record<string, string> = {
    User: me,
    [PHONE]: phone,
    [CHAT]: chat.chatId,
    ServiceProviderProfile: provider.id,
    PartRequest: ask.id,
    MarketDeal: deal.id,
    // An offer and a chat: on my request, or (as a supplier) on somebody else's.
    PartOffer: (await make('PartOffer', trader ? { traderId: trader.id } : { requestId: ask.id })).id,
    MarketThread: (await make('MarketThread', trader ? { traderId: trader.id } : { requestId: ask.id })).id,
    ServiceJob: (await make('ServiceJob', { userId: me })).id,
    ServiceJobOffer: (await make('ServiceJobOffer', { providerId: provider.id })).id,
    ServiceContactReveal: (await make('ServiceContactReveal', { providerId: provider.id })).id,
    ServiceContract: (await make('ServiceContract', { customerId: me, status: 'ACTIVE' })).id,
    Tender: (await make('Tender', { customerId: me })).id,
    TenderBid: (await make('TenderBid', { participantId: entry.id, tenderId: entry.tenderId })).id,
    UsedListing: (await make('UsedListing', { sellerUserId: me })).id,
    UsedWantedAd: (await make('UsedWantedAd', { buyerUserId: me })).id,
    UsedContactReveal: (await make('UsedContactReveal', { buyerUserId: me })).id,
  };
  if (trader) things.TraderProfile = trader.id;

  for (const r of DELETE_REFS) if (things[r.to]) await make(r.model, { [r.column]: r.to === PHONE && r.model !== 'PhoneOtp' ? phone.slice(1) : things[r.to] });
  const released: Account['released'] = [];
  for (const r of RELEASE_REFS) {
    if (!things[r.to]) continue;
    const row = await make(r.model, { [r.column]: things[r.to] });
    released.push({ model: r.model, column: r.column, key: row.id });
  }
  await make('UploadedAsset', { kind: 'VERIFICATION_DOC', uploaderId: me, filename: `1-${phones}.png` });
  return { userId: me, traderId: trader?.id ?? null, email: user.email, phone, things, released };
}

/** Every id of the account, in every text column of every table. */
async function expectNoTrace(prisma: Prisma, a: Account) {
  const ids = Object.entries(a.things).filter(([to]) => to !== PHONE && to !== CHAT).map(([, id]) => id);
  const found = await findDanglingReferences(prisma, ids);
  expect(found.length ? describeDangling(found) : '').toBe('');
  for (const form of [a.phone, a.phone.slice(1)].filter(Boolean)) {
    const chats = await prisma.whatsAppConversation.count({ where: { phone: form } });
    expect([form, chats]).toEqual([form, 0]);
  }
  expect(await prisma.chatMarketPhoto.count({ where: { chatId: a.things[CHAT] } })).toBe(0);
}

/** Other people's rows are still there and no longer name what went. */
async function expectReleased(prisma: Prisma, a: Account) {
  expect(a.released.length).toBeGreaterThan(10);
  for (const r of a.released) {
    const pk = MODELS.get(r.model)!.pk!;
    const row = await delegate(prisma, r.model).findUnique({ where: { [pk]: r.key }, select: { [r.column]: true } });
    expect([r.model, row]).toEqual([r.model, { [r.column]: null }]);
  }
}

describe('Superadmin purge — what names the account without a foreign key (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let boss: TestActor;
  const post = (path: string, body: object) => request(app.getHttpServer()).post(`${P}/superadmin/purge/${path}`).set(auth(boss)).send(body);
  const leftovers = async () => (await request(app.getHttpServer()).get(`${P}/superadmin/purge/leftovers`).set(auth(boss)).expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    boss = await createActor(app, 'ADMIN', { isSuperAdmin: true });
  });

  afterAll(async () => {
    await app.close();
  });

  it('takes a customer and technician out of every table, and says so in the preview', async () => {
    const a = await seedAccount(prisma);
    const target = { kind: 'USER', id: a.userId, mode: 'PURGE' };
    const preview = (await post('preview', target).expect(201)).body;
    // «One of each» for what the database cascades, and one more per column that names the account.
    expect(preview.counts).toEqual(
      expect.objectContaining({ partRequests: 1, serviceJobs: 1, providerProfiles: 1, tenders: 2, usedListings: 2, usedWantedAds: 2, files: 3, whatsappChats: 2 }),
    );
    expect(preview.blockers.map((b: any) => b.code)).toContain('CONTRACTS_ACTIVE');

    const done = (await post('execute', { ...target, force: true, confirmationText: preview.targetLabel }).expect(201)).body;
    for (const [key, n] of Object.entries(preview.counts)) expect([key, done.counts[key]]).toEqual([key, n]);

    await expectNoTrace(prisma, a);
    await expectReleased(prisma, a);
    expect((await leftovers()).counts).toEqual({});

    const audit = await prisma.purgeAudit.findUniqueOrThrow({ where: { id: done.auditId } });
    const kept = (audit.snapshot as any).footprint;
    expect(kept.Tender).toHaveLength(2);
    // One-time codes are of no use in an archive.
    expect(kept.PhoneOtp).toBeUndefined();
  });

  it('takes a supplier out too, and the payment that holds his commission invoice', async () => {
    const a = await seedAccount(prisma, { trader: true });
    const invoice = await makeRow(prisma, 'CommissionInvoice', { traderId: a.traderId });
    await makeRow(prisma, 'CommissionPayment', { traderId: a.traderId, invoiceId: invoice.id });
    const target = { kind: 'TRADER', id: a.traderId, mode: 'PURGE' };
    const preview = (await post('preview', target).expect(201)).body;
    await post('execute', { ...target, force: true, confirmationText: preview.targetLabel }).expect(201);

    await expectNoTrace(prisma, a);
    await expectReleased(prisma, a);
    expect((await leftovers()).counts).toEqual({});
  });

  it('finds and cleans what an older delete left behind, after showing it', async () => {
    const accounts = [await seedAccount(prisma), await seedAccount(prisma, { trader: true })];
    const stays = await seedAccount(prisma);
    expect((await leftovers()).total).toBe(0);

    // What the permanent delete used to do: the account row, and what the database cascades.
    for (const a of accounts) {
      const snapshot = { user: { loginPhone: a.phone } };
      await makeRow(prisma, 'PurgeAudit', { targetKind: 'USER', targetId: a.userId, mode: 'PURGE', snapshot, performedByEmail: boss.email });
      await prisma.$executeRaw`DELETE FROM users WHERE id = ${a.userId}`;
    }

    const seen = await leftovers();
    expect(seen.counts).toEqual(
      expect.objectContaining({
        tenders: 4, usedListings: 4, usedWantedAds: 4, tenderEntries: expect.any(Number), dealAnswers: expect.any(Number), serviceContracts: expect.any(Number),
        referrals: expect.any(Number), reports: expect.any(Number), payments: expect.any(Number), subscriptions: expect.any(Number), whatsappChats: expect.any(Number), files: expect.any(Number),
      }),
    );

    // More than the operator reviewed: refused, nothing goes.
    await post('leftovers/clean', { seen: 0 }).expect(409);
    expect((await leftovers()).total).toBe(seen.total);

    const done = (await post('leftovers/clean', { seen: seen.total }).expect(200)).body;
    expect(done.counts).toEqual(seen.counts);
    for (const a of accounts) {
      await expectNoTrace(prisma, a);
      await expectReleased(prisma, a);
    }
    expect(await leftovers()).toEqual(expect.objectContaining({ counts: {}, total: 0, recounted: 0 }));

    // An account nobody deleted keeps all of its own.
    const untouched = await findDanglingReferences(prisma, [stays.userId]);
    expect(untouched.length).toBeGreaterThan(40);
    expect(await prisma.whatsAppConversation.count({ where: { phone: stays.phone.slice(1) } })).toBeGreaterThan(0);

    const audit = await prisma.purgeAudit.findUniqueOrThrow({ where: { id: done.auditId } });
    expect([audit.targetKind, audit.performedByEmail]).toEqual(['LEFTOVERS', boss.email]);
    expect((audit.snapshot as any).Tender).toHaveLength(4);
    await request(app.getHttpServer()).get(`${P}/superadmin/purge/audits/${done.auditId}/archive`).set(auth(boss)).expect(200);

    // Nothing left: no second audit row.
    expect((await post('leftovers/clean', { seen: 0 }).expect(200)).body.auditId).toBeNull();
  });

  it('points at accounts whose identity was only hidden, under a name short enough to retype', async () => {
    const a = await seedAccount(prisma);
    const hide = { kind: 'USER', id: a.userId, mode: 'ANONYMIZE' };
    await post('execute', { ...hide, force: true, confirmationText: a.email }).expect(201);
    // Their records stay on purpose: that is not a leftover, but the page says how many there are.
    expect(await leftovers()).toEqual({ counts: {}, total: 0, recounted: 0, anonymized: { users: 1, traders: 0 } });

    const [found] = (await request(app.getHttpServer()).get(`${P}/superadmin/purge/targets`).query({ kind: 'USER', q: 'حساب محذوف' }).set(auth(boss)).expect(200)).body;
    expect(found).toEqual(expect.objectContaining({ id: a.userId, label: `حساب محذوف ${a.userId.slice(0, 4)}` }));
    await post('execute', { kind: 'USER', id: a.userId, mode: 'PURGE', force: true, confirmationText: found.label }).expect(201);
    // The hidden identity took the phone with it: its chats can no longer be told apart from a stranger's.
    await expectNoTrace(prisma, { ...a, phone: '', things: { ...a.things, [CHAT]: 'none' } });
    expect((await leftovers()).anonymized).toEqual({ users: 0, traders: 0 });
  });

  it('is for the superadmin only', async () => {
    const admin = await createActor(app, 'ADMIN');
    await request(app.getHttpServer()).get(`${P}/superadmin/purge/leftovers`).set(auth(admin)).expect(403);
    await request(app.getHttpServer()).post(`${P}/superadmin/purge/leftovers/clean`).set(auth(admin)).send({ seen: 0 }).expect(403);
    await post('preview', { kind: 'LEFTOVERS', id: boss.id, mode: 'PURGE' }).expect(400);
  });
});

describe('Superadmin purge — usage events, notices and stored averages (e2e)', () => {
  let app: INestApplication;
  let prisma: Prisma;
  let boss: TestActor;
  const gone: Record<string, string> = {};
  const stays: Record<string, string> = {};

  const event = (id: string, name: string, values: Row = {}) => makeRow(prisma, 'AnalyticsEvent', { name, surface: 'WEB_CLIENT', ...values }).then((r) => names.set(String(r.id), id));
  const names = new Map<string, string>();
  const left = async () => (await prisma.analyticsEvent.findMany({ select: { id: true } })).map((e) => names.get(String(e.id))).sort();
  const purgeUser = async () => {
    const send = (path: string, body: object) => request(app.getHttpServer()).post(`${P}/superadmin/purge/${path}`).set(auth(boss)).send(body).expect(201);
    const target = { kind: 'USER', id: gone.user, mode: 'PURGE' };
    const { targetLabel } = (await send('preview', target)).body;
    return (await send('execute', { ...target, force: true, confirmationText: targetLabel })).body;
  };

  beforeEach(async () => {
    if (!app) {
      app = await createTestApp();
      prisma = getPrisma(app);
    }
    await truncateAll(prisma);
    names.clear();
    boss = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    gone.user = (await makeRow(prisma, 'User', { email: 'gone@test.local' })).id;
    stays.user = (await makeRow(prisma, 'User', { email: 'stays@test.local' })).id;
    gone.request = (await makeRow(prisma, 'PartRequest', { userId: gone.user })).id;
    stays.request = (await makeRow(prisma, 'PartRequest', { userId: stays.user, offersCount: 2, offersNotified: 2 })).id;
    stays.job = (await makeRow(prisma, 'ServiceJob', { userId: stays.user })).id;
    stays.reveal = (await makeRow(prisma, 'ServiceContactReveal', { userId: stays.user })).id;

    await event('mine: a page', 'screen_view', { userId: gone.user, anonymousId: 'device-of-gone' });
    await event('mine: before signing in', 'screen_view', { anonymousId: 'device-of-gone' });
    await event('mine: on a shared phone', 'screen_view', { userId: gone.user, anonymousId: 'device-shared' });
    await event('mine: an offer recorded without a user', 'market.offer_sent', { surface: 'SERVER', props: { requestId: gone.request } });
    await event('mine: another customer looking at it', 'market.request_viewed', { userId: stays.user, props: { requestId: gone.request } });
    await event('kept: guest on a shared phone', 'screen_view', { anonymousId: 'device-shared' });
    await event('kept: the other user of that phone', 'screen_view', { userId: stays.user, anonymousId: 'device-shared' });
    await event('kept: a visitor', 'screen_view', { anonymousId: 'device-of-a-visitor' });
    await event('kept: an offer on a request that stays', 'market.offer_sent', { surface: 'SERVER', props: { requestId: stays.request } });
    await event('kept: not an id', 'market.request_viewed', { userId: stays.user, props: { requestId: 'report' } });
    await event('kept: an answer about a job', 'deal.answered', { surface: 'SERVER', userId: stays.user, props: { market: 'SERVICES', refId: stays.job } });
    await event('kept: an answer about a contact', 'deal.answered', { surface: 'SERVER', userId: stays.user, props: { market: 'SERVICES', refId: stays.reveal } });
  });

  afterAll(async () => {
    await app.close();
  });

  const kept = [
    'kept: a visitor', 'kept: an answer about a contact', 'kept: an answer about a job', 'kept: an offer on a request that stays',
    'kept: guest on a shared phone', 'kept: not an id', 'kept: the other user of that phone',
  ];

  it('removes the events of the account, of its device and about its things', async () => {
    const done = await purgeUser();
    expect(done.counts.analyticsEvents).toBe(5);
    expect(await left()).toEqual(kept);
  });

  it('removes the same events afterwards when an older delete left them', async () => {
    await prisma.$executeRaw`DELETE FROM users WHERE id = ${gone.user}`;
    const res = await request(app.getHttpServer()).post(`${P}/superadmin/purge/leftovers/clean`).set(auth(boss)).send({ seen: 5 }).expect(200);
    expect(res.body.counts).toEqual({ analyticsEvents: 5 });
    expect(await left()).toEqual(kept);
  });

  it('removes the notices that only open what is gone', async () => {
    const notice = (values: Row) => makeRow(prisma, 'Notification', { type: 'PART_REQUEST_NEW', ...values });
    await notice({ metadata: { partRequestId: gone.request } });
    const other = await notice({ metadata: { partRequestId: stays.request } });
    const plain = await notice({ metadata: undefined });
    const done = await purgeUser();
    expect(done.counts.staleNotifications).toBe(1);
    expect((await prisma.notification.findMany({ select: { id: true } })).map((n) => n.id).sort()).toEqual([other.id, plain.id].sort());
  });

  it('works out again the averages and counters the account was part of', async () => {
    const trader = await makeRow(prisma, 'TraderProfile', { rating: 3, ratingCount: 2 });
    await makeRow(prisma, 'Review', { userId: gone.user, traderId: trader.id, rating: 1 });
    await makeRow(prisma, 'Review', { userId: stays.user, traderId: trader.id, rating: 5 });
    const technician = await makeRow(prisma, 'ServiceProviderProfile', { userId: gone.user });
    const job = await makeRow(prisma, 'ServiceJob', { userId: stays.user, offersCount: 1, offersNotified: 1 });
    await makeRow(prisma, 'ServiceJobOffer', { jobId: job.id, providerId: technician.id });
    const listing = await makeRow(prisma, 'UsedListing', { sellerUserId: stays.user, revealsCount: 1, favoritesCount: 1 });
    await makeRow(prisma, 'UsedContactReveal', { buyerUserId: gone.user, sellerUserId: stays.user, listingId: listing.id });
    await makeRow(prisma, 'UsedFavorite', { userId: gone.user, listingId: listing.id });

    await purgeUser();
    expect(await prisma.traderProfile.findUnique({ where: { id: trader.id }, select: { rating: true, ratingCount: true } })).toEqual({ rating: 5, ratingCount: 1 });
    expect(await prisma.serviceJob.findUnique({ where: { id: job.id }, select: { offersCount: true, offersNotified: true } })).toEqual({ offersCount: 0, offersNotified: 0 });
    expect(await prisma.usedListing.findUnique({ where: { id: listing.id }, select: { revealsCount: true, favoritesCount: true } })).toEqual({ revealsCount: 0, favoritesCount: 0 });
  });

  it('corrects a rating an older delete left on a technician', async () => {
    const technician = await makeRow(prisma, 'ServiceProviderProfile', { rating: 4, ratingCount: 1 });
    // The review went with its author; the stored average did not.
    const before = (await request(app.getHttpServer()).get(`${P}/superadmin/purge/leftovers`).set(auth(boss)).expect(200)).body;
    // The request seeded with two offers it never had counts as well.
    expect(before.recounted).toBe(2);
    await request(app.getHttpServer()).post(`${P}/superadmin/purge/leftovers/clean`).set(auth(boss)).send({ seen: 0 }).expect(200);
    expect(await prisma.serviceProviderProfile.findUnique({ where: { id: technician.id }, select: { rating: true, ratingCount: true } })).toEqual({ rating: 0, ratingCount: 0 });
    expect(await prisma.partRequest.findUnique({ where: { id: stays.request }, select: { offersCount: true, offersNotified: true } })).toEqual({ offersCount: 0, offersNotified: 0 });
  });
});
