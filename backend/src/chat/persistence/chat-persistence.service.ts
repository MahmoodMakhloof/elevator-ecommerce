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
}
