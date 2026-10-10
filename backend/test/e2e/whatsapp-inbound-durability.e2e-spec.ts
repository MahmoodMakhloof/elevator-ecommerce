import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { createHmac } from 'crypto';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';
import { LlmService } from '../../src/chat/llm/llm.service';
import { WhatsAppProvider } from '../../src/whatsapp/providers/whatsapp.provider';
import { WhatsAppInboundService } from '../../src/whatsapp/whatsapp-inbound.service';
import { FakeWhatsAppProvider } from '../../src/whatsapp/testing/fake-provider';
import { truncateAll } from '../helpers/db.helper';

/**
 * The webhook acknowledges WAHA only after the inbound event is durably
 * stored, so a crash/restart between the 200 and processing cannot lose a
 * customer message: a recovery sweep finishes it, in per-chat order.
 */
const P = '/api/v1';
const SECRET = 'e2e-durable-secret';
const WA_KEYS = ['WHATSAPP_ENABLED', 'WHATSAPP_WEBHOOK_SECRET', 'WAHA_API_KEY'];
/** Far enough ahead that any PROCESSING claim counts as stale. */
const LATER = () => new Date(Date.now() + 24 * 3_600_000);

async function boot(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(WhatsAppProvider)
    .useValue(new FakeWhatsAppProvider())
    .overrideProvider(LlmService)
    .useValue({ generate: jest.fn().mockResolvedValue({ text: 'تمام' }) })
    .compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  const scheduler = app.get(SchedulerRegistry, { strict: false });
  for (const [, job] of scheduler.getCronJobs()) job.stop();
  for (const name of scheduler.getIntervals()) scheduler.deleteInterval(name);
  return app;
}

describe('WhatsApp inbound durability (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const saved: Record<string, string | undefined> = {};
  let seq = 0;

  beforeAll(async () => {
    for (const k of WA_KEYS) saved[k] = process.env[k];
    process.env.WHATSAPP_ENABLED = 'true';
    process.env.WHATSAPP_WEBHOOK_SECRET = SECRET;
    app = await boot();
    prisma = app.get(PrismaService);
    await truncateAll(prisma);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await app.close();
    for (const k of WA_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  const inbound = (a = app) => a.get(WhatsAppInboundService);
  const send = (from: string, body: string, id = `wamid-${++seq}`, a = app) => {
    const raw = JSON.stringify({
      event: 'message',
      session: 'default',
      payload: { id, timestamp: 1, from, fromMe: false, body, hasMedia: false, _data: { pushName: 'فني' } },
    });
    return request(a.getHttpServer())
      .post(`${P}/whatsapp/webhook`)
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Hmac', createHmac('sha512', SECRET).update(raw).digest('hex'))
      .send(raw);
  };
  const inboundBodies = async (chatId: string) => {
    const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId } });
    if (!conv) return [];
    const rows = await prisma.whatsAppMessage.findMany({
      where: { conversationId: conv.id, direction: 'IN' },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => r.body);
  };
  const events = (chatId: string) =>
    (prisma as any).whatsAppInboundEvent.findMany({ where: { chatId }, orderBy: { id: 'asc' } });

  it('a message acknowledged with 200 survives a restart before it was processed', async () => {
    const chat = '201000000101@c.us';
    // Instance 1 accepts the webhook, then dies mid-processing.
    jest.spyOn(WhatsAppInboundService.prototype, 'processMessage').mockImplementation(() => new Promise(() => undefined));
    await send(chat, 'رسالة قبل الريستارت').expect(200);
    await app.close();
    jest.restoreAllMocks();

    // Instance 2 boots; its recovery sweep finishes the acknowledged message.
    app = await boot();
    prisma = app.get(PrismaService);
    await (inbound() as any).recoverPending?.(LATER());
    await inbound().drain();

    expect(await inboundBodies(chat)).toEqual(['رسالة قبل الريستارت']);
    const [evt] = await events(chat);
    expect(evt).toMatchObject({ status: 'DONE', attempts: 2 });
  });

  it('recovers an event that was stored but never picked up (crash right after the 200)', async () => {
    const chat = '201000000102@c.us';
    jest.spyOn(WhatsAppInboundService.prototype as any, 'schedule').mockImplementation(() => Promise.resolve());
    await send(chat, 'أولى').expect(200);
    await send(chat, 'تانية').expect(200);
    await send(chat, 'تالتة').expect(200);
    jest.restoreAllMocks();
    expect((await events(chat)).map((e: any) => e.status)).toEqual(['RECEIVED', 'RECEIVED', 'RECEIVED']);

    await inbound().recoverPending(new Date());
    await inbound().drain();
    // Recovered in arrival order.
    expect(await inboundBodies(chat)).toEqual(['أولى', 'تانية', 'تالتة']);
    expect((await events(chat)).map((e: any) => e.status)).toEqual(['DONE', 'DONE', 'DONE']);
  });

  it('a duplicate delivery is acknowledged but stored and processed once', async () => {
    const chat = '201000000103@c.us';
    await send(chat, 'مكرر', 'wamid-dup').expect(200);
    await inbound().drain();
    await send(chat, 'مكرر', 'wamid-dup').expect(200);
    await inbound().drain();
    expect(await events(chat)).toHaveLength(1);
    expect(await inboundBodies(chat)).toEqual(['مكرر']);
  });

  it('answers 503 (so WAHA retries) when the event cannot be stored, and processes nothing', async () => {
    const chat = '201000000104@c.us';
    // The insert fails (e.g. the database is briefly unreachable).
    const svc = inbound() as any;
    const realPrisma = svc.prisma;
    svc.prisma = new Proxy(realPrisma, {
      get: (target, key) =>
        key === 'whatsAppInboundEvent' ? { create: () => Promise.reject(new Error('db down')) } : target[key],
    });
    const processSpy = jest.spyOn(WhatsAppInboundService.prototype, 'processMessage');
    await send(chat, 'ضايعة؟', 'wamid-retry').expect(503);
    svc.prisma = realPrisma;
    await inbound().drain();
    expect(processSpy).not.toHaveBeenCalled();
    expect(await events(chat)).toHaveLength(0);

    // WAHA's retry then lands normally.
    await send(chat, 'ضايعة؟', 'wamid-retry').expect(200);
    await inbound().drain();
    expect(await inboundBodies(chat)).toEqual(['ضايعة؟']);
  });

  it('keeps per-chat order even when an earlier message is slow to process', async () => {
    const chat = '201000000105@c.us';
    const original = WhatsAppInboundService.prototype.processMessage;
    jest.spyOn(WhatsAppInboundService.prototype, 'processMessage').mockImplementation(async function (this: any, p: any, ...rest: any[]) {
      if (p.body === 'بطيئة') await new Promise((r) => setTimeout(r, 300));
      return original.call(this, p, ...rest);
    });
    await send(chat, 'بطيئة').expect(200);
    await send(chat, 'سريعة 1').expect(200);
    await send(chat, 'سريعة 2').expect(200);
    await inbound().drain();
    expect(await inboundBodies(chat)).toEqual(['بطيئة', 'سريعة 1', 'سريعة 2']);
  });

  it('retries a failing event a bounded number of times, holding later messages of that chat behind it', async () => {
    const chat = '201000000106@c.us';
    const original = WhatsAppInboundService.prototype.processMessage;
    jest.spyOn(WhatsAppInboundService.prototype, 'processMessage').mockImplementation(async function (this: any, p: any, ...rest: any[]) {
      if (p.body === 'سامة') throw new Error('boom');
      return original.call(this, p, ...rest);
    });
    await send(chat, 'سامة').expect(200);
    await send(chat, 'بعدها').expect(200);
    await inbound().drain();
    let [poison, after] = await events(chat);
    // The second message did not overtake the first, nor retry it before its backoff.
    expect(poison).toMatchObject({ status: 'RECEIVED', attempts: 1, lastError: 'boom' });
    expect(poison.retryAfter.getTime()).toBeGreaterThan(Date.now());
    expect(after).toMatchObject({ status: 'RECEIVED', attempts: 0 });
    await inbound().recoverPending(new Date());
    await inbound().drain();
    expect((await events(chat))[0].attempts).toBe(1);

    for (let i = 0; i < 10; i++) {
      await inbound().recoverPending(LATER());
      await inbound().drain();
    }
    [poison, after] = await events(chat);
    expect(poison).toMatchObject({ status: 'FAILED', attempts: 5, lastError: 'boom' });
    expect(after).toMatchObject({ status: 'DONE' });
    expect(await inboundBodies(chat)).toEqual(['بعدها']);
  });
});
