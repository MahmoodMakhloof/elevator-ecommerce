import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatOrderMilestone, orderMilestone } from './order-status';

const TICK_MS = 60_000;
const LOCK_TTL_MS = 55_000;
/** Only orders touched this recently are looked at; older news is stale. */
export const ORDER_NOTICE_LOOKBACK_MS = 48 * 3_600_000;
const SCAN_LIMIT = 500;

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/**
 * Proactive order updates for customers who linked their WhatsApp.
 *
 * Order status moves in many places (admin, suppliers, sub-order roll-ups,
 * payment review), so instead of hooking each of them this scans recently
 * updated orders of linked customers once a minute and announces each order's
 * current milestone at most once — `whatsapp_order_notices (orderId, event)`
 * is the idempotency key. Pacing, daily caps, quiet hours and 24h expiry are
 * the outbox's job, as for every proactive message.
 */
@Injectable()
export class WhatsAppOrderNotifierService {
  private readonly logger = new Logger(WhatsAppOrderNotifierService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: WhatsAppConfigService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly cronLock: CronLockService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  @Interval(TICK_MS)
  async onInterval(): Promise<void> {
    if (!this.env.enabled || this.running) return;
    this.running = true;
    try {
      await this.cronLock.withLock('whatsapp-order-notices', LOCK_TTL_MS, () => this.scan());
    } catch (err) {
      this.logger.error(`WhatsApp order notices failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Returns how many messages were queued. */
  async scan(now: Date = new Date()): Promise<number> {
    if (!this.env.enabled) return 0;
    const cfg = await this.config.get();
    if (!cfg.notificationsEnabled) return 0;

    const orders = await this.prisma.order.findMany({
      where: {
        updatedAt: { gte: new Date(now.getTime() - ORDER_NOTICE_LOOKBACK_MS) },
        user: { whatsappNotify: true, whatsappChatId: { not: null }, isActive: true },
      },
      orderBy: { updatedAt: 'desc' },
      take: SCAN_LIMIT,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        depositStatus: true,
        depositPercent: true,
        depositAmount: true,
        paymentReceiptRejectedReason: true,
        total: true,
        subOrders: { select: { status: true, deliveryFee: true } },
        updatedAt: true,
        user: { select: { whatsappChatId: true, whatsappLinkedAt: true } },
      },
    });

    let queued = 0;
    for (const o of orders) {
      const event = orderMilestone(o);
      const chatId = o.user?.whatsappChatId;
      if (!event || !chatId) continue;
      // Changes from before the link are history (linking marks them seen too).
      if (o.user.whatsappLinkedAt && o.updatedAt < o.user.whatsappLinkedAt) continue;

      // Never cold-message: the chat must have written to us.
      const conv = await this.prisma.whatsAppConversation.findUnique({
        where: { chatId },
        select: { id: true, lastInboundAt: true },
      });
      if (!conv?.lastInboundAt) continue;

      try {
        await this.prisma.whatsAppOrderNotice.create({ data: { orderId: o.id, event } });
      } catch (err) {
        if (isUniqueViolation(err)) continue;
        throw err;
      }
      await this.outbox.enqueue(
        {
          conversationId: conv.id,
          kind: 'NOTIFICATION',
          body: formatOrderMilestone(event, o, this.env.clientUrl),
          proactive: true,
        },
        now,
      );
      queued++;
    }
    return queued;
  }
}
