import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class ScoreRecalcCronService {
  private readonly logger = new Logger(ScoreRecalcCronService.name);

  constructor(
    private readonly supplierAssign: SupplierAssignService,
    private readonly prisma: PrismaService
  ) {}

  /**
   * Recalculate supplier scores daily at 2 AM
   * Cron: "0 2 * * *" = Every day at 2:00 AM
   */
  @Cron("0 2 * * *", {
    name: "recalculate-supplier-scores",
    timeZone: "Africa/Cairo", // Egypt timezone
  })
  async handleScoreRecalculation() {
    this.logger.log("Starting daily supplier score recalculation...");

    try {
      const count = await this.supplierAssign.recalcAllSupplierScores();
      this.logger.log(`✅ Successfully recalculated ${count} supplier scores`);
    } catch (error) {
      this.logger.error(
        "❌ Failed to recalculate supplier scores",
        error.stack
      );
    }
  }

  /**
   * Check for expired assignment timeouts every 5 minutes
   */
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: "check-supplier-timeouts",
  })
  async handleTimeoutCheck() {
    this.logger.debug("Checking for expired supplier assignment timeouts...");

    const now = new Date();
    // Find pending assignments that have expired
    // Check if order_assignments table exists before querying
    try {
      const expired = await this.prisma.orderAssignment.findMany({
        where: {
          status: "PENDING",
          timeoutAt: { lt: now },
        },
        orderBy: { assignedAt: "asc" },
        take: 50, // safety limit per run
      });

      if (!expired.length) return;

      for (const a of expired) {
      try {
        // Mark current assignment as TIMEOUT
        await this.prisma.orderAssignment.update({
          where: { id: a.id },
          data: { status: "TIMEOUT", respondedAt: new Date() },
        });

        if (!a.itemId) {
          this.logger.warn(
            `Assignment ${a.id} has no itemId; skipping fallback reassignment.`
          );
          continue;
        }

        // Find quantity from order items
        const orderItem = await this.prisma.orderItem.findFirst({
          where: { orderId: a.orderId, itemId: a.itemId },
        });
        const qty = orderItem?.quantity || 1;

        // Unreserve stock for timed out supplier
        try {
          await this.prisma.supplierListing.updateMany({
            where: {
              itemId: a.itemId,
              supplierId: a.supplierId,
            },
            data: { reservedStock: { decrement: qty } },
          });
        } catch (err) {
          this.logger.error(
            `Failed to unreserve stock for timeout: ${err?.message || err}`
          );
        }

        // Gather attempted suppliers for this order+item so far
        const allForItem = await this.prisma.orderAssignment.findMany({
          where: { orderId: a.orderId, itemId: a.itemId },
          orderBy: { attemptOrder: "asc" },
        });
        const attemptedSupplierIds = allForItem.map((x) => x.supplierId);
        const nextAttempt =
          (allForItem[allForItem.length - 1]?.attemptOrder || 1) + 1;

        // Try assign next best supplier
        const result = await this.supplierAssign.assignSupplier(
          a.itemId,
          qty,
          a.orderId,
          {
            excludeSupplierIds: attemptedSupplierIds,
            attemptOrder: nextAttempt,
          }
        );

        // Reserve stock for new assignment
        await this.prisma.supplierListing.updateMany({
          where: {
            itemId: a.itemId,
            supplierId: result.supplierId,
          },
          data: { reservedStock: { increment: qty } },
        });

        // Optionally update internal pricing for the order item
        if (orderItem) {
          const newInternal = result.internalSupplierPrice;
          const newAdminMargin = (orderItem.price || 0) - (newInternal || 0);
          await this.prisma.orderItem.update({
            where: { id: orderItem.id },
            data: {
              internalSupplierPrice: newInternal,
              adminMargin: newAdminMargin,
            },
          });
        }

        this.logger.log(
          `Fallback reassigned order ${a.orderId} item ${a.itemId} to supplier ${result.supplierId} (attempt ${nextAttempt}).`
        );
      } catch (err) {
        this.logger.error(
          `Failed fallback reassignment for order ${a.orderId} item ${a.itemId}: ${err?.message || err}`
        );
      }
    }
    } catch (error: any) {
      // Handle case where order_assignments table doesn't exist yet
      if (error?.code === 'P2021' || error?.message?.includes('does not exist')) {
        this.logger.debug('order_assignments table does not exist yet, skipping timeout check');
        return;
      }
      this.logger.error(
        `Failed to check supplier timeouts: ${error?.message || error}`,
        error.stack
      );
    }
  }
}
