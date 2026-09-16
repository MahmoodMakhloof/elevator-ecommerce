import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrdersService } from "./sub-orders.service";
import { CronLockService } from "../common/cron-lock.service";

/**
 * Durable safety net for sub-order fan-out.
 *
 * Checkout commits the order first and creates sub-orders afterwards outside
 * the transaction; a crash or error between the two leaves a live order with
 * no sub-orders (so no supplier is ever assigned and the order silently
 * stalls). createSubOrdersForOrder is idempotent, so re-invoking it here is
 * always safe.
 *
 * Deposit-held orders and unpaid card orders are intentionally excluded —
 * their fulfillment is released by deposit settlement / the payment webhook.
 */
@Injectable()
export class FulfillmentReconciliationCronService {
  private readonly logger = new Logger(FulfillmentReconciliationCronService.name);

  private static readonly BATCH_SIZE = 50;

  /** Skip orders created in the last 15 minutes: checkout may still be running. */
  private static readonly GRACE_MS = 15 * 60 * 1000;

  constructor(
    private prisma: PrismaService,
    private subOrdersService: SubOrdersService,
    private cronLock: CronLockService,
  ) {}

  @Cron("*/30 * * * *", {
    name: "reconcile-missing-sub-orders",
    timeZone: "Africa/Cairo",
  })
  async reconcileMissingSubOrders() {
    return this.cronLock.withLock("reconcile-missing-sub-orders", 20 * 60_000, () =>
      this.reconcileMissingSubOrdersLocked(),
    );
  }

  private async reconcileMissingSubOrdersLocked() {
    const cutoff = new Date(Date.now() - FulfillmentReconciliationCronService.GRACE_MS);

    const orders = await this.prisma.order.findMany({
      where: {
        status: { in: ["PENDING", "CONFIRMED"] },
        subOrders: { none: {} },
        createdAt: { lt: cutoff },
        // Fulfillment released at checkout only when no deposit is pending.
        depositStatus: { in: ["NOT_REQUIRED", "CONFIRMED", "WAIVED"] },
      },
      select: { id: true, orderNumber: true },
      take: FulfillmentReconciliationCronService.BATCH_SIZE,
    });

    let recovered = 0;
    let failed = 0;
    for (const order of orders) {
      try {
        await this.subOrdersService.createSubOrdersForOrder(order.id);
        recovered++;
        this.logger.warn(
          `Recovered missing sub-orders for order ${order.orderNumber} (${order.id})`,
        );
      } catch (error) {
        failed++;
        this.logger.error(
          `Sub-order reconciliation failed for order ${order.id}: ${(error as Error).message}`,
        );
      }
    }

    if (orders.length > 0) {
      this.logger.warn(
        `Sub-order reconciliation: found=${orders.length} recovered=${recovered} failed=${failed}`,
      );
    }

    // Sub-orders that exist but still have no trader (parked when nobody had
    // stock, or whose automatic assignment failed) — nothing retried these.
    const parked = await this.subOrdersService.assignParkedSubOrders();
    if (parked.found > 0) {
      this.logger.warn(
        `Parked sub-order retry: found=${parked.found} assigned=${parked.assigned}`,
      );
    }
    return { found: orders.length, recovered, failed, parked };
  }
}
