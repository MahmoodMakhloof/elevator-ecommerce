import { Injectable, Logger, Inject, forwardRef } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";

@Injectable()
export class ScoreRecalcCronService {
  private readonly logger = new Logger(ScoreRecalcCronService.name);

  constructor(
    private readonly supplierAssign: SupplierAssignService,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SubOrdersService))
    private readonly subOrdersService: SubOrdersService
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

  /**
   * Check for expired SubOrder assignment timeouts every 5 minutes
   */
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: "check-suborder-timeouts",
  })
  async handleSubOrderTimeoutCheck() {
    this.logger.debug("Checking for expired SubOrder assignment timeouts...");

    const now = new Date();
    try {
      // Find pending SubOrder assignments that have expired
      const expiredAssignments = await this.prisma.subOrderAssignment.findMany({
        where: {
          status: "PENDING",
          timeoutAt: { lt: now },
        },
        include: {
          subOrder: {
            include: {
              order: true,
            },
          },
        },
        orderBy: { assignedAt: "asc" },
        take: 50, // safety limit per run
      });

      if (!expiredAssignments.length) return;

      this.logger.log(`Found ${expiredAssignments.length} expired SubOrder assignments`);

      for (const assignment of expiredAssignments) {
        try {
          // Mark assignment as TIMEOUT
          await this.prisma.subOrderAssignment.update({
            where: { id: assignment.id },
            data: {
              status: "TIMEOUT",
              respondedAt: new Date(),
            },
          });

          // Update SubOrder status to CONFIRMED so it can be reassigned
          await this.prisma.subOrder.update({
            where: { id: assignment.subOrderId },
            data: {
              status: "CONFIRMED",
              traderId: null, // Clear trader assignment
            },
          });

          this.logger.log(
            `Marked SubOrder ${assignment.subOrderId} assignment as TIMEOUT. SubOrder status updated to CONFIRMED for reassignment.`
          );

          // Try automatic reassignment if enabled
          const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
            where: { key: "order_assignment_mode" },
          });
          const assignmentMode = assignmentModeSetting?.value || "automatic";

          if (assignmentMode === "automatic") {
            try {
              // Trigger automatic reassignment for the order (will reassign all CONFIRMED SubOrders)
              await this.subOrdersService.assignConfirmedSubOrders(assignment.subOrder.orderId);
              this.logger.log(
                `SubOrder ${assignment.subOrderId} automatically reassigned after timeout (automatic mode enabled)`
              );
            } catch (error) {
              this.logger.error(
                `Failed to automatically reassign SubOrder ${assignment.subOrderId} after timeout:`,
                error
              );
              // Don't throw - SubOrder is marked as CONFIRMED and can be reassigned manually
            }
          }
        } catch (err) {
          this.logger.error(
            `Failed to process expired SubOrder assignment ${assignment.id}: ${err?.message || err}`
          );
        }
      }

      this.logger.log(`Processed ${expiredAssignments.length} expired SubOrder assignments`);
    } catch (error: any) {
      // Handle case where sub_order_assignments table doesn't exist yet
      if (error?.code === 'P2021' || error?.message?.includes('does not exist')) {
        this.logger.debug('sub_order_assignments table does not exist yet, skipping timeout check');
        return;
      }
      this.logger.error(
        `Failed to check SubOrder timeouts: ${error?.message || error}`,
        error.stack
      );
    }
  }
}
