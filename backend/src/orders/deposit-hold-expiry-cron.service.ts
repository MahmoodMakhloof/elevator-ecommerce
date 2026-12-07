import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { OrdersService } from "./orders.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CronLockService } from "../common/cron-lock.service";
import { POLICY_KEYS, getNumericSetting } from "../common/platform-settings.util";
import { formatMoney, t } from "../i18n/i18n";
import { notificationI18n } from "../notifications/notification-i18n";
import { FALLBACK_TEMPLATES, whatsappFallback } from "../notifications/whatsapp-fallback";
import { hoursLeft, paymentDueAt, reminderDue } from "./payment-deadline";
import { transferDue } from "./order-wallet";

/** Stored (Arabic) amount text: "1,500 ج.م". */
const arMoney = (amount: number) => formatMoney(amount, t("ar", "currency.EGP"), 2, "ar");

/**
 * Releases stock parked by orders whose deposit never arrived.
 *
 * Checkout reserves the chosen supplier's units before any money is in hand,
 * and for a deposit-held order that reservation was only ever released by an
 * explicit cancellation — which nothing performed. A customer who simply never
 * transferred the money therefore held a supplier's inventory indefinitely,
 * invisible to the supplier and to admins. Since deposit holds exist to defend
 * against fake orders in the first place, "hold the stock forever" was exactly
 * the wrong failure mode.
 *
 * Orders whose receipt is already uploaded (RECEIPT_SUBMITTED) are left alone:
 * the customer has paid and is waiting on an admin, so expiring them would
 * punish the buyer for our own review queue.
 */
@Injectable()
export class DepositHoldExpiryCronService {
  private readonly logger = new Logger(DepositHoldExpiryCronService.name);

  private static readonly BATCH_SIZE = 50;

  constructor(
    private prisma: PrismaService,
    private ordersService: OrdersService,
    private notificationsService: NotificationsService,
    private cronLock: CronLockService,
  ) {}

  @Cron("*/30 * * * *", {
    name: "expire-stale-deposit-holds",
    timeZone: "Africa/Cairo",
  })
  async expireStaleDepositHolds() {
    return this.cronLock.withLock(
      "expire-stale-deposit-holds",
      20 * 60_000,
      () => this.expireStaleDepositHoldsLocked(),
    );
  }

  /**
   * Held money owed back to a wallet but not credited yet (walletRefundPending,
   * orders/wallet-refund.ts): retried until it lands, one instance at a time.
   */
  @Cron("*/10 * * * *", { name: "retry-pending-wallet-refunds", timeZone: "Africa/Cairo" })
  async retryPendingWalletRefunds() {
    return this.cronLock.withLock("retry-pending-wallet-refunds", 8 * 60_000, () =>
      this.ordersService.retryPendingWalletRefunds(),
    );
  }

  private async expireStaleDepositHoldsLocked(): Promise<{
    expired: number;
    failed: number;
  }> {
    const holdHours = await getNumericSetting(
      this.prisma,
      POLICY_KEYS.ORDER_DEPOSIT_HOLD_HOURS,
    );

    // 0 (or nonsense) disables expiry entirely — an explicit admin choice to
    // keep holds open forever.
    if (!holdHours || holdHours <= 0) {
      return { expired: 0, failed: 0 };
    }

    // Reminders first (24 h and 3 h before the deadline); a failure there must
    // not stop the expiry sweep.
    try {
      await this.sendPaymentReminders(holdHours);
    } catch (error) {
      this.logger.error(`Payment reminders failed: ${(error as Error).message}`);
    }

    const cutoff = new Date(Date.now() - holdHours * 60 * 60 * 1000);

    const stale = await this.prisma.order.findMany({
      where: {
        status: "PENDING",
        depositStatus: "PENDING",
        createdAt: { lt: cutoff },
      },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        depositAmount: true,
      },
      take: DepositHoldExpiryCronService.BATCH_SIZE,
    });

    let expired = 0;
    let failed = 0;

    for (const order of stale) {
      try {
        // Go through updateStatus rather than writing the row directly: it is
        // what cancels the open sub-orders and releases the checkout
        // reservations, and it refuses if goods are already on the road.
        await this.ordersService.updateStatus(
          order.id,
          "CANCELLED" as any,
          "system:deposit-hold-expiry",
          "ADMIN",
        );
        expired++;
        this.logger.warn(
          `Expired deposit hold on order ${order.orderNumber} after ${holdHours}h — stock released`,
        );

        try {
          const params = { orderNumber: order.orderNumber, hours: holdHours };
          await this.notificationsService.create({
            userId: order.userId,
            type: "SYSTEM_ALERT" as any,
            title: t("ar", "order.expired.title"),
            message: t("ar", "order.expired.body", params),
            link: `/orders/${order.id}`,
            metadata: {
              orderId: order.id,
              reason: "DEPOSIT_HOLD_EXPIRED",
              ...notificationI18n("order.expired.title", "order.expired.body", params),
              // No WhatsApp here: the CANCELLED status change that updateStatus
              // just announced carries the montra_order_update fallback.
            },
          });
        } catch (error) {
          // The cancellation is what matters; a missed notification must not
          // make the sweep look like it failed.
          this.logger.error(
            `Expiry notification failed for order ${order.orderNumber}: ${(error as Error).message}`,
          );
        }
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to expire deposit hold on order ${order.orderNumber}: ${(error as Error).message}`,
        );
      }
    }

    if (expired || failed) {
      this.logger.log(
        `Deposit-hold expiry sweep: ${expired} cancelled, ${failed} failed`,
      );
    }

    return { expired, failed };
  }

  /**
   * «أكمل دفع طلبك»: one in-app notice (mirrored as a push) 24 h and one 3 h
   * before the order is cancelled for an unpaid hold. Customers without the
   * app get the `montra_payment_due` WhatsApp template instead of the push
   * (notifications/whatsapp-fallback.ts). Each stage is claimed with a
   * conditional update first, so two instances never send it twice.
   */
  async sendPaymentReminders(holdHours: number, now = new Date()): Promise<number> {
    if (!holdHours || holdHours <= 0) return 0;
    const windowStart = new Date(now.getTime() - holdHours * 3_600_000);
    // Only orders whose deadline is within the next 24 h and not yet past.
    const reminderStart = new Date(now.getTime() - Math.max(0, holdHours - 24) * 3_600_000);
    const rows = await this.prisma.order.findMany({
      where: {
        status: "PENDING",
        depositStatus: "PENDING",
        createdAt: { gt: windowStart, lte: reminderStart },
        paymentReminder3At: null,
      },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        status: true,
        depositStatus: true,
        depositAmount: true,
        walletPaidAmount: true,
        createdAt: true,
        paymentReminder24At: true,
        paymentReminder3At: true,
      },
      orderBy: { createdAt: "asc" },
      take: DepositHoldExpiryCronService.BATCH_SIZE,
    });

    let sent = 0;
    for (const o of rows) {
      const dueAt = paymentDueAt(o as any, holdHours);
      const stage = reminderDue(dueAt, { reminded24At: o.paymentReminder24At, reminded3At: o.paymentReminder3At }, now);
      if (!stage || !dueAt) continue;
      const claimed = await this.prisma.order.updateMany({
        where: {
          id: o.id,
          ...(stage === 3 ? { paymentReminder3At: null } : { paymentReminder24At: null }),
          status: "PENDING",
          depositStatus: "PENDING",
        },
        // The 3 h reminder also closes the 24 h stage.
        data: stage === 3 ? { paymentReminder3At: now, paymentReminder24At: o.paymentReminder24At ?? now } : { paymentReminder24At: now },
      });
      if (claimed.count !== 1) continue;
      const amount = transferDue(o.depositAmount as any, o.walletPaidAmount as any);
      const hours = hoursLeft(dueAt, now);
      const params = { orderNumber: o.orderNumber, hours, amount: arMoney(amount) };
      try {
        await this.notificationsService.create({
          userId: o.userId,
          type: "SYSTEM_ALERT" as any,
          title: t("ar", "order.paymentDue.title"),
          message: t("ar", "order.paymentDue.body", params),
          link: `/orders/${o.id}`,
          metadata: {
            orderId: o.id,
            kind: "PAYMENT_DUE",
            stage,
            paymentDueAt: dueAt.toISOString(),
            ...notificationI18n("order.paymentDue.title", "order.paymentDue.body", params),
            ...whatsappFallback(FALLBACK_TEMPLATES.paymentDue, [o.orderNumber, arMoney(amount), hours], o.id),
          },
        });
        sent++;
      } catch (error) {
        this.logger.error(`Payment reminder failed for order ${o.orderNumber}: ${(error as Error).message}`);
      }
    }
    return sent;
  }
}
