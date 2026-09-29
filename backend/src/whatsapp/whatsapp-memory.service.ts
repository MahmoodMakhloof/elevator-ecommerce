import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationSummarizer } from '../chat/memory/conversation-summarizer';
import {
  RecentProduct,
  SUMMARY_BATCH,
  SUMMARY_TTL_MS,
  isMemoryExpired,
  sanitizeRecentProducts,
} from '../chat/memory/memory-block';
import { USABLE, buildHistory } from './history';

/**
 * Cap on how many overflowed messages one summary call reads. Overflow beyond
 * this is intentionally NOT folded: the watermark jumps to the newest message
 * read, so the oldest excess is dropped rather than summarized.
 */
export const MAX_SUMMARY_SOURCE_MESSAGES = 40;

export interface WhatsAppMemory {
  summary: string | null;
  recentProducts: RecentProduct[];
  /** Messages at or before this instant are covered by `summary`; null when nothing is summarized. */
  coveredUntil: Date | null;
}

/**
 * Server-held memory for a WhatsApp conversation: a rolling summary of what
 * fell out of the bot's 8-message window, plus the last products it showed.
 * The summary is refreshed only once 8+ unsummarized messages have left the
 * window, and forgotten after 7 days without an inbound message.
 */
@Injectable()
export class WhatsAppMemoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summarizer: ConversationSummarizer,
  ) {}

  /** `windowOldestAt`: createdAt of the oldest of the newest HISTORY_WINDOW usable messages; null when fewer exist. */
  async load(conversationId: string, windowOldestAt: Date | null, now: Date): Promise<WhatsAppMemory> {
    const conv = await this.prisma.whatsAppConversation.findUnique({
      where: { id: conversationId },
      select: { summary: true, summaryUpdatedAt: true, recentProducts: true },
    });
    let summary = conv?.summary ?? null;
    let recentProducts = sanitizeRecentProducts(conv?.recentProducts ?? []);
    let watermark = conv?.summaryUpdatedAt ?? null;

    if (summary || recentProducts.length) {
      // The newest inbound is the message being answered; the one before it
      // tells us how long the customer was away.
      const previousInbound = await this.prisma.whatsAppMessage.findFirst({
        where: { conversationId, direction: 'IN' },
        orderBy: { createdAt: 'desc' },
        skip: 1,
        select: { createdAt: true },
      });
      if (isMemoryExpired(previousInbound?.createdAt ?? null, now)) {
        await this.prisma.whatsAppConversation.update({
          where: { id: conversationId },
          data: { summary: null, summaryUpdatedAt: null, recentProducts: Prisma.DbNull },
        });
        summary = null;
        recentProducts = [];
        watermark = null;
      }
    }

    if (!windowOldestAt) return { summary, recentProducts, coveredUntil: summary ? watermark : null };

    const horizon = new Date(now.getTime() - SUMMARY_TTL_MS);
    const floor = watermark && watermark > horizon ? watermark : horizon;
    const where: Prisma.WhatsAppMessageWhereInput = {
      conversationId,
      createdAt: { gt: floor, lt: windowOldestAt },
      ...USABLE,
    };
    const pending = await this.prisma.whatsAppMessage.count({ where });
    if (pending < SUMMARY_BATCH) return { summary, recentProducts, coveredUntil: summary ? watermark : null };

    const rows = await this.prisma.whatsAppMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: MAX_SUMMARY_SOURCE_MESSAGES,
      select: { direction: true, kind: true, status: true, body: true, createdAt: true },
    });
    rows.reverse();
    const next = await this.summarizer.summarize(summary, buildHistory(rows));
    if (!next) return { summary, recentProducts, coveredUntil: summary ? watermark : null };

    // Compare-and-set on the watermark we read, so an older/concurrent fold
    // cannot overwrite a newer summary. Assumes one process serializes replies
    // per conversation; the CAS only guards the residual race.
    const written = await this.prisma.whatsAppConversation.updateMany({
      where: { id: conversationId, summaryUpdatedAt: watermark },
      data: { summary: next, summaryUpdatedAt: rows[rows.length - 1].createdAt },
    });
    if (written.count === 0) return { summary, recentProducts, coveredUntil: summary ? watermark : null };
    return { summary: next, recentProducts, coveredUntil: rows[rows.length - 1].createdAt };
  }

  async saveRecentProducts(conversationId: string, products: RecentProduct[]): Promise<void> {
    await this.prisma.whatsAppConversation.update({
      where: { id: conversationId },
      data: {
        recentProducts: products.length ? (products as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });
  }
}
