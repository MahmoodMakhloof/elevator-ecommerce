import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChatService } from '../chat/chat.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { ConversationRef, WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatBotReply } from './format';
import { overAiHourlyCap } from './scheduling';
import { ADMIN_TEXT, WA_TEXT } from './texts';
import { buildHistory } from './history';
import { WhatsAppMemoryService, WhatsAppMemory } from './whatsapp-memory.service';

export { buildHistory } from './history';

export const HISTORY_LIMIT = 8;

/** The AI reply path: history → ChatService (whatsapp channel) → outbox. */
@Injectable()
export class WhatsAppBotService {
  private readonly logger = new Logger(WhatsAppBotService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly inbox: WhatsAppInboxService,
    private readonly memory: WhatsAppMemoryService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  async reply(conv: ConversationRef, now: Date = new Date()): Promise<'replied' | 'rate-limited' | 'failed'> {
    const aiLastHour = await this.prisma.whatsAppMessage.count({
      where: { conversationId: conv.id, direction: 'OUT', kind: 'AI', createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
    });
    if (overAiHourlyCap(aiLastHour)) {
      await this.inbox.handoff(conv, WA_TEXT.rateLimitHandoff, ADMIN_TEXT.rateLimitTitle, 'تخطّى حد 20 رد آلي في الساعة', now);
      return 'rate-limited';
    }

    const recent = await this.prisma.whatsAppMessage.findMany({
      where: { conversationId: conv.id },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
      select: { direction: true, kind: true, status: true, body: true, createdAt: true },
    });
    // Oldest message of a FULL window; anything older is summary territory.
    const windowOldestAt = recent.length === HISTORY_LIMIT ? recent[recent.length - 1].createdAt : null;
    const messages = buildHistory([...recent].reverse());
    if (!messages.length || messages[messages.length - 1].role !== 'user') return 'failed';

    const memory: WhatsAppMemory = await this.memory.load(conv.id, windowOldestAt, now).catch((err) => {
      this.logger.warn(`WhatsApp memory unavailable for ${conv.id}: ${(err as Error).message}`);
      return { summary: null, recentProducts: [] };
    });

    try {
      const res = await this.chat.sendMessage({
        channel: 'whatsapp',
        messages,
        summary: memory.summary,
        recentProducts: memory.recentProducts,
      });
      const body = formatBotReply(res.reply, res.parts ?? [], this.env.clientUrl);
      if (!body.trim()) return 'failed';
      await this.outbox.enqueue({ conversationId: conv.id, kind: 'AI', body }, now);
      const products = res.recentProducts ?? [];
      if (JSON.stringify(products) !== JSON.stringify(memory.recentProducts)) {
        await this.memory.saveRecentProducts(conv.id, products).catch((err) => {
          this.logger.warn(`WhatsApp recentProducts save failed for ${conv.id}: ${(err as Error).message}`);
        });
      }
      return 'replied';
    } catch (err) {
      this.logger.error(`WhatsApp AI reply failed for ${conv.id}: ${(err as Error).message}`);
      return 'failed';
    }
  }
}
