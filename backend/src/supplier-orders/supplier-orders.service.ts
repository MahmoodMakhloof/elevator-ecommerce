import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { OrderStatus, SubOrderStatus } from "@prisma/client";
import { round2, toDecimal } from "../common/money.util";

/** Sub-order outcomes that count as finished work in the supplier history. */
const HISTORY_STATUSES: SubOrderStatus[] = [
  SubOrderStatus.DELIVERED,
  SubOrderStatus.CASH_RECEIVED,
  SubOrderStatus.DELIVERY_FAILED,
  SubOrderStatus.CANCELLED,
];

@Injectable()
export class SupplierOrdersService {
  private readonly logger = new Logger(SupplierOrdersService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private supplierAssign: SupplierAssignService,
    private subOrdersService: SubOrdersService
  ) {}

  /**
   * Get pending SubOrders assigned to a trader (TRADER)
   */
  async getPendingAssignments(userId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    // Get pending SubOrders assigned to this trader
    const pendingSubOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId: trader.id,
        status: "ASSIGNED", // Only ASSIGNED SubOrders are pending
      },
      include: {
        order: {
          include: {
            // No customer email for suppliers — name + phone to deliver.
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: {
                  select: { id: true, name: true, nameAr: true },
                },
              },
            },
          },
        },
        assignmentHistory: {
          where: {
            status: "PENDING",
          },
          orderBy: { assignedAt: "desc" },
          take: 1,
        },
      },
      orderBy: { assignedAt: "desc" },
    });

    const now = new Date();

    // Filter out expired assignments and map to response format
    return pendingSubOrders
      .filter((subOrder) => {
        // Get timeout from latest assignment history
        const latestAssignment = subOrder.assignmentHistory[0];
        if (!latestAssignment) {
          // No assignment history - check assignedAt as fallback
          if (subOrder.assignedAt) {
            const timeoutAt = new Date(subOrder.assignedAt);
            timeoutAt.setMinutes(timeoutAt.getMinutes() + 30); // Default 30 minutes
            return timeoutAt > now;
          }
          return false;
        }

        // Check if assignment has expired
        const timeoutAt = latestAssignment.timeoutAt ? new Date(latestAssignment.timeoutAt) : null;
        if (!timeoutAt) {
          // No timeout set - use assignedAt + 30 minutes as fallback
          const fallbackTimeout = new Date(latestAssignment.assignedAt);
          fallbackTimeout.setMinutes(fallbackTimeout.getMinutes() + 30);
          return fallbackTimeout > now;
        }

        return timeoutAt > now; // Only include if not expired
      })
      .map((subOrder) => {
      // Get timeout from latest assignment history
      const latestAssignment = subOrder.assignmentHistory[0];
      const timeoutAt = latestAssignment?.timeoutAt || subOrder.assignedAt;
      const timeout = timeoutAt ? new Date(timeoutAt) : new Date();
      const remainingMinutes = Math.max(
        0,
        Math.floor((timeout.getTime() - new Date().getTime()) / 60000)
      );

      // Get items from SubOrder
      const items = subOrder.subOrderItems.map((soi) => ({
        id: soi.orderItem.itemId || "",
        name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
        quantity: soi.orderItem.quantity,
      }));

      return {
        assignmentId: subOrder.id, // Use SubOrder ID as assignmentId for compatibility
        subOrderId: subOrder.id,
        orderId: subOrder.orderId,
        orderNumber: subOrder.order.orderNumber,
        customer: subOrder.order.user,
        items: items, // Multiple items in SubOrder
        item: items.length > 0 ? items[0] : null, // Keep for backward compatibility (first item)
        // Supplier's own price, never the customer total (which reveals the margin).
        amountOwedToSupplier: round2(toDecimal(subOrder.internalPrice ?? 0)).toNumber(),
        assignedAt: subOrder.assignedAt || new Date(),
        timeoutAt: timeout,
        remainingMinutes,
      };
    });
  }

  /**
   * Finished-work history for a supplier, read from sub-orders (the legacy
   * OrderAssignment table is no longer written). Only terminal outcomes:
   * delivered, cancelled, failed delivery. Amounts are the supplier's own
   * price — never the customer price or the platform margin.
   * @deprecated the trader portal lists these via GET /sub-orders/trader?status=…
   */
  async getHistory(
    userId: string,
    filters: { status?: string; page: number; limit: number }
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const page = Number.isFinite(filters.page) && filters.page > 0 ? filters.page : 1;
    const limit =
      Number.isFinite(filters.limit) && filters.limit > 0 ? Math.min(filters.limit, 100) : 20;

    if (filters.status && !HISTORY_STATUSES.includes(filters.status as SubOrderStatus)) {
      throw new BadRequestException(
        `status must be one of ${HISTORY_STATUSES.join(", ")}`
      );
    }

    const where = {
      traderId: trader.id,
      status: filters.status
        ? (filters.status as SubOrderStatus)
        : { in: HISTORY_STATUSES },
    };

    const [subOrders, total] = await Promise.all([
      this.prisma.subOrder.findMany({
        where,
        select: {
          id: true,
          status: true,
          internalPrice: true,
          createdAt: true,
          deliveredAt: true,
          order: { select: { orderNumber: true } },
          subOrderItems: {
            select: {
              orderItem: {
                select: {
                  quantity: true,
                  item: { select: { name: true, nameAr: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.subOrder.count({ where }),
    ]);

    return {
      assignments: subOrders.map((so) => ({
        id: so.id,
        subOrderId: so.id,
        orderNumber: so.order.orderNumber,
        status: so.status,
        itemsSummary: so.subOrderItems
          .map((soi) => {
            const name = soi.orderItem.item?.nameAr || soi.orderItem.item?.name || "—";
            return `${name} × ${soi.orderItem.quantity}`;
          })
          .join("، "),
        amountOwedToSupplier: round2(toDecimal(so.internalPrice ?? 0)).toNumber(),
        createdAt: so.createdAt,
        deliveredAt: so.deliveredAt,
      })),
      total,
      page,
      limit,
    };
  }

  /**
   * Accept SubOrder (wrapper for SubOrdersService)
   */
  async acceptSubOrder(subOrderId: string, userId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    await this.subOrdersService.acceptSubOrder(subOrderId, trader.id);
    return { message: "SubOrder accepted successfully" };
  }

  /**
   * Reject SubOrder (wrapper for SubOrdersService)
   */
  async rejectSubOrder(subOrderId: string, userId: string, reason: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    await this.subOrdersService.rejectSubOrder(subOrderId, trader.id, reason);
    return { message: "SubOrder rejected successfully" };
  }

  /**
   * Accept order assignment (legacy - now uses SubOrders)
   * @deprecated Use acceptSubOrder instead
   */
  async acceptOrder(assignmentId: string, userId: string, notes?: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const assignment = await this.prisma.orderAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        order: { include: { orderItems: true } },
        item: true,
      },
    });

    if (!assignment) {
      throw new NotFoundException("Assignment not found");
    }

    if (assignment.supplierId !== trader.id) {
      throw new ForbiddenException("This assignment does not belong to you");
    }

    // Allow accepting PENDING assignments only
    if (assignment.status !== "PENDING") {
      throw new BadRequestException(
        `Assignment already ${assignment.status.toLowerCase()}. Use reject endpoint if you want to reject it.`
      );
    }

    if (assignment.timeoutAt < new Date()) {
      throw new BadRequestException("Assignment has timed out");
    }

    // Atomically update assignment, order status, and stock so concurrent
    // accept/reject calls cannot leave the system in a half-updated state.
    await this.prisma.$transaction(async (tx) => {
      // Lock the assignment row for the duration of the transaction.
      await tx.$queryRaw`SELECT id FROM order_assignments WHERE id = ${assignmentId} FOR UPDATE`;

      // Update assignment to ACCEPTED
      await tx.orderAssignment.update({
        where: { id: assignmentId },
        data: {
          status: "ACCEPTED",
          respondedAt: new Date(),
        },
      });

      // Check if all assignments for this order are ACCEPTED
      const allAssignments = await tx.orderAssignment.findMany({
        where: { orderId: assignment.orderId },
      });

      const hasAtLeastOneAccepted = allAssignments.some((a) => a.status === "ACCEPTED");

      // Update order status:
      // - If all assignments accepted → PROCESSING
      // - If at least one accepted → PROCESSING (order can proceed)
      // - Set traderId to the first accepted trader
      if (hasAtLeastOneAccepted) {
        const firstAccepted = allAssignments.find((a) => a.status === "ACCEPTED");
        await tx.order.update({
          where: { id: assignment.orderId },
          data: {
            traderId: firstAccepted?.supplierId || trader.id,
            status: OrderStatus.PROCESSING, // Move to PROCESSING when at least one assignment is accepted
          },
        });
      }

      // Unreserve stock and decrement actual stock for accepted supplier
      if (assignment.itemId) {
        const orderItem = assignment.order.orderItems.find(
          (oi) => oi.itemId === assignment.itemId
        );
        const qty = orderItem?.quantity || 1;
        await tx.supplierListing.updateMany({
          where: {
            itemId: assignment.itemId,
            supplierId: trader.id,
            stock: { gte: qty },
          },
          data: {
            reservedStock: { decrement: qty },
            stock: { decrement: qty },
          },
        });
      }
    });

    // Notify customer
    try {
      await this.notifications.create({
        userId: assignment.order.userId,
        type: "ORDER_STATUS_CHANGED",
        title: "Order Confirmed",
        message: `Your order ${assignment.order.orderNumber} has been confirmed by supplier`,
        link: `/orders/${assignment.orderId}`,
      });
    } catch (err) {
      console.error("Failed to send notification:", err);
    }

    return {
      message: "Order accepted successfully",
      assignmentId: assignment.id,
      orderId: assignment.orderId,
    };
  }

  /**
   * Reject order assignment (will trigger fallback to next supplier)
   */
  async rejectOrder(assignmentId: string, userId: string, reason?: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const assignment = await this.prisma.orderAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        order: true,
        item: true,
      },
    });

    if (!assignment) {
      throw new NotFoundException("Assignment not found");
    }

    if (assignment.supplierId !== trader.id) {
      throw new ForbiddenException("This assignment does not belong to you");
    }

    // Allow rejecting PENDING or ACCEPTED assignments
    if (assignment.status === "REJECTED" || assignment.status === "TIMEOUT") {
      throw new BadRequestException(
        `Assignment already ${assignment.status.toLowerCase()}`
      );
    }

    const wasAccepted = assignment.status === "ACCEPTED";

    // Atomically update assignment status, order roll-up, and stock so a
    // concurrent accept/reject cannot leave the listing in an inconsistent state.
    await this.prisma.$transaction(async (tx) => {
      // Lock the assignment row for the duration of the transaction.
      await tx.$queryRaw`SELECT id FROM order_assignments WHERE id = ${assignmentId} FOR UPDATE`;

      // Update assignment to REJECTED
      await tx.orderAssignment.update({
        where: { id: assignmentId },
        data: {
          status: "REJECTED",
          respondedAt: new Date(),
        },
      });

      // If this was an ACCEPTED assignment, check order status
      if (wasAccepted) {
        const allAssignments = await tx.orderAssignment.findMany({
          where: { orderId: assignment.orderId },
        });

        const hasAnyAccepted = allAssignments.some((a) => a.status === "ACCEPTED");

        // If no assignments are accepted anymore, revert order to CONFIRMED
        if (!hasAnyAccepted) {
          await tx.order.update({
            where: { id: assignment.orderId },
            data: {
              status: "CONFIRMED",
              traderId: null, // Clear traderId since no one accepted
            },
          });
        }
      }

      // Unreserve stock for rejected supplier
      // If was ACCEPTED, also restore stock
      if (assignment.itemId) {
        const orderItem = await tx.orderItem.findFirst({
          where: { orderId: assignment.orderId, itemId: assignment.itemId },
        });
        const qty = orderItem?.quantity || 1;

        if (wasAccepted) {
          // Restore stock if assignment was previously accepted
          await tx.supplierListing.updateMany({
            where: {
              itemId: assignment.itemId,
              supplierId: trader.id,
              reservedStock: { gte: qty },
            },
            data: {
              reservedStock: { decrement: qty },
              stock: { increment: qty }, // Restore stock
            },
          });
        } else {
          // Just unreserve if it was PENDING
          await tx.supplierListing.updateMany({
            where: {
              itemId: assignment.itemId,
              supplierId: trader.id,
              reservedStock: { gte: qty },
            },
            data: { reservedStock: { decrement: qty } },
          });
        }
      }
    });

    // Check assignment mode and handle reassignment
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    if (assignmentMode === "automatic") {
      // Immediate auto-reassignment in automatic mode
      try {
        if (assignment.itemId) {
          const orderItem = await this.prisma.orderItem.findFirst({
            where: {
              orderId: assignment.orderId,
              itemId: assignment.itemId,
            },
          });
          const qty = orderItem?.quantity || 1;

          // Get all attempted suppliers for this order+item
          const allForItem = await this.prisma.orderAssignment.findMany({
            where: {
              orderId: assignment.orderId,
              itemId: assignment.itemId,
            },
            orderBy: { attemptOrder: "asc" },
          });
          const attemptedSupplierIds = allForItem.map((x) => x.supplierId);
          const nextAttempt =
            (allForItem[allForItem.length - 1]?.attemptOrder || 1) + 1;

          // Try to assign next best supplier
          try {
            const result = await this.supplierAssign.assignSupplier(
              assignment.itemId,
              qty,
              assignment.orderId,
              {
                excludeSupplierIds: attemptedSupplierIds,
                attemptOrder: nextAttempt,
              }
            );

            // Reserve stock for new assignment
            await this.prisma.supplierListing.updateMany({
              where: {
                itemId: assignment.itemId,
                supplierId: result.supplierId,
              },
              data: { reservedStock: { increment: qty } },
            });

            // Optionally update internal pricing for the order item
            if (orderItem) {
              const newInternal = toDecimal(result.internalSupplierPrice ?? 0);
              const newAdminMargin = round2(
                toDecimal(orderItem.price ?? 0).minus(newInternal)
              );
              await this.prisma.orderItem.update({
                where: { id: orderItem.id },
                data: {
                  internalSupplierPrice: newInternal.toNumber(),
                  adminMargin: newAdminMargin.toNumber(),
                },
              });
            }

            this.logger.log(
              `Auto-reassigned order ${assignment.orderId} item ${assignment.itemId} to supplier ${result.supplierId} (attempt ${nextAttempt}) after rejection.`
            );
          } catch (reassignError) {
            this.logger.error(
              `Failed to auto-reassign order ${assignment.orderId} item ${assignment.itemId} after rejection:`,
              reassignError
            );
            // Send notification to admin that reassignment failed
            try {
              const adminUsers = await this.prisma.user.findMany({
                where: { role: "ADMIN" },
              });
              for (const admin of adminUsers) {
                await this.notifications.create({
                  userId: admin.id,
                  type: "SYSTEM_ALERT",
                  title: "Assignment Reassignment Failed",
                  message: `Failed to automatically reassign order ${assignment.order.orderNumber} item after trader rejection. Manual assignment required.`,
                  link: `/dashboard/orders/${assignment.orderId}`,
                });
              }
            } catch (notifError) {
              this.logger.error("Failed to send admin notification:", notifError);
            }
          }
        }
      } catch (error) {
        this.logger.error(
          `Error in auto-reassignment logic for order ${assignment.orderId}:`,
          error
        );
      }

      return {
        message: "Order rejected. Next best supplier attempted immediately.",
        assignmentId: assignment.id,
        orderId: assignment.orderId,
      };
    } else {
      // Manual mode: notify admin to assign another trader
      try {
        const adminUsers = await this.prisma.user.findMany({
          where: { role: "ADMIN" },
        });

        for (const admin of adminUsers) {
          await this.notifications.create({
            userId: admin.id,
            type: "SYSTEM_ALERT",
            title: "Order Assignment Rejected",
            message: `Trader rejected assignment for order ${assignment.order.orderNumber}. Please assign another trader manually.`,
            link: `/dashboard/orders/${assignment.orderId}`,
          });
        }
      } catch (notifError) {
        this.logger.error("Failed to send admin notification:", notifError);
      }

      return {
        message: "Order rejected. Admin has been notified to assign another trader.",
        assignmentId: assignment.id,
        orderId: assignment.orderId,
      };
    }
  }
}
