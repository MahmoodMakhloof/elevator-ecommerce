import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { OrdersService } from "./orders.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CronLockService } from "../common/cron-lock.service";
import { POLICY_KEYS, getNumericSetting } from "../common/platform-settings.util";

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
          await this.notificationsService.create({
            userId: order.userId,
            type: "SYSTEM_ALERT" as any,
            title: "تم إلغاء طلبك لعدم وصول التحويل",
            message: `لغينا طلبك رقم ${order.orderNumber} لأن التحويل موصلش خلال ${holdHours} ساعة. تقدر تعمل الطلب تاني في أي وقت.`,
            metadata: { orderId: order.id, reason: "DEPOSIT_HOLD_EXPIRED" },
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
}
