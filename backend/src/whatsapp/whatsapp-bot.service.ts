import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChatService, ChatRequestMessage } from '../chat/chat.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { ConversationRef, WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatBotReply } from './format';
import { overAiHourlyCap } from './scheduling';
import { ADMIN_TEXT, WA_TEXT } from './texts';

export const HISTORY_LIMIT = 12;

interface StoredMessage {
  direction: string;
  kind: string;
  status: string;
  body: string;
}

/** Stored WhatsApp messages (oldest first) → the assistant's chat history. */
export function buildHistory(messages: StoredMessage[]): ChatRequestMessage[] {
  const out: ChatRequestMessage[] = [];
  for (const m of messages) {
    if (m.kind === 'NOTIFICATION') continue;
    if (m.direction === 'OUT' && (m.status === 'FAILED' || m.status === 'SKIPPED')) continue;
    const text = (m.body ?? '').trim();
    if (!text) continue;
    const role: ChatRequestMessage['role'] = m.direction === 'IN' ? 'user' : 'model';
    if (!out.length && role === 'model') continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.text = `${last.text}\n${text}`;
    else out.push({ role, text });
  }
  return out;
}

/** The AI reply path: history → ChatService (whatsapp channel) → outbox. */
@Injectable()
export class WhatsAppBotService {
  private readonly logger = new Logger(WhatsAppBotService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly inbox: WhatsAppInboxService,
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
      select: { direction: true, kind: true, status: true, body: true },
    });
    const messages = buildHistory(recent.reverse());
    if (!messages.length || messages[messages.length - 1].role !== 'user') return 'failed';

    try {
      const res = await this.chat.sendMessage({ channel: 'whatsapp', messages });
      const body = formatBotReply(res.reply, res.parts ?? [], this.env.clientUrl);
      if (!body.trim()) return 'failed';
      await this.outbox.enqueue({ conversationId: conv.id, kind: 'AI', body }, now);
      return 'replied';
    } catch (err) {
      this.logger.error(`WhatsApp AI reply failed for ${conv.id}: ${(err as Error).message}`);
      return 'failed';
    }
  }
}
