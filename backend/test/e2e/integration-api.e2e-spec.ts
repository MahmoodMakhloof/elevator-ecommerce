import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import * as http from 'http';
import { AddressInfo } from 'net';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createSubCategory, createCategory } from '../helpers/fixtures';
import { hashOtp } from '../../src/auth/phone-otp.util';
import { generateApiKey, deriveWebhookSecret } from '../../src/integration/integration-keys';
import { verifyWebhook } from '../../src/integration/webhook-signature';
import { IntegrationOutboxWorker, MAX_ATTEMPTS } from '../../src/integration/integration-outbox.worker';
import { LINK_START_RESPONSE } from '../../src/integration/account-link.service';
import { partIdentityData } from '../../src/items/part-number.util';

const P = '/api/v1';
const PHONE = '+201012345678';
const TENANT = 'tenant-1';
const EXT_USER = 'erp-user-1';

/** Stage 3a: integration API, account link, RFQ drafts, outbox + signed webhooks (docs/INTEGRATION_API.md). */
describe('Integration API (e2e)', () => {
  let app: INestApplication;
  let superAdmin: TestActor;
  let plainAdmin: TestActor;
  let buyer: TestActor;
  let trader: TestActor;
  let clientId: string;
  let apiKey: string;
  let otherKey: string;
  let foreignKey: string;
  let categoryParentId: string;
  let narrowKey: string;
  let draftId: string;
  let itemMpnId: string;
  const received: Array<{ headers: http.IncomingHttpHeaders; body: string }> = [];
  let receiver: http.Server;
  let receiverStatus = 200;
  let receiverUrl: string;

  const api = () => request(app.getHttpServer());
  const bearer = (k: string) => ({ Authorization: `Bearer ${k}` });
  const prisma = () => getPrisma(app);

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(prisma());

    receiver = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.statusCode = receiverStatus;
        res.end('ok');
      });
    });
    await new Promise<void>((r) => receiver.listen(0, '127.0.0.1', r));
    receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;

    superAdmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    plainAdmin = await createActor(app, 'ADMIN');
    buyer = await createActor(app, 'CUSTOMER', { loginPhone: PHONE, loginPhoneVerifiedAt: new Date(), createdAt: new Date(Date.now() - 30 * 86_400_000) });
    trader = await createActor(app, 'TRADER');

    const parent = await createCategory(prisma());
    categoryParentId = parent.id;
    const sub = await createSubCategory(prisma(), parent.id);
    await prisma().item.create({
      data: { name: 'Door motor', nameAr: 'ماتور باب أوتوماتيك', brand: 'Otis', categoryId: sub.id, slug: 'door-motor-1', isActive: true, ...partIdentityData('KM-51 0042', ['OEM-77X']) },
    }).then((i) => (itemMpnId = i.id));
    await prisma().item.create({ data: { name: 'Door lock', nameAr: 'كالون باب', categoryId: sub.id, slug: 'door-lock-1', isActive: true } });
    await prisma().item.create({ data: { name: 'Hidden', nameAr: 'مخفي', categoryId: sub.id, slug: 'hidden-1', isActive: false, ...partIdentityData('KM-51 0042', []) } });
  });

  afterAll(async () => {
    await new Promise((r) => receiver.close(r));
    await app.close();
  });

  describe('client management (super-admin only)', () => {
    it('refuses a plain admin and a customer', async () => {
      await api().get(`${P}/superadmin/integration/clients`).set(auth(plainAdmin)).expect(403);
      await api().get(`${P}/superadmin/integration/clients`).set(auth(buyer)).expect(403);
    });

    it('creates a client: key and webhook secret are shown once, never listed', async () => {
      const res = await api()
        .post(`${P}/superadmin/integration/clients`)
        .set(auth(superAdmin))
        .send({ name: 'ERP test', scopes: ['catalog.match', 'rfq.draft', 'rfq.read', 'link.manage'], webhookUrl: receiverUrl })
        .expect(201);
      apiKey = res.body.apiKey;
      clientId = res.body.client.id;
      expect(apiKey).toMatch(/^mtr_/);
      expect(res.body.webhookSecret).toMatch(/^whsec_/);
      const stored = await prisma().integrationClient.findUnique({ where: { id: clientId } });
      expect(stored!.keyHash).not.toContain(apiKey);
      expect(stored!.keyHash).toHaveLength(64);

      const list = await api().get(`${P}/superadmin/integration/clients`).set(auth(superAdmin)).expect(200);
      expect(JSON.stringify(list.body)).not.toContain(apiKey);
      expect(list.body[0].keyHash).toBeUndefined();

      // A second client with one scope only, and a rate-limited one.
      const g = generateApiKey();
      await prisma().integrationClient.create({ data: { name: 'narrow', keyPrefix: g.prefix, keyHash: g.hash, scopes: ['rfq.read'] } });
      narrowKey = g.key;
      const o = generateApiKey();
      await prisma().integrationClient.create({ data: { name: 'other', keyPrefix: o.prefix, keyHash: o.hash, scopes: ['catalog.match', 'rfq.read', 'rfq.draft', 'link.manage'], rateLimitPerMin: 3 } });
      otherKey = o.key;
      const f = generateApiKey();
      await prisma().integrationClient.create({ data: { name: 'foreign', keyPrefix: f.prefix, keyHash: f.hash, scopes: ['rfq.read'] } });
      foreignKey = f.key;
    });

    it('rejects an unsafe-looking webhook url', async () => {
      await api().post(`${P}/superadmin/integration/clients`).set(auth(superAdmin)).send({ name: 'bad', scopes: ['rfq.read'], webhookUrl: 'ftp://x' }).expect(400);
    });
  });

  describe('authentication, scopes, rate limit, audit', () => {
    const body = { lines: [{ partNumber: 'KM510042' }] };

    it('401 without a key, with garbage, with a user JWT, and for a disabled key', async () => {
      await api().post(`${P}/integration/catalog/match`).send(body).expect(401);
      await api().post(`${P}/integration/catalog/match`).set(bearer('mtr_notarealkeynotarealkeynotarealkey')).send(body).expect(401);
      await api().post(`${P}/integration/catalog/match`).set(auth(superAdmin)).send(body).expect(401);
      await prisma().integrationClient.update({ where: { id: clientId }, data: { isActive: false } });
      await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send(body).expect(401);
      await prisma().integrationClient.update({ where: { id: clientId }, data: { isActive: true } });
    });

    it('403 when the key lacks the scope', async () => {
      const res = await api().post(`${P}/integration/catalog/match`).set(bearer(narrowKey)).send(body).expect(403);
      expect(res.body.code).toBe('INSUFFICIENT_SCOPE');
    });

    it('a user JWT route still refuses an integration key (guards are separate)', async () => {
      await api().get(`${P}/account/linked-apps`).set(bearer(apiKey)).expect(401);
    });

    it('429 past the per-client rate limit', async () => {
      for (let i = 0; i < 3; i++) await api().post(`${P}/integration/catalog/match`).set(bearer(otherKey)).send(body).expect(200);
      const res = await api().post(`${P}/integration/catalog/match`).set(bearer(otherKey)).send(body).expect(429);
      expect(res.headers['retry-after']).toBeDefined();
    });

    it('audits every call, including the refused ones', async () => {
      await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send(body).expect(200);
      const rows = await prisma().integrationAuditLog.findMany();
      expect(rows.some((r) => r.outcome === 401)).toBe(true);
      expect(rows.some((r) => r.outcome === 403 && r.clientId)).toBe(true);
      expect(rows.some((r) => r.outcome === 429)).toBe(true);
      expect(rows.some((r) => r.outcome === 0 && r.clientId === clientId)).toBe(true);
      expect(JSON.stringify(rows)).not.toContain(apiKey);
    });
  });

  describe('POST catalog/match', () => {
    it('matches an exact MPN in any spelling (and an OEM number) with high confidence; hidden items are never returned', async () => {
      const res = await api()
        .post(`${P}/integration/catalog/match`)
        .set(bearer(apiKey))
        .send({ lines: [{ ref: 'a', partNumber: 'km 51-0042' }, { ref: 'b', partNumber: 'oem77x', brand: 'Otis' }, { ref: 'c', partNumber: 'كم-٥١' }] })
        .expect(200);
      const [a, b, c] = res.body.results;
      expect(a.ref).toBe('a');
      expect(a.matches).toHaveLength(1);
      expect(a.matches[0]).toMatchObject({ itemId: itemMpnId, reason: 'MPN_EXACT' });
      expect(a.matches[0].confidence).toBeGreaterThanOrEqual(0.9);
      expect(b.matches[0]).toMatchObject({ itemId: itemMpnId, reason: 'OEM_EXACT' });
      expect(c.matches).toEqual([]);
    });

    it('a contradicting brand lowers the confidence', async () => {
      const res = await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [{ partNumber: 'KM510042', brand: 'Schindler' }] }).expect(200);
      expect(res.body.results[0].matches[0].confidence).toBeLessThan(0.9);
    });

    it('falls back to the Arabic fuzzy name search with lower confidence', async () => {
      const res = await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [{ name: 'قلون باب' }, { name: 'ماتور باب' }] }).expect(200);
      const [lock, motor] = res.body.results;
      expect(lock.matches[0].reason).toBe('NAME_FUZZY');
      expect(lock.matches[0].confidence).toBeLessThanOrEqual(0.7);
      expect(motor.matches.some((m: any) => m.itemId === itemMpnId && m.reason === 'NAME_FUZZY')).toBe(true);
    });

    it('never exposes supplier, price or cost fields', async () => {
      const res = await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [{ partNumber: 'KM510042' }] }).expect(200);
      const text = JSON.stringify(res.body).toLowerCase();
      for (const word of ['supplier', 'trader', 'cost', 'margin', 'price', 'stock']) expect(text).not.toContain(word);
    });

    it('validates the batch', async () => {
      await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [] }).expect(400);
      await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [{ name: 'x' }], extra: 1 }).expect(400);
    });
  });

  describe('admin item form: part identity', () => {
    it('stores mpn/oem and the normalised search key; the admin search finds any spelling', async () => {
      const item = await prisma().item.findUnique({ where: { id: itemMpnId } });
      await api().patch(`${P}/items/${itemMpnId}`).set(auth(plainAdmin)).send({ mpn: 'ab-12 .9', oemPartNumbers: ['ZZ 900', 'zz-900'] }).expect(200);
      const after = await prisma().item.findUnique({ where: { id: itemMpnId } });
      expect(after!.mpn).toBe('ab-12 .9');
      expect(after!.oemPartNumbers).toEqual(['ZZ 900']);
      expect(after!.partSearchKey).toBe('|AB129|ZZ900|');
      const res = await api().get(`${P}/items/search`).query({ search: 'zz.900' }).set(auth(plainAdmin)).expect(200);
      expect(res.body.data.map((i: any) => i.id)).toContain(itemMpnId);
      expect(item!.id).toBe(itemMpnId);
      // restore for later tests
      await api().patch(`${P}/items/${itemMpnId}`).set(auth(plainAdmin)).send({ mpn: 'KM-51 0042', oemPartNumbers: ['OEM-77X'] }).expect(200);
    });
  });

  describe('account link (OTP to the verified phone, no enumeration)', () => {
    const body = (phone: string) => ({ phone, externalTenantId: TENANT, externalUserId: EXT_USER });
    const setCode = async (phone: string, code: string) => {
      for (let i = 0; i < 40; i++) {
        const row = await prisma().phoneOtp.findFirst({ where: { phone, consumedAt: null }, orderBy: { createdAt: 'desc' } });
        if (row) {
          await prisma().phoneOtp.update({ where: { id: row.id }, data: { codeHash: hashOtp(phone, code) } });
          return true;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    };

    it('answers identically for a known and an unknown phone; only the known one gets a challenge', async () => {
      const known = await api().post(`${P}/integration/link/start`).set(bearer(apiKey)).send(body(PHONE)).expect(200);
      const unknown = await api().post(`${P}/integration/link/start`).set(bearer(apiKey)).send(body('+201099999999')).expect(200);
      expect(known.body).toEqual(LINK_START_RESPONSE);
      expect(unknown.body).toEqual(known.body);
      expect(await prisma().integrationLinkChallenge.count({ where: { phone: PHONE } })).toBe(1);
      expect(await prisma().integrationLinkChallenge.count({ where: { phone: '+201099999999' } })).toBe(0);
    });

    it('confirm fails the same way for a wrong code and for a number that never started', async () => {
      expect(await setCode(PHONE, '123456')).toBe(true);
      const wrong = await api().post(`${P}/integration/link/confirm`).set(bearer(apiKey)).send({ ...body(PHONE), code: '000000' }).expect(401);
      const never = await api().post(`${P}/integration/link/confirm`).set(bearer(apiKey)).send({ ...body('+201099999999'), code: '123456' }).expect(401);
      expect(wrong.body.code).toBe('LINK_CODE_INVALID');
      expect(never.body.code).toBe('LINK_CODE_INVALID');
      expect(await prisma().externalAccountLink.count()).toBe(0);
    });

    it('a challenge started by one client cannot be confirmed by another', async () => {
      await api().post(`${P}/integration/link/confirm`).set(bearer(narrowKey)).send({ ...body(PHONE), code: '123456' }).expect(403);
    });

    it('the right code links the account; the owner sees it and can revoke it', async () => {
      const res = await api().post(`${P}/integration/link/confirm`).set(bearer(apiKey)).send({ ...body(PHONE), code: '123456' }).expect(200);
      expect(res.body).toMatchObject({ linked: true, phoneLast4: '5678' });
      expect(JSON.stringify(res.body)).not.toContain(buyer.id);
      // the code is spent
      await api().post(`${P}/integration/link/confirm`).set(bearer(apiKey)).send({ ...body(PHONE), code: '123456' }).expect(401);

      const mine = await api().get(`${P}/account/linked-apps`).set(auth(buyer)).expect(200);
      expect(mine.body).toHaveLength(1);
      expect(mine.body[0].appName).toBe('ERP test');
    });
  });

  describe('RFQ drafts', () => {
    const draft = (over: Record<string, unknown> = {}) => ({
      externalTenantId: TENANT,
      externalUserId: EXT_USER,
      externalRef: 'pr_100',
      countryCode: 'EG',
      city: 'Cairo',
      notes: 'Urgent, site visit tomorrow',
      lines: [{ name: 'ماتور باب', quantity: 2, partNumber: 'KM-51 0042', brand: 'Otis' }, { name: 'كالون', quantity: 1 }],
      ...over,
    });

    it('refuses an external user that never linked', async () => {
      const res = await api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send(draft({ externalUserId: 'stranger', externalRef: 'pr_x' })).expect(403);
      expect(res.body.code).toBe('ACCOUNT_NOT_LINKED');
    });

    it('creates a DRAFT for the linked buyer, nothing is sent to traders', async () => {
      const res = await api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send(draft()).expect(200);
      draftId = res.body.id;
      expect(res.body).toMatchObject({ status: 'DRAFT', externalRef: 'pr_100', idempotentReplay: false });
      expect(res.body.publishUrl).toContain(draftId);
      const row = await prisma().partRequest.findUnique({ where: { id: draftId }, include: { integrationOrigin: true } });
      expect(row!.userId).toBe(buyer.id);
      expect(row!.status).toBe('DRAFT');
      expect(row!.lineCount).toBe(2);
      expect(row!.integrationOrigin).toMatchObject({ clientId, externalRef: 'pr_100', externalTenantId: TENANT });
      expect(await prisma().partRequestDispatch.count({ where: { requestId: draftId } })).toBe(0);
      expect(await prisma().integrationOutbox.count()).toBe(0);
    });

    it('is idempotent on (client, externalRef): same draft back, no second row', async () => {
      const again = await api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send(draft()).expect(200);
      expect(again.body).toMatchObject({ id: draftId, idempotentReplay: true });
      const parallel = await Promise.all([1, 2, 3].map(() => api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send(draft({ externalRef: 'pr_200' }))));
      expect(new Set(parallel.map((r) => r.body.id)).size).toBe(1);
      expect(await prisma().integrationRfqOrigin.count({ where: { clientId } })).toBe(2);
      expect(await prisma().partRequest.count({ where: { userId: buyer.id } })).toBe(2);
    });

    it('only the originating client reads it, and a draft shows no offers', async () => {
      const mine = await api().get(`${P}/integration/rfq-drafts/${draftId}`).set(bearer(apiKey)).expect(200);
      expect(mine.body).toMatchObject({ id: draftId, status: 'DRAFT', externalRef: 'pr_100', offers: { count: 0, minTotal: null, maxTotal: null } });
      await api().get(`${P}/integration/rfq-drafts/${draftId}`).set(bearer(foreignKey)).expect(404);
    });

    it('the buyer sees the draft and can publish it exactly once; rfq.published is queued in the same step', async () => {
      const view = await api().get(`${P}/market/requests/${draftId}`).set(auth(buyer)).expect(200);
      expect(view.body).toMatchObject({ status: 'DRAFT', canPublish: true });
      await api().post(`${P}/market/requests/${draftId}/publish`).set(auth(trader)).expect(404);
      // The trader follows the category BEFORE the buyer publishes, so the fan-out reaches them.
      await api().put(`${P}/trader/market/categories`).set(auth(trader)).send({ categoryIds: [categoryParentId] }).expect(200);
      const pub = await api().post(`${P}/market/requests/${draftId}/publish`).set(auth(buyer)).expect(200);
      expect(pub.body.status).toBe('OPEN');
      await api().post(`${P}/market/requests/${draftId}/publish`).set(auth(buyer)).expect(409);
      const events = await prisma().integrationOutbox.findMany({ where: { subjectId: draftId } });
      expect(events.map((e) => e.eventType)).toEqual(['rfq.published']);
      expect(events[0].status).toBe('PENDING');
    });
  });

  describe('outbox: events written with the domain change, delivered signed', () => {
    it('an offer on the published request queues rfq.offer_received without any trader identity', async () => {
      const dispatched = await prisma().partRequestDispatch.findFirst({ where: { requestId: draftId } });
      expect(dispatched).not.toBeNull();
      const t = await prisma().traderProfile.findUnique({ where: { id: dispatched!.traderId } });
      const traderUser = await prisma().user.findUnique({ where: { id: t!.userId } });
      const jwt = require('@nestjs/jwt');
      const token = new jwt.JwtService({ secret: require('../../src/common/config/jwt.config').getJwtSecret() }).sign({ sub: traderUser!.id, email: traderUser!.email, role: traderUser!.role }, { expiresIn: '1h' });
      await api().put(`${P}/trader/market/requests/${draftId}/offer`).set({ Authorization: `Bearer ${token}` }).send({ lines: [{ line: 1, unitPrice: 500 }, { line: 2, unitPrice: 120 }] }).expect(200);

      const ev = await prisma().integrationOutbox.findFirst({ where: { subjectId: draftId, eventType: 'rfq.offer_received' } });
      expect(ev).not.toBeNull();
      const env = ev!.payload as any;
      expect(env).toMatchObject({ type: 'rfq.offer_received', version: 1, tenantId: TENANT, subject: { type: 'rfq', id: draftId, externalRef: 'pr_100' } });
      expect(env.data.total).toBe(1120);
      expect(env.data.coverage).toEqual({ priced: 2, of: 2, full: true });
      const text = JSON.stringify(env).toLowerCase();
      for (const word of ['companyname', 'traderid', 'phone', 'cost', 'margin']) expect(text).not.toContain(word);
    });

    it('GET rfq-drafts/:id summarises offers and hides the trader until the buyer revealed it', async () => {
      const before = await api().get(`${P}/integration/rfq-drafts/${draftId}`).set(bearer(apiKey)).expect(200);
      expect(before.body.offers).toMatchObject({ count: 1, minTotal: 1120, maxTotal: 1120 });
      expect(before.body.offers.items[0]).toMatchObject({ contactRevealed: false, contact: null });
      const offer = await prisma().partOffer.findFirst({ where: { requestId: draftId } });
      await api().post(`${P}/market/offers/${offer!.id}/contact`).set(auth(buyer)).expect(200);
      const after = await api().get(`${P}/integration/rfq-drafts/${draftId}`).set(bearer(apiKey)).expect(200);
      expect(after.body.offers.items[0].contactRevealed).toBe(true);
      expect(after.body.offers.items[0].contact.companyName).toBeTruthy();
    });

    it('a confirmed deal and a close queue deal.confirmed / rfq.closed', async () => {
      const offer = await prisma().partOffer.findFirst({ where: { requestId: draftId } });
      await api().post(`${P}/market/requests/${draftId}/deal`).set(auth(buyer)).send({ outcome: 'BOUGHT', traderId: offer!.traderId, amount: 1100 }).expect(200);
      await api().post(`${P}/market/requests/${draftId}/close`).set(auth(buyer)).expect(200);
      const types = (await prisma().integrationOutbox.findMany({ where: { subjectId: draftId } })).map((e) => e.eventType).sort();
      expect(types).toEqual(['deal.confirmed', 'rfq.closed', 'rfq.offer_received', 'rfq.published']);
      const deal = (await prisma().integrationOutbox.findFirst({ where: { eventType: 'deal.confirmed' } }))!.payload as any;
      expect(JSON.stringify(deal)).not.toContain(offer!.traderId);
      expect(deal.data).toMatchObject({ outcome: 'BOUGHT', amount: 1100 });
    });

    it('delivers every event with a verifiable HMAC signature and marks it delivered', async () => {
      const worker = app.get(IntegrationOutboxWorker);
      received.length = 0;
      receiverStatus = 200;
      const n = await worker.deliverDue();
      expect(n).toBe(4);
      expect(received).toHaveLength(4);
      const secret = deriveWebhookSecret(clientId, 1);
      for (const r of received) {
        expect(r.headers['x-montra-signature']).toMatch(/^v1=[0-9a-f]{64}$/);
        expect(verifyWebhook(secret, { timestamp: r.headers['x-montra-timestamp'] as string, signature: r.headers['x-montra-signature'] as string }, r.body)).toBe(true);
        expect(verifyWebhook('whsec_wrong', { timestamp: r.headers['x-montra-timestamp'] as string, signature: r.headers['x-montra-signature'] as string }, r.body)).toBe(false);
        expect(JSON.parse(r.body).id).toBe(r.headers['x-montra-event-id']);
      }
      expect(await prisma().integrationOutbox.count({ where: { status: 'DELIVERED' } })).toBe(4);
      expect(await worker.deliverDue()).toBe(0);
    });

    it('retries with backoff on failure and dead-letters after the last attempt; an admin can re-queue it', async () => {
      const row = await prisma().integrationOutbox.create({
        data: { clientId, eventId: '11111111-1111-4111-8111-111111111111', eventType: 'rfq.closed', subjectType: 'rfq', subjectId: draftId, payload: { id: '11111111-1111-4111-8111-111111111111', type: 'rfq.closed' } },
      });
      const worker = app.get(IntegrationOutboxWorker);
      receiverStatus = 500;
      let now = new Date();
      for (let i = 1; i < MAX_ATTEMPTS; i++) {
        await worker.deliverDue(now);
        const r = await prisma().integrationOutbox.findUnique({ where: { id: row.id } });
        expect(r).toMatchObject({ status: 'PENDING', attempts: i, lastStatusCode: 500 });
        expect(r!.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
        now = new Date(r!.nextAttemptAt.getTime() + 1000);
      }
      await worker.deliverDue(now);
      expect(await prisma().integrationOutbox.findUnique({ where: { id: row.id } })).toMatchObject({ status: 'DEAD', attempts: MAX_ATTEMPTS });
      expect(await worker.deliverDue(new Date(now.getTime() + 7 * 86_400_000))).toBe(0);

      const list = await api().get(`${P}/superadmin/integration/deliveries`).query({ status: 'DEAD' }).set(auth(superAdmin)).expect(200);
      expect(list.body.items.map((i: any) => i.id)).toContain(row.id);
      receiverStatus = 200;
      await api().post(`${P}/superadmin/integration/deliveries/${row.id}/retry`).set(auth(superAdmin)).expect(200);
      await worker.deliverDue();
      expect((await prisma().integrationOutbox.findUnique({ where: { id: row.id } }))!.status).toBe('DELIVERED');
    });

    it('events are only written for a client that is active and has a webhook', async () => {
      await prisma().integrationClient.update({ where: { id: clientId }, data: { webhookUrl: null } });
      const before = await prisma().integrationOutbox.count();
      const res = await api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send({ externalTenantId: TENANT, externalUserId: EXT_USER, externalRef: 'pr_300', countryCode: 'EG', lines: [{ name: 'x قطعة' }] }).expect(200);
      await api().post(`${P}/market/requests/${res.body.id}/cancel`).set(auth(buyer)).expect(200);
      expect(await prisma().integrationOutbox.count()).toBe(before);
    });
  });

  describe('revoking the link', () => {
    it('after the owner revokes, the client can no longer open drafts or read; the owner still can', async () => {
      const mine = await api().get(`${P}/account/linked-apps`).set(auth(buyer)).expect(200);
      await api().delete(`${P}/account/linked-apps/${mine.body[0].id}`).set(auth(buyer)).expect(200);
      expect((await api().get(`${P}/account/linked-apps`).set(auth(buyer)).expect(200)).body).toEqual([]);
      const res = await api().post(`${P}/integration/rfq-drafts`).set(bearer(apiKey)).send({ externalTenantId: TENANT, externalUserId: EXT_USER, externalRef: 'pr_400', countryCode: 'EG', lines: [{ name: 'x قطعة' }] }).expect(403);
      expect(res.body.code).toBe('ACCOUNT_NOT_LINKED');
    });

    it('rotating the key kills the old one', async () => {
      const res = await api().post(`${P}/superadmin/integration/clients/${clientId}/rotate-key`).set(auth(superAdmin)).expect(200);
      await api().post(`${P}/integration/catalog/match`).set(bearer(apiKey)).send({ lines: [{ name: 'باب' }] }).expect(401);
      await api().post(`${P}/integration/catalog/match`).set(bearer(res.body.apiKey)).send({ lines: [{ name: 'باب' }] }).expect(200);
    });
  });
});
