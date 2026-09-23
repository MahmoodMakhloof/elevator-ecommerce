import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';

export interface ConversationRef {
  id: string;
  chatId: string;
  phone?: string | null;
  displayName?: string | null;
}

export const ADMIN_INBOX_LINK = '/dashboard/whatsapp';

/** Human handoff and admin alerts, shared by the inbound router, bot and admin API. */
@Injectable()
export class WhatsAppInboxService {
  private readonly logger = new Logger(WhatsAppInboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: WhatsAppConfigService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly notifications: NotificationsService,
  ) {}

  async humanUntil(now: Date): Promise<Date> {
    const cfg = await this.config.get();
    return new Date(now.getTime() + cfg.handoffHours * 3_600_000);
  }

  /** Switch to HUMAN, acknowledge to the customer and alert the admins. */
  async handoff(conv: ConversationRef, ack: string, adminTitle: string, preview: string, now = new Date()) {
    await this.prisma.whatsAppConversation.update({
      where: { id: conv.id },
      data: { mode: 'HUMAN', humanUntil: await this.humanUntil(now) },
    });
    await this.outbox.enqueue({ conversationId: conv.id, kind: 'SYSTEM', body: ack }, now);
    await this.notifyAdmin(conv, adminTitle, preview);
  }

  /** Admin-wide alert (no user/trader scope). Never throws. */
  async notifyAdmin(conv: ConversationRef, title: string, preview: string): Promise<void> {
    try {
      const who = conv.displayName || conv.phone || conv.chatId;
      const short = preview.length > 140 ? `${preview.slice(0, 139)}…` : preview;
      await this.notifications.create({
        type: NotificationType.SYSTEM_ALERT,
        title,
        message: `${who}: ${short}`,
        link: ADMIN_INBOX_LINK,
        metadata: { whatsappConversationId: conv.id },
      });
    } catch (err) {
      this.logger.warn(`WhatsApp admin alert failed: ${(err as Error).message}`);
    }
  }
}
