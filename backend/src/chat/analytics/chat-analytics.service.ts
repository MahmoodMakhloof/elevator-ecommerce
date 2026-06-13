import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface ChatOverview {
  totalConversations: number;
  totalMessages: number;
  conversationsLast7Days: number;
}

@Injectable()
export class ChatAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  // Delegates exist on PrismaClient only after `prisma generate` (run on deploy with the migration).
  private get conversations(): any {
    return (this.prisma as any).chatConversation;
  }
  private get messages(): any {
    return (this.prisma as any).chatMessage;
  }

  async getOverview(): Promise<ChatOverview> {
    const since = new Date(Date.now() - SEVEN_DAYS_MS);
    const [totalConversations, totalMessages, conversationsLast7Days] = await Promise.all([
      this.conversations.count(),
      this.messages.count(),
      this.conversations.count({ where: { createdAt: { gte: since } } }),
    ]);
    return { totalConversations, totalMessages, conversationsLast7Days };
  }

  // Demand signal: which faults/parts customers ask about most.
  async getTopSearchQueries(limit = 10): Promise<{ query: string; count: number }[]> {
    const rows = await this.messages.findMany({
      where: { role: 'assistant' },
      select: { toolCalls: true },
      orderBy: { createdAt: 'desc' },
      take: 2000, // bound the scan; analytics is approximate
    });
    const tally = new Map<string, number>();
    for (const row of rows) {
      const calls = Array.isArray(row.toolCalls) ? row.toolCalls : [];
      for (const call of calls) {
        if (call?.name === 'search_parts' && call?.args?.query) {
          const q = String(call.args.query).trim().toLowerCase();
          if (q) tally.set(q, (tally.get(q) ?? 0) + 1);
        }
      }
    }
    return [...tally.entries()]
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }
}
