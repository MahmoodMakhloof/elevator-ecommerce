import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppBotService, buildHistory, HISTORY_LIMIT, HISTORY_FETCH_LIMIT } from './whatsapp-bot.service';
import { readWhatsAppEnv } from './whatsapp.env';
import { WA_TEXT } from './texts';

describe('buildHistory', () => {
  const m = (direction: 'IN' | 'OUT', body: string, kind = direction === 'IN' ? 'CUSTOMER' : 'AI', status = 'SENT') => ({
    direction,
    body,
    kind,
    status,
  });

  it('maps inbound to user and outbound to model', () => {
    expect(buildHistory([m('IN', 'سلام'), m('OUT', 'أهلاً'), m('IN', 'عايز موتور')])).toEqual([
      { role: 'user', text: 'سلام' },
      { role: 'model', text: 'أهلاً' },
      { role: 'user', text: 'عايز موتور' },
    ]);
  });

  it('drops leading model turns so the history starts with the customer', () => {
    expect(buildHistory([m('OUT', 'قديم'), m('IN', 'سلام')])).toEqual([{ role: 'user', text: 'سلام' }]);
  });

  it('merges consecutive turns from the same side', () => {
    expect(buildHistory([m('IN', 'سلام'), m('IN', 'عايز موتور')])).toEqual([
      { role: 'user', text: 'سلام\nعايز موتور' },
    ]);
  });

  it('leaves out failed/skipped sends and trader notifications', () => {
    expect(
      buildHistory([
        m('IN', 'سلام'),
        m('OUT', 'فشل', 'AI', 'FAILED'),
        m('OUT', 'إشعار', 'NOTIFICATION', 'SENT'),
        m('OUT', 'اتلغى', 'AI', 'SKIPPED'),
        m('IN', 'تاني'),
      ]),
    ).toEqual([{ role: 'user', text: 'سلام\nتاني' }]);
  });
});

describe('WhatsAppBotService', () => {
  const NOW = new Date('2026-09-22T12:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let chat: { sendMessage: jest.Mock };
  let outbox: { enqueue: jest.Mock };
  let inbox: { handoff: jest.Mock };
  let memory: { load: jest.Mock; saveRecentProducts: jest.Mock };
  let service: WhatsAppBotService;
  let chatTools: { declarations: unknown[]; execute: jest.Mock; cartLinks: string[] };
  let botTools: { forChat: jest.Mock };
  const env = { ...readWhatsAppEnv({}), enabled: true };
  const conv = { id: 'c1', chatId: '201111111111@c.us', phone: '201111111111', displayName: 'أحمد' };

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppMessage']);
    chat = { sendMessage: jest.fn() };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'm9' }) };
    inbox = { handoff: jest.fn().mockResolvedValue(undefined) };
    memory = {
      load: jest.fn().mockResolvedValue({ summary: null, recentProducts: [], coveredUntil: null }),
      saveRecentProducts: jest.fn().mockResolvedValue(undefined),
    };
    chatTools = { declarations: [], execute: jest.fn(), cartLinks: [] as string[] };
    botTools = { forChat: jest.fn().mockReturnValue(chatTools) };
    service = new WhatsAppBotService(prisma as any, chat as any, outbox as any, inbox as any, memory as any, env, botTools as any);
    prisma.whatsAppMessage.count.mockResolvedValue(0);
    prisma.whatsAppMessage.findMany.mockResolvedValue([
      { direction: 'IN', kind: 'CUSTOMER', status: 'RECEIVED', body: 'عايز موتور كوني' },
    ]);
  });

  it('asks the assistant on the whatsapp channel with the recent history', async () => {
    chat.sendMessage.mockResolvedValue({ reply: 'لقيتلك ده', parts: [], actions: [] });
    await service.reply(conv, NOW);
    expect(prisma.whatsAppMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          conversationId: 'c1',
          kind: { not: 'NOTIFICATION' },
          NOT: { direction: 'OUT', status: { in: ['FAILED', 'SKIPPED'] } },
        },
        orderBy: { createdAt: 'desc' },
        take: HISTORY_FETCH_LIMIT,
      }),
    );
    expect(HISTORY_LIMIT).toBe(8);
    expect(HISTORY_FETCH_LIMIT).toBe(15);
    expect(chat.sendMessage).toHaveBeenCalledWith({
      channel: 'whatsapp',
      messages: [{ role: 'user', text: 'عايز موتور كوني' }],
      summary: null,
      recentProducts: [],
      channelTools: chatTools,
    });
    // The tools are bound to the chat that is talking, never to model input.
    expect(botTools.forChat).toHaveBeenCalledWith(conv.chatId, null);
    expect(memory.load).toHaveBeenCalledWith('c1', null, NOW); // window not full
  });

  it('sends a photo with the newest customer turn only', async () => {
    prisma.whatsAppMessage.findMany.mockResolvedValue([
      { direction: 'IN', kind: 'CUSTOMER', status: 'RECEIVED', body: '[صورة]' },
      { direction: 'OUT', kind: 'AI', status: 'SENT', body: 'أهلاً' },
      { direction: 'IN', kind: 'CUSTOMER', status: 'RECEIVED', body: 'عايز كالون' },
    ]);
    chat.sendMessage.mockResolvedValue({ reply: 'دي كالون', parts: [], actions: [] });
    const image = { mimeType: 'image/jpeg', data: 'AAAA' };
    expect(await service.reply(conv, NOW, image)).toBe('replied');
    const messages = chat.sendMessage.mock.calls[0][0].messages;
    expect(messages).toEqual([
      { role: 'user', text: 'عايز كالون' },
      { role: 'model', text: 'أهلاً' },
      { role: 'user', text: '[صورة]', image },
    ]);
  });

  it('appends a cart link the model built but did not quote', async () => {
    const url = 'https://montralift.com/cart/share/AbCdEfGhIjKlMnOpQrStUv';
    chat.sendMessage.mockImplementation(async () => {
      chatTools.cartLinks.push(url);
      return { reply: 'جهزتلك السلة', parts: [], actions: [] };
    });
    expect(await service.reply(conv, NOW)).toBe('replied');
    expect(outbox.enqueue.mock.calls[0][0].body).toContain(url);
  });

  it('formats the reply with product links and queues it as an AI reply', async () => {
    chat.sendMessage.mockResolvedValue({
      reply: '<b>لقيتلك</b> موتور:',
      parts: [{ itemId: 'i1', name: 'Motor', nameAr: 'موتور', price: 9000, inStock: true, image: null, category: null, slug: 'موتور-كوني' }],
      actions: [],
    });
    expect(await service.reply(conv, NOW)).toBe('replied');
    const [input] = outbox.enqueue.mock.calls[0];
    expect(input).toMatchObject({ conversationId: 'c1', kind: 'AI' });
    expect(input.proactive).toBeFalsy();
    expect(input.body).toContain('*لقيتلك* موتور:');
    expect(input.body).toContain(`https://montralift.com/items/${encodeURIComponent('موتور-كوني')}`);
  });

  it('hands off to a human once a chat hits 20 AI replies in an hour', async () => {
    prisma.whatsAppMessage.count.mockResolvedValue(20);
    expect(await service.reply(conv, NOW)).toBe('rate-limited');
    expect(prisma.whatsAppMessage.count).toHaveBeenCalledWith({
      where: { conversationId: 'c1', direction: 'OUT', kind: 'AI', createdAt: { gte: new Date(NOW.getTime() - 3_600_000) } },
    });
    expect(inbox.handoff).toHaveBeenCalledWith(conv, WA_TEXT.rateLimitHandoff, expect.any(String), expect.any(String), NOW);
    expect(chat.sendMessage).not.toHaveBeenCalled();
  });

  it('does not queue anything when the assistant fails', async () => {
    chat.sendMessage.mockRejectedValue(new Error('LLM down'));
    expect(await service.reply(conv, NOW)).toBe('failed');
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('passes the stored memory and the oldest window timestamp when the window is full', async () => {
    const at = (m: number) => new Date(NOW.getTime() - m * 60_000);
    prisma.whatsAppMessage.findMany.mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        direction: i % 2 === 0 ? 'IN' : 'OUT',
        kind: i % 2 === 0 ? 'CUSTOMER' : 'AI',
        status: 'SENT',
        body: `m${i}`,
        createdAt: at(i), // desc: i = 0 is the newest
      })),
    );
    memory.load.mockResolvedValue({ summary: 'ملخص', recentProducts: [{ name: 'كالون', slug: null }], coveredUntil: null });
    chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [], recentProducts: [{ name: 'كالون', slug: null }] });

    await service.reply(conv, NOW);

    expect(memory.load).toHaveBeenCalledWith('c1', at(7), NOW);
    expect(chat.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'ملخص', recentProducts: [{ name: 'كالون', slug: null }] }),
    );
    expect(memory.saveRecentProducts).not.toHaveBeenCalled(); // unchanged
  });

  describe('history window', () => {
    const at = (m: number) => new Date(NOW.getTime() - m * 60_000);
    // desc, i = 0 newest; alternating so the newest is a customer message.
    const desc = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        direction: i % 2 === 0 ? 'IN' : 'OUT',
        kind: i % 2 === 0 ? 'CUSTOMER' : 'AI',
        status: 'SENT',
        body: `m${i}`,
        createdAt: at(i),
      }));
    const sent = () => chat.sendMessage.mock.calls[0][0].messages as { text: string }[];

    it('shows all 15 rows when there is no summary (no blind spot)', async () => {
      prisma.whatsAppMessage.findMany.mockResolvedValue(desc(15));
      chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [] });
      await service.reply(conv, NOW);
      expect(memory.load).toHaveBeenCalledWith('c1', at(7), NOW); // fold boundary = 8th newest
      expect(sent()).toHaveLength(15);
    });

    it('drops rows at or before the summary watermark (they are in the summary)', async () => {
      prisma.whatsAppMessage.findMany.mockResolvedValue(desc(15));
      memory.load.mockResolvedValue({ summary: 'ملخص', recentProducts: [], coveredUntil: at(9) });
      chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [] });
      await service.reply(conv, NOW);
      // rows i = 0..8 are newer than at(9); i = 9 is exactly at the watermark, so covered.
      expect(sent().map((m) => m.text)).toEqual(['m8', 'm7', 'm6', 'm5', 'm4', 'm3', 'm2', 'm1', 'm0']);
    });
  });

  it('saves the recent products when they changed', async () => {
    chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [], recentProducts: [{ name: 'ريلاي', slug: 'ريلاي' }] });
    await service.reply(conv, NOW);
    expect(memory.saveRecentProducts).toHaveBeenCalledWith('c1', [{ name: 'ريلاي', slug: 'ريلاي' }]);
  });

  it('still replies when loading memory fails', async () => {
    memory.load.mockRejectedValue(new Error('db down'));
    chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [], recentProducts: [] });
    expect(await service.reply(conv, NOW)).toBe('replied');
    expect(chat.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ summary: null, recentProducts: [] }));
  });

  it('still replies, and logs, when saving recent products fails', async () => {
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    memory.saveRecentProducts.mockRejectedValue(new Error('db down'));
    chat.sendMessage.mockResolvedValue({ reply: 'تمام', parts: [], actions: [], recentProducts: [{ name: 'ريلاي', slug: null }] });
    expect(await service.reply(conv, NOW)).toBe('replied');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('recentProducts save failed for c1'));
  });
});
