import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { INBOUND_MAX_ATTEMPTS, WhatsAppInboundService, WA_INBOUND_MAX_CHARS } from './whatsapp-inbound.service';
import { readWhatsAppEnv } from './whatsapp.env';
import { FakeWhatsAppProvider } from './testing/fake-provider';
import { WA_TEXT } from './texts';

describe('WhatsAppInboundService', () => {
  const NOW = new Date('2026-09-22T12:00:00Z');
  const CHAT = '201111111111@c.us';

  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let session: { markStatus: jest.Mock };
  let config: { get: jest.Mock };
  let link: { linkByCode: jest.Mock; optOut: jest.Mock; optOutCustomer: jest.Mock };
  let bot: { reply: jest.Mock };
  let outbox: { enqueue: jest.Mock };
  let inbox: { handoff: jest.Mock; notifyAdmin: jest.Mock };
  let events: ReturnType<typeof fakeInboundEvents>;
  let service: WhatsAppInboundService;
  const cronLock = { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) };
  const env = { ...readWhatsAppEnv({}), enabled: true };

  const conversation = (over: Record<string, unknown> = {}) => ({
    id: 'c1',
    chatId: CHAT,
    phone: '201111111111',
    displayName: 'أحمد',
    traderId: null,
    mode: 'BOT',
    humanUntil: null,
    unread: 0,
    ...over,
  });

  const payload = (over: Record<string, unknown> = {}) => ({
    id: 'false_201111111111@c.us_AAA',
    timestamp: 1_790_000_000,
    from: CHAT,
    fromMe: false,
    body: 'عايز موتور',
    hasMedia: false,
    _data: { Info: { PushName: 'أحمد' } },
    ...over,
  });

  const build = (e = env) =>
    new WhatsAppInboundService(
      prisma as any,
      provider,
      session as any,
      config as any,
      link as any,
      bot as any,
      outbox as any,
      inbox as any,
      cronLock as any,
      e,
    );

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppMessage', 'whatsAppConversation']);
    provider = new FakeWhatsAppProvider();
    session = { markStatus: jest.fn() };
    config = { get: jest.fn().mockResolvedValue({ botEnabled: true, handoffHours: 12 }) };
    link = { linkByCode: jest.fn(), optOut: jest.fn().mockResolvedValue(false), optOutCustomer: jest.fn().mockResolvedValue(false) };
    bot = { reply: jest.fn().mockResolvedValue('replied') };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'out' }) };
    inbox = { handoff: jest.fn().mockResolvedValue(undefined), notifyAdmin: jest.fn().mockResolvedValue(undefined) };

    prisma.whatsAppMessage.findUnique.mockResolvedValue(null);
    prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
    prisma.whatsAppMessage.create.mockResolvedValue({ id: 'in1' });
    prisma.whatsAppConversation.findUnique.mockResolvedValue(conversation());
    prisma.whatsAppConversation.upsert.mockResolvedValue(conversation());
    prisma.whatsAppConversation.update.mockImplementation(async ({ data }: any) => ({ ...conversation(), ...data }));
    events = fakeInboundEvents();
    (prisma as any).whatsAppInboundEvent = events.delegate;
    service = build();
  });

  describe('ignore rules', () => {
    it('drops our own messages', async () => {
      expect(await service.processMessage(payload({ fromMe: true }), NOW)).toBe('ignored');
      expect(prisma.whatsAppMessage.create).not.toHaveBeenCalled();
    });

    it.each(['120363000@g.us', 'status@broadcast', '1203@newsletter'])('drops non-personal chat %p', async (from) => {
      expect(await service.processMessage(payload({ from }), NOW)).toBe('ignored');
      expect(prisma.whatsAppConversation.upsert).not.toHaveBeenCalled();
    });

    it('drops empty messages that carry no media', async () => {
      expect(await service.processMessage(payload({ body: '   ' }), NOW)).toBe('ignored');
    });

    it('drops a duplicate delivery of the same WhatsApp message id', async () => {
      prisma.whatsAppMessage.findUnique.mockResolvedValue({ id: 'seen' });
      expect(await service.processMessage(payload(), NOW)).toBe('duplicate');
      expect(prisma.whatsAppMessage.create).not.toHaveBeenCalled();
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('treats a unique-constraint race on insert as a duplicate', async () => {
      prisma.whatsAppMessage.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
      expect(await service.processMessage(payload(), NOW)).toBe('duplicate');
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('ignores everything while the channel is disabled', async () => {
      const off = build(readWhatsAppEnv({}));
      await off.handleWebhook({ event: 'message', session: 'default', payload: payload() });
      await off.drain();
      expect(prisma.whatsAppConversation.upsert).not.toHaveBeenCalled();
    });
  });

  describe('storage', () => {
    it('upserts the conversation and stores the inbound message', async () => {
      prisma.whatsAppConversation.findUnique.mockResolvedValue(null);
      await service.processMessage(payload(), NOW);
      expect(prisma.whatsAppConversation.upsert).toHaveBeenCalledWith({
        where: { chatId: CHAT },
        create: { chatId: CHAT, phone: '201111111111', displayName: 'أحمد' },
        update: { displayName: 'أحمد' },
      });
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: {
          conversationId: 'c1',
          direction: 'IN',
          kind: 'CUSTOMER',
          body: 'عايز موتور',
          status: 'RECEIVED',
          waMessageId: 'false_201111111111@c.us_AAA',
          sentAt: NOW,
        },
      });
      expect(prisma.whatsAppConversation.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { unread: { increment: 1 }, lastInboundAt: NOW, lastMessageAt: NOW },
      });
    });

    it('resolves the phone number of a @lid chat through the provider', async () => {
      const lid = '123456789012345@lid';
      provider.phones[lid] = '201222222222';
      prisma.whatsAppConversation.findUnique.mockResolvedValue(null);
      await service.processMessage(payload({ from: lid }), NOW);
      expect(prisma.whatsAppConversation.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ create: expect.objectContaining({ chatId: lid, phone: '201222222222' }) }),
      );
    });
  });

  describe('routing order', () => {
    it('(1) links a trader on MONTRA-<code> and confirms', async () => {
      link.linkByCode.mockResolvedValue({ ok: true, companyName: 'مصانع النور' });
      expect(await service.processMessage(payload({ body: 'تفعيل إشعارات مونترا MONTRA-K7QX4MPA' }), NOW)).toBe('linked');
      expect(link.linkByCode).toHaveBeenCalledWith({ conversationId: 'c1', chatId: CHAT, phone: '201111111111' }, 'K7QX4MPA', NOW);
      expect(outbox.enqueue).toHaveBeenCalledWith(
        { conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.linkConfirmed('مصانع النور') },
        NOW,
      );
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('(1) tells the sender when the code is wrong or expired', async () => {
      link.linkByCode.mockResolvedValue({ ok: false });
      expect(await service.processMessage(payload({ body: 'MONTRA-ZZZZZZZZ' }), NOW)).toBe('link-invalid');
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.linkInvalid }, NOW);
    });

    it('(1) tells a locked-out sender to wait instead of checking the code', async () => {
      link.linkByCode.mockResolvedValue({ ok: false, locked: true });
      expect(await service.processMessage(payload({ body: 'MONTRA-ZZZZZZZZ' }), NOW)).toBe('link-locked');
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.linkLocked }, NOW);
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('truncates an oversized inbound text to 2000 chars before storing it for the bot', async () => {
      const huge = 'أ'.repeat(5000);
      expect(await service.processMessage(payload({ body: huge }), NOW)).toBe('bot');
      const stored = prisma.whatsAppMessage.create.mock.calls[0][0].data.body;
      expect(stored.length).toBe(WA_INBOUND_MAX_CHARS);
      expect(WA_INBOUND_MAX_CHARS).toBe(2000);
    });

    it('never splits a surrogate pair when truncating', async () => {
      const huge = '😀'.repeat(1500); // 3000 UTF-16 units
      await service.processMessage(payload({ body: huge }), NOW);
      const stored: string = prisma.whatsAppMessage.create.mock.calls[0][0].data.body;
      expect(stored.length).toBeLessThanOrEqual(2000);
      expect(stored).toBe('😀'.repeat(1000));
    });

    it('(1) opts a linked trader out on إيقاف', async () => {
      link.optOut.mockResolvedValue(true);
      expect(await service.processMessage(payload({ body: 'إيقاف' }), NOW)).toBe('opted-out');
      expect(link.optOut).toHaveBeenCalledWith(CHAT);
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.optOutAck }, NOW);
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('(1) links a customer account and confirms in customer wording', async () => {
      link.linkByCode.mockResolvedValue({ ok: true, customerName: 'أحمد' });
      expect(await service.processMessage(payload({ body: 'ربط حسابي على مونترا MONTRA-K7QX4MPA' }), NOW)).toBe('linked');
      expect(outbox.enqueue).toHaveBeenCalledWith(
        { conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.customerLinkConfirmed('أحمد') },
        NOW,
      );
    });

    it('(1) opts a linked customer out on stop with the customer wording', async () => {
      link.optOutCustomer.mockResolvedValue(true);
      expect(await service.processMessage(payload({ body: 'STOP' }), NOW)).toBe('opted-out');
      expect(link.optOutCustomer).toHaveBeenCalledWith(CHAT);
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.customerOptOutAck }, NOW);
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('(1) a "stop" from an unlinked chat just reaches the bot', async () => {
      link.optOut.mockResolvedValue(false);
      expect(await service.processMessage(payload({ body: 'stop' }), NOW)).toBe('bot');
    });

    it('(2) HUMAN mode: alerts the admin on the first unread message and stays silent', async () => {
      prisma.whatsAppConversation.upsert.mockResolvedValue(
        conversation({ mode: 'HUMAN', humanUntil: new Date(NOW.getTime() + 3_600_000), unread: 0 }),
      );
      expect(await service.processMessage(payload(), NOW)).toBe('human');
      expect(inbox.notifyAdmin).toHaveBeenCalledTimes(1);
      expect(outbox.enqueue).not.toHaveBeenCalled();
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('(2) HUMAN mode: does not re-alert while messages are already unread', async () => {
      prisma.whatsAppConversation.upsert.mockResolvedValue(
        conversation({ mode: 'HUMAN', humanUntil: new Date(NOW.getTime() + 3_600_000), unread: 3 }),
      );
      expect(await service.processMessage(payload(), NOW)).toBe('human');
      expect(inbox.notifyAdmin).not.toHaveBeenCalled();
    });

    it('(2) a lapsed HUMAN handoff reverts to the bot', async () => {
      prisma.whatsAppConversation.upsert.mockResolvedValue(
        conversation({ mode: 'HUMAN', humanUntil: new Date(NOW.getTime() - 1) }),
      );
      expect(await service.processMessage(payload(), NOW)).toBe('bot');
      expect(prisma.whatsAppConversation.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { mode: 'BOT', humanUntil: null },
      });
    });

    it('(2) link commands still work in HUMAN mode', async () => {
      prisma.whatsAppConversation.upsert.mockResolvedValue(
        conversation({ mode: 'HUMAN', humanUntil: new Date(NOW.getTime() + 3_600_000) }),
      );
      link.linkByCode.mockResolvedValue({ ok: true, companyName: 'X' });
      expect(await service.processMessage(payload({ body: 'MONTRA-K7QX4MPA' }), NOW)).toBe('linked');
    });

    it('(3) hands off on a handoff keyword and acknowledges', async () => {
      expect(await service.processMessage(payload({ body: 'عايز أكلم موظف' }), NOW)).toBe('handoff');
      expect(inbox.handoff).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'c1', chatId: CHAT }),
        WA_TEXT.handoffAck,
        expect.any(String),
        'عايز أكلم موظف',
        NOW,
      );
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('(4) asks the AI bot when the bot is enabled', async () => {
      expect(await service.processMessage(payload(), NOW)).toBe('bot');
      expect(bot.reply).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', chatId: CHAT }), NOW);
    });

    it('(4) with the bot paused, leaves the chat for a human and alerts once', async () => {
      config.get.mockResolvedValue({ botEnabled: false, handoffHours: 12 });
      expect(await service.processMessage(payload(), NOW)).toBe('bot-disabled');
      expect(bot.reply).not.toHaveBeenCalled();
      expect(inbox.notifyAdmin).toHaveBeenCalledTimes(1);
    });
  });

  describe('media', () => {
    const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const URL_ = 'http://localhost:3000/api/files/default/3EB0ABC.jpeg';
    const photo = (over: Record<string, unknown> = {}) =>
      payload({ body: '', hasMedia: true, media: { url: URL_, mimetype: 'image/jpeg' }, ...over });

    it('a non-image attachment stores a placeholder and asks for text or a photo once', async () => {
      const audio = payload({ body: '', hasMedia: true, media: { url: URL_, mimetype: 'audio/ogg' } });
      expect(await service.processMessage(audio, NOW)).toBe('media');
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ body: WA_TEXT.mediaPlaceholder }),
      });
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.mediaTextOnly }, NOW);
      expect(bot.reply).not.toHaveBeenCalled();
      expect(provider.calls.some((c) => c[0] === 'downloadMedia')).toBe(false);
    });

    it('does not repeat the text-only notice within the hour', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue({ id: 'prev' });
      expect(await service.processMessage(payload({ body: '', hasMedia: true }), NOW)).toBe('media');
      expect(outbox.enqueue).not.toHaveBeenCalled();
    });

    it('a photo goes to the bot with its bytes, checked as an image', async () => {
      provider.media[URL_] = JPEG;
      expect(await service.processMessage(photo(), NOW)).toBe('image');
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ body: WA_TEXT.imagePlaceholder }),
      });
      expect(bot.reply).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }), NOW, {
        mimeType: 'image/jpeg',
        data: JPEG.toString('base64'),
      });
      expect(outbox.enqueue).not.toHaveBeenCalled();
    });

    it('a captioned photo keeps the caption as the message and still sends the image', async () => {
      provider.media[URL_] = JPEG;
      expect(await service.processMessage(photo({ body: 'عايز زيها' }), NOW)).toBe('image');
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({ data: expect.objectContaining({ body: 'عايز زيها' }) });
      expect(bot.reply).toHaveBeenCalledWith(expect.anything(), NOW, expect.objectContaining({ mimeType: 'image/jpeg' }));
    });

    it('the bytes decide: a "photo" that is not an image never reaches the model', async () => {
      provider.media[URL_] = Buffer.from('%PDF-1.7 not an image');
      expect(await service.processMessage(photo(), NOW)).toBe('media');
      expect(bot.reply).not.toHaveBeenCalled();
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.imageUnreadable }, NOW);
    });

    it('a photo WAHA no longer has asks for it again', async () => {
      expect(await service.processMessage(photo(), NOW)).toBe('media');
      expect(bot.reply).not.toHaveBeenCalled();
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.imageUnreadable }, NOW);
    });

    it('a captioned photo that cannot be downloaded is answered from its caption', async () => {
      provider.failDownload = new Error('WAHA unreachable');
      expect(await service.processMessage(photo({ body: 'القطعة دي' }), NOW)).toBe('bot');
      expect(bot.reply).toHaveBeenCalledWith(expect.anything(), NOW);
    });

    it('nothing is downloaded while a human owns the chat or the bot is paused', async () => {
      provider.media[URL_] = JPEG;
      config.get.mockResolvedValue({ botEnabled: false, handoffHours: 12 });
      expect(await service.processMessage(photo(), NOW)).toBe('bot-disabled');
      expect(provider.calls.some((c) => c[0] === 'downloadMedia')).toBe(false);
      expect(inbox.notifyAdmin).toHaveBeenCalledWith(expect.anything(), expect.any(String), WA_TEXT.imagePlaceholder);
    });

    it('answers the caption of an image as text when the payload carries no file', async () => {
      expect(await service.processMessage(payload({ body: 'القطعة دي', hasMedia: true }), NOW)).toBe('bot');
    });
  });

  describe('webhook dispatch', () => {
    const message = (over: Record<string, unknown> = {}) => ({ event: 'message', session: 'default', payload: payload(over) });

    it('updates the session status on session.status', async () => {
      await service.handleWebhook({ event: 'session.status', session: 'default', payload: { status: 'WORKING' } });
      expect(session.markStatus).toHaveBeenCalledWith('WORKING');
    });

    it('ignores events for another session', async () => {
      await service.handleWebhook({ event: 'session.status', session: 'other', payload: { status: 'FAILED' } });
      expect(session.markStatus).not.toHaveBeenCalled();
    });

    it('stores the event (a minimal payload, keyed by the WhatsApp id) before resolving', async () => {
      await service.handleWebhook(message({ _data: { Info: { PushName: 'أحمد' }, mediaBase64: 'x'.repeat(1000) } }));
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0]).toMatchObject({
        providerMessageId: 'false_201111111111@c.us_AAA',
        chatId: CHAT,
        status: 'RECEIVED',
        payload: { id: 'false_201111111111@c.us_AAA', from: CHAT, body: 'عايز موتور', _data: { pushName: 'أحمد' } },
      });
      expect(JSON.stringify(events.rows[0].payload)).not.toContain('mediaBase64');
      await service.drain();
      expect(events.rows[0]).toMatchObject({ status: 'DONE', outcome: 'bot', attempts: 1 });
    });

    it('keeps only the url and type of an attached file', async () => {
      await service.handleWebhook(
        message({ body: '', hasMedia: true, media: { url: 'http://waha:3000/api/files/default/a.jpeg', mimetype: 'image/jpeg', filename: 'x', s3: { k: 1 } } }),
      );
      expect(events.rows[0].payload.media).toEqual({ url: 'http://waha:3000/api/files/default/a.jpeg', mimetype: 'image/jpeg' });
    });

    it('does not store our own messages or non-personal chats', async () => {
      await service.handleWebhook(message({ fromMe: true }));
      await service.handleWebhook(message({ from: '120363000@g.us' }));
      expect(events.rows).toHaveLength(0);
    });

    it('a redelivery resolves without storing or processing it again', async () => {
      await service.handleWebhook(message());
      await service.drain();
      await service.handleWebhook(message());
      await service.drain();
      expect(events.rows).toHaveLength(1);
      expect(bot.reply).toHaveBeenCalledTimes(1);
    });

    it('rejects (so the webhook answers 5xx) when the event cannot be stored', async () => {
      events.delegate.create.mockRejectedValueOnce(new Error('db down'));
      await expect(service.handleWebhook(message())).rejects.toThrow('db down');
      await service.drain();
      expect(prisma.whatsAppConversation.upsert).not.toHaveBeenCalled();
    });

    it('processes messages of the same chat one after another, in arrival order', async () => {
      const order: string[] = [];
      prisma.whatsAppMessage.create.mockImplementation(async ({ data }: any) => {
        order.push(data.body);
        return { id: data.body };
      });
      bot.reply.mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 5));
        return 'replied';
      });
      await service.handleWebhook(message({ id: 'a', body: 'one' }));
      await service.handleWebhook(message({ id: 'b', body: 'two' }));
      await service.handleWebhook(message({ id: 'c', body: 'three' }));
      await service.drain();
      expect(order).toEqual(['one', 'two', 'three']);
    });

    it('a processing failure never rejects the webhook; the event stays for a retry', async () => {
      prisma.whatsAppConversation.upsert.mockRejectedValue(new Error('db blip'));
      await expect(service.handleWebhook(message())).resolves.toBeUndefined();
      await expect(service.drain()).resolves.toBeUndefined();
      expect(events.rows[0]).toMatchObject({ status: 'RECEIVED', attempts: 1, lastError: 'db blip' });

      // Not before its backoff, even when the chat's next message arrives…
      prisma.whatsAppConversation.upsert.mockResolvedValue(conversation());
      await service.recoverPending(new Date());
      await service.drain();
      expect(events.rows[0]).toMatchObject({ status: 'RECEIVED', attempts: 1 });
      // …then a sweep after retryAfter finishes it.
      await service.recoverPending(new Date(Date.now() + 31_000));
      await service.drain();
      expect(events.rows[0]).toMatchObject({ status: 'DONE', attempts: 2, lastError: null });
    });

    it(`parks an event as FAILED after ${INBOUND_MAX_ATTEMPTS} attempts and lets the chat move on`, async () => {
      prisma.whatsAppConversation.upsert.mockImplementation(async ({ create }: any) => {
        if (create && (await events.isPoison())) throw new Error('poison');
        return conversation();
      });
      await service.handleWebhook(message({ id: 'poison', body: 'poison' }));
      await service.handleWebhook(message({ id: 'next', body: 'next' }));
      await service.drain();
      expect(events.rows.map((r) => r.status)).toEqual(['RECEIVED', 'RECEIVED']);
      for (let i = 0; i < INBOUND_MAX_ATTEMPTS; i++) {
        await service.recoverPending(new Date(Date.now() + 3_600_000));
        await service.drain();
      }
      expect(events.rows[0]).toMatchObject({ status: 'FAILED', attempts: INBOUND_MAX_ATTEMPTS });
      expect(events.rows[1]).toMatchObject({ status: 'DONE' });
    });

    it('re-queues a PROCESSING claim once it is stale (its worker died) and finishes it', async () => {
      await events.rawCreate({ data: { providerMessageId: 'orphan', chatId: CHAT, payload: payload({ id: 'orphan' }) } });
      Object.assign(events.rows[0], { status: 'PROCESSING', attempts: 1, lockedAt: new Date(NOW.getTime() - 60_000) });

      await service.recoverPending(NOW);
      await service.drain();
      expect(events.rows[0].status).toBe('PROCESSING'); // not stale yet: its worker may still be busy

      await service.recoverPending(new Date(NOW.getTime() + 11 * 60_000));
      await service.drain();
      expect(events.rows[0]).toMatchObject({ status: 'DONE', attempts: 2 });
    });
  });
});

/** In-memory stand-in for prisma.whatsAppInboundEvent: just the queries the service makes. */
function fakeInboundEvents() {
  const rows: any[] = [];
  let nextId = 1;
  const matches = (row: any, where: any = {}): boolean =>
    Object.entries(where).every(([k, v]: [string, any]) => {
      if (k === 'OR') return v.some((w: any) => matches(row, w));
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v) return v.in.includes(row[k]);
        if ('lt' in v) return row[k] !== null && row[k] < v.lt;
        if ('lte' in v) return row[k] !== null && row[k] <= v.lte;
        if ('gte' in v) return row[k] >= v.gte;
      }
      return row[k] === v;
    });
  const apply = (row: any, data: any) => {
    for (const [k, v] of Object.entries(data) as [string, any][]) {
      row[k] = v && typeof v === 'object' && 'increment' in v ? row[k] + v.increment : v;
    }
  };
  const rawCreate = async ({ data }: any) => {
    if (rows.some((r) => r.providerMessageId === data.providerMessageId)) {
      throw Object.assign(new Error('Unique constraint'), { code: 'P2002' });
    }
    const row = {
      id: nextId++,
      status: 'RECEIVED',
      attempts: 0,
      lastError: null,
      outcome: null,
      lockedAt: null,
      retryAfter: null,
      processedAt: null,
      ...data,
    };
    rows.push(row);
    return { ...row };
  };
  const delegate = {
    create: jest.fn(rawCreate),
    findFirst: jest.fn(async ({ where }: any) => {
      const r = rows.filter((x) => matches(x, where)).sort((a, b) => a.id - b.id)[0];
      return r ? { ...r } : null;
    }),
    findMany: jest.fn(async ({ where }: any) => {
      const seen = new Set<string>();
      return rows
        .filter((x) => matches(x, where))
        .filter((x) => (seen.has(x.chatId) ? false : (seen.add(x.chatId), true)))
        .map((x) => ({ chatId: x.chatId }));
    }),
    updateMany: jest.fn(async ({ where, data }: any) => {
      const hit = rows.filter((x) => matches(x, where));
      hit.forEach((x) => apply(x, data));
      return { count: hit.length };
    }),
    update: jest.fn(async ({ where, data }: any) => {
      const r = rows.find((x) => x.id === where.id);
      apply(r, data);
      return { ...r };
    }),
    deleteMany: jest.fn(async ({ where }: any) => {
      const keep = rows.filter((x) => !matches(x, where));
      const count = rows.length - keep.length;
      rows.splice(0, rows.length, ...keep);
      return { count };
    }),
  };
  /** True while the event being processed is the one with body 'poison'. */
  const isPoison = async () => rows.find((r) => r.status === 'PROCESSING')?.payload?.body === 'poison';
  return { rows, delegate, rawCreate, isPoison };
}
