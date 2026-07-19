import { Injectable, Logger, Inject, forwardRef } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma } from "@prisma/client";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";
import { CronLockService } from "../common/cron-lock.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { toNumber, round2, toDecimal } from "../common/money.util";

@Injectable()
export class ScoreRecalcCronService {
  private readonly logger = new Logger(ScoreRecalcCronService.name);

  constructor(
    private readonly supplierAssign: SupplierAssignService,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => SubOrdersService))
    private readonly subOrdersService: SubOrdersService,
    private readonly cronLock: CronLockService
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
    return this.cronLock.withLock("handleScoreRecalculation", 30 * 60_000, () => this.handleScoreRecalculationLocked());
  }

  private async handleScoreRecalculationLocked() {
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
   * Check for expired assignment timeouts every 5 minutes.
   * Each expired assignment is processed inside a Prisma transaction with
   * SELECT ... FOR UPDATE on the assignment row so concurrent cron runs or
   * concurrent supplier actions cannot double-assign or lose stock.
   */
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: "check-supplier-timeouts",
  })
  async handleTimeoutCheck() {
    return this.cronLock.withLock("handleTimeoutCheck", 4 * 60_000, () => this.handleTimeoutCheckLocked());
  }

  private async handleTimeoutCheckLocked() {
    this.logger.debug("Checking for expired supplier assignment timeouts...");

    const now = new Date();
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
          await this.prisma.$transaction(async (tx) => {
            // Lock the assignment row and re-verify it is still pending and expired.
            const locked = await tx.$queryRaw<
              { id: string; status: string; timeoutAt: Date }[]
            >`SELECT id, status, timeoutAt FROM order_assignments WHERE id = ${a.id} FOR UPDATE`;

            if (!locked.length) return;

            const assignment = locked[0];
            if (
              assignment.status !== "PENDING" ||
              new Date(assignment.timeoutAt) >= now
            ) {
              return; // Already processed or no longer expired
            }

            // Mark current assignment as TIMEOUT
            await tx.orderAssignment.update({
              where: { id: a.id },
              data: { status: "TIMEOUT", respondedAt: new Date() },
            });

            if (!a.itemId) {
              this.logger.warn(
                `Assignment ${a.id} has no itemId; skipping fallback reassignment.`
              );
              return;
            }

            // Find quantity from order items
            const orderItem = await tx.orderItem.findFirst({
              where: { orderId: a.orderId, itemId: a.itemId },
            });
            const qty = orderItem?.quantity || 1;

            // Unreserve stock for timed out supplier, guarded so reservedStock
            // never goes negative.
            const unreserveResult = await tx.supplierListing.updateMany({
              where: {
                itemId: a.itemId,
                supplierId: a.supplierId,
                reservedStock: { gte: qty },
              },
              data: { reservedStock: { decrement: qty } },
            });

            if (unreserveResult.count === 0) {
              this.logger.warn(
                `Could not unreserve stock for timeout assignment ${a.id}; reservedStock may already be 0`
              );
            }

            // Gather attempted suppliers for this order+item so far
            const allForItem = await tx.orderAssignment.findMany({
              where: { orderId: a.orderId, itemId: a.itemId },
              orderBy: { attemptOrder: "asc" },
            });
            const attemptedSupplierIds = allForItem.map((x) => x.supplierId);
            const nextAttempt =
              (allForItem[allForItem.length - 1]?.attemptOrder || 1) + 1;

            // Try assign next best supplier inside the same transaction
            const result = await this.supplierAssign.assignSupplier(
              a.itemId,
              qty,
              a.orderId,
              {
                excludeSupplierIds: attemptedSupplierIds,
                attemptOrder: nextAttempt,
              },
              tx
            );

            // Reserve stock for new assignment, guarded by DB CHECK constraints
            // (reservedStock <= stock) so concurrent reservations cannot oversell.
            await tx.supplierListing.updateMany({
              where: {
                itemId: a.itemId,
                supplierId: result.supplierId,
              },
              data: { reservedStock: { increment: qty } },
            });

            // Optionally update internal pricing for the order item
            if (orderItem) {
              const newInternal = result.internalSupplierPrice;
              const newAdminMargin = round2(
                toDecimal(orderItem.price || 0).minus(
                  toDecimal(newInternal || 0)
                )
              );
              await tx.orderItem.update({
                where: { id: orderItem.id },
                data: {
                  internalSupplierPrice: newInternal,
                  adminMargin: toNumber(newAdminMargin),
                },
              });
            }

            this.logger.log(
              `Fallback reassigned order ${a.orderId} item ${a.itemId} to supplier ${result.supplierId} (attempt ${nextAttempt}).`
            );
          });
        } catch (err) {
          this.logger.error(
            `Failed fallback reassignment for order ${a.orderId} item ${a.itemId}: ${err?.message || err}`
          );
        }
      }
    } catch (error: any) {
      // Handle case where order_assignments table doesn't exist yet
      if (
        error?.code === "P2021" ||
        error?.message?.includes("does not exist")
      ) {
        this.logger.debug(
          "order_assignments table does not exist yet, skipping timeout check"
        );
        return;
      }
      this.logger.error(
        `Failed to check supplier timeouts: ${error?.message || error}`,
        error.stack
      );
    }
  }

  /**
   * Check for expired SubOrder assignment timeouts every 5 minutes.
   * Each expired assignment is processed inside a Prisma transaction with
   * SELECT ... FOR UPDATE on the assignment and sub_order rows so concurrent
   * cron runs or supplier actions cannot double-assign or lose stock.
   */
  @Cron(CronExpression.EVERY_5_MINUTES, {
    name: "check-suborder-timeouts",
  })
  async handleSubOrderTimeoutCheck() {
    return this.cronLock.withLock("handleSubOrderTimeoutCheck", 4 * 60_000, () => this.handleSubOrderTimeoutCheckLocked());
  }

  private async handleSubOrderTimeoutCheckLocked() {
    this.logger.debug("Checking for expired SubOrder assignment timeouts...");

    const now = new Date();
    try {
      const expiredAssignments = await this.prisma.subOrderAssignment.findMany({
        where: {
          status: "PENDING",
          timeoutAt: { lt: now },
        },
        include: {
          subOrder: {
            include: {
              order: true,
              subOrderItems: {
                include: {
                  orderItem: {
                    include: { item: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { assignedAt: "asc" },
        take: 50, // safety limit per run
      });

      if (!expiredAssignments.length) return;

      this.logger.log(
        `Found ${expiredAssignments.length} expired SubOrder assignments`
      );

      for (const assignment of expiredAssignments) {
        try {
          await this.prisma.$transaction(async (tx) => {
            // Lock the assignment row and re-verify it is still pending and expired.
            const lockedAssignment = await tx.$queryRaw<
              { id: string; status: string; timeoutAt: Date }[]
            >`SELECT id, status, timeoutAt FROM sub_order_assignments WHERE id = ${assignment.id} FOR UPDATE`;

            if (!lockedAssignment.length) return;

            const locked = lockedAssignment[0];
            if (
              locked.status !== "PENDING" ||
              new Date(locked.timeoutAt) >= now
            ) {
              return; // Already processed or no longer expired
            }

            const subOrderId = assignment.subOrderId;
            const subOrder = assignment.subOrder;

            // Lock the SubOrder row so concurrent accept/reject/timeout calls serialize.
            await tx.$queryRaw`SELECT id, status, stockDecremented FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;

            // Re-read the SubOrder inside the transaction to get the latest state.
            const currentSubOrder = await tx.subOrder.findUnique({
              where: { id: subOrderId },
              include: {
                subOrderItems: {
                  include: {
                    orderItem: {
                      include: { item: true },
                    },
                  },
                },
              },
            });

            if (!currentSubOrder) return;

            // Mark assignment as TIMEOUT
            await tx.subOrderAssignment.update({
              where: { id: assignment.id },
              data: {
                status: "TIMEOUT",
                respondedAt: new Date(),
              },
            });

            // Release the stock commitment atomically with the timeout. If physical
            // stock was already decremented, restore it; otherwise release the pending
            // reservation.
            if (currentSubOrder.stockDecremented) {
              await this.subOrdersService.restoreSubOrderStock(
                tx,
                currentSubOrder,
                assignment.traderId
              );
            } else {
              await this.subOrdersService.releaseSubOrderReservation(
                tx,
                currentSubOrder,
                assignment.traderId
              );
            }

            // Update SubOrder status to CONFIRMED so it can be reassigned
            await tx.subOrder.update({
              where: { id: subOrderId },
              data: {
                status: "CONFIRMED",
                traderId: null, // Clear trader assignment
                stockDecremented: false,
              },
            });

            this.logger.log(
              `Marked SubOrder ${subOrderId} assignment as TIMEOUT. SubOrder status updated to CONFIRMED for reassignment.`
            );

            // Try automatic reassignment if enabled, inside the same transaction
            const assignmentModeSetting = await tx.systemSetting.findUnique({
              where: { key: "order_assignment_mode" },
            });
            const assignmentMode = assignmentModeSetting?.value || "automatic";

            if (assignmentMode === "automatic") {
              try {
                // Trigger automatic reassignment for the order (will reassign all CONFIRMED SubOrders)
                await this.subOrdersService.assignConfirmedSubOrders(
                  subOrder.orderId,
                  tx
                );
                this.logger.log(
                  `SubOrder ${subOrderId} automatically reassigned after timeout (automatic mode enabled)`
                );
              } catch (error) {
                this.logger.error(
                  `Failed to automatically reassign SubOrder ${subOrderId} after timeout:`,
                  error
                );
                // Don't throw - SubOrder is marked as CONFIRMED and can be reassigned manually
              }
            }
          });
        } catch (err) {
          this.logger.error(
            `Failed to process expired SubOrder assignment ${assignment.id}: ${err?.message || err}`
          );
        }
      }

      this.logger.log(
        `Processed ${expiredAssignments.length} expired SubOrder assignments`
      );
    } catch (error: any) {
      // Handle case where sub_order_assignments table doesn't exist yet
      if (
        error?.code === "P2021" ||
        error?.message?.includes("does not exist")
      ) {
        this.logger.debug(
          "sub_order_assignments table does not exist yet, skipping timeout check"
        );
        return;
      }
      this.logger.error(
        `Failed to check SubOrder timeouts: ${error?.message || error}`,
        error.stack
      );
    }
  }
}
