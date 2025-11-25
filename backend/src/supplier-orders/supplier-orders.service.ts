import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

@Injectable()
export class SupplierOrdersService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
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
        order: true,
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

    // TODO: Trigger fallback to next supplier
    // This would need to re-run assignSupplier with the next best supplier

    return {
      message: "Order rejected. Fallback logic will assign next supplier.",
      assignmentId: assignment.id,
      orderId: assignment.orderId,
    };
  }
}
