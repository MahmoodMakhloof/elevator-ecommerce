import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { io as connect, Socket } from 'socket.io-client';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { MARKET_CHAT_SOCKET_PATH } from '../../src/market-chat/market-chat.gateway';

const P = '/api/v1';
const days = (n: number) => new Date(Date.now() - n * 86_400_000);
// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/**
 * Managed market (docs/OPEN_MARKET.md «وضع السوق»), PR 1/2, against a real MySQL and a real socket.io server:
 * OPEN stays the default and unchanged; MANAGED shows trader offers anonymously («تاجر #N»), refuses the
 * contact reveal and moves the conversation into a chat that masks numbers, links and e-mails.
 */
describe('Managed market: mode, anonymity, chat, masking (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let stranger: TestActor;
  let trader: TestActor;
  let trader2: TestActor;
  let url: string;
  let categoryId: string;
  const http = () => request(app.getHttpServer());
  const sockets: Socket[] = [];

  const settings = (body: Record<string, unknown>) => http().patch(`${P}/admin/market/settings`).set(auth(admin)).send(body);
  const setMode = (mode: Record<string, string>) => settings({ mode });
  const post = (who: TestActor, over: Record<string, unknown> = {}) =>
    http()
      .post(`${P}/market/requests`)
      .set(auth(who))
      .send({ title: 'ماكينة مونتناري 10 حصان', description: 'مطلوب ماكينة جديدة', countryCode: 'EG', categoryId, ...over });
  const offer = (who: TestActor, requestId: string, price: number, over: Record<string, unknown> = {}) =>
    http().put(`${P}/trader/market/requests/${requestId}/offer`).set(auth(who)).send({ options: [{ label: '', price }], deliveryDays: 2, note: 'متوفر', ...over });

  /** Everything a customer must never learn about a trader. */
  const secretsOf = (t: TestActor, phone: string) => [t.traderProfileId!, t.id, t.email, phone, phone.replace(/^0/, '+20'), `شركة النور ${phone}`, `slug-${phone}`];
  const assertNoLeak = (body: unknown, secrets: string[]) => {
    const raw = JSON.stringify(body);
    for (const s of secrets) expect(raw).not.toContain(s);
    expect(raw).not.toMatch(/costAmount|marginAmount|sellAmount|createdByAdminId|companySlug|companyName|whatsappPhone/);
  };

  const wait = (socket: Socket, event: string, ms = 4000) =>
    new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
      socket.once(event, (data) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
  const open = (opts: Record<string, any>) => {
    const s = connect(url, { path: MARKET_CHAT_SOCKET_PATH, transports: ['websocket'], reconnection: false, forceNew: true, ...opts });
    sockets.push(s);
    return s;
  };
  const connected = (s: Socket) => new Promise<void>((resolve, reject) => { s.once('connect', () => resolve()); s.once('connect_error', (e) => reject(e)); });
  const ack = (s: Socket, event: string, body: unknown) => new Promise<any>((resolve) => s.emit(event, body, resolve));

  const corsBefore = process.env.CORS_ORIGINS;
  beforeAll(async () => {
    // A browser cookie on the socket handshake needs an explicit allowed Origin (never "*").
    process.env.CORS_ORIGINS = 'http://localhost:3000,http://localhost:3002';
    app = await createTestApp();
    await app.listen(0);
    url = await app.getUrl().then((u) => u.replace('[::1]', '127.0.0.1'));
    prisma = getPrisma(app);
    await truncateAll(prisma);
    categoryId = (await prisma.category.create({ data: { name: 'Machines', nameAr: 'ماكينات', slug: `machines-${process.pid}-${Date.now()}` } })).id;
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER', { createdAt: days(30) });
    stranger = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    for (const [t, phone] of [[trader, '01012345678'], [trader2, '01099887766']] as const) {
      await prisma.traderProfile.update({ where: { id: t.traderProfileId! }, data: { phone, whatsappPhone: phone, companyName: `شركة النور ${phone}`, companySlug: `slug-${phone}` } });
      await http().put(`${P}/trader/market/categories`).set(auth(t)).send({ categoryIds: [categoryId] }).expect(200);
    }
  });

  afterAll(async () => {
    for (const s of sockets) s.close();
    if (corsBefore === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = corsBefore;
    await app.close();
  });

  describe('OPEN is the default and unchanged', () => {
    it('stamps OPEN, shows the trader, the contact reveal works, there is no chat', async () => {
      const res = await post(customer).expect(201);
      const requestId = res.body.id;
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: requestId } })).mode).toBe('OPEN');
      const offerId = (await offer(trader, requestId, 1000).expect(200)).body.id;
      expect(await prisma.marketThread.count({ where: { requestId } })).toBe(0);

      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(view.body.managed).toBeUndefined();
      expect(view.body.offers[0].trader.id).toBe(trader.traderProfileId);
      expect(Number(view.body.offers[0].minPrice)).toBe(1000);
      const contact = await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(200);
      expect(contact.body.phone).toBe('+201012345678');
      // OPEN requests have no chat.
      const t = await http().post(`${P}/market/chat/offers/${offerId}/thread`).set(auth(customer));
      expect(t.status).toBe(409);
      expect(t.body.code).toBe('CHAT_NOT_MANAGED');
    });
  });

  describe('the switch', () => {
    it('is instant, shows state and counts, and can be flipped back', async () => {
      const before = await http().get(`${P}/admin/market-chat/summary?countryCode=EG`).set(auth(admin)).expect(200);
      expect(before.body).toMatchObject({ mode: 'OPEN', chatEnabled: true, openRequests: { OPEN: 1, MANAGED: 0 } });
      const ok = await setMode({ EG: 'MANAGED' }).expect(200);
      expect(ok.body.mode).toEqual({ EG: 'MANAGED' });
      expect((await http().get(`${P}/admin/market-chat/summary?countryCode=EG`).set(auth(admin)).expect(200)).body.mode).toBe('MANAGED');
    });
  });

  describe('MANAGED: the customer never sees the trader', () => {
    let requestId: string;
    let offerId: string;
    let offer2Id: string;

    it('stamps MANAGED; the trader keeps seeing the customer anonymously; contact typed in an offer is masked and recorded', async () => {
      const res = await post(customer).expect(201);
      requestId = res.body.id;
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: requestId } })).mode).toBe('MANAGED');

      const r1 = await offer(trader, requestId, 1000, { note: 'كلمني واتساب 01012345678 او trader@mail.com', origin: 'تركي', warrantyMonths: 12 }).expect(200);
      offerId = r1.body.id;
      // The trader reads back their own text as typed.
      expect(r1.body.note).toContain('01012345678');
      offer2Id = (await offer(trader2, requestId, 900, { note: 'تسليم سريع' }).expect(200)).body.id;

      const detail = await http().get(`${P}/trader/market/requests/${requestId}`).set(auth(trader)).expect(200);
      expect(detail.body).toMatchObject({ mode: 'MANAGED', managed: true, chatOpen: true });
      expect(detail.body.thread.id).toBeTruthy();
      expect(JSON.stringify(detail.body)).not.toContain(customer.email);

      // contact kinds typed into the offer were recorded against the TRADER, not the customer
      const attempts = await prisma.marketMaskAttempt.findMany({ where: { userId: trader.id } });
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({ source: 'OFFER', role: 'TRADER' });
    });

    it('customer payload: anonymous labels, content visible, masked text, deep leak scan', async () => {
      const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(view.body).toMatchObject({ mode: 'MANAGED', managed: true, chatOpen: true });
      const byNo = (n: number) => view.body.offers.find((o: any) => o.anonymousNo === n);
      expect(byNo(1).anonymousLabel).toBe('تاجر #1');
      expect(byNo(2).anonymousLabel).toBe('تاجر #2');
      expect(byNo(1).id).toBe(offerId);
      expect(Number(byNo(1).minPrice)).toBe(1000);
      expect(byNo(1).deliveryDays).toBe(2);
      expect(byNo(1).warrantyMonths).toBe(12);
      expect(byNo(1).origin).toBe('تركي');
      expect(byNo(1).verified).toBe(true);
      expect(byNo(1).note).not.toMatch(/0101|mail\.com/);
      expect(byNo(1).note).toContain('[محجوب]');
      expect(byNo(1).thread.id).toBeTruthy();
      expect(byNo(1).contact).toBeNull();
      assertNoLeak(view.body, [...secretsOf(trader, '01012345678'), ...secretsOf(trader2, '01099887766')]);
      expect(Object.keys(byNo(1))).not.toEqual(expect.arrayContaining(['trader', 'traderId', 'attachment']));

      // the list endpoints carry no trader either
      assertNoLeak((await http().get(`${P}/market/requests`).set(auth(customer)).expect(200)).body, secretsOf(trader, '01012345678'));
    });

    it('refuses the contact reveal', async () => {
      const res = await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer));
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('MANAGED_NO_CONTACT');
      assertNoLeak(res.body, secretsOf(trader, '01012345678'));
    });

    it('notifications to the customer name «تاجر #N», never the trader', async () => {
      // a price change after the customer saw the offer
      await offer(trader, requestId, 950, { note: 'تمام' }).expect(200);
      const rows = await prisma.notification.findMany({ where: { userId: customer.id } });
      expect(rows.length).toBeGreaterThan(0);
      assertNoLeak(rows, [...secretsOf(trader, '01012345678'), ...secretsOf(trader2, '01099887766')]);
      expect(rows.some((r) => /تاجر #1/.test(r.title + r.message))).toBe(true);
    });

    it('a mode switch mid-flight keeps the request in its own mode; new requests take the new mode', async () => {
      await setMode({}).expect(200);
      const open = await post(customer).expect(201);
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: open.body.id } })).mode).toBe('OPEN');
      const still = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
      expect(still.body.mode).toBe('MANAGED');
      assertNoLeak(still.body, secretsOf(trader, '01012345678'));
      await http().post(`${P}/market/offers/${offerId}/contact`).set(auth(customer)).expect(409);
      // a draft takes the mode in force when it is published
      await setMode({ EG: 'MANAGED' }).expect(200);
      const m = await post(customer).expect(201);
      expect((await prisma.partRequest.findUniqueOrThrow({ where: { id: m.body.id } })).mode).toBe('MANAGED');
    });

    describe('chat over REST', () => {
      let threadId: string;

      it('the customer opens the chat from an offer; the counterpart is the anonymous label', async () => {
        const t = await http().post(`${P}/market/chat/offers/${offerId}/thread`).set(auth(customer)).expect(200);
        threadId = t.body.id;
        expect(t.body).toMatchObject({ side: 'CUSTOMER', counterpart: 'تاجر #1', chatOpen: true });
        assertNoLeak(t.body, secretsOf(trader, '01012345678'));
        const again = await http().post(`${P}/market/chat/offers/${offerId}/thread`).set(auth(customer)).expect(200);
        expect(again.body.id).toBe(threadId);
        expect(await prisma.marketThread.count({ where: { requestId, traderId: trader.traderProfileId! } })).toBe(1);
        const asTrader = await http().get(`${P}/market/chat/threads/${threadId}`).set(auth(trader)).expect(200);
        expect(asTrader.body).toMatchObject({ side: 'TRADER', counterpart: 'العميل' });
        assertNoLeak(asTrader.body, [customer.email, customer.id]);
        // someone else's offer
        await http().post(`${P}/market/chat/offers/${offerId}/thread`).set(auth(stranger)).expect(404);
      });

      it('auth: a third party gets 404 everywhere, an admin reads but cannot write', async () => {
        for (const who of [stranger, trader2]) {
          await http().get(`${P}/market/chat/threads/${threadId}`).set(auth(who)).expect(404);
          await http().get(`${P}/market/chat/threads/${threadId}/messages`).set(auth(who)).expect(404);
          await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(who)).send({ text: 'hi' }).expect(404);
          await http().post(`${P}/market/chat/threads/${threadId}/read`).set(auth(who)).expect(404);
        }
        await http().get(`${P}/market/chat/threads/${threadId}/messages`).expect(401);
        // the admin API is read-only
        await http().get(`${P}/admin/market-chat/threads/${threadId}/messages`).set(auth(admin)).expect(200);
        await http().get(`${P}/admin/market-chat/threads/${threadId}/messages`).set(auth(customer)).expect(403);
        await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(admin)).send({ text: 'x' }).expect(403);
      });

      it('send, history, pagination, unread counts and read receipts', async () => {
        const m1 = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(customer)).send({ text: 'السعر ده نهائي؟' }).expect(201);
        expect(m1.body.message).toMatchObject({ senderRole: 'CUSTOMER', body: 'السعر ده نهائي؟', masked: false });
        expect(JSON.stringify(m1.body)).not.toContain(customer.id);
        await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ text: 'ايوه نهائي' }).expect(201);
        await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ text: 'والتوصيل مجاني' }).expect(201);

        const unread = await http().get(`${P}/market/chat/unread`).set(auth(customer)).expect(200);
        expect(unread.body.customer).toBe(2);
        const inbox = await http().get(`${P}/market/chat/threads?side=customer`).set(auth(customer)).expect(200);
        expect(inbox.body.items[0]).toMatchObject({ id: threadId, unread: 2, counterpart: 'تاجر #1', lastMessagePreview: 'والتوصيل مجاني' });
        assertNoLeak(inbox.body, secretsOf(trader, '01012345678'));

        const page1 = await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=2`).set(auth(customer)).expect(200);
        expect(page1.body.items.map((m: any) => m.body)).toEqual(['ايوه نهائي', 'والتوصيل مجاني']);
        expect(page1.body.hasMore).toBe(true);
        const page2 = await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=2&before=${page1.body.nextBefore}`).set(auth(customer)).expect(200);
        expect(page2.body.items.map((m: any) => m.body)).toEqual(['السعر ده نهائي؟']);
        expect(page2.body.hasMore).toBe(false);
        assertNoLeak([page1.body, page2.body], [...secretsOf(trader, '01012345678'), trader.id]);

        await http().post(`${P}/market/chat/threads/${threadId}/read`).set(auth(customer)).expect(200);
        expect((await http().get(`${P}/market/chat/unread`).set(auth(customer)).expect(200)).body.customer).toBe(0);
        // the trader answered after the customer's message, which counts as having read it
        expect((await http().get(`${P}/market/chat/unread`).set(auth(trader)).expect(200)).body.trader).toBe(0);
      });

      it('masks numbers, links, e-mails, handles and spelled numbers; keeps the original for the admin only; records attempts', async () => {
        const texts = [
          'كلمني على 01012345678',
          'رقمي ٠١٠١٢٣٤٥٦٧٨ واتساب',
          'صفر واحد صفر واحد اتنين تلاتة اربعة خمسة ستة سبعة تمانية',
          'https://wa.me/201012345678 او t.me/ahmed او ahmed@mail.com او @ahmed_parts',
        ];
        for (const text of texts) {
          const res = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ text }).expect(201);
          expect(res.body.masked).toBe(true);
          expect(res.body.message.body).toContain('[محجوب]');
          expect(res.body.message.body).not.toMatch(/0101|٠١٠١|mail\.com|wa\.me|t\.me|ahmed|اربعة/);
          expect(JSON.stringify(res.body)).not.toContain('rawBody');
          // the customer reads the same masked text
          const hist = await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=10`).set(auth(customer)).expect(200);
          expect(JSON.stringify(hist.body)).not.toMatch(/01012345678|ahmed_parts/);
        }
        // prices, quantities and part numbers pass
        const fine = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ text: 'السعر 4500 جنيه لـ 3 قطع XAA26800' }).expect(201);
        expect(fine.body.masked).toBe(false);
        expect(fine.body.message.body).toBe('السعر 4500 جنيه لـ 3 قطع XAA26800');

        // the admin reads the original and who typed it
        const adminView = await http().get(`${P}/admin/market-chat/threads/${threadId}/messages?limit=50`).set(auth(admin)).expect(200);
        const masked = adminView.body.items.filter((m: any) => m.masked);
        expect(masked.length).toBe(4);
        expect(masked.some((m: any) => m.rawBody?.includes('01012345678') && m.senderUserId === trader.id)).toBe(true);

        // 1 (offer note) + 4 (chat) attempts by the trader, flagged at the default threshold of 3
        const flags = await http().get(`${P}/admin/market-chat/flags`).set(auth(admin)).expect(200);
        expect(flags.body.threshold).toBe(3);
        expect(flags.body.items).toHaveLength(1);
        expect(flags.body.items[0]).toMatchObject({ userId: trader.id, role: 'TRADER', attempts: 5 });
        const list = await http().get(`${P}/admin/market-chat/threads?requestId=${requestId}`).set(auth(admin)).expect(200);
        // the offer-note attempt is tied to the thread too
        expect(list.body.items.find((t: any) => t.id === threadId).maskAttempts).toBe(5);
        // the threshold is a setting
        await settings({ chatMaskFlagThreshold: 6 }).expect(200);
        expect((await http().get(`${P}/admin/market-chat/flags`).set(auth(admin)).expect(200)).body.items).toHaveLength(0);
        await settings({ chatMaskFlagThreshold: 3 }).expect(200);
      });

      it('photos: private upload, signed link in the history, never the file name', async () => {
        const up = await http().post(`${P}/market/files/photo`).set(auth(trader)).attach('file', PNG, { filename: 'call-01012345678.png', contentType: 'image/png' }).expect(201);
        const res = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ attachments: [up.body.url] }).expect(201);
        expect(res.body.message.kind).toBe('IMAGE');
        expect(res.body.message.attachments[0].url).toMatch(/\/market\/files\/dl\//);
        expect(JSON.stringify(res.body)).not.toContain('01012345678');
        // somebody else's upload is refused
        const foreign = await http().post(`${P}/market/files/photo`).set(auth(stranger)).attach('file', PNG, { filename: 'x.png', contentType: 'image/png' }).expect(201);
        await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ attachments: [foreign.body.url] }).expect(400);
      });

      it('rate limit per user is a setting', async () => {
        await settings({ chatMessagesPerMinute: 2 }).expect(200);
        // several messages were already sent this minute
        const res = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(trader)).send({ text: 'تاني' });
        expect(res.status).toBe(429);
        expect(res.body.code).toBe('CHAT_RATE_LIMIT');
        await settings({ chatMessagesPerMinute: 120 }).expect(200);
      });

      it('the chat can be switched off from the dashboard', async () => {
        await settings({ chatEnabled: false }).expect(200);
        const res = await http().post(`${P}/market/chat/threads/${threadId}/messages`).set(auth(customer)).send({ text: 'هل متاح؟' });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('CHAT_OFF');
        const view = await http().get(`${P}/market/requests/${requestId}`).set(auth(customer)).expect(200);
        expect(view.body.chatOpen).toBe(false);
        await settings({ chatEnabled: true }).expect(200);
      });

      it('offline recipient gets an in-app notice that names «تاجر #N», not the trader', async () => {
        const rows = await prisma.notification.findMany({ where: { userId: customer.id } });
        expect(rows.some((r) => (r.metadata as any)?.kind === 'CHAT_MESSAGE')).toBe(true);
        assertNoLeak(rows, [...secretsOf(trader, '01012345678'), ...secretsOf(trader2, '01099887766')]);
        const traderRows = await prisma.notification.findMany({ where: { traderId: trader.traderProfileId! } });
        expect(traderRows.some((r) => (r.metadata as any)?.kind === 'CHAT_MESSAGE')).toBe(true);
        assertNoLeak(traderRows, [customer.email, customer.id]);
      });
    });

    describe('chat over the socket', () => {
      let threadId: string;
      beforeAll(async () => {
        await settings({ chatMessagesPerMinute: 120 }).expect(200);
        threadId = (await prisma.marketThread.findFirstOrThrow({ where: { requestId, traderId: trader.traderProfileId! } })).id;
      });

      it('refuses a handshake without a session, with a bad token, and a cookie from a foreign origin', async () => {
        await expect(connected(open({}))).rejects.toThrow(/unauthorized/);
        await expect(connected(open({ auth: { token: 'garbage' } }))).rejects.toThrow(/unauthorized/);
        const cookie = `montra_access_token=${customer.token}`;
        await expect(connected(open({ extraHeaders: { cookie, origin: 'https://evil.example' } }))).rejects.toThrow(/forbidden-origin/);
      });

      it('delivers a message between two clients (app bearer token + web cookie), with ack and read receipts', async () => {
        const cust = open({ auth: { token: customer.token, client: 'customer-app' } });
        const trad = open({ extraHeaders: { cookie: `montra_trader_token=${trader.token}`, origin: 'http://localhost:3000', 'x-montra-app': 'trader' } });
        await Promise.all([connected(cust), connected(trad)]);
        expect((await ack(cust, 'thread:join', { threadId })).ok).toBe(true);
        expect((await ack(trad, 'thread:join', { threadId })).ok).toBe(true);

        const incoming = wait(cust, 'message:new');
        const inbox = wait(cust, 'inbox:update');
        const sent = await ack(trad, 'message:send', { threadId, text: 'تم الشحن 01012345678', clientId: 'c-1' });
        expect(sent).toMatchObject({ ok: true, masked: true, clientId: 'c-1' });
        const got = await incoming;
        expect(got.threadId).toBe(threadId);
        expect(got.message.body).toContain('[محجوب]');
        expect(JSON.stringify(got)).not.toMatch(/01012345678|rawBody/);
        expect((await inbox).unread).toBeGreaterThan(0);

        const read = wait(trad, 'thread:read');
        expect((await ack(cust, 'thread:read', { threadId })).ok).toBe(true);
        expect((await read).side).toBe('CUSTOMER');
        // and back the other way
        const back = wait(trad, 'message:new');
        expect((await ack(cust, 'message:send', { threadId, text: 'تمام شكرا' })).ok).toBe(true);
        expect((await back).message.body).toBe('تمام شكرا');
        // history over REST holds everything the socket carried (the polling fallback)
        const hist = await http().get(`${P}/market/chat/threads/${threadId}/messages?limit=100`).set(auth(customer)).expect(200);
        expect(hist.body.items.some((m: any) => m.body === 'تمام شكرا')).toBe(true);
      });

      it('a third party cannot join the room; an admin can join and listen but not send', async () => {
        const other = open({ auth: { token: stranger.token } });
        await connected(other);
        const joined = await ack(other, 'thread:join', { threadId });
        expect(joined).toMatchObject({ ok: false, code: 'NOT_FOUND' });
        const sent = await ack(other, 'message:send', { threadId, text: 'hello' });
        expect(sent.ok).toBe(false);

        const adm = open({ auth: { token: admin.token } });
        const cust = open({ auth: { token: customer.token } });
        await Promise.all([connected(adm), connected(cust)]);
        expect(await ack(adm, 'thread:join', { threadId })).toMatchObject({ ok: true, side: 'ADMIN' });
        await ack(cust, 'thread:join', { threadId });
        const heard = wait(adm, 'message:new');
        await ack(cust, 'message:send', { threadId, text: 'اسمعني' });
        expect((await heard).message.body).toBe('اسمعني');
        expect(await ack(adm, 'message:send', { threadId, text: 'x' })).toMatchObject({ ok: false, code: 'CHAT_READ_ONLY' });
        // the stranger never heard any of it
        let heardByStranger = false;
        other.on('message:new', () => (heardByStranger = true));
        await new Promise((r) => setTimeout(r, 200));
        expect(heardByStranger).toBe(false);
      });
    });
  });
});
