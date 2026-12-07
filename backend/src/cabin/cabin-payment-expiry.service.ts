import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { notificationI18n } from '../notifications/notification-i18n';
import { FALLBACK_TEMPLATES, whatsappFallback } from '../notifications/whatsapp-fallback';
import { formatMoney, t } from '../i18n/i18n';
import { hoursLeft, paymentDueAt, reminderDue } from '../orders/payment-deadline';
import { transferDue } from '../orders/order-wallet';
import { toNumber } from '../common/money.util';
import { CabinAssignmentService } from './cabin-assignment.service';
import { readCabinHoldHours } from './cabin-orders.service';

const BATCH = 50;

/**
 * Unpaid cabin orders (deposit PENDING, no receipt): reminders 24 h and 3 h
 * before `cabin.depositHoldHours` runs out, then the order is cancelled
 * (CabinAssignmentService.cancelBeforeAcceptance, by SYSTEM). Mirrors the
 * store's deposit-hold expiry. A receipt under review is never expired.
 */
@Injectable()
export class CabinPaymentExpiryService {
  private readonly logger = new Logger(CabinPaymentExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly assignment: CabinAssignmentService,
  ) {}

  @Cron('*/30 * * * *', { name: 'cabin-payment-expiry', timeZone: 'Africa/Cairo' })
  async tick() {
    return this.cronLock.withLock('cabin-payment-expiry', 20 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<{ reminded: number; expired: number }> {
    const hours = await readCabinHoldHours(this.prisma);
    if (!hours || hours <= 0) return { reminded: 0, expired: 0 };
    let reminded = 0;
    try {
      reminded = await this.remind(hours, now);
    } catch (err) {
      this.logger.error(`Cabin payment reminders failed: ${(err as Error).message}`);
    }
    const expired = await this.expire(hours, now);
    return { reminded, expired };
  }

  private money(amount: number, currency: string) {
    const label = currency === 'EGP' ? t('ar', 'currency.EGP') : currency;
    return formatMoney(amount, label, 2, 'ar');
  }

  async remind(hours: number, now = new Date()): Promise<number> {
    const rows = await this.prisma.cabinOrder.findMany({
      where: {
        status: 'PENDING',
        depositStatus: 'PENDING',
        manufacturerId: null,
        createdAt: { gt: new Date(now.getTime() - hours * 3_600_000), lte: new Date(now.getTime() - Math.max(0, hours - 24) * 3_600_000) },
        paymentReminder3At: null,
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true, orderNumber: true, userId: true, status: true, depositStatus: true, depositAmount: true,
        walletPaidAmount: true, currency: true, createdAt: true, paymentReminder24At: true, paymentReminder3At: true,
      },
    });
    let sent = 0;
    for (const o of rows) {
      const dueAt = paymentDueAt(o, hours);
      const stage = reminderDue(dueAt, { reminded24At: o.paymentReminder24At, reminded3At: o.paymentReminder3At }, now);
      if (!stage || !dueAt) continue;
      const claimed = await this.prisma.cabinOrder.updateMany({
        where: { id: o.id, status: 'PENDING', depositStatus: 'PENDING', ...(stage === 3 ? { paymentReminder3At: null } : { paymentReminder24At: null }) },
        data: stage === 3 ? { paymentReminder3At: now, paymentReminder24At: o.paymentReminder24At ?? now } : { paymentReminder24At: now },
      });
      if (claimed.count !== 1) continue;
      const amount = this.money(transferDue(toNumber(o.depositAmount), toNumber(o.walletPaidAmount ?? 0)), o.currency);
      const left = hoursLeft(dueAt, now);
      const params = { orderNumber: o.orderNumber, hours: left, amount };
      try {
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              userId: o.userId,
              type: 'ORDER_STATUS_CHANGED',
              title: t('ar', 'cabin.paymentDue.title'),
              message: t('ar', 'cabin.paymentDue.body', params),
              link: `/cabin-orders/${o.id}`,
              metadata: {
                cabinOrderId: o.id,
                kind: 'PAYMENT_DUE',
                stage,
                paymentDueAt: dueAt.toISOString(),
                ...notificationI18n('cabin.paymentDue.title', 'cabin.paymentDue.body', params),
                ...whatsappFallback(FALLBACK_TEMPLATES.paymentDue, [o.orderNumber, amount, left], o.id),
              } as any,
            },
          }),
        );
        sent++;
      } catch (err) {
        this.logger.error(`Cabin payment reminder failed for ${o.orderNumber}: ${(err as Error).message}`);
      }
    }
    return sent;
  }

  async expire(hours: number, now = new Date()): Promise<number> {
    const stale = await this.prisma.cabinOrder.findMany({
      where: { status: 'PENDING', depositStatus: 'PENDING', manufacturerId: null, createdAt: { lt: new Date(now.getTime() - hours * 3_600_000) } },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: { id: true, orderNumber: true, userId: true },
    });
    let expired = 0;
    for (const o of stale) {
      try {
        await this.assignment.cancelBeforeAcceptance(o.id, { by: 'SYSTEM', reason: 'Deposit not received in time', expectDepositStatus: 'PENDING' });
        expired++;
      } catch (err) {
        this.logger.warn(`Cabin order ${o.orderNumber} not expired: ${(err as Error).message}`);
        continue;
      }
      const params = { orderNumber: o.orderNumber, hours };
      try {
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              userId: o.userId,
              type: 'ORDER_STATUS_CHANGED',
              title: t('ar', 'cabin.expired.title'),
              message: t('ar', 'cabin.expired.body', params),
              link: `/cabin-orders/${o.id}`,
              metadata: {
                cabinOrderId: o.id,
                reason: 'DEPOSIT_HOLD_EXPIRED',
                ...notificationI18n('cabin.expired.title', 'cabin.expired.body', params),
                ...whatsappFallback(FALLBACK_TEMPLATES.orderUpdate, [o.orderNumber, t('ar', 'cabin.status.CANCELLED')], o.id),
              } as any,
            },
          }),
        );
      } catch (err) {
        this.logger.error(`Cabin expiry notice failed for ${o.orderNumber}: ${(err as Error).message}`);
      }
    }
    return expired;
  }
}
