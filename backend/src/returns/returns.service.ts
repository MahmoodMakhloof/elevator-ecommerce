import { SAFE_USER_SELECT } from "../common/safe-user.select";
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
import { CommissionService } from "../commissions/commission.service";
import { POLICY_KEYS, getNumericSetting } from "../common/platform-settings.util";
import { retryOnUniqueCollision } from "../common/unique-retry.util";
import { toNumber, toDecimal } from "../common/money.util";
import { WalletService } from "../wallet/wallet.service";

/**
 * Enforced return-request state machine. Any transition not listed here is
 * rejected — previously only terminal states were guarded, which allowed
 * nonsense like COMPLETED-without-APPROVED or APPROVED→REQUESTED.
 */
const RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: [ReturnStatus.UNDER_REVIEW, ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  UNDER_REVIEW: [ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  APPROVED: [ReturnStatus.PROCESSING, ReturnStatus.CANCELLED],
  PROCESSING: [ReturnStatus.COMPLETED, ReturnStatus.CANCELLED],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private ordersService: OrdersService,
    private commissionService: CommissionService,
    private walletService: WalletService
  ) {}

  /**
   * Check if order is within the configurable return window
   * (SystemSetting return_window_days, default 14 — aligned with Egyptian
   * consumer-protection law).
   */
  private async isWithinReturnWindow(deliveredAt: Date): Promise<boolean> {
    const windowDays = await getNumericSetting(this.prisma, POLICY_KEYS.RETURN_WINDOW_DAYS);
    const daysSinceDelivery =
      (Date.now() - deliveredAt.getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceDelivery <= windowDays;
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
   * Sanitize return data for client frontend (remove trader/supplier information)
   */
  private sanitizeReturnForClient(returnData: any): any {
    const sanitized = { ...returnData };
    
    // Remove trader information
    delete sanitized.trader;
    delete sanitized.traderId;
    delete sanitized.traderName;
    
    // If it has splitReturns, sanitize those too
    if (sanitized.splitReturns && Array.isArray(sanitized.splitReturns)) {
      sanitized.splitReturns = sanitized.splitReturns.map((split: any) => {
        const clean = { ...split };
        delete clean.trader;
        delete clean.traderId;
        delete clean.traderName;
        return clean;
      });
    }
    
    return sanitized;
  }

  /**
   * Calculate aggregate status from a group of returns
   */
  private calculateAggregateStatus(returns: any[]): any {
    if (returns.length === 0) return "REQUESTED";

    const statusCounts = returns.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const total = returns.length;

    // Check if all are CANCELLED
    if (statusCounts["CANCELLED"] === total) return "CANCELLED";

    // Check if all are COMPLETED
    if (statusCounts["COMPLETED"] === total) return "COMPLETED";

    // Check if any is PROCESSING
    if (statusCounts["PROCESSING"] > 0) return "PROCESSING";

    // Check if partially completed
    if (statusCounts["COMPLETED"] > 0 && statusCounts["COMPLETED"] < total) {
      return "PARTIALLY_COMPLETED";
    }

    // Check if all are REJECTED
    if (statusCounts["REJECTED"] === total) return "REJECTED";

    // Check if partially rejected
    if (statusCounts["REJECTED"] > 0 && statusCounts["REJECTED"] < total) {
      return "PARTIALLY_REJECTED";
    }

    // Check if all are APPROVED
    if (statusCounts["APPROVED"] === total) return "APPROVED";

    // Check if partially approved
    if (statusCounts["APPROVED"] > 0 && statusCounts["APPROVED"] < total) {
      return "PARTIALLY_APPROVED";
    }

    // Check if any is UNDER_REVIEW
    if (statusCounts["UNDER_REVIEW"] > 0) return "UNDER_REVIEW";

    // Default to REQUESTED if all are REQUESTED
    if (statusCounts["REQUESTED"] === total) return "REQUESTED";

    // Fallback
    return "REQUESTED";
  }

  /**
   * Create return request
   */
  async createReturnRequest(userId: string, dto: CreateReturnDto) {
    // Get order with items, subOrders, and subOrderItems
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        orderItems: {
          include: { 
            item: true,
            subOrderItem: {
              include: {
                subOrder: {
                  include: {
                    trader: {
                      include: {
                        user: {
                          select: { id: true, name: true, email: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        subOrders: {
          include: {
            subOrderItems: {
              include: {
                orderItem: true,
              },
            },
            trader: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          },
        },
        user: { select: SAFE_USER_SELECT },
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

    // Shipping-error returns are allowed unpaid because the platform caused the
    // mistake; all other returns (exchanges) require a paid order.
    if (!dto.isShippingError && order.paymentStatus !== "PAID") {
      throw new BadRequestException(
        "Returns can only be requested for paid orders"
      );
    }

    // Verify return window (configurable, default 14 days from delivery).
    // Use the latest SubOrder.deliveredAt as the canonical delivery timestamp;
    // order.updatedAt is unreliable because any later update resets it.
    const subOrders = (order as any).subOrders || [];
    const deliveredAt = subOrders
      .map((s: any) => s.deliveredAt)
      .filter(Boolean)
      .sort((a: Date, b: Date) => b.getTime() - a.getTime())[0] || order.updatedAt;
    if (!(await this.isWithinReturnWindow(deliveredAt))) {
      const windowDays = await getNumericSetting(this.prisma, POLICY_KEYS.RETURN_WINDOW_DAYS);
      throw new BadRequestException(
        `Return window has expired. Returns must be requested within ${windowDays} days of delivery`
      );
    }

    // Verify order has subOrders
    if (subOrders.length === 0) {
      throw new BadRequestException("Order has no subOrders. Cannot process return.");
    }

    // Aggregate already-requested return quantities per order item so a customer
    // cannot return the same units more than once across multiple requests.
    const existingReturnItems = await this.prisma.returnRequestItem.findMany({
      where: {
        orderItemId: { in: dto.items.map((i) => i.orderItemId) },
        returnRequest: {
          orderId: dto.orderId,
          status: { not: ReturnStatus.CANCELLED },
        },
      },
    });
    const returnedQtyByOrderItem = existingReturnItems.reduce((acc, ri) => {
      acc[ri.orderItemId] = (acc[ri.orderItemId] || 0) + ri.quantity;
      return acc;
    }, {} as Record<string, number>);

    // Validate return items and map to subOrders
    const orderItemToSubOrderMap = new Map<string, { subOrder: any; traderId: string }>();

    // Build map of orderItem -> subOrder
    for (const subOrder of subOrders) {
      for (const subOrderItem of subOrder.subOrderItems) {
        orderItemToSubOrderMap.set(subOrderItem.orderItemId, {
          subOrder,
          traderId: subOrder.traderId || subOrder.trader?.id,
        });
      }
    }

    // Validate return items and group by trader
    const traderReturnItemsMap = new Map<
      string,
      {
        traderId: string;
        trader: any;
        returnItems: Array<{
          orderItemId: string;
          quantity: number;
          reason?: string;
          exchangeItemId?: string;
          exchangeQuantity?: number;
        }>;
      }
    >();

    for (const item of dto.items) {
      const orderItem = (order as any).orderItems.find((oi: any) => oi.id === item.orderItemId);
      if (!orderItem) {
        throw new BadRequestException(
          `Order item ${item.orderItemId} not found in order`
        );
      }

      const alreadyReturned = returnedQtyByOrderItem[item.orderItemId] || 0;
      const remainingQty = orderItem.quantity - alreadyReturned;
      if (item.quantity > remainingQty) {
        throw new BadRequestException(
          `Return quantity (${item.quantity}) exceeds remaining returnable quantity (${remainingQty}) for item ${orderItem.items?.name || item.orderItemId}`
        );
      }

      // Find which SubOrder this orderItem belongs to
      const subOrderInfo = orderItemToSubOrderMap.get(item.orderItemId);
      if (!subOrderInfo || !subOrderInfo.traderId) {
        throw new BadRequestException(
          `Order item ${item.orderItemId} is not associated with any SubOrder or trader`
        );
      }

      // If exchange, validate exchange item
      if (item.exchangeItemId && !item.exchangeQuantity) {
        throw new BadRequestException(
          "Exchange quantity is required when exchange item is specified"
        );
      }

      // Group by trader
      if (!traderReturnItemsMap.has(subOrderInfo.traderId)) {
        traderReturnItemsMap.set(subOrderInfo.traderId, {
          traderId: subOrderInfo.traderId,
          trader: subOrderInfo.subOrder.trader,
          returnItems: [],
        });
      }

      traderReturnItemsMap.get(subOrderInfo.traderId)!.returnItems.push({
        orderItemId: item.orderItemId,
        quantity: item.quantity,
        reason: item.reason || dto.reason,
        exchangeItemId: item.exchangeItemId,
        exchangeQuantity: item.exchangeQuantity,
      });
    }

    if (traderReturnItemsMap.size === 0) {
      throw new BadRequestException("No valid return items found");
    }

    // Determine return type. The client flow requests same-item exchanges
    // (every line carries exchangeItemId; the trader ships the replacement) —
    // but a request without any exchange line is a money-back return and must
    // be typed REFUND_ONLY, otherwise its commission would never be reversed.
    const wantsExchange = dto.items.some((item) => item.exchangeItemId);
    const returnType =
      dto.isShippingError || !wantsExchange
        ? ReturnType.REFUND_ONLY
        : ReturnType.EXCHANGE;

    // Generate returnGroupId (UUID for grouping all split returns)
    const returnGroupId = require("crypto").randomUUID();

    // Create return requests for each trader
    const createdReturns = [];
    const tradersToNotify = new Set<string>();

    for (const [traderId, traderData] of traderReturnItemsMap.entries()) {
      // Number allocation is count-then-insert; a concurrent return can pick
      // the same number, so the @unique constraint + retry regenerates it.
      const returnRequest = await retryOnUniqueCollision(async () => {
        const returnNumber = await this.generateReturnNumber();
        return this.prisma.returnRequest.create({
        data: {
          returnNumber,
          orderId: dto.orderId,
          traderId,
          userId,
          returnType,
          status: ReturnStatus.REQUESTED,
          reason: dto.reason,
          isShippingError: dto.isShippingError || false,
          returnGroupId, // Link all split returns together
          returnItems: {
            create: traderData.returnItems,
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
      });

      createdReturns.push(returnRequest);
      tradersToNotify.add(traderId);

      // Send notification to trader
      try {
        await this.notificationsService.create({
          traderId,
          type: "RETURN_REQUESTED",
          title: "طلب مرتجع جديد",
          message: `طلب مرتجع جديد ${returnRequest.returnNumber} للطلب ${order.orderNumber}`,
          link: `/dashboard/returns/${returnRequest.id}`,
          metadata: {
            returnId: returnRequest.id,
            orderId: order.id,
          },
        });
      } catch (error) {
        this.logger.error(`Failed to send notification to trader ${traderId}:`, error);
      }
    }

    // Calculate aggregate status
    const aggregateStatus = this.calculateAggregateStatus(createdReturns);

    // Prepare aggregated response (return the first return with additional info)
    const primaryReturn = createdReturns[0];
    const aggregatedResponse = {
      ...primaryReturn,
      aggregateStatus,
      returnGroupId,
      splitCount: createdReturns.length,
      splitReturns: createdReturns.map((r) => ({
        id: r.id,
        returnNumber: r.returnNumber,
        // Exclude traderId and traderName for client
        status: r.status,
        returnItems: r.returnItems,
        notes: r.notes,
        reviewedAt: r.reviewedAt,
        approvedAt: r.approvedAt,
        completedAt: r.completedAt,
      })),
      // Combine all returnItems from all split returns
      returnItems: createdReturns.flatMap((r) => r.returnItems),
    };

    // Remove trader information from primary return
    delete aggregatedResponse.trader;
    delete aggregatedResponse.traderId;

    this.logger.log(
      `Return request(s) created: ${createdReturns.length} return(s) for order ${order.orderNumber} (group: ${returnGroupId})`
    );

    // Sanitize response for client (remove trader information)
    return this.sanitizeReturnForClient(aggregatedResponse);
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

      const returns = await this.prisma.returnRequest.findMany({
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

      // For each return, find the associated suborder and add it to the response
      const returnsWithSubOrders = await Promise.all(
        returns.map(async (returnRequest) => {
          // Find suborder for this trader and order
          const subOrder = await this.prisma.subOrder.findFirst({
            where: {
              orderId: returnRequest.orderId,
              traderId: returnRequest.traderId,
            },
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

          return {
            ...returnRequest,
            subOrder, // Add suborder information
            // Only show returnItems for THIS return, not from the group
            returnItems: returnRequest.returnItems,
          };
        })
      );

      return returnsWithSubOrders;
    } catch (error) {
      this.logger.error(`Error getting trader returns for traderId ${traderId}:`, error);
      throw error;
    }
  }

  /**
   * Get all returns (Admin) - aggregated by returnGroupId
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

    const allReturns = await this.prisma.returnRequest.findMany({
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

    // Group returns by returnGroupId
    const groupedReturns = new Map<string, any[]>();
    const ungroupedReturns: any[] = [];

    for (const returnRequest of allReturns) {
      if (returnRequest.returnGroupId) {
        if (!groupedReturns.has(returnRequest.returnGroupId)) {
          groupedReturns.set(returnRequest.returnGroupId, []);
        }
        groupedReturns.get(returnRequest.returnGroupId)!.push(returnRequest);
      } else {
        ungroupedReturns.push(returnRequest);
      }
    }

    // Build aggregated response
    const aggregatedReturns: any[] = [];

    // Process grouped returns (create aggregated view)
    for (const [groupId, groupReturns] of groupedReturns.entries()) {
      // Sort by requestedAt to get the first one as primary
      groupReturns.sort((a, b) => 
        new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime()
      );

      const primaryReturn = groupReturns[0];
      const aggregateStatus = this.calculateAggregateStatus(groupReturns);

      aggregatedReturns.push({
        ...primaryReturn,
        aggregateStatus,
        returnGroupId: groupId,
        splitCount: groupReturns.length,
        splitReturns: groupReturns.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          traderId: r.traderId,
          traderName: r.trader?.user?.name || r.trader?.companyName || "Unknown",
          status: r.status,
          returnItems: r.returnItems,
          notes: r.notes,
          reviewedAt: r.reviewedAt,
          approvedAt: r.approvedAt,
          completedAt: r.completedAt,
        })),
        // Combine all returnItems from all split returns
        returnItems: groupReturns.flatMap((r) => r.returnItems),
      });
    }

    // Add ungrouped returns (standalone returns)
    aggregatedReturns.push(...ungroupedReturns);

    // Sort by requestedAt descending
    aggregatedReturns.sort((a, b) => 
      new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
    );

    return aggregatedReturns;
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

    // Get paid orders in period for return rate calculation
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
      _count: {
        id: true,
      },
    });

    // Return rate = returns per paid order in the period (a real ratio — the
    // old sales-value formula mixed counts with EGP amounts).
    const totalPaidOrders = totalSales._count.id;
    const returnRate =
      totalPaidOrders > 0 ? (totalReturns / totalPaidOrders) * 100 : 0;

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
  /**
   * The supplier's own view of a return: they may review, approve, reject and
   * process the one assigned to them, but not finish it.
   */
  async updateReturnStatus(
    returnId: string,
    traderId: string,
    dto: UpdateReturnStatusDto,
    /**
     * The user performing the transition. Recorded as the author of the
     * customer's refund ledger entry — `traderId` is a TraderProfile id, not a
     * User id, so it cannot stand in for it. Optional so existing callers and
     * fixtures keep working; falls back to a system marker.
     */
    actorUserId?: string
  ) {
    return this.applyStatusTransition(returnId, dto, {
      asAdmin: false,
      traderId,
      actorUserId,
    });
  }

  /**
   * Staff override. Admins can drive any return, including the COMPLETED step
   * the supplier is not allowed to take, and are not tied to the owning
   * trader — without this a stalled return had no resolver at all.
   */
  async adminUpdateReturnStatus(
    returnId: string,
    dto: UpdateReturnStatusDto,
    adminUserId: string
  ) {
    return this.applyStatusTransition(returnId, dto, {
      asAdmin: true,
      actorUserId: adminUserId,
    });
  }

  /**
   * The requester withdrawing their own return, while it is still only a
   * request. Once a supplier has started processing it, only staff can call it
   * off — otherwise a customer could cancel out from under work already done.
   */
  async cancelReturnByCustomer(returnId: string, userId: string) {
    const existing = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      select: { id: true, userId: true, status: true },
    });

    // 404, not 403: never confirm another customer's return exists.
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException("Return request not found");
    }

    const withdrawable: ReturnStatus[] = [
      ReturnStatus.REQUESTED,
      ReturnStatus.UNDER_REVIEW,
    ];
    if (!withdrawable.includes(existing.status)) {
      throw new BadRequestException(
        `A return can only be withdrawn while it is ${withdrawable.join(" or ")} (this one is ${existing.status}). Contact support.`
      );
    }

    return this.applyStatusTransition(
      returnId,
      { status: ReturnStatus.CANCELLED },
      { asAdmin: true, actorUserId: userId }
    );
  }

  private async applyStatusTransition(
    returnId: string,
    dto: UpdateReturnStatusDto,
    actor: { asAdmin: boolean; traderId?: string; actorUserId?: string }
  ) {
    const traderId = actor.traderId;
    const actorUserId = actor.actorUserId;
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
        user: { select: SAFE_USER_SELECT },
      },
    });

    if (!returnRequest) {
      throw new NotFoundException("Return request not found");
    }

    // Verify trader owns this return. Admins are deliberately exempt: a return
    // stuck with an unresponsive supplier needs someone able to resolve it.
    if (!actor.asAdmin) {
      if (returnRequest.traderId !== traderId) {
        throw new ForbiddenException(
          "You are not authorized to update this return"
        );
      }

      // COMPLETED reverses the platform's commission, restores stock AND
      // refunds the buyer. A supplier must not execute that on themselves —
      // it is the one step that moves money (owner decision, 2026-09-16).
      if (dto.status === ReturnStatus.COMPLETED) {
        throw new ForbiddenException(
          "Only an admin can complete a return. Move it to PROCESSING once you have the goods back, and the platform will settle it."
        );
      }
    }

    // Validate status transition against the enforced state machine
    // (RETURN_TRANSITIONS, defined at module top). Terminal states
    // (REJECTED/COMPLETED/CANCELLED) allow no further moves; illegal jumps
    // (e.g. REQUESTED -> COMPLETED, REJECTED -> APPROVED) are rejected with 400.
    // A no-op self-transition is allowed (idempotent notes update).
    const allowedNext = RETURN_TRANSITIONS[returnRequest.status] ?? [];
    if (dto.status !== returnRequest.status && !allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid return transition from ${returnRequest.status} to ${dto.status}. Allowed: ${allowedNext.join(", ") || "none (final status)"}`
      );
    }

    // Idempotent no-op: same status with a notes update only.
    if (dto.status === returnRequest.status) {
      return this.prisma.returnRequest.update({
        where: { id: returnId },
        data: { notes: dto.notes || returnRequest.notes },
        include: {
          order: {
            include: {
              orderItems: { include: { item: true } },
              user: { select: SAFE_USER_SELECT },
            },
          },
          returnItems: {
            include: {
              orderItem: { include: { item: true } },
              exchangeItem: true,
            },
          },
          trader: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          user: { select: SAFE_USER_SELECT },
          exchangeOrder: {
            include: {
              orderItems: { include: { item: true } },
            },
          },
        },
      });
    }

    let updatedReturn: any;

    // COMPLETED is the only financially-impactful transition: it reverses
    // commission and restores stock. Wrap it in a locked transaction so
    // concurrent completions cannot duplicate either side effect.
    if (dto.status === ReturnStatus.COMPLETED) {
      const completionResult = await this.prisma.$transaction(async (tx) => {
        // Lock the return row so concurrent status updates serialize.
        await tx.$queryRaw`SELECT id FROM return_requests WHERE id = ${returnId} FOR UPDATE`;

        const freshReturn = await tx.returnRequest.findUnique({
          where: { id: returnId },
          include: {
            returnItems: {
              include: {
                orderItem: { include: { item: true } },
                exchangeItem: true,
              },
            },
          },
        });

        if (!freshReturn) {
          throw new NotFoundException("Return request not found");
        }

        // Another concurrent call already completed this return.
        if (freshReturn.status === ReturnStatus.COMPLETED) {
          return { updatedReturn: freshReturn, reversed: 0, alreadyCompleted: true };
        }

        // The row was modified by another process before we acquired the lock.
        if (freshReturn.status !== returnRequest.status) {
          throw new BadRequestException(
            `Return status changed to ${freshReturn.status} by another process`
          );
        }

        let reversed = 0;
        let commissionReversedAt = freshReturn.commissionReversedAt;

        // Money-back returns undo the sale, so the platform commission gets
        // reversed proportionally in the trader's ledger. Exchanges keep the sale.
        if (
          freshReturn.returnType === ReturnType.REFUND_ONLY &&
          !commissionReversedAt
        ) {
          const refundedValue = toNumber(
            freshReturn.returnItems.reduce(
              (acc, ri) => acc.plus(toDecimal(ri.orderItem?.price ?? 0).mul(ri.quantity)),
              toDecimal(0)
            )
          );

          // Give the buyer their money back. Completion used to reverse the
          // platform's commission and restore the supplier's stock while
          // moving nothing to the customer, so a "refund" return refunded
          // nobody.
          //
          // Inside the transaction and deliberately fatal: a refund return
          // must never be readable as COMPLETED while the money stayed put.
          // (The commission reversal below is non-fatal by contrast — it is
          // replayable, and it is the platform's own ledger.) The idempotency
          // key is the return itself, so a replayed completion re-reads the
          // existing entry instead of paying twice.
          if (refundedValue > 0) {
            const wallet = await tx.customerWallet.upsert({
              where: { userId: freshReturn.userId },
              create: { userId: freshReturn.userId },
              update: {},
            });
            await this.walletService.applyEntryTx(tx, wallet.id, {
              type: "CREDIT",
              reason: "REFUND",
              amount: refundedValue,
              reference: freshReturn.returnNumber,
              idempotencyKey: `return-refund:${freshReturn.id}`,
              description: `استرداد قيمة المرتجع ${freshReturn.returnNumber}`,
              createdById: actorUserId ?? "system",
            });
          }

          try {
            const reversalResult = await this.commissionService.reverseCommissionForReturn(
              {
                returnRequestId: freshReturn.id,
                returnNumber: freshReturn.returnNumber,
                orderId: freshReturn.orderId,
                traderId: freshReturn.traderId,
                refundedValue,
              },
              tx
            );
            reversed = reversalResult?.reversed || 0;
            commissionReversedAt = new Date();
          } catch (error) {
            // Reversal failure must not block the return completion; it can be replayed.
            this.logger.error(
              `Commission reversal failed for return ${freshReturn.returnNumber}: ${(error as Error).message}`
            );
          }
        }

        // Restore stock exactly once inside the same transaction.
        for (const ri of freshReturn.returnItems) {
          const itemId = ri.orderItem?.itemId;
          const qty = ri.quantity || 0;
          if (!itemId || qty <= 0) continue;
          try {
            const restored = await tx.supplierListing.updateMany({
              where: { itemId, supplierId: freshReturn.traderId },
              data: { stock: { increment: qty } },
            });
            if (restored.count === 0) {
              // The supplier no longer has a listing for this item — the
              // return still completes, but the unrestorable stock must be
              // visible, not silently dropped.
              this.logger.warn(
                `Return ${freshReturn.returnNumber}: no listing found for item ${itemId} / supplier ${freshReturn.traderId} — ${qty} unit(s) not restored to stock`
              );
            }
          } catch (err) {
            this.logger.error(
              `Failed to restore stock for return ${freshReturn.returnNumber} (item ${itemId}):`,
              err
            );
          }
        }

        const afterUpdate = await tx.returnRequest.update({
          where: { id: returnId },
          data: {
            status: ReturnStatus.COMPLETED,
            completedAt: new Date(),
            notes: dto.notes || freshReturn.notes,
            commissionReversedAt,
          },
          include: {
            order: {
              include: {
                orderItems: { include: { item: true } },
                user: { select: SAFE_USER_SELECT },
              },
            },
            returnItems: {
              include: {
                orderItem: { include: { item: true } },
                exchangeItem: true,
              },
            },
            trader: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
            user: { select: SAFE_USER_SELECT },
            exchangeOrder: {
              include: {
                orderItems: { include: { item: true } },
              },
            },
          },
        });

        return { updatedReturn: afterUpdate, reversed, alreadyCompleted: false };
      });

      if (completionResult.reversed > 0) {
        await this.commissionService.checkCreditLimit(returnRequest.traderId);
      }

      updatedReturn = completionResult.updatedReturn;
    } else {
      // Non-completion transitions only set audit timestamps; no financial side effects.
      const updateData: any = {
        status: dto.status,
        notes: dto.notes || returnRequest.notes,
      };

      if (dto.status === ReturnStatus.APPROVED && !returnRequest.reviewedAt) {
        updateData.reviewedAt = new Date();
        updateData.approvedAt = new Date();
      } else if (dto.status === ReturnStatus.REJECTED && !returnRequest.reviewedAt) {
        updateData.reviewedAt = new Date();
      }

      updatedReturn = await this.prisma.returnRequest.update({
        where: { id: returnId },
        data: updateData,
        include: {
          order: {
            include: {
              orderItems: { include: { item: true } },
              user: { select: SAFE_USER_SELECT },
            },
          },
          returnItems: {
            include: {
              orderItem: { include: { item: true } },
              exchangeItem: true,
            },
          },
          trader: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          user: { select: SAFE_USER_SELECT },
          exchangeOrder: {
            include: {
              orderItems: { include: { item: true } },
            },
          },
        },
      });
    }

    // If this return is part of a group, get all returns in the group and calculate aggregate status
    let aggregateStatus = updatedReturn.status;
    let splitReturns = null;
    
    if (updatedReturn.returnGroupId) {
      const groupReturns = await this.prisma.returnRequest.findMany({
        where: { returnGroupId: updatedReturn.returnGroupId },
        include: {
          trader: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          returnItems: {
            include: {
              orderItem: {
                include: { item: true },
              },
            },
          },
        },
      });

      aggregateStatus = this.calculateAggregateStatus(groupReturns) as any;
      splitReturns = groupReturns.map((r) => ({
        id: r.id,
        returnNumber: r.returnNumber,
        traderId: r.traderId,
        traderName: r.trader?.user?.name || r.trader?.companyName || "Unknown",
        status: r.status,
        returnItems: r.returnItems,
        notes: r.notes,
        reviewedAt: r.reviewedAt,
        approvedAt: r.approvedAt,
        completedAt: r.completedAt,
      }));
    }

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

    // Return updated return with aggregate info if part of a group
    if (updatedReturn.returnGroupId && splitReturns) {
      return {
        ...updatedReturn,
        aggregateStatus,
        splitCount: splitReturns.length,
        splitReturns,
      };
    }

    return updatedReturn;
  }

  /**
   * Note: createExchangeOrder method removed
   * Exchange now means replacing the same product with the same product
   * No new order is created - we only track the return status
   */

  /**
   * Get customer returns (aggregated by returnGroupId)
   */
  async getCustomerReturns(userId: string) {
    const allReturns = await this.prisma.returnRequest.findMany({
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
        // Don't include trader information for client frontend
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

    // Group returns by returnGroupId
    const groupedReturns = new Map<string, any[]>();
    const ungroupedReturns: any[] = [];

    for (const returnRequest of allReturns) {
      if (returnRequest.returnGroupId) {
        if (!groupedReturns.has(returnRequest.returnGroupId)) {
          groupedReturns.set(returnRequest.returnGroupId, []);
        }
        groupedReturns.get(returnRequest.returnGroupId)!.push(returnRequest);
      } else {
        ungroupedReturns.push(returnRequest);
      }
    }

    // Build aggregated response
    const aggregatedReturns: any[] = [];

    // Process grouped returns (create aggregated view)
    for (const [groupId, groupReturns] of groupedReturns.entries()) {
      // Sort by requestedAt to get the first one as primary
      groupReturns.sort((a, b) => 
        new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime()
      );

      const primaryReturn = groupReturns[0];
      const aggregateStatus = this.calculateAggregateStatus(groupReturns);

      // Create sanitized return without trader information
      const sanitizedReturn = {
        ...primaryReturn,
        aggregateStatus,
        returnGroupId: groupId,
        splitCount: groupReturns.length,
        splitReturns: groupReturns.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          // Exclude traderId and traderName for client
          status: r.status,
          returnItems: r.returnItems,
          notes: r.notes,
          reviewedAt: r.reviewedAt,
          approvedAt: r.approvedAt,
          completedAt: r.completedAt,
        })),
        // Combine all returnItems from all split returns
        returnItems: groupReturns.flatMap((r) => r.returnItems),
      };

      // Remove trader information from primary return
      delete sanitizedReturn.trader;
      delete sanitizedReturn.traderId;

      aggregatedReturns.push(this.sanitizeReturnForClient(sanitizedReturn));
    }

    // Add ungrouped returns (standalone returns) - sanitize them too
    for (const ungroupedReturn of ungroupedReturns) {
      aggregatedReturns.push(this.sanitizeReturnForClient(ungroupedReturn));
    }

    // Sort by requestedAt descending
    aggregatedReturns.sort((a, b) => 
      new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
    );

    return aggregatedReturns;
  }

  /**
   * Get return by ID
   */
  async getReturnById(returnId: string, userId?: string) {
    // Check if user is a customer (not admin or trader)
    let isCustomer = false;
    let isTrader = false;
    let traderId: string | null = null;
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
      isCustomer = user?.role === "CUSTOMER";
      isTrader = user?.role === "TRADER";
      
      if (isTrader) {
        const trader = await this.prisma.traderProfile.findUnique({
          where: { userId },
          select: { id: true },
        });
        traderId = trader?.id || null;
      }
    }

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
        // Only include trader if user is not a customer
        ...(isCustomer ? {} : {
          trader: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        }),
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

    // If this return is part of a group, get all returns in the group
    if (returnRequest.returnGroupId) {
      const groupReturns = await this.prisma.returnRequest.findMany({
        where: { returnGroupId: returnRequest.returnGroupId },
        include: {
          // Only include trader if user is not a customer
          ...(isCustomer ? {} : {
            trader: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          }),
          returnItems: {
            include: {
              orderItem: {
                include: { item: true },
              },
              exchangeItem: true,
            },
          },
        },
      });

      const aggregateStatus = this.calculateAggregateStatus(groupReturns);

      // For traders, only show returnItems for THIS return, not all from the group
      // For customers/admins, show all items from the group
      const returnItemsToShow = isTrader 
        ? returnRequest.returnItems // Only this trader's returnItems
        : groupReturns.flatMap((r) => r.returnItems); // All items from group

      // Find suborder for traders
      let subOrder = null;
      if (isTrader && returnRequest.orderId && returnRequest.traderId) {
        subOrder = await this.prisma.subOrder.findFirst({
          where: {
            orderId: returnRequest.orderId,
            traderId: returnRequest.traderId,
          },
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
      }

      const result = {
        ...returnRequest,
        aggregateStatus,
        returnGroupId: returnRequest.returnGroupId,
        splitCount: groupReturns.length,
        splitReturns: groupReturns.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          // Exclude trader info for customers
          ...(isCustomer ? {} : {
            traderId: r.traderId,
            traderName: r.trader?.user?.name || r.trader?.companyName || "Unknown",
          }),
          status: r.status,
          returnItems: r.returnItems,
          notes: r.notes,
          reviewedAt: r.reviewedAt,
          approvedAt: r.approvedAt,
          completedAt: r.completedAt,
        })),
        // Use filtered returnItems based on user type
        returnItems: returnItemsToShow,
        // Add suborder for traders
        ...(isTrader && subOrder ? { subOrder } : {}),
      };

      // Sanitize for customers
      return isCustomer ? this.sanitizeReturnForClient(result) : result;
    }

    // For non-grouped returns, also find suborder for traders
    let subOrder = null;
    if (isTrader && returnRequest.orderId && returnRequest.traderId) {
      subOrder = await this.prisma.subOrder.findFirst({
        where: {
          orderId: returnRequest.orderId,
          traderId: returnRequest.traderId,
        },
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
    }

    const result = {
      ...returnRequest,
      // Add suborder for traders
      ...(isTrader && subOrder ? { subOrder } : {}),
    };

    // Sanitize for customers
    return isCustomer ? this.sanitizeReturnForClient(result) : result;
  }

  /**
   * Get returns for a specific order (aggregated by returnGroupId)
   * Note: This is typically used by clients, so trader info is excluded
   */
  async getReturnsByOrder(
    orderId: string,
    userId?: string,
    userRole?: string
  ) {
    // SECURITY: enforce ownership so a logged-in user can't read another
    // customer's returns by supplying a different orderId (IDOR). Admins may
    // view any order; for everyone else the order must belong to them. We
    // respond with the same NotFound to avoid leaking order existence.
    if (userRole !== "ADMIN") {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { userId: true },
      });
      if (!order || (userId && order.userId !== userId)) {
        throw new NotFoundException("Order not found");
      }
    }

    const allReturns = await this.prisma.returnRequest.findMany({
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
        // Don't include trader information for client frontend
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

    // Group returns by returnGroupId
    const groupedReturns = new Map<string, any[]>();
    const ungroupedReturns: any[] = [];

    for (const returnRequest of allReturns) {
      if (returnRequest.returnGroupId) {
        if (!groupedReturns.has(returnRequest.returnGroupId)) {
          groupedReturns.set(returnRequest.returnGroupId, []);
        }
        groupedReturns.get(returnRequest.returnGroupId)!.push(returnRequest);
      } else {
        ungroupedReturns.push(returnRequest);
      }
    }

    // Build aggregated response
    const aggregatedReturns: any[] = [];

    // Process grouped returns (create aggregated view)
    for (const [groupId, groupReturns] of groupedReturns.entries()) {
      // Sort by requestedAt to get the first one as primary
      groupReturns.sort((a, b) => 
        new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime()
      );

      const primaryReturn = groupReturns[0];
      const aggregateStatus = this.calculateAggregateStatus(groupReturns);

      // Create sanitized return without trader information
      const sanitizedReturn = {
        ...primaryReturn,
        aggregateStatus,
        returnGroupId: groupId,
        splitCount: groupReturns.length,
        splitReturns: groupReturns.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          // Exclude traderId and traderName for client
          status: r.status,
          returnItems: r.returnItems,
          notes: r.notes,
          reviewedAt: r.reviewedAt,
          approvedAt: r.approvedAt,
          completedAt: r.completedAt,
        })),
        // Combine all returnItems from all split returns
        returnItems: groupReturns.flatMap((r) => r.returnItems),
      };

      // Remove trader information from primary return
      delete sanitizedReturn.trader;
      delete sanitizedReturn.traderId;

      aggregatedReturns.push(this.sanitizeReturnForClient(sanitizedReturn));
    }

    // Add ungrouped returns (standalone returns) - sanitize them too
    for (const ungroupedReturn of ungroupedReturns) {
      aggregatedReturns.push(this.sanitizeReturnForClient(ungroupedReturn));
    }

    // Sort by requestedAt descending
    aggregatedReturns.sort((a, b) => 
      new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
    );

    return aggregatedReturns;
  }
}

