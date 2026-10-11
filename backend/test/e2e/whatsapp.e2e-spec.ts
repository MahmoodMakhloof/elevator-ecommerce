import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { createHmac } from 'crypto';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';
import { LlmService } from '../../src/chat/llm/llm.service';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { WhatsAppProvider } from '../../src/whatsapp/providers/whatsapp.provider';
import { WhatsAppInboundService } from '../../src/whatsapp/whatsapp-inbound.service';
import { FakeWhatsAppProvider } from '../../src/whatsapp/testing/fake-provider';
import { createActor, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const WA_KEYS = ['WHATSAPP_ENABLED', 'WHATSAPP_WEBHOOK_SECRET', 'WAHA_API_KEY'];

async function boot(overrides: (b: ReturnType<typeof Test.createTestingModule>) => void = () => undefined) {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  overrides(builder);
  const moduleRef = await builder.compile();
  // Same as main.ts: the webhook verifies an HMAC over the raw body.
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  const scheduler = app.get(SchedulerRegistry, { strict: false });
  for (const [, job] of scheduler.getCronJobs()) job.stop();
  for (const name of scheduler.getIntervals()) scheduler.deleteInterval(name);
  return app;
}

const bearer = (a: TestActor) => ({ Authorization: `Bearer ${a.token}` });

describe('WhatsApp (e2e) — dormant by default', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let factory: TestActor;
  let customer: TestActor;
  const saved: Record<string, string | undefined> = {};

  beforeAll(async () => {
    for (const k of WA_KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
    app = await boot();
    await truncateAll(app.get(PrismaService));
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    factory = await createActor(app, 'CABIN_MANUFACTURER');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
    for (const k of WA_KEYS) if (saved[k] !== undefined) process.env[k] = saved[k];
  });

  const http = () => request(app.getHttpServer());

  it('webhook 404s', async () => {
    await http().post(`${P}/whatsapp/webhook`).send({ event: 'message' }).expect(404);
  });

  it('admin status reports enabled:false with the default config', async () => {
    const res = await http().get(`${P}/admin/whatsapp/status`).set(bearer(admin)).expect(200);
    expect(res.body).toMatchObject({
      enabled: false,
      session: { status: 'UNKNOWN', me: null },
      config: { botEnabled: true, notificationsEnabled: true, dailyProactiveCap: 150, maxPerMinute: 8, handoffHours: 12 },
      stats: { sentToday: 0, proactiveToday: 0, queued: 0, failed24h: 0 },
    });
  });

  it('admin endpoints are admin-only', async () => {
    await http().get(`${P}/admin/whatsapp/status`).set(bearer(customer)).expect(403);
    await http().get(`${P}/admin/whatsapp/status`).set(bearer(trader)).expect(403);
    await http().get(`${P}/admin/whatsapp/status`).expect(401);
  });

  it('config patch validates ranges', async () => {
    await http().patch(`${P}/admin/whatsapp/config`).set(bearer(admin)).send({ maxPerMinute: 50 }).expect(400);
    await http().patch(`${P}/admin/whatsapp/config`).set(bearer(admin)).send({ handoffHours: 0 }).expect(400);
    await http().patch(`${P}/admin/whatsapp/config`).set(bearer(admin)).send({ botEnabled: 'maybe' }).expect(400);
    const res = await http()
      .patch(`${P}/admin/whatsapp/config`)
      .set(bearer(admin))
      .send({ maxPerMinute: 5, botEnabled: false })
      .expect(200);
    expect(res.body).toMatchObject({ maxPerMinute: 5, botEnabled: false, dailyProactiveCap: 150 });
    await http().patch(`${P}/admin/whatsapp/config`).set(bearer(admin)).send({ maxPerMinute: 8, botEnabled: true }).expect(200);
  });

  it('connect is refused while disabled', async () => {
    await http().post(`${P}/admin/whatsapp/connect`).set(bearer(admin)).expect(503);
  });

  it('the trader card says unavailable, for suppliers and cabin factories alike', async () => {
    for (const who of [trader, factory]) {
      const res = await http().get(`${P}/trader/whatsapp`).set(bearer(who)).expect(200);
      expect(res.body).toEqual({
        available: false,
        montraNumber: null,
        linked: false,
        phone: null,
        notify: false,
        linkedAt: null,
      });
    }
    await http().get(`${P}/trader/whatsapp`).set(bearer(customer)).expect(403);
  });

  it('link codes and enabling notifications need an available, linked channel', async () => {
    await http().post(`${P}/trader/whatsapp/link-code`).set(bearer(trader)).expect(409);
    await http().patch(`${P}/trader/whatsapp`).set(bearer(trader)).send({ notify: true }).expect(400);
  });
});

describe('WhatsApp (e2e) — enabled with a fake provider', () => {
  const SECRET = 'e2e-webhook-secret';
  const TRADER_CHAT = '201111111111@c.us';
  const CUSTOMER_CHAT = '201222222222@c.us';
  let app: INestApplication;
  let prisma: PrismaService;
  let provider: FakeWhatsAppProvider;
  let admin: TestActor;
  let trader: TestActor;
  const saved: Record<string, string | undefined> = {};
  let seq = 0;
  const llmGenerate = jest.fn().mockResolvedValue({ text: '<b>أهلاً</b> بيك في مونترا' });

  beforeAll(async () => {
    for (const k of WA_KEYS) saved[k] = process.env[k];
    process.env.WHATSAPP_ENABLED = 'true';
    process.env.WHATSAPP_WEBHOOK_SECRET = SECRET;
    provider = new FakeWhatsAppProvider();
    app = await boot((b) => {
      b.overrideProvider(WhatsAppProvider).useValue(provider);
      b.overrideProvider(LlmService).useValue({ generate: llmGenerate });
    });
    prisma = app.get(PrismaService);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
    for (const k of WA_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  const http = () => request(app.getHttpServer());
  const drain = () => app.get(WhatsAppInboundService).drain();

  function signedMessage(from: string, body: string) {
    const payload = JSON.stringify({
      id: `evt-${++seq}`,
      event: 'message',
      session: 'default',
      payload: { id: `false_${from}_${seq}`, timestamp: 1, from, fromMe: false, body, hasMedia: false, _data: {} },
    });
    const sig = createHmac('sha512', SECRET).update(payload).digest('hex');
    return http()
      .post(`${P}/whatsapp/webhook`)
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Hmac', sig)
      .send(payload);
  }

  it('rejects an unsigned webhook', async () => {
    await http().post(`${P}/whatsapp/webhook`).send({ event: 'message' }).expect(401);
  });

  it('a customer message gets an AI reply queued in the outbox', async () => {
    await signedMessage(CUSTOMER_CHAT, 'عايز موتور').expect(200);
    await drain();
    const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: CUSTOMER_CHAT } });
    expect(conv).toMatchObject({ phone: '201222222222', unread: 1, mode: 'BOT' });
    const msgs = await prisma.whatsAppMessage.findMany({ where: { conversationId: conv!.id }, orderBy: { createdAt: 'asc' } });
    expect(msgs.map((m) => [m.direction, m.kind, m.status])).toEqual([
      ['IN', 'CUSTOMER', 'RECEIVED'],
      ['OUT', 'AI', 'QUEUED'],
    ]);
    expect(msgs[1].body).toBe('*أهلاً* بيك في مونترا');
  });

  it('a photo of a part reaches the assistant as an image, and the inbox shows [صورة]', async () => {
    const PHOTO_CHAT = '201444444444@c.us';
    const fileUrl = 'http://localhost:3000/api/files/default/part.jpeg';
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);
    provider.media[fileUrl] = jpeg;
    llmGenerate.mockClear();
    const payload = JSON.stringify({
      event: 'message',
      session: 'default',
      payload: {
        id: `false_${PHOTO_CHAT}_photo`,
        timestamp: 1,
        from: PHOTO_CHAT,
        fromMe: false,
        body: '',
        hasMedia: true,
        media: { url: fileUrl, mimetype: 'image/jpeg', filename: null },
        _data: {},
      },
    });
    const sig = createHmac('sha512', SECRET).update(payload).digest('hex');
    await http()
      .post(`${P}/whatsapp/webhook`)
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Hmac', sig)
      .send(payload)
      .expect(200);
    await drain();

    expect(provider.calls).toContainEqual(['downloadMedia', fileUrl]);
    const sent = JSON.stringify(llmGenerate.mock.calls.map((c) => c[0]));
    expect(sent).toContain(jpeg.toString('base64'));
    expect(sent).toContain('image/jpeg');
    const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: PHOTO_CHAT } });
    const msgs = await prisma.whatsAppMessage.findMany({ where: { conversationId: conv!.id }, orderBy: { createdAt: 'asc' } });
    expect(msgs.map((m) => [m.direction, m.kind, m.body])).toEqual([
      ['IN', 'CUSTOMER', '[صورة]'],
      ['OUT', 'AI', '*أهلاً* بيك في مونترا'],
    ]);
    // The image bytes are never stored, only the file reference on the event.
    const evt = await prisma.whatsAppInboundEvent.findFirst({ where: { chatId: PHOTO_CHAT } });
    expect(JSON.stringify(evt!.payload)).not.toContain(jpeg.toString('base64'));
    expect(evt).toMatchObject({ status: 'DONE', outcome: 'image' });

    // Leave the inbox as the later tests expect it.
    await prisma.whatsAppMessage.deleteMany({ where: { conversationId: conv!.id } });
    await prisma.whatsAppConversation.delete({ where: { id: conv!.id } });
    await prisma.whatsAppInboundEvent.deleteMany({ where: { chatId: PHOTO_CHAT } });
  });

  it('a redelivered webhook is ignored', async () => {
    const before = await prisma.whatsAppMessage.count();
    const payload = JSON.stringify({
      event: 'message',
      session: 'default',
      payload: { id: 'dup-1', from: CUSTOMER_CHAT, fromMe: false, body: 'تاني', hasMedia: false },
    });
    const sig = createHmac('sha512', SECRET).update(payload).digest('hex');
    for (let i = 0; i < 2; i++) {
      await http().post(`${P}/whatsapp/webhook`).set('Content-Type', 'application/json').set('X-Webhook-Hmac', sig).send(payload).expect(200);
      await drain();
    }
    // one IN + one AI reply, not two of each
    expect(await prisma.whatsAppMessage.count()).toBe(before + 2);
  });

  it('a trader links WhatsApp with a code and then receives notifications', async () => {
    const card = await http().get(`${P}/trader/whatsapp`).set(bearer(trader)).expect(200);
    expect(card.body).toMatchObject({ available: true, montraNumber: '201000000000', linked: false });

    const code = await http().post(`${P}/trader/whatsapp/link-code`).set(bearer(trader)).expect(201);
    expect(code.body.code).toMatch(/^MONTRA-[A-HJKMNP-Z2-9]{8}$/);
    expect(code.body.waLink).toContain('https://wa.me/201000000000?text=');

    await signedMessage(TRADER_CHAT, `تفعيل إشعارات مونترا ${code.body.code}`).expect(200);
    await drain();

    const linked = await http().get(`${P}/trader/whatsapp`).set(bearer(trader)).expect(200);
    expect(linked.body).toMatchObject({ linked: true, phone: '201111111111', notify: true });

    const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: TRADER_CHAT } });
    expect(conv!.traderId).toBe(trader.traderProfileId);
    const confirm = await prisma.whatsAppMessage.findFirst({ where: { conversationId: conv!.id, kind: 'SYSTEM' } });
    expect(confirm!.body).toContain('اتربط');

    await app.get(NotificationsService).create({
      traderId: trader.traderProfileId,
      type: 'ORDER_CREATED' as any,
      title: 'طلب جديد',
      message: 'عندك طلب جديد',
      link: '/dashboard/orders/abc',
    });
    await new Promise((r) => setTimeout(r, 300));
    const notif = await prisma.whatsAppMessage.findFirst({ where: { conversationId: conv!.id, kind: 'NOTIFICATION' } });
    expect(notif).toMatchObject({ proactive: true, status: 'QUEUED' });
    expect(notif!.body).toBe('🔔 *طلب جديد*\nعندك طلب جديد\nhttps://trader.montralift.com/dashboard/orders/abc');
  });

  it('opt-out by message stops notifications', async () => {
    await signedMessage(TRADER_CHAT, 'إيقاف').expect(200);
    await drain();
    const card = await http().get(`${P}/trader/whatsapp`).set(bearer(trader)).expect(200);
    expect(card.body).toMatchObject({ linked: true, notify: false });
  });

  it('admin inbox: list, open (marks read), reply (takes over), hand back', async () => {
    const list = await http().get(`${P}/admin/whatsapp/conversations?limit=10`).set(bearer(admin)).expect(200);
    expect(list.body.total).toBe(2);
    const trade = list.body.items.find((c: any) => c.chatId === TRADER_CHAT);
    expect(trade.trader).toEqual({ id: trader.traderProfileId, companyName: expect.any(String) });
    expect(trade.lastMessage).toMatchObject({ direction: 'OUT' });

    const cust = list.body.items.find((c: any) => c.chatId === CUSTOMER_CHAT);
    const thread = await http().get(`${P}/admin/whatsapp/conversations/${cust.id}/messages`).set(bearer(admin)).expect(200);
    expect(thread.body.conversation.unread).toBe(0);
    expect(thread.body.messages[0]).toMatchObject({ direction: 'IN', kind: 'CUSTOMER' });
    expect(Object.keys(thread.body.messages[0]).sort()).toEqual(
      ['body', 'createdAt', 'direction', 'error', 'id', 'kind', 'sentAt', 'status'].sort(),
    );

    await http().post(`${P}/admin/whatsapp/conversations/${cust.id}/reply`).set(bearer(admin)).send({ text: '' }).expect(400);
    const reply = await http()
      .post(`${P}/admin/whatsapp/conversations/${cust.id}/reply`)
      .set(bearer(admin))
      .send({ text: 'أهلاً، معاك محمد من مونترا' })
      .expect(201);
    expect(reply.body).toMatchObject({ direction: 'OUT', kind: 'AGENT', status: 'QUEUED' });

    const human = await http().get(`${P}/admin/whatsapp/conversations?mode=HUMAN`).set(bearer(admin)).expect(200);
    expect(human.body.items.map((c: any) => c.id)).toEqual([cust.id]);

    const back = await http()
      .patch(`${P}/admin/whatsapp/conversations/${cust.id}/mode`)
      .set(bearer(admin))
      .send({ mode: 'BOT' })
      .expect(200);
    expect(back.body).toMatchObject({ id: cust.id, mode: 'BOT', humanUntil: null });
  });

  it('the QR endpoint 409s unless the session is waiting for a scan', async () => {
    await http().get(`${P}/admin/whatsapp/qr`).set(bearer(admin)).expect(409);
  });

  it('unlink clears the trader link', async () => {
    const res = await http().delete(`${P}/trader/whatsapp`).set(bearer(trader)).expect(200);
    expect(res.body).toMatchObject({ linked: false, notify: false, phone: null });
  });

  it('folds a long conversation into a stored summary before replying', async () => {
    const LONG_CHAT = '201333333333@c.us';
    const conv = await prisma.whatsAppConversation.create({ data: { chatId: LONG_CHAT, phone: '201333333333' } });
    // Two hours ago, so the seeded AI replies do not count toward the hourly AI cap.
    const start = Date.now() - 2 * 3_600_000;
    for (let i = 0; i < 16; i++) {
      await prisma.whatsAppMessage.create({
        data: {
          conversationId: conv.id,
          direction: i % 2 === 0 ? 'IN' : 'OUT',
          kind: i % 2 === 0 ? 'CUSTOMER' : 'AI',
          status: i % 2 === 0 ? 'RECEIVED' : 'SENT',
          body: `رسالة ${i + 1}`,
          createdAt: new Date(start + i * 60_000),
        },
      });
    }
    llmGenerate.mockClear();

    await signedMessage(LONG_CHAT, 'وعايز كمان كالون').expect(200);
    await drain();

    // Window = the new message + seeded #10..#16; seeded #1..#9 overflowed (9 ≥ 8).
    const after = await prisma.whatsAppConversation.findUnique({ where: { id: conv.id } });
    expect(after!.summary).toBe('أهلاً بيك في مونترا');
    expect(after!.summaryUpdatedAt!.getTime()).toBe(start + 8 * 60_000);
    expect(llmGenerate.mock.calls.filter(([p]: any[]) => p.tools.length === 0)).toHaveLength(1);
    const ai = await prisma.whatsAppMessage.findFirst({ where: { conversationId: conv.id, kind: 'AI', status: 'QUEUED' } });
    expect(ai).not.toBeNull();
  });
});
