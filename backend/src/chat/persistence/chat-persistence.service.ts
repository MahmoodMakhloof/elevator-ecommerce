import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface RecordTurnParams {
  userId: string;
  conversationId?: string;
  userText: string;
  hadImage?: boolean;
  assistantText: string;
  toolCalls?: unknown;
}

@Injectable()
export class ChatPersistenceService {
  constructor(private readonly prisma: PrismaService) {}

  // chatConversation / chatMessage delegates exist on PrismaClient only AFTER
  // `prisma generate` (run on deploy alongside the migration). Until then they
  // are accessed loosely so the module compiles against the current client.
  private get conversations(): any {
    return (this.prisma as any).chatConversation;
  }
  private get messages(): any {
    return (this.prisma as any).chatMessage;
  }

  async recordTurn(params: RecordTurnParams): Promise<{ conversationId: string }> {
    let conversationId = params.conversationId;

    if (conversationId) {
      const existing = await this.conversations.findUnique({ where: { id: conversationId } });
      if (!existing || existing.userId !== params.userId) {
        conversationId = undefined; // don't append to a missing/foreign conversation
      }
    }
    if (!conversationId) {
      const created = await this.conversations.create({ data: { userId: params.userId } });
      conversationId = created.id;
    }

    await this.messages.create({
      data: {
        conversationId,
        role: 'user',
        content: params.userText,
        hadImage: params.hadImage ?? false,
      },
    });
    await this.messages.create({
      data: {
        conversationId,
        role: 'assistant',
        content: params.assistantText,
        toolCalls: params.toolCalls ?? undefined,
      },
    });
    // bump updatedAt (Prisma @updatedAt updates on any update call)
    await this.conversations.update({ where: { id: conversationId }, data: {} });

    return { conversationId: conversationId as string };
  }

  /**
   * The server's own record of a signed-in user's conversation, so a client
   * cannot forge prior assistant turns. Null when the conversation is missing
   * or belongs to someone else — the caller then falls back to client replay.
   */
  async loadHistory(
    userId: string,
    conversationId: string,
    limit = 40,
  ): Promise<{ role: 'user' | 'model'; text: string }[] | null> {
    const conversation = await this.conversations.findUnique({ where: { id: conversationId } });
    if (!conversation || conversation.userId !== userId) return null;

    // Newest first so `take` keeps the most recent turns. A user row and its
    // assistant reply are written back to back and can share a createdAt;
    // role asc puts 'assistant' before 'user' inside a tie, which the reverse
    // below turns into the correct user → assistant order.
    const rows: { role: string; content: string }[] = await this.messages.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: 'desc' }, { role: 'asc' }],
      take: limit,
      select: { role: true, content: true },
    });

    const turns = rows.reverse().map((row) => ({
      role: row.role === 'assistant' ? ('model' as const) : ('user' as const),
      text: row.content,
    }));
    // The model API requires the history to open with a user turn.
    const firstUser = turns.findIndex((t) => t.role === 'user');
    return firstUser === -1 ? [] : turns.slice(firstUser);
  }
}
