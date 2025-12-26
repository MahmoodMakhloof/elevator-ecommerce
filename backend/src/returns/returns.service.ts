import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReturnDto } from "./dto/create-return.dto";
import { UpdateReturnStatusDto } from "./dto/update-return-status.dto";
import { ReturnStatus, ReturnType, OrderStatus } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";

@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private ordersService: OrdersService
  ) {}

  /**
   * Check if order is within return window (7 days)
   */
  private isWithinReturnWindow(deliveredAt: Date): boolean {
    const daysSinceDelivery =
      (Date.now() - deliveredAt.getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceDelivery <= 7;
  }

  /**
   * Generate return number (format: RET-2025-000001)
   */
  private async generateReturnNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const count = await this.prisma.returnRequest.count({
      where: {
        returnNumber: {
          startsWith: `RET-${currentYear}-`,
        },
      },
    });
    const sequence = String(count + 1).padStart(6, "0");
    return `RET-${currentYear}-${sequence}`;
  }

  /**
   * Create return request
   */
  async createReturnRequest(userId: string, dto: CreateReturnDto) {
    // Get order with items
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        orderItems: {
          include: { item: true },
        },
        user: true,
        trader: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Verify order belongs to user
    if (order.userId !== userId) {
      throw new ForbiddenException("Order does not belong to you");
    }

    // Verify order is delivered
    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        "Return can only be requested for delivered orders"
      );
    }

    // Verify return window (7 days from delivery)
    // We'll use updatedAt as proxy for delivery date if status is DELIVERED
    // In production, you might want to add a deliveredAt field
    const deliveredAt = order.updatedAt; // Assuming delivery updates the order
    if (!this.isWithinReturnWindow(deliveredAt)) {
      throw new BadRequestException(
        "Return window has expired. Returns must be requested within 7 days of delivery"
      );
    }

    // Verify trader exists
    if (!order.traderId) {
      throw new BadRequestException("Order has no assigned trader");
    }

    // Validate return items
    const returnItemsData = [];
    for (const item of dto.items) {
      const orderItem = order.orderItems.find((oi) => oi.id === item.orderItemId);
      if (!orderItem) {
        throw new BadRequestException(
          `Order item ${item.orderItemId} not found in order`
        );
      }

      if (item.quantity > orderItem.quantity) {
        throw new BadRequestException(
          `Return quantity (${item.quantity}) exceeds purchased quantity (${orderItem.quantity}) for item ${orderItem.item?.name || item.orderItemId}`
        );
      }

      // If exchange, validate exchange item
      if (item.exchangeItemId && !item.exchangeQuantity) {
        throw new BadRequestException(
          "Exchange quantity is required when exchange item is specified"
        );
      }

      returnItemsData.push({
        orderItemId: item.orderItemId,
        quantity: item.quantity,
        reason: item.reason || dto.reason,
        exchangeItemId: item.exchangeItemId,
        exchangeQuantity: item.exchangeQuantity,
      });
    }

    // Determine return type
    const returnType = dto.isShippingError
      ? ReturnType.REFUND_ONLY
      : ReturnType.EXCHANGE;

    // Generate return number
    const returnNumber = await this.generateReturnNumber();

    // Create return request
    const returnRequest = await this.prisma.returnRequest.create({
      data: {
        returnNumber,
        orderId: dto.orderId,
        traderId: order.traderId!,
        userId,
        returnType,
        status: ReturnStatus.REQUESTED,
        reason: dto.reason,
        isShippingError: dto.isShippingError || false,
        returnItems: {
          create: returnItemsData,
        },
      },
      include: {
        order: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    // Send notification to trader
    try {
      await this.notificationsService.create({
        traderId: order.traderId!,
        type: "RETURN_REQUESTED",
        title: "طلب مرتجع جديد",
        message: `طلب مرتجع جديد ${returnNumber} للطلب ${order.orderNumber}`,
        link: `/dashboard/returns/${returnRequest.id}`,
        metadata: {
          returnId: returnRequest.id,
          orderId: order.id,
        },
      });
    } catch (error) {
      this.logger.error("Failed to send notification to trader:", error);
    }

    this.logger.log(
      `Return request created: ${returnNumber} for order ${order.orderNumber}`
    );

    return returnRequest;
  }

  /**
   * Get trader returns
   */
  async getTraderReturns(traderId: string, filters?: { status?: ReturnStatus }) {
    try {
      const where: any = { traderId };
      if (filters?.status) {
        where.status = filters.status;
      }

      return await this.prisma.returnRequest.findMany({
        where,
        include: {
          order: {
            include: {
              orderItems: {
                include: { item: true },
              },
            },
          },
          returnItems: {
            include: {
              orderItem: {
                include: { item: true },
              },
              exchangeItem: true,
            },
          },
          user: {
            select: { id: true, name: true, email: true, phone: true },
          },
          trader: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          exchangeOrder: {
            include: {
              orderItems: {
                include: { item: true },
              },
            },
          },
        },
        orderBy: { requestedAt: "desc" },
      });
    } catch (error) {
      this.logger.error(`Error getting trader returns for traderId ${traderId}:`, error);
      throw error;
    }
  }

  /**
   * Get all returns (Admin)
   */
  async getAllReturns(filters?: {
    status?: ReturnStatus;
    traderId?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    const where: any = {};
    if (filters?.status) {
      where.status = filters.status;
    }
    if (filters?.traderId) {
      where.traderId = filters.traderId;
    }
    if (filters?.startDate || filters?.endDate) {
      where.requestedAt = {};
      if (filters.startDate) {
        where.requestedAt.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.requestedAt.lte = filters.endDate;
      }
    }

    return this.prisma.returnRequest.findMany({
      where,
      include: {
        order: {
          include: {
            orderItems: {
              include: { item: true },
            },
            user: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        exchangeOrder: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
      },
      orderBy: { requestedAt: "desc" },
    });
  }

  /**
   * Get returns analytics (Admin)
   */
  async getReturnsAnalytics(params?: {
    startDate?: Date;
    endDate?: Date;
    days?: number;
  }) {
    const days = params?.days || 30;
    const startDate =
      params?.startDate || new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const endDate = params?.endDate || new Date();

    const returns = await this.prisma.returnRequest.findMany({
      where: {
        requestedAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        trader: {
          include: {
            user: {
              select: { name: true },
            },
          },
        },
        order: {
          select: { total: true },
        },
      },
    });

    // Calculate statistics
    const totalReturns = returns.length;
    const byStatus = returns.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {} as Record<ReturnStatus, number>);

    const approved = byStatus[ReturnStatus.APPROVED] || 0;
    const rejected = byStatus[ReturnStatus.REJECTED] || 0;
    const approvalRate =
      totalReturns > 0 ? (approved / (approved + rejected)) * 100 : 0;

    // By trader
    const byTrader = returns.reduce((acc, r) => {
      const traderName = r.trader?.user?.name || "Unknown";
      if (!acc[traderName]) {
        acc[traderName] = { count: 0, traderId: r.traderId };
      }
      acc[traderName].count++;
      return acc;
    }, {} as Record<string, { count: number; traderId: string }>);

    // Common reasons
    const reasons = returns.map((r) => r.reason);
    const reasonCounts = reasons.reduce((acc, reason) => {
      const key = reason.substring(0, 50); // First 50 chars
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Returns by day
    const returnsByDay: Record<string, number> = {};
    returns.forEach((r) => {
      const day = r.requestedAt.toISOString().slice(0, 10);
      returnsByDay[day] = (returnsByDay[day] || 0) + 1;
    });

    // Calculate average processing time (for completed returns)
    const completedReturns = returns.filter(
      (r) => r.status === ReturnStatus.COMPLETED && r.completedAt
    );
    const avgProcessingTime =
      completedReturns.length > 0
        ? completedReturns.reduce((sum, r) => {
            const processingTime =
              r.completedAt!.getTime() - r.requestedAt.getTime();
            return sum + processingTime;
          }, 0) /
          completedReturns.length /
          (1000 * 60 * 60 * 24) // Convert to days
        : 0;

    // Get total sales in period for return rate calculation
    const totalSales = await this.prisma.order.aggregate({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
        paymentStatus: "PAID",
      },
      _sum: {
        total: true,
      },
    });

    const returnRate =
      totalSales._sum.total && totalSales._sum.total > 0
        ? (totalReturns / (totalSales._sum.total / 1000)) * 100 // Rough estimate
        : 0;

    return {
      overview: {
        totalReturns,
        requested: byStatus[ReturnStatus.REQUESTED] || 0,
        underReview: byStatus[ReturnStatus.UNDER_REVIEW] || 0,
        approved: approved,
        rejected: rejected,
        processing: byStatus[ReturnStatus.PROCESSING] || 0,
        completed: byStatus[ReturnStatus.COMPLETED] || 0,
        cancelled: byStatus[ReturnStatus.CANCELLED] || 0,
        approvalRate: Math.round(approvalRate * 100) / 100,
        avgProcessingTimeDays: Math.round(avgProcessingTime * 100) / 100,
        returnRate: Math.round(returnRate * 100) / 100,
      },
      byStatus,
      byTrader: Object.entries(byTrader)
        .map(([name, data]) => ({
          traderName: name,
          traderId: data.traderId,
          count: data.count,
        }))
        .sort((a, b) => b.count - a.count),
      commonReasons: Object.entries(reasonCounts)
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      returnsByDay: Object.entries(returnsByDay)
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  /**
   * Update return status (Trader)
   */
  async updateReturnStatus(
    returnId: string,
    traderId: string,
    dto: UpdateReturnStatusDto
  ) {
    const returnRequest = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: {
        order: true,
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        user: true,
      },
    });

    if (!returnRequest) {
      throw new NotFoundException("Return request not found");
    }

    // Verify trader owns this return
    if (returnRequest.traderId !== traderId) {
      throw new ForbiddenException(
        "You are not authorized to update this return"
      );
    }

    // Validate status transition
    if (
      returnRequest.status === ReturnStatus.COMPLETED ||
      returnRequest.status === ReturnStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot update return with status ${returnRequest.status}`
      );
    }

    const updateData: any = {
      status: dto.status,
      notes: dto.notes || returnRequest.notes,
    };

    if (dto.status === ReturnStatus.APPROVED && !returnRequest.reviewedAt) {
      updateData.reviewedAt = new Date();
      updateData.approvedAt = new Date();
    } else if (dto.status === ReturnStatus.REJECTED && !returnRequest.reviewedAt) {
      updateData.reviewedAt = new Date();
    } else if (dto.status === ReturnStatus.COMPLETED) {
      updateData.completedAt = new Date();
    }

    // If approved and exchange type, create exchange order
    let exchangeOrder = null;
    if (
      dto.status === ReturnStatus.APPROVED &&
      returnRequest.returnType === ReturnType.EXCHANGE
    ) {
      exchangeOrder = await this.createExchangeOrder(returnRequest);
      updateData.exchangeOrderId = exchangeOrder.id;
    }

    const updatedReturn = await this.prisma.returnRequest.update({
      where: { id: returnId },
      data: updateData,
      include: {
        order: {
          include: {
            orderItems: {
              include: { item: true },
            },
            user: true,
          },
        },
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        user: true,
        exchangeOrder: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
      },
    });

    // Send notification to customer
    try {
      const statusMessages = {
        [ReturnStatus.APPROVED]: "تمت الموافقة على طلب المرتجع",
        [ReturnStatus.REJECTED]: "تم رفض طلب المرتجع",
        [ReturnStatus.PROCESSING]: "جاري معالجة المرتجع",
        [ReturnStatus.COMPLETED]: "تم إكمال المرتجع",
      };

      await this.notificationsService.create({
        userId: returnRequest.userId,
        type: "RETURN_STATUS_UPDATED",
        title: statusMessages[dto.status] || "تحديث حالة المرتجع",
        message: `تم تحديث حالة المرتجع ${returnRequest.returnNumber} إلى ${dto.status}`,
        link: `/returns/${returnRequest.id}`,
        metadata: {
          returnId: returnRequest.id,
          status: dto.status,
        },
      });
    } catch (error) {
      this.logger.error("Failed to send notification to customer:", error);
    }

    this.logger.log(
      `Return ${returnRequest.returnNumber} status updated to ${dto.status} by trader ${traderId}`
    );

    return updatedReturn;
  }

  /**
   * Create exchange order
   */
  private async createExchangeOrder(returnRequest: any) {
    const order = returnRequest.order;
    const returnItems = returnRequest.returnItems;

    // Prepare exchange items
    const exchangeItems = returnItems
      .filter((ri: any) => ri.exchangeItemId && ri.exchangeQuantity)
      .map((ri: any) => ({
        itemId: ri.exchangeItemId,
        quantity: ri.exchangeQuantity!,
      }));

    if (exchangeItems.length === 0) {
      throw new BadRequestException(
        "No exchange items specified for exchange return"
      );
    }

    // Create order using OrdersService
    const exchangeOrder = await this.ordersService.create(order.userId, {
      items: exchangeItems,
      shippingAddress: order.shippingAddress as any,
      billingAddress: order.billingAddress as any,
      shippingCost: 0, // Free shipping for exchange
      notes: `Exchange order for return ${returnRequest.returnNumber}`,
      paymentMethod: order.paymentMethod || "CASH_ON_DELIVERY",
    });

    this.logger.log(
      `Exchange order created: ${exchangeOrder.order.orderNumber} for return ${returnRequest.returnNumber}`
    );

    return exchangeOrder.order;
  }

  /**
   * Get customer returns
   */
  async getCustomerReturns(userId: string) {
    return this.prisma.returnRequest.findMany({
      where: { userId },
      include: {
        order: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        exchangeOrder: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
      },
      orderBy: { requestedAt: "desc" },
    });
  }

  /**
   * Get return by ID
   */
  async getReturnById(returnId: string, userId?: string) {
    const returnRequest = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: {
        order: {
          include: {
            orderItems: {
              include: { item: true },
            },
            user: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        exchangeOrder: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
      },
    });

    if (!returnRequest) {
      throw new NotFoundException("Return request not found");
    }

    // Verify access (user can only see their own returns, unless admin)
    if (userId && returnRequest.userId !== userId) {
      // Check if user is admin or trader
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      if (
        user?.role !== "ADMIN" &&
        returnRequest.traderId !==
          (await this.prisma.traderProfile.findUnique({
            where: { userId },
            select: { id: true },
          }))?.id
      ) {
        throw new ForbiddenException(
          "You are not authorized to view this return"
        );
      }
    }

    return returnRequest;
  }

  /**
   * Get returns for a specific order
   */
  async getReturnsByOrder(orderId: string) {
    return this.prisma.returnRequest.findMany({
      where: { orderId },
      include: {
        returnItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
            exchangeItem: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        exchangeOrder: {
          include: {
            orderItems: {
              include: { item: true },
            },
          },
        },
      },
      orderBy: { requestedAt: "desc" },
    });
  }
}

