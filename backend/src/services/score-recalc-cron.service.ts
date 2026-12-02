import { Injectable, Logger, Inject, forwardRef } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";
import { CronLockService } from "../common/cron-lock.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";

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
