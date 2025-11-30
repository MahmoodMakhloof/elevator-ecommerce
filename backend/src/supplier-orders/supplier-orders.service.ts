import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { SupplierAssignService } from "../services/supplier-assign.service";

@Injectable()
export class SupplierOrdersService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private supplierAssign: SupplierAssignService
  ) {}

  /**
   * Get pending order assignments for a supplier (TRADER)
   */
  async getPendingAssignments(userId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const pending = await this.prisma.orderAssignment.findMany({
      where: {
        supplierId: trader.id,
        status: "PENDING",
        timeoutAt: { gte: new Date() }, // Not yet timed out
      },
      include: {
        order: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
            orderItems: true,
          },
        },
        item: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return pending.map((assignment) => ({
      assignmentId: assignment.id,
      orderId: assignment.orderId,
      orderNumber: assignment.order.orderNumber,
      customer: assignment.order.user,
      item: assignment.item
        ? {
            id: assignment.item.id,
            name: assignment.item.name,
          }
        : null,
      supplierScore: assignment.supplierScore,
      assignedAt: assignment.assignedAt,
      timeoutAt: assignment.timeoutAt,
      remainingMinutes: Math.max(
        0,
        Math.floor(
          (assignment.timeoutAt.getTime() - new Date().getTime()) / 60000
        )
      ),
    }));
  }

  /**
   * Get order assignment history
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

    const where: any = { supplierId: trader.id };
    if (filters.status) {
      where.status = filters.status;
    }

    const [assignments, total] = await Promise.all([
      this.prisma.orderAssignment.findMany({
        where,
        include: {
          order: {
            select: {
              orderNumber: true,
              total: true,
              status: true,
            },
          },
          item: {
            select: {
              name: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.orderAssignment.count({ where }),
    ]);

    return {
      assignments,
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  /**
   * Accept order assignment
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

    if (assignment.status !== "PENDING") {
      throw new BadRequestException(
        `Assignment already ${assignment.status.toLowerCase()}`
      );
    }

    if (assignment.timeoutAt < new Date()) {
      throw new BadRequestException("Assignment has timed out");
    }

    // Update assignment to ACCEPTED
    await this.prisma.orderAssignment.update({
      where: { id: assignmentId },
      data: {
        status: "ACCEPTED",
        respondedAt: new Date(),
      },
    });

    // Update order to confirm supplier
    await this.prisma.order.update({
      where: { id: assignment.orderId },
      data: {
        traderId: trader.id,
        status: "CONFIRMED",
      },
    });

    // Unreserve stock and decrement actual stock for accepted supplier
    try {
      if (assignment.itemId) {
        const orderItem = assignment.order.orderItems.find(
          (oi) => oi.itemId === assignment.itemId
        );
        const qty = orderItem?.quantity || 1;
        await this.prisma.supplierListing.updateMany({
          where: {
            itemId: assignment.itemId,
            supplierId: trader.id,
          },
          data: {
            reservedStock: { decrement: qty },
            stock: { decrement: qty },
          },
        });
      }
    } catch (err) {
      console.error("Failed to update stock on accept:", err);
    }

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

    if (assignment.status !== "PENDING") {
      throw new BadRequestException(
        `Assignment already ${assignment.status.toLowerCase()}`
      );
    }

    // Update assignment to REJECTED
    await this.prisma.orderAssignment.update({
      where: { id: assignmentId },
      data: {
        status: "REJECTED",
        respondedAt: new Date(),
      },
    });

    // Unreserve stock for rejected supplier
    try {
      if (assignment.itemId) {
        const orderItem = await this.prisma.orderItem.findFirst({
          where: { orderId: assignment.orderId, itemId: assignment.itemId },
        });
        const qty = orderItem?.quantity || 1;
        await this.prisma.supplierListing.updateMany({
          where: {
            itemId: assignment.itemId,
            supplierId: trader.id,
          },
          data: { reservedStock: { decrement: qty } },
        });
      }
    } catch (err) {
      console.error("Failed to unreserve stock on reject:", err);
    }

    // Immediate fallback: try next supplier now (do not wait for cron)
    try {
      if (!assignment.itemId) {
        return {
          message:
            "Order rejected. Item not specified; cron may handle reassignment.",
          assignmentId: assignment.id,
          orderId: assignment.orderId,
        };
      }

      // Gather attempted suppliers for this order+item
      const allForItem = await this.prisma.orderAssignment.findMany({
        where: { orderId: assignment.orderId, itemId: assignment.itemId },
        orderBy: { attemptOrder: "asc" },
      });
      const attempted = allForItem.map((x) => x.supplierId);
      const nextAttempt =
        (allForItem[allForItem.length - 1]?.attemptOrder || 1) + 1;

      const orderItem = await this.prisma.orderItem.findFirst({
        where: { orderId: assignment.orderId, itemId: assignment.itemId },
      });
      const qty = orderItem?.quantity || 1;

      const result = await this.supplierAssign.assignSupplier(
        assignment.itemId,
        qty,
        assignment.orderId,
        { excludeSupplierIds: attempted, attemptOrder: nextAttempt }
      );

      // Reserve stock for new assignment
      await this.prisma.supplierListing.updateMany({
        where: {
          itemId: assignment.itemId,
          supplierId: result.supplierId,
        },
        data: { reservedStock: { increment: qty } },
      });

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
    } catch (err) {
      console.error("Immediate fallback reassignment failed:", err);
    }

    return {
      message: "Order rejected. Next best supplier attempted immediately.",
      assignmentId: assignment.id,
      orderId: assignment.orderId,
    };
  }
}
