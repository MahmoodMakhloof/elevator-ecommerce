import { Prisma } from '@prisma/client';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { SUMMARY_TTL_MS } from '../chat/memory/memory-block';
import { MAX_SUMMARY_SOURCE_MESSAGES, WhatsAppMemoryService } from './whatsapp-memory.service';

describe('WhatsAppMemoryService', () => {
  const NOW = new Date('2026-09-26T12:00:00Z');
  const ago = (ms: number) => new Date(NOW.getTime() - ms);
  const HOUR = 3_600_000;
  const WINDOW_OLDEST = ago(HOUR);
  let prisma: ReturnType<typeof createMockPrisma>;
  let summarizer: { summarize: jest.Mock };
  let service: WhatsAppMemoryService;

  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      direction: i % 2 === 0 ? 'IN' : 'OUT',
      kind: i % 2 === 0 ? 'CUSTOMER' : 'AI',
      status: i % 2 === 0 ? 'RECEIVED' : 'SENT',
      body: `رسالة ${i + 1}`,
      createdAt: ago(3 * HOUR - i * 60_000),
    }));

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppConversation', 'whatsAppMessage']);
    summarizer = { summarize: jest.fn() };
    service = new WhatsAppMemoryService(prisma as any, summarizer as any);
    prisma.whatsAppConversation.updateMany.mockResolvedValue({ count: 1 });
    prisma.whatsAppConversation.findUnique.mockResolvedValue({
      summary: 'ملخص قديم',
      summaryUpdatedAt: ago(5 * HOUR),
      recentProducts: [{ name: 'كالون', slug: 'كالون-باب' }],
    });
    prisma.whatsAppMessage.findFirst.mockResolvedValue({ createdAt: ago(2 * HOUR) }); // previous inbound
    prisma.whatsAppMessage.count.mockResolvedValue(3);
  });

  it('returns the stored memory when it is fresh and little has overflowed', async () => {
    expect(await service.load('c1', WINDOW_OLDEST, NOW)).toEqual({
      summary: 'ملخص قديم',
      recentProducts: [{ name: 'كالون', slug: 'كالون-باب' }],
      coveredUntil: ago(5 * HOUR),
    });
    expect(summarizer.summarize).not.toHaveBeenCalled();
    expect(prisma.whatsAppMessage.findFirst).toHaveBeenCalledWith({
      where: { conversationId: 'c1', direction: 'IN' },
      orderBy: { createdAt: 'desc' },
      skip: 1,
      select: { createdAt: true },
    });
  });

  it('clears the memory after 7 days without inbound', async () => {
    prisma.whatsAppMessage.findFirst.mockResolvedValue({ createdAt: ago(SUMMARY_TTL_MS + HOUR) });

    expect(await service.load('c1', WINDOW_OLDEST, NOW)).toEqual({ summary: null, recentProducts: [], coveredUntil: null });
    expect(prisma.whatsAppConversation.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { summary: null, summaryUpdatedAt: null, recentProducts: Prisma.DbNull },
    });
  });

  it('keeps the memory 6 days after the previous inbound', async () => {
    prisma.whatsAppMessage.findFirst.mockResolvedValue({ createdAt: ago(6 * 24 * HOUR) });
    expect((await service.load('c1', WINDOW_OLDEST, NOW)).summary).toBe('ملخص قديم');
    expect(prisma.whatsAppConversation.update).not.toHaveBeenCalled();
  });

  it('counts only usable messages between the watermark and the window', async () => {
    await service.load('c1', WINDOW_OLDEST, NOW);
    expect(prisma.whatsAppMessage.count).toHaveBeenCalledWith({
      where: {
        conversationId: 'c1',
        createdAt: { gt: ago(5 * HOUR), lt: WINDOW_OLDEST },
        kind: { not: 'NOTIFICATION' },
        NOT: { direction: 'OUT', status: { in: ['FAILED', 'SKIPPED'] } },
      },
    });
  });

  it('never looks back past the 7-day horizon, even without a watermark', async () => {
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ summary: null, summaryUpdatedAt: null, recentProducts: null });
    await service.load('c1', WINDOW_OLDEST, NOW);
    const where = prisma.whatsAppMessage.count.mock.calls[0][0].where;
    expect(where.createdAt.gt).toEqual(ago(SUMMARY_TTL_MS));
    expect(prisma.whatsAppMessage.findFirst).not.toHaveBeenCalled(); // nothing stored → no expiry check
  });

  it('folds 8+ overflowed messages into the summary and moves the watermark to the newest one', async () => {
    prisma.whatsAppMessage.count.mockResolvedValue(8);
    const found = rows(8);
    prisma.whatsAppMessage.findMany.mockResolvedValue([...found].reverse()); // desc from the DB
    summarizer.summarize.mockResolvedValue('ملخص جديد');

    const out = await service.load('c1', WINDOW_OLDEST, NOW);

    expect(prisma.whatsAppMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' }, take: MAX_SUMMARY_SOURCE_MESSAGES }),
    );
    expect(summarizer.summarize).toHaveBeenCalledWith('ملخص قديم', [
      { role: 'user', text: 'رسالة 1' },
      { role: 'model', text: 'رسالة 2' },
      { role: 'user', text: 'رسالة 3' },
      { role: 'model', text: 'رسالة 4' },
      { role: 'user', text: 'رسالة 5' },
      { role: 'model', text: 'رسالة 6' },
      { role: 'user', text: 'رسالة 7' },
      { role: 'model', text: 'رسالة 8' },
    ]);
    expect(prisma.whatsAppConversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', summaryUpdatedAt: ago(5 * HOUR) },
      data: { summary: 'ملخص جديد', summaryUpdatedAt: found[7].createdAt },
    });
    expect(out.summary).toBe('ملخص جديد');
    expect(out.coveredUntil).toEqual(found[7].createdAt); // the bot hides rows the summary now covers
  });

  it('does not summarize 7 overflowed messages', async () => {
    prisma.whatsAppMessage.count.mockResolvedValue(7);
    await service.load('c1', WINDOW_OLDEST, NOW);
    expect(summarizer.summarize).not.toHaveBeenCalled();
  });

  it('keeps the old summary and watermark when the summarizer fails', async () => {
    prisma.whatsAppMessage.count.mockResolvedValue(9);
    prisma.whatsAppMessage.findMany.mockResolvedValue(rows(9).reverse());
    summarizer.summarize.mockResolvedValue(null);

    expect((await service.load('c1', WINDOW_OLDEST, NOW)).summary).toBe('ملخص قديم');
    expect(prisma.whatsAppConversation.updateMany).not.toHaveBeenCalled();
  });

  it('writes nothing when the watermark moved under us', async () => {
    prisma.whatsAppMessage.count.mockResolvedValue(8);
    prisma.whatsAppMessage.findMany.mockResolvedValue(rows(8).reverse());
    summarizer.summarize.mockResolvedValue('ملخص جديد');
    prisma.whatsAppConversation.updateMany.mockResolvedValue({ count: 0 });
    expect((await service.load('c1', WINDOW_OLDEST, NOW)).summary).toBe('ملخص قديم');
  });

  it('skips the overflow check when the window is not full', async () => {
    await service.load('c1', null, NOW);
    expect(prisma.whatsAppMessage.count).not.toHaveBeenCalled();
  });

  it('saves recent products, or clears them when empty', async () => {
    await service.saveRecentProducts('c1', [{ name: 'كالون', slug: null }]);
    expect(prisma.whatsAppConversation.update).toHaveBeenLastCalledWith({
      where: { id: 'c1' },
      data: { recentProducts: [{ name: 'كالون', slug: null }] },
    });
    await service.saveRecentProducts('c1', []);
    expect(prisma.whatsAppConversation.update).toHaveBeenLastCalledWith({
      where: { id: 'c1' },
      data: { recentProducts: Prisma.DbNull },
    });
  });
});
