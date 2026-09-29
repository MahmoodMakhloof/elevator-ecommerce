import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { MailService } from '../common/mail/mail.service';
import { WhatsAppOutboxService } from '../whatsapp/whatsapp-outbox.service';
import { WhatsAppConfigService } from '../whatsapp/whatsapp-config.service';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import {
  REVIEW_REQUEST_LOOKBACK_MS,
  egyptPhoneToWhatsAppDigits,
  firstNameOf,
  reviewRequestDecision,
  reviewRequestDueAt,
  reviewRequestEmailHtml,
  reviewRequestPath,
  reviewRequestTexts,
} from './review-request.util';

const DETECT_BATCH = 200;
const SEND_BATCH = 50;

export interface ReviewRequestChannels {
  inApp: boolean;
  whatsapp: boolean;
  email: boolean;
}

/**
 * Automatic "rate your order" request, ~48h after delivery, once per order.
 *
 * Orders reach DELIVERED from several code paths (sub-order derivation,
 * delivery notes, admin status edits), so instead of hooking each one this
 * polls — the same durable pattern as the other reconciliation crons:
 *   1. detect: every DELIVERED order without a ReviewRequest row gets one,
 *      due 48h after it was delivered (orderId is unique → idempotent).
 *   2. send: due PENDING rows are claimed (PENDING → SENT, conditional
 *      update) BEFORE anything goes out, so a request is sent at most once
 *      even with overlapping runs.
 *
 * Channels: in-app notification always; WhatsApp only to a chat that has
 * written to us from the customer's own number (never cold-message); email
 * when SMTP is configured (MailService never throws).
 *
 * Runs 09:00–21:59 Cairo so nothing lands at night.
 */
@Injectable()
export class ReviewRequestService {
  private readonly logger = new Logger(ReviewRequestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly mail: MailService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly waConfig: WhatsAppConfigService,
    @Inject(WHATSAPP_ENV) private readonly waEnv: WhatsAppEnv,
  ) {}

  @Cron('*/30 9-21 * * *', { name: 'review-requests', timeZone: 'Africa/Cairo' })
  async run() {
    return this.cronLock.withLock('review-requests', 20 * 60_000, async () => {
      await this.detect();
      await this.sendDue();
    });
  }

  /** Schedule a request for every recently delivered order that has none. */
  async detect(now: Date = new Date()): Promise<number> {
    const orders = await this.prisma.order.findMany({
      where: {
        status: 'DELIVERED',
        updatedAt: { gte: new Date(now.getTime() - REVIEW_REQUEST_LOOKBACK_MS) },
        reviewRequest: { is: null },
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: 'asc' },
      take: DETECT_BATCH,
    });
    if (orders.length === 0) return 0;
    const res = await this.prisma.reviewRequest.createMany({
      data: orders.map((o) => ({ orderId: o.id, dueAt: reviewRequestDueAt(o.updatedAt) })),
      skipDuplicates: true,
    });
    return res.count;
  }

  /** Send every due request once. Returns how many were sent. */
  async sendDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.reviewRequest.findMany({
      where: { status: 'PENDING', dueAt: { lte: now } },
      orderBy: { dueAt: 'asc' },
      take: SEND_BATCH,
      select: {
        id: true,
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            userId: true,
            shippingAddress: true,
            user: { select: { name: true, email: true, phone: true, isActive: true, anonymizedAt: true } },
          },
        },
      },
    });

    let sent = 0;
    for (const req of due) {
      try {
        if (await this.sendOne(req, now)) sent++;
      } catch (err) {
        this.logger.warn(`Review request ${req.id} failed: ${(err as Error).message}`);
      }
    }
    return sent;
  }

  private async sendOne(req: { id: string; order: any }, now: Date): Promise<boolean> {
    const order = req.order;
    const reviewed = (await this.prisma.review.count({ where: { orderId: order.id, userId: order.userId } })) > 0;
    const decision = reviewRequestDecision({
      orderStatus: order.status,
      alreadyReviewed: reviewed,
      userActive: !!order.user?.isActive,
      userAnonymized: !!order.user?.anonymizedAt,
    });
    if (!decision.send) {
      await this.prisma.reviewRequest.updateMany({
        where: { id: req.id, status: 'PENDING' },
        data: { status: 'SKIPPED', channels: { skipped: decision.reason ?? 'skipped' } },
      });
      return false;
    }

    // Claim first: whoever flips PENDING → SENT is the only sender.
    const claim = await this.prisma.reviewRequest.updateMany({
      where: { id: req.id, status: 'PENDING' },
      data: { status: 'SENT', sentAt: now },
    });
    if (claim.count === 0) return false;

    const path = reviewRequestPath(order.id);
    const link = `${this.waEnv.clientUrl}${path}`;
    const firstName = firstNameOf(order.user?.name);
    const texts = reviewRequestTexts({ orderNumber: order.orderNumber, firstName, link });
    const channels: ReviewRequestChannels = { inApp: false, whatsapp: false, email: false };

    let notificationId: string | null = null;
    try {
      // Written directly (not via NotificationsService.create) so no
      // notification side channel mirrors it: WhatsApp is sent explicitly
      // below, exactly once.
      const n = await this.prisma.notification.create({
        data: {
          userId: order.userId,
          type: NotificationType.ORDER_STATUS_CHANGED,
          title: texts.title,
          message: texts.message,
          link: path,
          metadata: { orderId: order.id, orderNumber: order.orderNumber, kind: 'REVIEW_REQUEST' },
        },
      });
      notificationId = n.id;
      channels.inApp = true;
    } catch (err) {
      this.logger.warn(`Review request in-app notification failed for ${order.id}: ${(err as Error).message}`);
    }

    try {
      channels.whatsapp = await this.sendWhatsApp(order, texts.whatsapp, notificationId, now);
    } catch (err) {
      this.logger.warn(`Review request WhatsApp failed for ${order.id}: ${(err as Error).message}`);
    }

    if (order.user?.email) {
      const res = await this.mail.send({
        to: order.user.email,
        subject: texts.emailSubject,
        html: reviewRequestEmailHtml({ orderNumber: order.orderNumber, firstName, link }),
      });
      channels.email = !!res?.sent;
    }

    await this.prisma.reviewRequest.update({ where: { id: req.id }, data: { channels: { ...channels } } });
    return true;
  }

  /**
   * Queue a WhatsApp message to a chat that has already written to us from
   * the customer's own number. Never cold-messages; dormant unless the
   * channel and admin notifications are both enabled.
   */
  private async sendWhatsApp(
    order: { shippingAddress: unknown; user?: { phone?: string | null } | null },
    body: string,
    notificationId: string | null,
    now: Date,
  ): Promise<boolean> {
    if (!this.waEnv.enabled) return false;
    const cfg = await this.waConfig.get();
    if (!cfg.notificationsEnabled) return false;

    const addressPhone =
      order.shippingAddress && typeof order.shippingAddress === 'object'
        ? ((order.shippingAddress as Record<string, unknown>).phone as string | undefined)
        : undefined;
    const numbers = Array.from(
      new Set(
        [order.user?.phone, addressPhone]
          .map((p) => egyptPhoneToWhatsAppDigits(p))
          .filter((d): d is string => !!d),
      ),
    );
    if (numbers.length === 0) return false;

    const conv = await this.prisma.whatsAppConversation.findFirst({
      where: {
        traderId: null,
        lastInboundAt: { not: null },
        OR: [{ phone: { in: numbers } }, { chatId: { in: numbers.map((n) => `${n}@c.us`) } }],
      },
      orderBy: { lastInboundAt: 'desc' },
      select: { id: true },
    });
    if (!conv) return false;

    await this.outbox.enqueue(
      { conversationId: conv.id, kind: 'NOTIFICATION', body, proactive: true, notificationId },
      now,
    );
    return true;
  }
}
