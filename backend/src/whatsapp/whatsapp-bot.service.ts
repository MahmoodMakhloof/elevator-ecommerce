import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_UNSUMMARIZED_TURNS } from '../chat/memory/memory-block';
import { ChatService } from '../chat/chat.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { ConversationRef, WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatBotReply, withCartLink } from './format';
import { WhatsAppBotToolsService } from './whatsapp-bot-tools';
import { overAiHourlyCap } from './scheduling';
import { ADMIN_TEXT, WA_TEXT } from './texts';
import { withSignInLink } from './whatsapp-account-tools';
import { USABLE, buildHistory } from './history';
import { WhatsAppMemoryService, WhatsAppMemory } from './whatsapp-memory.service';

export { buildHistory } from './history';

/** A photo the customer sent with their newest message (base64, type checked from the bytes). */
export type ChatImage = { mimeType: string; data: string };

/** Newest messages the model always sees; older ones are folded into the summary. */
export const HISTORY_LIMIT = 8;
/** Usable rows fetched: everything newer than the summary watermark, up to the window plus an unfilled batch. */
export const HISTORY_FETCH_LIMIT = MAX_UNSUMMARIZED_TURNS;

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
    private readonly botTools: WhatsAppBotToolsService,
  ) {}

  async reply(conv: ConversationRef, now: Date = new Date(), image?: ChatImage): Promise<'replied' | 'rate-limited' | 'failed'> {
    const aiLastHour = await this.prisma.whatsAppMessage.count({
      where: { conversationId: conv.id, direction: 'OUT', kind: 'AI', createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
    });
    if (overAiHourlyCap(aiLastHour)) {
      await this.inbox.handoff(conv, WA_TEXT.rateLimitHandoff, ADMIN_TEXT.rateLimitTitle, 'تخطّى حد 20 رد آلي في الساعة', now);
      return 'rate-limited';
    }

    const recent = await this.prisma.whatsAppMessage.findMany({
      where: { conversationId: conv.id, ...USABLE },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_FETCH_LIMIT,
      select: { direction: true, kind: true, status: true, body: true, createdAt: true },
    });
    // Oldest of the newest HISTORY_LIMIT rows: anything older may be folded into the summary.
    const windowOldestAt = recent.length >= HISTORY_LIMIT ? recent[HISTORY_LIMIT - 1].createdAt : null;
    const chronological = [...recent].reverse();
    const all = buildHistory(chronological);
    if (!all.length || all[all.length - 1].role !== 'user') return 'failed';

    const memory: WhatsAppMemory = await this.memory.load(conv.id, windowOldestAt, now).catch((err) => {
      this.logger.warn(`WhatsApp memory unavailable for ${conv.id}: ${(err as Error).message}`);
      return { summary: null, recentProducts: [], coveredUntil: null };
    });

    // Show every row newer than the summary watermark (all of them when there is no summary).
    const covered = memory.coveredUntil;
    const visible = covered ? chronological.filter((r) => !r.createdAt || r.createdAt > covered) : chronological;
    const messages = buildHistory(visible);
    if (!messages.length || messages[messages.length - 1].role !== 'user') return 'failed';
    // Only the newest turn carries the photo; history keeps its text ("[صورة]" or the caption).
    if (image) messages[messages.length - 1].image = image;

    try {
      // A photo from a linked customer is kept for a quote request / technician job (COMPLETE-MARKET).
      if (image) await this.botTools.rememberPhoto?.(conv.chatId, image).catch(() => undefined);
      // Bound to this chat: the tools only ever act for the account of the number that is writing.
      const tools = this.botTools.forChat(conv.chatId, (await this.botTools.accountFor?.(conv.chatId)) ?? null);
      const res = await this.chat.sendMessage({
        channel: 'whatsapp',
        messages,
        summary: memory.summary,
        recentProducts: memory.recentProducts,
        channelTools: tools,
      });
      const body = withSignInLink(
        withCartLink(formatBotReply(res.reply, res.parts ?? [], this.env.clientUrl), tools.cartLinks[tools.cartLinks.length - 1]),
        tools.signInLink,
      );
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
