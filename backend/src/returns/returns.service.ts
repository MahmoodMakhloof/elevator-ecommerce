import { SAFE_USER_SELECT } from "../common/safe-user.select";
import { returnStatusAr } from "../common/status-ar";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReturnDto } from "./dto/create-return.dto";
import { UpdateReturnStatusDto } from "./dto/update-return-status.dto";
import { AdminUpdateReturnStatusDto } from "./dto/admin-update-return-status.dto";
import {
  Prisma,
  ReturnStatus,
  ReturnType,
  ReturnRefundMethod,
  OrderStatus,
} from "@prisma/client";
import { WalletService } from "../wallet/wallet.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { POLICY_KEYS, getNumericSetting } from "../common/platform-settings.util";
import { retryOnUniqueCollision } from "../common/unique-retry.util";
import { toNumber, toDecimal } from "../common/money.util";
import { toCustomerSafe } from "../sub-orders/customer-view.util";
import { toSupplierAddress } from "../common/supplier-address.util";
import { PageRequest, PagedWithCounts, pagedWithCounts, statusCounts, totalFromCounts } from "../common/pagination.util";
import { TRADER_RETURN_STATUSES, TraderReturnFilters, traderReturnSearchWhere } from "./trader-returns-list.util";

/**
 * Enforced return-request state machine. Any transition not listed here is
 * rejected — previously only terminal states were guarded, which allowed
 * nonsense like COMPLETED-without-APPROVED or APPROVED→REQUESTED.
 *
 * This is the full machine (what an ADMIN may do). Admins may also reject or
 * cancel at any non-terminal state and push stuck returns forward.
 */
const RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: [ReturnStatus.UNDER_REVIEW, ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  UNDER_REVIEW: [ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  APPROVED: [ReturnStatus.PROCESSING, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  PROCESSING: [ReturnStatus.COMPLETED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

/**
 * What the supplier may do: review (approve/reject) and confirm the goods
 * arrived (PROCESSING). Completion moves money, so it is ADMIN-only.
 */
const TRADER_RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: [ReturnStatus.UNDER_REVIEW, ReturnStatus.APPROVED, ReturnStatus.REJECTED],
  UNDER_REVIEW: [ReturnStatus.APPROVED, ReturnStatus.REJECTED],
  APPROVED: [ReturnStatus.PROCESSING],
  PROCESSING: [],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

/** A customer may withdraw a request only before the supplier approved it. */
const CUSTOMER_CANCELLABLE_STATUSES: ReturnStatus[] = [
  ReturnStatus.REQUESTED,
  ReturnStatus.UNDER_REVIEW,
];

type ReturnActor =
  | { role: "TRADER"; traderId: string; userId?: string }
  | { role: "ADMIN"; userId: string; traderId?: undefined }
  | { role: "CUSTOMER"; userId: string; traderId?: undefined };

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
  private async generateReturnNumber(
    client: Prisma.TransactionClient | PrismaService = this.prisma
  ): Promise<string> {
    const currentYear = new Date().getFullYear();
    const count = await client.returnRequest.count({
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
   * Sanitize return data for the customer: supplier identity, supplier cost and
   * platform margin are removed at every depth (order, order.orderItems,
   * returnItems[].orderItem, exchangeOrder, splitReturns), and the return's
   * `notes` — free text the supplier/admin writes while reviewing — never
   * reaches the customer.
   */
  private sanitizeReturnForClient(returnData: any): any {
    const sanitized = toCustomerSafe(returnData);
    if (!sanitized || typeof sanitized !== "object") return sanitized;
    delete sanitized.notes;
    if (Array.isArray(sanitized.splitReturns)) {
      sanitized.splitReturns = sanitized.splitReturns.map((split: any) => {
        if (!split || typeof split !== "object") return split;
        const { notes, ...clean } = split;
        return clean;
      });
    }
    return sanitized;
  }

  /**
   * Per return line, the quantity this completion may actually refund and
   * restock: never more than the order item's ordered quantity minus the units
   * already taken back by other COMPLETED returns (and by earlier lines of this
   * same return). Must run inside the completion transaction.
   */
  private async capReturnQuantities(
    tx: Prisma.TransactionClient,
    freshReturn: {
      id: string;
      returnItems: Array<{
        id: string;
        orderItemId: string;
        quantity: number;
        orderItem?: { quantity: number } | null;
      }>;
    }
  ): Promise<Map<string, number>> {
    const orderItemIds = Array.from(
      new Set(freshReturn.returnItems.map((ri) => ri.orderItemId))
    );
    const completedElsewhere = orderItemIds.length
      ? await tx.returnRequestItem.findMany({
          where: {
            orderItemId: { in: orderItemIds },
            returnRequestId: { not: freshReturn.id },
            returnRequest: { status: ReturnStatus.COMPLETED },
          },
          select: { orderItemId: true, quantity: true },
        })
      : [];
    const taken = new Map<string, number>();
    for (const ri of completedElsewhere) {
      taken.set(ri.orderItemId, (taken.get(ri.orderItemId) ?? 0) + ri.quantity);
    }

    const effective = new Map<string, number>();
    for (const ri of freshReturn.returnItems) {
      const ordered = ri.orderItem?.quantity ?? 0;
      const already = taken.get(ri.orderItemId) ?? 0;
      const qty = Math.max(0, Math.min(ri.quantity || 0, ordered - already));
      if (qty < (ri.quantity || 0)) {
        this.logger.warn(
          `Return line ${ri.id}: capped from ${ri.quantity} to ${qty} unit(s) — order item ${ri.orderItemId} already returned ${already}/${ordered}`
        );
      }
      effective.set(ri.id, qty);
      taken.set(ri.orderItemId, already + qty);
    }
    return effective;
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

    // One line per order item: two lines for the same item would each pass the
    // remaining-quantity check on their own and together return more units
    // than were ordered.
    const seenOrderItems = new Set<string>();
    for (const item of dto.items) {
      if (seenOrderItems.has(item.orderItemId)) {
        throw new BadRequestException(
          `Order item ${item.orderItemId} appears more than once in the return request`
        );
      }
      seenOrderItems.add(item.orderItemId);
    }

    // Validate return items and map to subOrders
    const orderItemToSubOrderMap = new Map<string, { subOrder: any; traderId: string }>();

    // Build map of orderItem -> subOrder, from shipments that actually reached
    // the customer. The parent order reads DELIVERED once every *active*
    // sub-order is delivered, so a cancelled or rejected shipment (never
    // delivered, its stock already restored) still hangs off a DELIVERED
    // order: returning its lines refunded money the customer never paid
    // for that line and restored the supplier's stock a second time.
    for (const subOrder of subOrders) {
      if (subOrder.status !== "DELIVERED" && subOrder.status !== "CASH_RECEIVED") continue;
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

      if (item.quantity > orderItem.quantity) {
        throw new BadRequestException(
          `Return quantity (${item.quantity}) exceeds remaining returnable quantity (${orderItem.quantity}) for item ${orderItem.item?.name || item.orderItemId}`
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
      // The replacement may be a different product (the client offers "other
      // item"), but never more units than are being handed back.
      if (item.exchangeQuantity && item.exchangeQuantity > item.quantity) {
        throw new BadRequestException(
          "Exchange quantity cannot exceed the returned quantity"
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

    // The replacement is chosen by the customer, so an unknown id would blow up
    // as a foreign-key error (500) at insert time instead of a readable 400.
    const exchangeItemIds = Array.from(
      new Set(
        dto.items
          .map((item) => item.exchangeItemId)
          .filter((id): id is string => !!id)
      )
    );
    if (exchangeItemIds.length > 0) {
      const found = await this.prisma.item.findMany({
        where: { id: { in: exchangeItemIds } },
        select: { id: true },
      });
      const foundIds = new Set(found.map((item) => item.id));
      const missing = exchangeItemIds.find((id) => !foundIds.has(id));
      if (missing) {
        throw new BadRequestException(`Replacement item ${missing} not found`);
      }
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

    // Create return requests for each trader. The remaining-quantity check and
    // the inserts share one transaction holding the order row lock, so two
    // concurrent requests for the same order serialize: the second one sees
    // the first one's lines and cannot return the same units again.
    // Number allocation is count-then-insert; a concurrent return on another
    // order can pick the same number, so the @unique constraint + retry reruns
    // the whole transaction and regenerates it.
    const createdReturns = await retryOnUniqueCollision(() =>
      this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM orders WHERE id = ${dto.orderId} FOR UPDATE`;

          // Aggregate already-requested return quantities per order item so a
          // customer cannot return the same units more than once across requests.
          const existingReturnItems = await tx.returnRequestItem.findMany({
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
          for (const item of dto.items) {
            const orderItem = (order as any).orderItems.find(
              (oi: any) => oi.id === item.orderItemId
            );
            const alreadyReturned = returnedQtyByOrderItem[item.orderItemId] || 0;
            const remainingQty = orderItem.quantity - alreadyReturned;
            if (item.quantity > remainingQty) {
              throw new BadRequestException(
                `Return quantity (${item.quantity}) exceeds remaining returnable quantity (${remainingQty}) for item ${orderItem.item?.name || item.orderItemId}`
              );
            }
          }

          const created: any[] = [];
          for (const [traderId, traderData] of traderReturnItemsMap.entries()) {
            const returnNumber = await this.generateReturnNumber(tx);
            const returnRequest = await tx.returnRequest.create({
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
            created.push(returnRequest);
          }
          return created;
        },
        { timeout: 20000, maxWait: 10000 }
      )
    );

    for (const returnRequest of createdReturns) {
      const traderId = returnRequest.traderId;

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
   * A trader's returns, newest first. `status` narrows to one status or a list
   * (the app's buckets span several); `search` words must ALL match, each
   * against the return number, order number, customer name/phone or an item name.
   *
   * Without `paging` the plain array (web trader portal). With it the page
   * plus `counts` per status and `all`: they respect `search` but not the
   * status filter, so the app's tabs show their totals.
   */
  async getTraderReturns(traderId: string, filters?: TraderReturnFilters): Promise<any[]>;
  async getTraderReturns(traderId: string, filters: TraderReturnFilters | undefined, paging: PageRequest): Promise<PagedWithCounts<any>>;
  async getTraderReturns(
    traderId: string,
    filters?: TraderReturnFilters,
    paging?: PageRequest | null,
  ): Promise<any[] | PagedWithCounts<any>>;
  async getTraderReturns(
    traderId: string,
    filters?: TraderReturnFilters,
    paging?: PageRequest | null,
  ): Promise<any[] | PagedWithCounts<any>> {
    try {
      const raw = filters?.status;
      const statuses: ReturnStatus[] = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(Boolean);
      const baseWhere: Prisma.ReturnRequestWhereInput = { traderId, ...traderReturnSearchWhere(filters?.search ?? []) };
      const where: Prisma.ReturnRequestWhereInput = statuses.length
        ? { ...baseWhere, status: statuses.length === 1 ? statuses[0] : { in: statuses } }
        : baseWhere;

      // One groupBy gives the tab counts and (via the filter's statuses) the total.
      const [groups, returns] = await Promise.all([
        paging
          ? this.prisma.returnRequest.groupBy({ by: ["status"], where: baseWhere, _count: { _all: true } })
          : Promise.resolve(null),
        this.prisma.returnRequest.findMany({
          where,
          ...(paging ? { skip: paging.skip, take: paging.limit } : {}),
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
          // id breaks requestedAt ties so pages never overlap or skip rows.
          orderBy: paging ? [{ requestedAt: "desc" }, { id: "desc" }] : { requestedAt: "desc" },
        }),
      ]);
      const counts = groups ? statusCounts(groups as any, TRADER_RETURN_STATUSES) : null;

      // For each return, attach this trader's suborder and scope the view to
      // their own lines at supplier prices (never other suppliers' lines or
      // customer prices).
      const returnsWithSubOrders = await Promise.all(
        returns.map(async (returnRequest) => {
          const subOrder = await this.findTraderSubOrder(
            returnRequest.orderId,
            returnRequest.traderId
          );
          return this.toTraderView(returnRequest, subOrder);
        })
      );

      return paging && counts
        ? pagedWithCounts(returnsWithSubOrders, totalFromCounts(counts, statuses), paging, counts)
        : returnsWithSubOrders;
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
   * Update return status (Trader). Suppliers review the request and receive
   * the goods; they can never complete (money-moving) a return.
   */
  async updateReturnStatus(
    returnId: string,
    traderId: string,
    dto: UpdateReturnStatusDto
  ) {
    return this.changeReturnStatus(returnId, { role: "TRADER", traderId }, dto);
  }

  /**
   * Update return status (Admin). The only path that can COMPLETE a return —
   * completion records the customer refund and reverses the commission.
   */
  async adminUpdateReturnStatus(
    returnId: string,
    adminUserId: string,
    dto: AdminUpdateReturnStatusDto
  ) {
    return this.changeReturnStatus(returnId, { role: "ADMIN", userId: adminUserId }, dto);
  }

  /** Customer withdraws their own request while it is still being reviewed. */
  async cancelReturnByCustomer(returnId: string, userId: string, notes?: string) {
    return this.changeReturnStatus(
      returnId,
      { role: "CUSTOMER", userId },
      { status: ReturnStatus.CANCELLED, notes }
    );
  }

  private allowedTransitionsFor(actor: ReturnActor, current: ReturnStatus): ReturnStatus[] {
    if (actor.role === "ADMIN") return RETURN_TRANSITIONS[current] ?? [];
    if (actor.role === "TRADER") return TRADER_RETURN_TRANSITIONS[current] ?? [];
    return CUSTOMER_CANCELLABLE_STATUSES.includes(current) ? [ReturnStatus.CANCELLED] : [];
  }

  private static readonly FULL_RETURN_INCLUDE = {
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
  } as const;

  private async changeReturnStatus(
    returnId: string,
    actor: ReturnActor,
    dto: AdminUpdateReturnStatusDto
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
        user: { select: SAFE_USER_SELECT },
      },
    });

    if (!returnRequest) {
      throw new NotFoundException("Return request not found");
    }

    if (actor.role === "TRADER" && returnRequest.traderId !== actor.traderId) {
      throw new ForbiddenException(
        "You are not authorized to update this return"
      );
    }
    // 404, not 403: never confirm another customer's return exists.
    if (actor.role === "CUSTOMER" && returnRequest.userId !== actor.userId) {
      throw new NotFoundException("Return request not found");
    }

    // Validate against the state machine first (400 for impossible moves),
    // then against what this actor may do (403 for moves reserved to admins).
    // A no-op self-transition is allowed (idempotent notes update).
    if (dto.status !== returnRequest.status) {
      const machineNext = RETURN_TRANSITIONS[returnRequest.status] ?? [];
      if (!machineNext.includes(dto.status)) {
        throw new BadRequestException(
          `Invalid return transition from ${returnRequest.status} to ${dto.status}. Allowed: ${machineNext.join(", ") || "none (final status)"}`
        );
      }
      const actorNext = this.allowedTransitionsFor(actor, returnRequest.status);
      // A customer withdrawing too late is a state problem, not a permission
      // one: say what the window is.
      if (actor.role === "CUSTOMER" && !actorNext.includes(dto.status)) {
        throw new BadRequestException(
          `A return can only be withdrawn while it is ${CUSTOMER_CANCELLABLE_STATUSES.join(" or ")} (this one is ${returnRequest.status}). Contact support.`
        );
      }
      if (!actorNext.includes(dto.status)) {
        throw new ForbiddenException(
          dto.status === ReturnStatus.COMPLETED
            ? "Only an admin can complete a return (completion records the customer refund)"
            : `You cannot move this return from ${returnRequest.status} to ${dto.status}. Allowed: ${actorNext.join(", ") || "none"}`
        );
      }
    }

    if (dto.refundMethod || dto.refundReference) {
      if (actor.role !== "ADMIN" || dto.status !== ReturnStatus.COMPLETED) {
        throw new BadRequestException(
          "Refund details can only be recorded by an admin when completing a return"
        );
      }
      if (returnRequest.returnType !== ReturnType.REFUND_ONLY) {
        throw new BadRequestException(
          "Exchange returns are not refunded — the replacement is delivered instead"
        );
      }
    }
    if (
      (dto.refundMethod === ReturnRefundMethod.BANK_TRANSFER ||
        dto.refundMethod === ReturnRefundMethod.INSTAPAY) &&
      !dto.refundReference?.trim()
    ) {
      throw new BadRequestException(
        `refundReference is required for a ${dto.refundMethod} refund`
      );
    }

    // Idempotent no-op: same status with a notes update only.
    if (dto.status === returnRequest.status) {
      const noop = await this.prisma.returnRequest.update({
        where: { id: returnId },
        data: { notes: dto.notes || returnRequest.notes },
        include: ReturnsService.FULL_RETURN_INCLUDE,
      });
      return this.shapeForActor(noop, actor);
    }

    let updatedReturn: any;
    let walletAudit: Parameters<WalletService["recordWalletAudit"]>[0] | null = null;

    // COMPLETED is the only financially-impactful transition: it records the
    // customer refund, reverses commission and restores stock. It runs in one
    // locked transaction — any failure (including the commission reversal)
    // rolls the whole completion back so nothing is half-committed.
    if (dto.status === ReturnStatus.COMPLETED) {
      const completionResult = await this.prisma.$transaction(async (tx) => {
        // Lock the order row first (same order as return creation takes it), so
        // sibling returns of one order complete one at a time and the
        // per-item quantity cap below sees every earlier completion.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${returnRequest.orderId} FOR UPDATE`;
        // Lock the return row so concurrent status updates serialize.
        await tx.$queryRaw`SELECT id FROM return_requests WHERE id = ${returnId} FOR UPDATE`;

        const freshReturn = await tx.returnRequest.findUnique({
          where: { id: returnId },
          include: {
            order: { select: { id: true, paymentStatus: true } },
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
          return { updatedReturn: freshReturn, reversed: 0, heldReversed: 0, alreadyCompleted: true, audit: null };
        }

        // The row was modified by another process before we acquired the lock.
        if (freshReturn.status !== returnRequest.status) {
          throw new ConflictException(
            `Return status changed to ${freshReturn.status} by another process`
          );
        }

        // Cap what this completion may refund / restock per order item at the
        // ordered quantity minus what earlier COMPLETED returns already took —
        // a second line for the same units (legacy duplicates, or a request
        // that slipped past the creation check) can never pay out twice.
        const effectiveQty = await this.capReturnQuantities(tx, freshReturn);

        let reversed = 0;
        let heldReversed = 0;
        let commissionReversedAt = freshReturn.commissionReversedAt;
        const refundData: Record<string, any> = {};
        let audit: typeof walletAudit = null;

        // Money-back returns undo the sale: refund the customer and reverse
        // the platform commission proportionally. Exchanges keep the sale —
        // COMPLETED there means the replacement was delivered.
        if (freshReturn.returnType === ReturnType.REFUND_ONLY) {
          const refundedValue = toNumber(
            freshReturn.returnItems.reduce(
              (acc, ri) =>
                acc.plus(toDecimal(ri.orderItem?.price ?? 0).mul(effectiveQty.get(ri.id) ?? 0)),
              toDecimal(0)
            )
          );

          if (!commissionReversedAt) {
            // No try/catch: a failed reversal must abort the completion.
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
          }

          // Only money the customer actually paid is refunded.
          const customerPaid = freshReturn.order?.paymentStatus === "PAID";
          // The customer is refunded out of the money the platform held for
          // this sub-order (prepayment / deposit), so that share is no longer
          // owed to the supplier. Idempotent per return.
          if (customerPaid && refundedValue > 0) {
            const heldResult = await this.commissionService.reverseHeldCreditForReturn(
              {
                returnRequestId: freshReturn.id,
                returnNumber: freshReturn.returnNumber,
                orderId: freshReturn.orderId,
                traderId: freshReturn.traderId,
              },
              tx
            );
            heldReversed = heldResult?.reversed ?? 0;
          }

          if (customerPaid && refundedValue > 0 && !freshReturn.refundedAt) {
            const method = dto.refundMethod ?? ReturnRefundMethod.WALLET;
            let reference = dto.refundReference?.trim() || null;
            if (method === ReturnRefundMethod.WALLET) {
              const wallet = await tx.customerWallet.upsert({
                where: { userId: freshReturn.userId },
                create: { userId: freshReturn.userId },
                update: {},
              });
              const entry = await this.walletService.applyEntryTx(tx, wallet.id, {
                type: "CREDIT",
                reason: "REFUND",
                amount: refundedValue,
                reference: freshReturn.returnNumber,
                idempotencyKey: `return-refund:${freshReturn.id}`,
                description: `رد مبلغ مرتجع ${freshReturn.returnNumber}`,
                createdById: actor.userId!,
              });
              reference = entry.transactionId;
              audit = entry.replayed ? null : {
                userId: freshReturn.userId,
                actorId: actor.userId!,
                type: "CREDIT",
                reason: "REFUND",
                amount: refundedValue,
                transactionId: entry.transactionId,
                balanceAfter: entry.balanceAfter,
                description: `رد مبلغ مرتجع ${freshReturn.returnNumber}`,
              };
            }
            Object.assign(refundData, {
              refundMethod: method,
              refundReference: reference,
              refundAmount: refundedValue,
              refundedAt: new Date(),
            });
          }
        }

        // Restore stock exactly once inside the same transaction.
        for (const ri of freshReturn.returnItems) {
          const itemId = ri.orderItem?.itemId;
          const qty = effectiveQty.get(ri.id) ?? 0;
          if (!itemId || qty <= 0) continue;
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
        }

        const afterUpdate = await tx.returnRequest.update({
          where: { id: returnId },
          data: {
            status: ReturnStatus.COMPLETED,
            completedAt: new Date(),
            notes: dto.notes || freshReturn.notes,
            commissionReversedAt,
            ...refundData,
          },
          include: ReturnsService.FULL_RETURN_INCLUDE,
        });

        return { updatedReturn: afterUpdate, reversed, heldReversed, alreadyCompleted: false, audit };
        // Completion takes several row locks (return, trader ledger, commission
        // records, wallet) and may queue behind other ledger writers; the 5s
        // default is too tight under load.
      }, { timeout: 20000, maxWait: 10000 });

      if (completionResult.reversed > 0 || completionResult.heldReversed > 0) {
        await this.commissionService.checkCreditLimit(returnRequest.traderId);
      }
      walletAudit = completionResult.audit;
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

      // Guarded write: only applies if nobody moved the return meanwhile.
      const guarded = await this.prisma.returnRequest.updateMany({
        where: { id: returnId, status: returnRequest.status },
        data: updateData,
      });
      if (guarded.count === 0) {
        throw new ConflictException(
          "Return status was changed by another process — reload and try again"
        );
      }

      updatedReturn = await this.prisma.returnRequest.findUnique({
        where: { id: returnId },
        include: ReturnsService.FULL_RETURN_INCLUDE,
      });
    }

    if (walletAudit) {
      await this.walletService.recordWalletAudit(walletAudit);
    }

    await this.notifyReturnStatusChange(returnRequest, dto.status, actor);

    this.logger.log(
      `Return ${returnRequest.returnNumber} status updated to ${dto.status} by ${actor.role.toLowerCase()} ${actor.traderId ?? actor.userId}`
    );

    return this.shapeForActor(updatedReturn, actor);
  }

  /** Notifications fan-out for a status change; never blocks the change itself. */
  private async notifyReturnStatusChange(
    returnRequest: { id: string; returnNumber: string; userId: string; traderId: string },
    status: ReturnStatus,
    actor: ReturnActor
  ) {
    const statusMessages: Partial<Record<ReturnStatus, string>> = {
      [ReturnStatus.UNDER_REVIEW]: "طلب المرتجع قيد المراجعة",
      [ReturnStatus.APPROVED]: "تمت الموافقة على طلب المرتجع",
      [ReturnStatus.REJECTED]: "تم رفض طلب المرتجع",
      [ReturnStatus.PROCESSING]: "تم استلام المنتجات المرتجعة",
      [ReturnStatus.COMPLETED]: "تم إكمال المرتجع",
      [ReturnStatus.CANCELLED]: "تم إلغاء طلب المرتجع",
    };

    const safely = async (label: string, fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (error) {
        this.logger.error(`Failed to send return notification to ${label}:`, error);
      }
    };

    await safely("customer", () =>
      this.notificationsService.create({
        userId: returnRequest.userId,
        type: "RETURN_STATUS_UPDATED",
        title: statusMessages[status] || "تحديث حالة المرتجع",
        message: `تم تحديث حالة المرتجع ${returnRequest.returnNumber} إلى: ${returnStatusAr(status)}`,
        link: `/returns/${returnRequest.id}`,
        metadata: { returnId: returnRequest.id, status },
      })
    );

    // The supplier hears about decisions taken over their head.
    if (actor.role !== "TRADER") {
      await safely("trader", () =>
        this.notificationsService.create({
          traderId: returnRequest.traderId,
          type: "RETURN_STATUS_UPDATED",
          title: statusMessages[status] || "تحديث حالة المرتجع",
          message:
            actor.role === "CUSTOMER"
              ? `ألغى العميل طلب المرتجع ${returnRequest.returnNumber}`
              : `قامت الإدارة بتحديث حالة المرتجع ${returnRequest.returnNumber} إلى: ${returnStatusAr(status)}`,
          link: `/dashboard/returns/${returnRequest.id}`,
          metadata: { returnId: returnRequest.id, status },
        })
      );
    }

    // Goods received by the supplier → an admin must complete (refund) it.
    if (actor.role === "TRADER" && status === ReturnStatus.PROCESSING) {
      await safely("admins", () =>
        this.notificationsService.create({
          type: "RETURN_STATUS_UPDATED",
          title: "مرتجع في انتظار الإقفال",
          message: `المورد استلم بضاعة المرتجع ${returnRequest.returnNumber}. راجعه وأكمل رد المبلغ للعميل.`,
          link: `/dashboard/returns/${returnRequest.id}`,
          metadata: { returnId: returnRequest.id, status },
        })
      );
    }
  }

  /** Response shaping per audience (customer: no supplier data; trader: no customer prices). */
  private async shapeForActor(updatedReturn: any, actor: ReturnActor) {
    if (actor.role === "CUSTOMER") {
      return this.sanitizeReturnForClient(updatedReturn);
    }
    if (actor.role === "TRADER") {
      const subOrder = await this.findTraderSubOrder(updatedReturn.orderId, updatedReturn.traderId);
      return this.toTraderView(updatedReturn, subOrder);
    }

    // Admin: attach aggregate group info.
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

      return {
        ...updatedReturn,
        aggregateStatus: this.calculateAggregateStatus(groupReturns),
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
      };
    }

    return updatedReturn;
  }

  /** Value of the returned lines at customer prices (what a refund pays back). */
  private refundableAmount(returnRequest: any): number {
    return toNumber(
      (returnRequest.returnItems || []).reduce(
        (acc: any, ri: any) => acc.plus(toDecimal(ri.orderItem?.price ?? 0).mul(ri.quantity)),
        toDecimal(0)
      )
    );
  }

  /**
   * Admin: paginated per-supplier returns (not grouped — every row is
   * actionable on its own).
   */
  async getAdminReturns(filters: {
    status?: ReturnStatus;
    traderId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const where: Prisma.ReturnRequestWhereInput = {};
    if (filters.status) {
      if (!Object.values(ReturnStatus).includes(filters.status)) {
        throw new BadRequestException(`Invalid status filter: ${filters.status}`);
      }
      where.status = filters.status;
    }
    if (filters.traderId) where.traderId = filters.traderId;

    const [rows, total] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where,
        include: {
          order: {
            select: { id: true, orderNumber: true, status: true, paymentStatus: true, paymentMethod: true },
          },
          trader: {
            select: { id: true, companyName: true, user: { select: { id: true, name: true, email: true } } },
          },
          user: { select: { id: true, name: true, email: true, phone: true } },
          returnItems: {
            include: {
              orderItem: { include: { item: true } },
              exchangeItem: true,
            },
          },
        },
        orderBy: { requestedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.returnRequest.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({ ...r, refundableAmount: this.refundableAmount(r) })),
      total,
      page,
      limit,
    };
  }

  /** Admin: one return with everything needed to decide and complete it. */
  async getAdminReturnById(returnId: string) {
    const returnRequest = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: {
        ...ReturnsService.FULL_RETURN_INCLUDE,
        trader: {
          select: { id: true, companyName: true, phone: true, user: { select: { id: true, name: true, email: true } } },
        },
      },
    });
    if (!returnRequest) {
      throw new NotFoundException("Return request not found");
    }

    const siblings = returnRequest.returnGroupId
      ? await this.prisma.returnRequest.findMany({
          where: { returnGroupId: returnRequest.returnGroupId, id: { not: returnId } },
          select: {
            id: true,
            returnNumber: true,
            status: true,
            traderId: true,
            trader: { select: { companyName: true } },
          },
        })
      : [];

    const allowedTransitions = RETURN_TRANSITIONS[returnRequest.status] ?? [];
    return {
      ...returnRequest,
      refundableAmount: this.refundableAmount(returnRequest),
      allowedTransitions,
      siblingReturns: siblings.map((s) => ({
        id: s.id,
        returnNumber: s.returnNumber,
        status: s.status,
        traderId: s.traderId,
        traderName: s.trader?.companyName ?? null,
      })),
    };
  }

  /**
   * Escalate returns that suppliers left untouched in REQUESTED for more than
   * `olderThanDays` days. Each return is escalated once (escalatedAt marker).
   */
  async escalateStuckReturns(olderThanDays = 3, now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - olderThanDays * 24 * 60 * 60 * 1000);
    const stuck = await this.prisma.returnRequest.findMany({
      where: { status: ReturnStatus.REQUESTED, requestedAt: { lt: cutoff }, escalatedAt: null },
      select: { id: true, returnNumber: true, traderId: true, requestedAt: true },
      take: 500,
    });

    let escalated = 0;
    for (const r of stuck) {
      const claimed = await this.prisma.returnRequest.updateMany({
        where: { id: r.id, escalatedAt: null, status: ReturnStatus.REQUESTED },
        data: { escalatedAt: now },
      });
      if (claimed.count === 0) continue;
      escalated++;
      try {
        await this.notificationsService.create({
          type: "RETURN_STATUS_UPDATED",
          title: "مرتجع متأخر عند المورد",
          message: `المرتجع ${r.returnNumber} مستني رد المورد من أكتر من ${olderThanDays} يوم.`,
          link: `/dashboard/returns/${r.id}`,
          metadata: { returnId: r.id, traderId: r.traderId, requestedAt: r.requestedAt, escalation: true },
        });
      } catch (error) {
        this.logger.error(`Failed to escalate return ${r.returnNumber}:`, error);
      }
    }
    return escalated;
  }

  private findTraderSubOrder(orderId: string, traderId: string) {
    return this.prisma.subOrder.findFirst({
      where: { orderId, traderId },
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

  /** Order line as a supplier may see it: their own price, never the customer price or margin. */
  private toTraderOrderItem(orderItem: any) {
    if (!orderItem) return orderItem;
    const { price, subtotal, adminMargin, internalSupplierPrice, ...rest } = orderItem;
    const supplierPrice = internalSupplierPrice ?? null;
    return {
      ...rest,
      supplierPrice,
      supplierSubtotal:
        supplierPrice !== null
          ? toNumber(toDecimal(supplierPrice).mul(orderItem.quantity ?? 0))
          : null,
    };
  }

  /**
   * Trader view of a return: only the lines of this supplier's sub-order, at
   * supplier prices; no customer totals, refund amounts or other suppliers.
   */
  private toTraderView(returnRequest: any, subOrder: any) {
    const ownOrderItemIds = new Set<string>(
      subOrder?.subOrderItems?.map((soi: any) => soi.orderItemId) ??
        (returnRequest.returnItems || []).map((ri: any) => ri.orderItemId)
    );

    const {
      splitReturns,
      aggregateStatus,
      splitCount,
      refundAmount,
      refundReference,
      exchangeOrder,
      order,
      user,
      ...rest
    } = returnRequest;

    return {
      ...rest,
      // The customer as a supplier may see them: a name, never their email or
      // phone (the platform coordinates return pickup).
      user: user ? { id: user.id, name: user.name } : user,
      order: order
        ? {
            id: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            paymentMethod: order.paymentMethod,
            shippingAddress: toSupplierAddress(order.shippingAddress, { phone: false }),
            createdAt: order.createdAt,
            ...(order.user ? { user: { id: order.user.id, name: order.user.name } } : {}),
            orderItems: (order.orderItems || [])
              .filter((oi: any) => ownOrderItemIds.has(oi.id))
              .map((oi: any) => this.toTraderOrderItem(oi)),
          }
        : order,
      returnItems: (returnRequest.returnItems || []).map((ri: any) => ({
        ...ri,
        orderItem: this.toTraderOrderItem(ri.orderItem),
      })),
      ...(subOrder
        ? {
            subOrder: {
              id: subOrder.id,
              orderId: subOrder.orderId,
              traderId: subOrder.traderId,
              status: subOrder.status,
              assignedAt: subOrder.assignedAt,
              shippedAt: subOrder.shippedAt,
              deliveredAt: subOrder.deliveredAt,
              createdAt: subOrder.createdAt,
              subOrderItems: (subOrder.subOrderItems || []).map((soi: any) => ({
                ...soi,
                orderItem: this.toTraderOrderItem(soi.orderItem),
              })),
            },
          }
        : {}),
    };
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
    let isAdmin = false;
    let traderId: string | null = null;
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
      isCustomer = user?.role === "CUSTOMER";
      isAdmin = user?.role === "ADMIN";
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

      if (isTrader) {
        return this.toTraderView(returnRequest, subOrder);
      }
      // Default-deny: only an admin gets the unsanitized row.
      return isAdmin ? result : this.sanitizeReturnForClient(result);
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

    if (isTrader) {
      return this.toTraderView(returnRequest, subOrder);
    }

    // Default-deny: only an admin gets the unsanitized row.
    return isAdmin ? result : this.sanitizeReturnForClient(result);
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

