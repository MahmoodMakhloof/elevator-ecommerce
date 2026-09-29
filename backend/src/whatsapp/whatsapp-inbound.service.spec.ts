import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppInboundService, WA_INBOUND_MAX_CHARS } from './whatsapp-inbound.service';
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
  let service: WhatsAppInboundService;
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
    it('stores a placeholder and asks for text once', async () => {
      expect(await service.processMessage(payload({ body: '', hasMedia: true }), NOW)).toBe('media');
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ body: WA_TEXT.mediaPlaceholder }),
      });
      expect(outbox.enqueue).toHaveBeenCalledWith({ conversationId: 'c1', kind: 'SYSTEM', body: WA_TEXT.mediaTextOnly }, NOW);
      expect(bot.reply).not.toHaveBeenCalled();
    });

    it('does not repeat the text-only notice within the hour', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue({ id: 'prev' });
      expect(await service.processMessage(payload({ body: '', hasMedia: true }), NOW)).toBe('media');
      expect(outbox.enqueue).not.toHaveBeenCalled();
    });

    it('answers the caption of a captioned image as text', async () => {
      expect(await service.processMessage(payload({ body: 'القطعة دي', hasMedia: true }), NOW)).toBe('bot');
    });
  });

  describe('webhook dispatch', () => {
    it('updates the session status on session.status', async () => {
      await service.handleWebhook({ event: 'session.status', session: 'default', payload: { status: 'WORKING' } });
      expect(session.markStatus).toHaveBeenCalledWith('WORKING');
    });

    it('ignores events for another session', async () => {
      await service.handleWebhook({ event: 'session.status', session: 'other', payload: { status: 'FAILED' } });
      expect(session.markStatus).not.toHaveBeenCalled();
    });

    it('processes messages of the same chat one after another', async () => {
      const order: string[] = [];
      bot.reply.mockImplementation(async () => {
        order.push('start');
        await new Promise((r) => setTimeout(r, 5));
        order.push('end');
        return 'replied';
      });
      await service.handleWebhook({ event: 'message', session: 'default', payload: payload({ id: 'a' }) });
      await service.handleWebhook({ event: 'message', session: 'default', payload: payload({ id: 'b' }) });
      await service.drain();
      expect(order).toEqual(['start', 'end', 'start', 'end']);
    });

    it('never rejects, even when processing blows up', async () => {
      prisma.whatsAppConversation.upsert.mockRejectedValue(new Error('db down'));
      await expect(
        service.handleWebhook({ event: 'message', session: 'default', payload: payload() }),
      ).resolves.toBeUndefined();
      await expect(service.drain()).resolves.toBeUndefined();
    });
  });
});
