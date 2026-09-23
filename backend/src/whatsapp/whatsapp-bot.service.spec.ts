import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppBotService, buildHistory, HISTORY_LIMIT } from './whatsapp-bot.service';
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
  let service: WhatsAppBotService;
  const env = { ...readWhatsAppEnv({}), enabled: true };
  const conv = { id: 'c1', chatId: '201111111111@c.us', phone: '201111111111', displayName: 'أحمد' };

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppMessage']);
    chat = { sendMessage: jest.fn() };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'm9' }) };
    inbox = { handoff: jest.fn().mockResolvedValue(undefined) };
    service = new WhatsAppBotService(prisma as any, chat as any, outbox as any, inbox as any, env);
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
        where: { conversationId: 'c1' },
        orderBy: { createdAt: 'desc' },
        take: HISTORY_LIMIT,
      }),
    );
    expect(HISTORY_LIMIT).toBe(12);
    expect(chat.sendMessage).toHaveBeenCalledWith({
      channel: 'whatsapp',
      messages: [{ role: 'user', text: 'عايز موتور كوني' }],
    });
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
});
