import { ChatPersistenceService } from './chat-persistence.service';

describe('ChatPersistenceService', () => {
  let prisma: any;
  let service: ChatPersistenceService;

  beforeEach(() => {
    prisma = {
      chatConversation: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      chatMessage: { create: jest.fn() },
    };
    service = new ChatPersistenceService(prisma);
  });

  it('creates a new conversation when none is given, and saves user + assistant messages', async () => {
    prisma.chatConversation.create.mockResolvedValue({ id: 'c1' });
    const res = await service.recordTurn({
      userId: 'u1',
      userText: 'صوت عالي',
      assistantText: 'جرب القطعة دي',
      hadImage: false,
      toolCalls: [{ name: 'search_parts', args: { query: 'صوت' } }],
    });
    expect(prisma.chatConversation.create).toHaveBeenCalledWith({ data: { userId: 'u1' } });
    expect(res).toEqual({ conversationId: 'c1' });
    expect(prisma.chatMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ conversationId: 'c1', role: 'user', content: 'صوت عالي', hadImage: false }) }),
    );
    expect(prisma.chatMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ conversationId: 'c1', role: 'assistant', content: 'جرب القطعة دي', toolCalls: [{ name: 'search_parts', args: { query: 'صوت' } }] }) }),
    );
  });

  it('reuses an existing conversation owned by the same user', async () => {
    prisma.chatConversation.findUnique.mockResolvedValue({ id: 'c1', userId: 'u1' });
    const res = await service.recordTurn({ userId: 'u1', conversationId: 'c1', userText: 'a', assistantText: 'b' });
    expect(prisma.chatConversation.create).not.toHaveBeenCalled();
    expect(res.conversationId).toBe('c1');
  });

  it('creates a fresh conversation when the given id belongs to another user (no cross-user append)', async () => {
    prisma.chatConversation.findUnique.mockResolvedValue({ id: 'c1', userId: 'OTHER' });
    prisma.chatConversation.create.mockResolvedValue({ id: 'c2' });
    const res = await service.recordTurn({ userId: 'u1', conversationId: 'c1', userText: 'a', assistantText: 'b' });
    expect(prisma.chatConversation.create).toHaveBeenCalled();
    expect(res.conversationId).toBe('c2');
  });
});
