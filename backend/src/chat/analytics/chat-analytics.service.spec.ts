import { ChatAnalyticsService } from './chat-analytics.service';

describe('ChatAnalyticsService', () => {
  let prisma: any;
  let service: ChatAnalyticsService;

  beforeEach(() => {
    prisma = {
      chatConversation: { count: jest.fn() },
      chatMessage: { count: jest.fn(), findMany: jest.fn() },
    };
    service = new ChatAnalyticsService(prisma);
  });

  it('returns overview counts (total conversations, total messages, conversations in last 7 days)', async () => {
    // getOverview calls conversation.count() [total] then conversation.count(where) [last7]
    prisma.chatConversation.count.mockResolvedValueOnce(10).mockResolvedValueOnce(4);
    prisma.chatMessage.count.mockResolvedValue(57);
    const o = await service.getOverview();
    expect(o).toEqual({ totalConversations: 10, totalMessages: 57, conversationsLast7Days: 4 });
  });

  it('tallies top search_parts queries from assistant tool calls, most frequent first', async () => {
    prisma.chatMessage.findMany.mockResolvedValue([
      { toolCalls: [{ name: 'search_parts', args: { query: 'موتور' } }] },
      { toolCalls: [{ name: 'search_parts', args: { query: 'موتور' } }, { name: 'add_to_cart', args: { itemId: 'i1' } }] },
      { toolCalls: [{ name: 'search_parts', args: { query: 'باب' } }] },
      { toolCalls: null },
    ]);
    const top = await service.getTopSearchQueries(10);
    expect(top[0]).toEqual({ query: 'موتور', count: 2 });
    expect(top).toContainEqual({ query: 'باب', count: 1 });
  });
});
