import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { newShareToken } from './cabin-share';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { notificationI18n } from '../notifications/notification-i18n';
import { WalletService } from '../wallet/wallet.service';
import { TendersService } from '../tenders/tenders.service';
import { DepositEscrowService } from './deposit-escrow.service';
import { CommissionService } from '../commissions/commission.service';
import { CronLockService } from '../common/cron-lock.service';
import { getNumericSetting } from '../common/platform-settings.util';
import { round2, toDecimal, toNumber } from '../common/money.util';
import { WALLET_CHECKOUT_KEY, clientPayKey, orderWalletKeys, transferDue, walletSplit } from '../orders/order-wallet';
import { readFlag } from '../orders/priced-supplier';
import { auditRefund, refundCabinWalletPartTx } from '../orders/wallet-refund';
import { isQuietNow } from '../common/quiet-hours';
import {
  CABIN_DESIGN_REMINDER_KEY,
  CABIN_DISPUTE_DAYS_KEY,
  CABIN_TENDER_SERVICE_SLUG,
  conversionStats,
  designReminderDue,
  releaseDue,
} from './cabin-commerce';

/**
 * Cabin commerce (docs/STORE.md "Cabin"): wallet pays the deposit, the
 * customer confirms delivery («استلمت الكابينة») which releases the escrow
 * after the dispute window, one reminder for an abandoned design with
 * «اطلب الآن» / «اطلب عروض من مصانع» (a tender, category cabin-manufacturing),
 * and the admin designs → orders conversion figures.
 */
@Injectable()
export class CabinCommerceService {
  private readonly logger = new Logger(CabinCommerceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly escrow: DepositEscrowService,
    private readonly tenders: TendersService,
    private readonly commission: CommissionService,
    private readonly cronLock?: CronLockService,
  ) {}

  /** Cron entry points run under the shared lock (one instance at a time). */
  private locked<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
    return this.cronLock ? this.cronLock.withLock(name, 50 * 60_000, fn) : fn();
  }

  // ───────────────────────────── wallet ─────────────────────────────

  /** Pay (the rest of) a cabin deposit from the wallet; a full cover confirms it. */
  async payDepositFromWallet(userId: string, orderId: string, amount?: number, clientKey?: string) {
    if (!(await readFlag(this.prisma as any, WALLET_CHECKOUT_KEY, true))) {
      throw new BadRequestException({ statusCode: 400, code: 'WALLET_PAY_DISABLED', message: 'الدفع من المحفظة غير متاح حالياً.' });
    }
    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.cabinOrder.findUnique({ where: { id: orderId } });
      if (!order || order.userId !== userId) throw new NotFoundException('Cabin order not found');
      // A retried tap with the same client key replays: nothing more is debited.
      const payKey = clientKey ? clientPayKey('cabin', orderId, clientKey) : undefined;
      if (payKey && (await tx.walletTransaction.findUnique({ where: { idempotencyKey: payKey } }))) {
        return { order, debit: 0, coversAll: false, entry: null as any, description: '', replayed: true };
      }
      if (order.status === 'CANCELLED') throw new BadRequestException('This cabin order is cancelled');
      if (order.depositStatus !== 'PENDING') {
        // RECEIPT_SUBMITTED: a transfer is already claimed for this deposit;
        // paying it again from the wallet would collect it twice.
        throw new BadRequestException({
          statusCode: 400,
          code: order.depositStatus === 'RECEIPT_SUBMITTED' ? 'RECEIPT_PENDING_REVIEW' : 'NOTHING_TO_PAY',
          message: `Nothing to pay: the deposit is ${order.depositStatus}`,
        });
      }
      const w = await tx.customerWallet.upsert({ where: { userId }, create: { userId }, update: {} });
      if (String((w as any).currency ?? 'EGP') !== String(order.currency ?? 'EGP')) {
        throw new BadRequestException({ statusCode: 400, code: 'WALLET_CURRENCY', message: 'Pay this deposit by bank transfer.' });
      }
      const rows = (await (tx as any).$queryRaw(
        Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${w.id} FOR UPDATE`,
      )) as { balance: unknown }[];
      const split = walletSplit(order.depositAmount, order.walletPaidAmount, rows[0]?.balance ?? 0, amount);
      if (split.walletDebit <= 0) {
        throw new BadRequestException({ statusCode: 400, code: 'INSUFFICIENT_BALANCE', message: 'رصيد المحفظة لا يكفي.' });
      }
      const description = `دفع عربون طلب الكابينة ${order.orderNumber} من المحفظة`;
      const entry = await this.wallet.applyEntryTx(tx, w.id, {
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount: split.walletDebit,
        reference: `cabin:${order.orderNumber}`,
        idempotencyKey: payKey ?? orderWalletKeys.pay('cabin', orderId, order.walletPaidAmount),
        description,
        createdById: userId,
      });
      if (entry.replayed) return { order, debit: 0, coversAll: false, entry, description, replayed: true };
      await tx.cabinOrder.update({
        where: { id: orderId },
        data: {
          walletPaidAmount: { increment: split.walletDebit },
          ...(split.coversAll
            ? { depositStatus: 'CONFIRMED', depositConfirmedAt: new Date(), depositConfirmedBy: 'WALLET' }
            : {}),
        },
      });
      if (split.coversAll) {
        // The escrow received it: same RECEIVED movement an admin confirm writes.
        await tx.depositTransaction.create({
          data: {
            cabinOrderId: orderId,
            type: 'RECEIVED',
            amount: order.depositAmount,
            reference: `WALLET${toNumber(order.walletPaidAmount) > 0 ? '+TRANSFER' : ''}`,
            receiptUrl: order.depositReceiptUrl,
            performedById: userId,
            notes: `Wallet ${round2(toDecimal(order.walletPaidAmount).plus(split.walletDebit)).toString()} EGP`,
          },
        });
      }
      return { order, debit: split.walletDebit, coversAll: split.coversAll, entry, description, replayed: false };
    });

    if (outcome.debit > 0) {
      await this.wallet.recordWalletAudit({
        userId,
        actorId: userId,
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount: outcome.debit,
        transactionId: outcome.entry.transactionId,
        balanceAfter: outcome.entry.balanceAfter,
        description: outcome.description,
      });
    }
    if (outcome.coversAll) await this.escrow.startChainAfterFunding(orderId);
    const walletPaid = toNumber(round2(toDecimal(outcome.order.walletPaidAmount).plus(outcome.debit)));
    return {
      orderId,
      walletDebited: outcome.debit,
      walletPaid,
      transferDue: transferDue(outcome.order.depositAmount, walletPaid),
      depositConfirmed: outcome.replayed ? outcome.order.depositStatus === 'CONFIRMED' : outcome.coversAll,
      ...(outcome.replayed ? { replayed: true } : {}),
    };
  }

  /**
   * The wallet part of a deposit goes back to the wallet (orders/wallet-refund.ts
   * cabinWalletRefundDue: cancelled unconfirmed, REFUNDED by finance, or WAIVED).
   * Every cancel path already does this inside its own transaction; this is the
   * idempotent catch-up (legacy rows, the retry cron). Exactly once: one ledger
   * key per order, credited by SYSTEM. Returns what was credited now.
   */
  async refundWalletPart(orderId: string, actorId: string): Promise<number> {
    const outcome = await this.prisma.$transaction((tx) => refundCabinWalletPartTx(tx, this.wallet, orderId));
    await auditRefund(this.wallet, outcome, actorId);
    return outcome.amount;
  }

  /** Hourly-ish retry of wallet parts left pending (walletRefundPending), one instance at a time. */
  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'cabin-wallet-refund-retry' })
  async retryPendingWalletRefunds() {
    return this.locked('cabin-wallet-refund-retry', async () => {
      const rows = await this.prisma.cabinOrder.findMany({ where: { walletRefundPending: true }, select: { id: true }, take: 50 });
      let refunded = 0;
      for (const { id } of rows) {
        try {
          if ((await this.refundWalletPart(id, 'SYSTEM')) > 0) refunded++;
        } catch (err) {
          this.logger.error(`Cabin wallet refund retry failed for ${id}: ${(err as Error).message}`);
        }
      }
      return refunded;
    });
  }

  // ─────────────────────── customer-confirmed delivery ───────────────────────

  /** «استلمت الكابينة». SHIPPED orders become DELIVERED (commission accrues). */
  async confirmReceived(userId: string, orderId: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) throw new NotFoundException('Cabin order not found');
    if (order.status !== 'SHIPPED' && order.status !== 'DELIVERED') {
      throw new BadRequestException({ statusCode: 400, code: 'CABIN_NOT_SHIPPED', message: 'You can confirm receipt once the cabin is shipped.' });
    }
    if (order.customerConfirmedAt) return this.deliveryState(orderId);
    const now = new Date();
    const { count } = await this.prisma.cabinOrder.updateMany({
      where: { id: orderId, userId, status: { in: ['SHIPPED', 'DELIVERED'] }, customerConfirmedAt: null },
      data: {
        customerConfirmedAt: now,
        ...(order.status === 'SHIPPED' ? { status: 'DELIVERED', deliveredAt: now } : {}),
      },
    });
    if (count === 1 && order.status === 'SHIPPED') {
      try {
        await this.commission.accrueCabinOrderCommission(orderId);
      } catch (err) {
        this.logger.error(`Commission accrual failed for cabin order ${orderId}: ${(err as Error).message}`);
      }
    }
    if (count === 1 && order.manufacturerId) {
      // The factory (trader portal / business app): its payout follows the window.
      try {
        const days = await getNumericSetting(this.prisma, CABIN_DISPUTE_DAYS_KEY, 3);
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              traderId: order.manufacturerId,
              type: 'ORDER_STATUS_CHANGED',
              title: 'العميل أكد استلام الكابينة',
              message: `العميل أكد استلام الطلب ${order.orderNumber}. يُحرَّر مستحقك تلقائياً بعد ${days} يوم ما لم يُبلّغ العميل عن مشكلة.`,
              link: `/dashboard/cabin-orders/${orderId}`,
              metadata: { cabinOrderId: orderId },
            },
          }),
        );
      } catch (err) {
        this.logger.warn(`Factory notice failed for cabin order ${orderId}: ${(err as Error).message}`);
      }
    }
    if (count === 1) {
      await this.notifyAdmins(
        'العميل أكد استلام الكابينة',
        `العميل أكد استلام كابينة الطلب ${order.orderNumber}. سيتم تحرير العربون تلقائياً بعد مهلة الاعتراض ما لم يُبلّغ عن مشكلة.`,
        orderId,
      );
    }
    return this.deliveryState(orderId);
  }

  /** «عندي مشكلة» within the window: stops the automatic release. */
  async openDispute(userId: string, orderId: string, reason: string) {
    const text = (reason ?? '').trim();
    if (text.length < 5) throw new BadRequestException('Describe the problem (at least 5 characters)');
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) throw new NotFoundException('Cabin order not found');
    if (order.depositStatus === 'SETTLED') {
      throw new BadRequestException({ statusCode: 400, code: 'CABIN_ALREADY_SETTLED', message: 'The deposit was already released; contact support.' });
    }
    if (order.status !== 'SHIPPED' && order.status !== 'DELIVERED') {
      throw new BadRequestException('Only a shipped or delivered cabin can be disputed');
    }
    // Conditional: an auto-release that settled meanwhile must not be marked disputed.
    const { count } = await this.prisma.cabinOrder.updateMany({
      where: { id: orderId, userId, depositStatus: { not: 'SETTLED' } },
      data: { disputeOpenedAt: order.disputeOpenedAt ?? new Date(), disputeReason: text.slice(0, 2000) },
    });
    if (count !== 1) {
      throw new BadRequestException({ statusCode: 400, code: 'CABIN_ALREADY_SETTLED', message: 'The deposit was already released; contact support.' });
    }
    await this.notifyAdmins(
      'نزاع على طلب كابينة',
      `العميل أبلغ عن مشكلة في طلب الكابينة ${order.orderNumber}: ${text.slice(0, 300)}. التسوية متوقفة حتى تراجعها.`,
      orderId,
    );
    return this.deliveryState(orderId);
  }

  /**
   * Admin decides a dispute. RELEASE: close it and release now (escrow →
   * payables). KEEP: the dispute stays open, so the hourly auto-release never
   * picks the order up; finance settles or refunds it by hand (the existing
   * escrow screens).
   */
  async resolveDispute(orderId: string, adminId: string, action: 'RELEASE' | 'KEEP') {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Cabin order not found');
    if (action === 'RELEASE') {
      await this.prisma.cabinOrder.update({
        where: { id: orderId },
        data: { disputeOpenedAt: null, customerConfirmedAt: order.customerConfirmedAt ?? new Date() },
      });
      const released = await this.escrow.releaseToPayables(orderId, adminId);
      return { ...(await this.deliveryState(orderId)), released };
    }
    if (!order.disputeOpenedAt) {
      await this.prisma.cabinOrder.update({
        where: { id: orderId },
        data: { disputeOpenedAt: new Date(), disputeReason: order.disputeReason ?? 'Held by admin for manual settlement' },
      });
    }
    return this.deliveryState(orderId);
  }

  async deliveryState(orderId: string) {
    const o = await this.prisma.cabinOrder.findUnique({
      where: { id: orderId },
      select: { id: true, status: true, depositStatus: true, customerConfirmedAt: true, disputeOpenedAt: true, disputeReason: true, walletPaidAmount: true, depositAmount: true },
    });
    if (!o) throw new NotFoundException('Cabin order not found');
    const days = await getNumericSetting(this.prisma, CABIN_DISPUTE_DAYS_KEY, 3);
    return {
      ...o,
      walletPaidAmount: toNumber(o.walletPaidAmount),
      depositAmount: toNumber(o.depositAmount),
      transferDue: transferDue(o.depositAmount, o.walletPaidAmount),
      disputeWindowDays: days,
      releaseAt: o.customerConfirmedAt ? new Date(o.customerConfirmedAt.getTime() + days * 86_400_000) : null,
    };
  }

  /** Hourly: release escrows whose dispute window has passed. */
  @Cron(CronExpression.EVERY_HOUR, { name: 'cabin-escrow-auto-release' })
  async releaseDueEscrowsCron() {
    await this.locked('cabin-escrow-auto-release', () => this.releaseDueEscrows());
  }

  async releaseDueEscrows(now = new Date()) {
    const days = await getNumericSetting(this.prisma, CABIN_DISPUTE_DAYS_KEY, 3);
    const candidates = await this.prisma.cabinOrder.findMany({
      where: { status: 'DELIVERED', depositStatus: 'CONFIRMED', customerConfirmedAt: { not: null }, disputeOpenedAt: null },
      select: { id: true, customerConfirmedAt: true, disputeOpenedAt: true, depositStatus: true, status: true },
      take: 100,
    });
    let released = 0;
    for (const c of candidates) {
      if (!releaseDue(c, days, now)) continue;
      try {
        if (await this.escrow.releaseToPayables(c.id)) released++;
      } catch (err) {
        this.logger.warn(`Escrow auto-release failed for cabin order ${c.id}: ${(err as Error).message}`);
      }
    }
    return { candidates: candidates.length, released };
  }

  // ─────────────────────── abandoned design reminder ───────────────────────

  /** Hourly: one reminder for a saved design with no order after N hours (0 = off). */
  @Cron(CronExpression.EVERY_HOUR, { name: 'cabin-design-reminder' })
  async remindAbandonedDesignsCron() {
    await this.locked('cabin-design-reminder', () => this.remindAbandonedDesigns());
  }

  async remindAbandonedDesigns(now = new Date()) {
    const hours = await getNumericSetting(this.prisma, CABIN_DESIGN_REMINDER_KEY, 48);
    if (!(hours > 0)) return { reminded: 0 };
    // The studio is Egypt-only: no reminder push during quiet hours (configured window, Cairo time).
    if (await isQuietNow(this.prisma, 'Africa/Cairo', now)) return { reminded: 0 };
    const cutoff = new Date(now.getTime() - hours * 3_600_000);
    const designs = await this.prisma.cabinDesign.findMany({
      where: { status: 'DRAFT', reminderSentAt: null, updatedAt: { lt: cutoff }, cabinOrder: null },
      select: { id: true, userId: true, name: true, status: true, updatedAt: true, reminderSentAt: true },
      take: 200,
    });
    let reminded = 0;
    for (const d of designs) {
      if (!designReminderDue({ ...d, hasOrder: false }, hours, now)) continue;
      // Claim first so two instances never both send it.
      const { count } = await this.prisma.cabinDesign.updateMany({
        where: { id: d.id, reminderSentAt: null },
        data: { reminderSentAt: now },
      });
      if (count !== 1) continue;
      const name = d.name || 'تصميمك';
      try {
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              userId: d.userId,
              type: 'SYSTEM_ALERT',
              title: 'تصميم الكابينة في انتظارك',
              message: `صممت كابينة «${name}» ولم تطلبها بعد. اطلبها الآن أو اطلب عروضاً من المصانع.`,
              link: `/studio/designs?design=${d.id}`,
              metadata: {
                cabinDesignId: d.id,
                kind: 'CABIN_DESIGN_REMINDER',
                actions: [
                  { id: 'ORDER_NOW', labelAr: 'اطلب الآن', labelEn: 'Order now' },
                  { id: 'REQUEST_FACTORY_OFFERS', labelAr: 'اطلب عروض من مصانع', labelEn: 'Ask factories for offers' },
                ],
                ...notificationI18n('cabin.designReminder.title', 'cabin.designReminder.body', { name }),
              } as any,
            },
          }),
        );
        reminded++;
      } catch (err) {
        this.logger.warn(`Design reminder failed for ${d.id}: ${(err as Error).message}`);
      }
    }
    return { reminded };
  }

  /**
   * «اطلب عروض أسعار من المصانع»: a request for quotes (a tender, category
   * cabin-manufacturing) built from the design and published at once — free for the
   * customer and the factories; only cabin factories see and bid on it. 409
   * CABIN_TENDER_CATEGORY_MISSING when the category is not active.
   */
  async requestFactoryOffers(userId: string, designId: string, body: { countryCode?: string; deadlineDays?: number } = {}) {
    let design = await this.prisma.cabinDesign.findUnique({ where: { id: designId } });
    if (!design || design.userId !== userId) throw new NotFoundException('Cabin design not found');
    // The factories quote from the design itself: make sure it has a view-only link.
    if (!design.shareToken) {
      await this.prisma.cabinDesign.updateMany({ where: { id: designId, userId, shareToken: null }, data: { shareToken: newShareToken(), sharedAt: new Date() } });
      design = (await this.prisma.cabinDesign.findUnique({ where: { id: designId } }))!;
    }
    const category = await this.prisma.serviceCategory.findUnique({ where: { slug: CABIN_TENDER_SERVICE_SLUG } });
    if (!category || !category.isActive) {
      throw new BadRequestException({ statusCode: 409, code: 'CABIN_TENDER_CATEGORY_MISSING', message: 'Cabin manufacturing tenders are not available.' });
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } as any });
    const countryCode = (body.countryCode || (user as any)?.countryCode || 'EG').toUpperCase();
    const days = Math.min(Math.max(Math.floor(body.deadlineDays ?? 7), 2), 30);
    const name = design.name || 'كابينة مصعد';
    const doors = Array.isArray(design.doorPlacements) ? (design.doorPlacements as unknown[]).length : 0;
    const description = [
      `تصنيع كابينة مصعد حسب تصميم من استوديو مونترا («${name}»).`,
      `المقاسات: عرض ${design.widthMm} × عمق ${design.depthMm} × ارتفاع ${design.heightMm} مم.`,
      `نوع المصعد: ${design.elevatorType}${design.ratedLoadKg ? `، الحمولة ${design.ratedLoadKg} كجم` : ''}. عدد الأبواب: ${doors}.`,
      design.shareToken ? `رابط التصميم: /cabin/shared/${design.shareToken}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const tender = await this.tenders.createDraft(userId, {
      title: `تصنيع كابينة: ${name}`.slice(0, 200),
      description,
      services: [CABIN_TENDER_SERVICE_SLUG],
      countryCode,
      deadline: new Date(Date.now() + days * 86_400_000).toISOString(),
    } as any);
    // Published at once (owner 2026-12-21): a cabin request for quotes is free, so the
    // factories get it now instead of the customer finding a draft to publish.
    const tenderId = (tender as any)?.id as string | undefined;
    let published = false;
    if (tenderId) {
      try {
        const r = await this.tenders.payCreation(userId, tenderId, 'WALLET');
        published = !!(r as any)?.published;
      } catch (err) {
        this.logger.warn(`cabin quote request ${tenderId} stayed a draft: ${(err as Error).message}`);
      }
    }
    return { tenderId, published, tender };
  }

  // ───────────────────────────── admin ─────────────────────────────

  /** Designs → orders conversion for the admin cabin dashboard. */
  async conversion(q: { from?: string; to?: string } = {}) {
    const createdAt = q.from || q.to
      ? { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) }
      : undefined;
    const designs = await this.prisma.cabinDesign.findMany({
      where: createdAt ? { createdAt } : {},
      select: {
        status: true,
        reminderSentAt: true,
        cabinOrder: { select: { status: true, depositStatus: true, total: true, createdAt: true } },
        createdAt: true,
      },
    });
    return conversionStats(designs as any);
  }

  private async notifyAdmins(title: string, message: string, cabinOrderId: string) {
    try {
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: { type: 'SYSTEM_ALERT', title, message, link: `/dashboard/cabin-orders/${cabinOrderId}`, metadata: { cabinOrderId } },
        }),
      );
    } catch (err) {
      this.logger.warn(`Admin notice failed: ${(err as Error).message}`);
    }
  }
}
