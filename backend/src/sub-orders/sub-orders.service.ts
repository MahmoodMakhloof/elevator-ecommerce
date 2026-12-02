import { SAFE_USER_SELECT } from "../common/safe-user.select";
import { deriveOrderStatus } from "./order-status.util";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma, SubOrderStatus, OrderStatus, ActivityType, NotificationType } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { emitNotificationCreated } from "../notifications/notification-events";
import {
  PageRequest,
  PagedWithCounts,
  pagedWithCounts,
  statusCounts,
  totalFromCounts,
} from "../common/pagination.util";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { CommissionService } from "../commissions/commission.service";
import { ShippingCostService } from "../shipping/shipping-cost.service";
import { SectionsService } from "../sections/sections.service";
import { InvoiceService } from "../payments/invoice.service";
import {
  POLICY_KEYS,
  getNumericSettings,
  getNumericSetting,
  effectiveCreditLimit,
} from "../common/platform-settings.util";
import { WalletService } from "../wallet/wallet.service";
import { Decimal, DecimalLike, round2, toDecimal } from "../common/money.util";
import { TRADER_SUB_ORDER_INCLUDE, toTraderSubOrderView } from "./supplier-view.util";
import {
  TRADER_VISIBLE_SUB_ORDER_STATUSES,
  TraderSubOrderListOptions,
  traderSubOrderSearchWhere,
} from "./trader-list.util";
import { settlesOnDelivery } from "../orders/order-payment.util";
import { toCustomerSubOrderView } from "./customer-view.util";
import {
  SHIPPING_ESTIMATE_WARN_DEFAULT,
  SHIPPING_ESTIMATE_WARN_KEY,
  estimateForShipment,
  exceedsWarn,
  variancePct,
} from "../shipping/shipping-estimate";
import { PREFER_PRICED_SUPPLIER_KEY, groupByPreferredSupplier, lockedUnitCost, readFlag } from "../orders/priced-supplier";
import { track } from '../analytics/track';

/** Whether an order's items have traders (see getFulfillmentSummary). */
export interface FulfillmentSummary {
  status: "NOT_CREATED" | "ASSIGNED" | "PARTIALLY_ASSIGNED" | "AWAITING_ASSIGNMENT";
  assigned: number;
  awaitingAssignment: number;
}

@Injectable()
export class SubOrdersService {
  private readonly logger = new Logger(SubOrdersService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private activityLogsService: ActivityLogsService,
    @Inject(forwardRef(() => CommissionService))
    private commissionService: CommissionService,
    private shippingCostService: ShippingCostService,
    private sectionsService: SectionsService,
    private invoiceService: InvoiceService,
    private readonly walletService: WalletService
  ) {}


  /**
   * Group order items into SubOrders using optimal grouping algorithm
   * Creates ALL suborders at once to minimize suborder count
   * Uses greedy algorithm: minimize suborder count (primary), consider price (secondary)
   */
  async createSubOrdersForOrder(orderId: string): Promise<FulfillmentSummary> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          include: { item: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }
    // Releasing fulfillment runs after the deposit is settled, outside that
    // transaction; a cancellation committing in between must not be followed
    // by sub-orders assigned to suppliers (and stock taken) for a cancelled,
    // refunded order.
    if (order.status === "CANCELLED") {
      this.logger.warn(`Order ${orderId} was cancelled; not creating sub-orders`);
      return this.getFulfillmentSummary(orderId);
    }

    // Check if SubOrders already exist
    const existingSubOrders = await this.prisma.subOrder.findMany({
      where: { orderId },
    });

    if (existingSubOrders.length > 0) {
      this.logger.log(`SubOrders already exist for order ${orderId}, skipping creation`);
      return this.getFulfillmentSummary(orderId);
    }

    // Prepare order items
    const allItems = order.orderItems.map((item: any) => ({
      id: item.id,
      itemId: item.itemId,
      quantity: item.quantity,
      price: item.price as DecimalLike,
      subtotal: item.subtotal as DecimalLike,
    }));

    if (allItems.length === 0) {
      this.logger.warn(`No items found for order ${orderId}`);
      return this.getFulfillmentSummary(orderId);
    }

    // Priced supplier first (orders/priced-supplier.ts), then the regular
    // grouping (minimize suborder count) for whatever it cannot take.
    const groupings = await this.groupWithPreferredSuppliers(order.orderItems as any[], allItems);

    if (groupings.length === 0) {
      // Nobody can take these items right now — typically stock sold out while
      // a deposit was pending. Throwing here used to leave a CONFIRMED order
      // with no sub-orders: the admin was told the deposit was settled and had
      // nothing to assign. Park all items on one unassigned sub-order instead,
      // so an admin can assign it and assignParkedSubOrders can retry.
      const parkedTotal = order.orderItems.reduce(
        (sum: Decimal, oi: any) => sum.plus(toDecimal(oi.subtotal)),
        toDecimal(0)
      );
      await this.prisma.subOrder.create({
        data: {
          orderId,
          traderId: null,
          status: SubOrderStatus.CONFIRMED,
          total: round2(parkedTotal).toNumber(),
          subOrderItems: {
            create: order.orderItems.map((oi: any) => ({ orderItemId: oi.id })),
          },
        },
      });
      this.logger.warn(
        `No trader can fulfil order ${orderId}; parked its items on an unassigned sub-order`
      );
      return this.getFulfillmentSummary(orderId);
    }

    const initialStatus = SubOrderStatus.CONFIRMED;

    // Create all suborders at once
    const createdSubOrders = [];
    for (const grouping of groupings) {
      // Calculate totals for this suborder
      let total = toDecimal(0);
      let internalPrice = toDecimal(0);
      let adminMargin = toDecimal(0);

      const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

      for (const orderItem of order.orderItems) {
        if (!grouping.orderItemIds.includes(orderItem.id)) continue;
        if (!orderItem.itemId) continue;

        total = total.plus(toDecimal(orderItem.subtotal));

        // Get internal price from listing
        if (!itemTraderMap.has(orderItem.itemId)) {
          const listing = await this.prisma.supplierListing.findFirst({
            where: {
              itemId: orderItem.itemId,
              supplierId: grouping.traderId,
              status: "ACTIVE",
            },
          });

          if (listing) {
            itemTraderMap.set(orderItem.itemId, {
              internalPrice: toDecimal(listing.supplierPrice),
            });
          }
        }

        const traderInfo = itemTraderMap.get(orderItem.itemId);
        if (traderInfo) {
          internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
          adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
        }
      }

      // Create suborder
      const subOrderData: any = {
        orderId,
        traderId: null, // Will be assigned immediately
        status: initialStatus,
        total: round2(total).toNumber(),
        internalPrice: round2(internalPrice).toNumber(),
        adminMargin: round2(adminMargin).toNumber(),
        // Checkout estimate for this shipment (shown until the real fee is set).
        deliveryFeeEstimate: estimateForShipment((order as any).shippingEstimateDetail, {
          traderId: grouping.traderId,
          itemIds: grouping.itemIds ?? [],
        }),
        subOrderItems: {
          create: grouping.orderItemIds.map((orderItemId) => ({
            orderItemId,
          })),
        },
      };

      const subOrder = await this.prisma.subOrder.create({
        data: subOrderData,
      });

      createdSubOrders.push({ subOrder, traderId: grouping.traderId });

      this.logger.log(
        `Created SubOrder ${subOrder.id} for order ${orderId} | Items: ${grouping.itemCount} | Total: ${round2(total).toNumber()} EGP | Trader: ${grouping.traderId}`
      );
    }

    // Assign all suborders automatically (with forced acceptance)
    if (initialStatus === SubOrderStatus.CONFIRMED && createdSubOrders.length > 0) {
      for (const { subOrder, traderId } of createdSubOrders) {
        try {
          await this.assignSubOrderToTrader(subOrder.id, traderId, "automatic");
          this.logger.log(
            `Assigned SubOrder ${subOrder.id} to trader ${traderId} (automatic assignment with forced acceptance)`
          );
        } catch (error) {
          this.logger.error(
            `Failed to assign SubOrder ${subOrder.id} to trader ${traderId}:`,
            error
          );
          // Don't throw - continue with other suborders
        }
      }
    }

    return this.getFulfillmentSummary(orderId);
  }

  /**
   * One supplier choice (docs/STORE.md): each order item goes to the supplier
   * it was reserved on at checkout (planned priced-supplier first), or the
   * supplier its price was computed on, while that supplier still passes the
   * usual gates (active, verified, credit limit, reliability) with stock.
   * Everything else falls back to createOptimalSubOrdersGrouping. Off when
   * assignment_prefer_priced_supplier is false.
   */
  private async groupWithPreferredSuppliers(
    orderItems: Array<{ id: string; itemId: string | null; quantity: number; reservedSupplierId?: string | null; pricedSupplierId?: string | null }>,
    allItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>
  ) {
    if (!(await readFlag(this.prisma, PREFER_PRICED_SUPPLIER_KEY, true))) {
      return this.createOptimalSubOrdersGrouping(allItems);
    }
    const candidates = orderItems.map((oi) => ({
      id: oi.id,
      itemId: oi.itemId,
      quantity: oi.quantity,
      preferredSupplierId: oi.reservedSupplierId ?? oi.pricedSupplierId ?? null,
    }));
    const pairs = candidates.filter((c) => c.itemId && c.preferredSupplierId);
    if (pairs.length === 0) return this.createOptimalSubOrdersGrouping(allItems);
    const raw = await this.prisma.supplierListing.findMany({
      where: {
        status: "ACTIVE",
        OR: pairs.map((p) => ({ itemId: p.itemId!, supplierId: p.preferredSupplierId! })),
        supplier: { isActive: true, isVerified: true },
      },
      include: { supplier: true },
    });
    const eligible = this.filterAndScoreListings(raw, await this.getSupplierGatingContext());
    const { groups, rest } = groupByPreferredSupplier(candidates, eligible);
    const restIds = new Set(rest.map((r) => r.id));
    const restGroupings = rest.length
      ? await this.createOptimalSubOrdersGrouping(allItems.filter((i) => restIds.has(i.id)))
      : [];
    if (rest.length) {
      this.logger.log(`Priced supplier unavailable for ${rest.length} item(s); regular grouping used for them`);
    }
    return [
      ...groups.map((g) => ({ ...g, itemCount: g.itemIds.length, totalPrice: toDecimal(0), avgScore: 0 })),
      ...restGroupings,
    ];
  }

  /**
   * Whether an order's items actually have traders. Rejected/cancelled
   * sub-orders are ignored; an unassigned one is waiting for a trader.
   */
  async getFulfillmentSummary(orderId: string): Promise<FulfillmentSummary> {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: { notIn: [SubOrderStatus.CANCELLED, SubOrderStatus.REJECTED] },
      },
      select: { traderId: true },
    });
    const assigned = subOrders.filter((so) => so.traderId).length;
    const awaitingAssignment = subOrders.length - assigned;
    const status: FulfillmentSummary["status"] =
      subOrders.length === 0
        ? "NOT_CREATED"
        : awaitingAssignment === 0
          ? "ASSIGNED"
          : assigned === 0
            ? "AWAITING_ASSIGNMENT"
            : "PARTIALLY_ASSIGNED";
    return { status, assigned, awaitingAssignment };
  }

  /** Sub-orders younger than this may still be mid-assignment at checkout. */
  private static readonly PARKED_SUB_ORDER_GRACE_MS = 5 * 60 * 1000;

  /**
   * Retry sub-orders waiting for a trader (parked when nobody had stock, or
   * whose automatic assignment failed). Nothing retried them before: the
   * reconciliation job only looked for orders with no sub-orders at all.
   * Only assigns when a single trader can take the whole sub-order; anything
   * else stays for an admin.
   */
  async assignParkedSubOrders(): Promise<{ found: number; assigned: number }> {
    const cutoff = new Date(Date.now() - SubOrdersService.PARKED_SUB_ORDER_GRACE_MS);
    const parked = await this.prisma.subOrder.findMany({
      where: {
        status: SubOrderStatus.CONFIRMED,
        traderId: null,
        createdAt: { lt: cutoff },
        order: {
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PROCESSING] },
          depositStatus: { in: ["NOT_REQUIRED", "CONFIRMED", "WAIVED"] },
        },
      },
      include: { subOrderItems: { include: { orderItem: true } } },
      take: 50,
    });

    let assigned = 0;
    for (const subOrder of parked) {
      const items = subOrder.subOrderItems.map((soi) => ({
        id: soi.orderItem.id,
        itemId: soi.orderItem.itemId,
        quantity: soi.orderItem.quantity,
        price: soi.orderItem.price as DecimalLike,
        subtotal: soi.orderItem.subtotal as DecimalLike,
      }));
      try {
        const groupings = await this.createOptimalSubOrdersGrouping(items);
        if (groupings.length !== 1 || groupings[0].orderItemIds.length !== items.length) {
          continue;
        }
        await this.assignSubOrderToTrader(subOrder.id, groupings[0].traderId, "automatic");
        assigned++;
      } catch (error) {
        this.logger.warn(
          `Parked sub-order ${subOrder.id} still unassigned: ${(error as Error).message}`
        );
      }
    }
    return { found: parked.length, assigned };
  }

  /**
   * Cancel every sub-order of an order that has not left a trader's hands,
   * returning physically decremented stock to that trader. Callers must refuse
   * the cancellation first if anything is SHIPPED or DELIVERED.
   */
  async cancelOpenSubOrdersInTx(
    tx: Prisma.TransactionClient,
    orderId: string,
    reason: string
  ): Promise<Array<{ id: string; traderId: string | null; previousStatus: string }>> {
    const open = await tx.subOrder.findMany({
      where: {
        orderId,
        status: {
          in: [
            SubOrderStatus.PENDING,
            SubOrderStatus.CONFIRMED,
            SubOrderStatus.ASSIGNED,
            SubOrderStatus.ACCEPTED,
            SubOrderStatus.RE_SCHEDULED,
            SubOrderStatus.DELIVERY_FAILED,
          ],
        },
      },
      include: { subOrderItems: { include: { orderItem: true } } },
    });

    for (const subOrder of open) {
      if (subOrder.stockDecremented && subOrder.traderId) {
        await this.restoreSubOrderStock(tx, subOrder, subOrder.traderId);
      }
      await tx.subOrder.update({
        where: { id: subOrder.id },
        data: {
          status: SubOrderStatus.CANCELLED,
          cancellationReason: reason,
          stockDecremented: false,
        },
      });
    }

    return open.map((so) => ({ id: so.id, traderId: so.traderId, previousStatus: so.status }));
  }

  // ─────────────────────────── admin controls ───────────────────────────

  /**
   * A shipment pulled back off the road (rescheduled or withdrawn) has no
   * price any more: the next ship re-prices it from scratch.
   */
  private static readonly CLEARED_DELIVERY_FEE = {
    deliveryFee: null,
    deliveryFeeSetAt: null,
    deliveryFeeOverriddenAt: null,
  } as const;

  /** Assignments an admin may withdraw: the trader has not shipped yet. */
  private static readonly WITHDRAWABLE_STATUSES: SubOrderStatus[] = [
    SubOrderStatus.ASSIGNED,
    SubOrderStatus.ACCEPTED,
    SubOrderStatus.RE_SCHEDULED,
  ];

  /** Sub-orders an admin may cancel: nothing is on the road or delivered. */
  private static readonly ADMIN_CANCELLABLE_STATUSES: SubOrderStatus[] = [
    SubOrderStatus.PENDING,
    SubOrderStatus.CONFIRMED,
    SubOrderStatus.ASSIGNED,
    SubOrderStatus.ACCEPTED,
    SubOrderStatus.RE_SCHEDULED,
    SubOrderStatus.DELIVERY_FAILED,
  ];

  /**
   * Take a sub-order back from its trader inside `tx`: stock returns to that
   * trader, the sub-order waits for a trader again, and the assignment history
   * row records the withdrawal and why.
   */
  private async withdrawAssignmentInTx(
    tx: Prisma.TransactionClient,
    subOrderId: string,
    reason: string
  ) {
    await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
    const subOrder = await tx.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: { select: { id: true, orderNumber: true } },
        subOrderItems: { include: { orderItem: true } },
      },
    });
    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }
    if (!subOrder.traderId) {
      throw new BadRequestException("الطلب ده مش متسند لأي تاجر.");
    }
    if (!SubOrdersService.WITHDRAWABLE_STATUSES.includes(subOrder.status)) {
      throw new BadRequestException(
        subOrder.status === SubOrderStatus.SHIPPED || subOrder.status === SubOrderStatus.DELIVERED
          ? "التاجر شحن بالفعل — مينفعش تلغي أو تغيّر الإسناد. لو الشحنة رجعت، سجّل فشل التسليم الأول."
          : `مينفعش تلغي إسناد طلب حالته ${subOrder.status}.`
      );
    }

    const traderId = subOrder.traderId;
    if (subOrder.stockDecremented) {
      await this.restoreSubOrderStock(tx, subOrder, traderId);
    }
    await tx.subOrder.update({
      where: { id: subOrderId },
      data: {
        status: SubOrderStatus.CONFIRMED,
        traderId: null,
        stockDecremented: false,
        assignedAt: null,
        ...SubOrdersService.CLEARED_DELIVERY_FEE,
      },
    });

    const current = await tx.subOrderAssignment.findFirst({
      where: { subOrderId, traderId, status: { in: ["ACCEPTED", "PENDING"] } },
      orderBy: { assignedAt: "desc" },
    });
    if (current) {
      await tx.subOrderAssignment.update({
        where: { id: current.id },
        data: { status: "CANCELLED", rejectionReason: reason, respondedAt: new Date() },
      });
    }

    return {
      traderId,
      orderId: subOrder.orderId,
      orderNumber: subOrder.order.orderNumber,
      previousStatus: subOrder.status,
    };
  }

  /** Log the withdrawal and tell the trader who lost the order. Best-effort. */
  private async afterWithdrawal(
    subOrderId: string,
    adminId: string,
    reason: string,
    withdrawn: { traderId: string; orderId: string; orderNumber: string; previousStatus: string },
    nextTraderId?: string
  ): Promise<void> {
    try {
      await this.activityLogsService.create({
        userId: adminId,
        traderId: withdrawn.traderId,
        type: ActivityType.SYSTEM_EVENT,
        entityType: "subOrder",
        entityId: subOrderId,
        action: nextTraderId ? "reassigned" : "unassigned",
        description: nextTraderId
          ? `SubOrder ${subOrderId} reassigned from ${withdrawn.traderId} to ${nextTraderId}`
          : `SubOrder ${subOrderId} unassigned from ${withdrawn.traderId}`,
        metadata: {
          orderId: withdrawn.orderId,
          reason,
          fromTraderId: withdrawn.traderId,
          toTraderId: nextTraderId ?? null,
          oldStatus: withdrawn.previousStatus,
          newStatus: nextTraderId ? SubOrderStatus.ASSIGNED : SubOrderStatus.CONFIRMED,
        },
      });
      await this.notificationsService.create({
        traderId: withdrawn.traderId,
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: "إلغاء إسناد طلب",
        message: `الإدارة سحبت الطلب ${withdrawn.orderNumber} منك. السبب: ${reason}. متجهزش الشحنة، والمخزون رجع لرصيدك.`,
        link: `/dashboard/sub-orders/${subOrderId}`,
        metadata: { subOrderId, orderId: withdrawn.orderId },
      });
    } catch (error) {
      this.logger.error(`Post-withdrawal follow-up failed for SubOrder ${subOrderId}:`, error);
    }
  }

  /** Admin takes a sub-order back from its trader; it waits for a new trader. */
  async unassignSubOrder(subOrderId: string, adminId: string, reason: string) {
    const withdrawn = await this.prisma.$transaction((tx) =>
      this.withdrawAssignmentInTx(tx, subOrderId, reason)
    );
    await this.cancelShippingInvoiceSafely(subOrderId);
    await this.afterWithdrawal(subOrderId, adminId, reason, withdrawn);
    try {
      await this.updateOrderStatusBasedOnSubOrders(withdrawn.orderId);
    } catch (error) {
      this.logger.error(`Order status refresh failed after unassigning ${subOrderId}:`, error);
    }
    return { message: "Assignment cancelled", subOrderId };
  }

  /**
   * Admin moves a sub-order to another trader in one transaction: if the new
   * trader cannot take it (no stock, or their price would lose the platform
   * money) nothing changes and the current trader keeps it.
   */
  async reassignSubOrder(subOrderId: string, newTraderId: string, adminId: string, reason: string) {
    const current = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: { traderId: true },
    });
    if (!current) {
      throw new NotFoundException("SubOrder not found");
    }
    if (current.traderId === newTraderId) {
      throw new BadRequestException("الطلب متسند بالفعل للتاجر ده.");
    }

    let withdrawn!: Awaited<ReturnType<SubOrdersService["withdrawAssignmentInTx"]>>;
    await this.prisma.$transaction(async (tx) => {
      withdrawn = await this.withdrawAssignmentInTx(tx, subOrderId, reason);
      await this.assignSubOrderToTrader(subOrderId, newTraderId, "manual", adminId, tx);
    });
    await this.cancelShippingInvoiceSafely(subOrderId);
    await this.afterWithdrawal(subOrderId, adminId, reason, withdrawn, newTraderId);
    return { message: "SubOrder reassigned", subOrderId, traderId: newTraderId };
  }

  /**
   * Admin moves a sub-order forward on the trader's behalf, or cancels it.
   * Shipping and delivery go through the same path the trader uses, so stock,
   * shipping fees, commission and the order status all follow.
   */
  async adminUpdateSubOrderStatus(
    subOrderId: string,
    adminId: string,
    dto: { status: "SHIPPED" | "DELIVERED" | "CANCELLED"; reason?: string; shippingClass?: string }
  ) {
    if (dto.status === "CANCELLED") {
      return this.cancelSubOrderByAdmin(subOrderId, adminId, dto.reason);
    }
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: { traderId: true },
    });
    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }
    if (!subOrder.traderId) {
      throw new BadRequestException("الطلب لسه مش متسند لتاجر — أسنده الأول.");
    }
    await this.updateSubOrderStatus(subOrderId, subOrder.traderId, dto.status, adminId, {
      shippingClass: dto.shippingClass,
    });
    return { message: "SubOrder status updated", subOrderId, status: dto.status };
  }

  /** Cancel one sub-order that has not shipped, returning its stock. */
  async cancelSubOrderByAdmin(subOrderId: string, adminId: string, reason?: string) {
    const trimmed = reason?.trim();
    if (!trimmed) {
      throw new BadRequestException("سبب الإلغاء مطلوب.");
    }

    const cancelled = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
      const subOrder = await tx.subOrder.findUnique({
        where: { id: subOrderId },
        include: {
          order: { select: { id: true, orderNumber: true, userId: true } },
          subOrderItems: { include: { orderItem: true } },
        },
      });
      if (!subOrder) {
        throw new NotFoundException("SubOrder not found");
      }
      if (!SubOrdersService.ADMIN_CANCELLABLE_STATUSES.includes(subOrder.status)) {
        throw new BadRequestException(
          subOrder.status === SubOrderStatus.SHIPPED
            ? "الشحنة في الطريق — مينفعش تلغيها. سجّل فشل التسليم الأول."
            : `مينفعش تلغي طلب حالته ${subOrder.status}.`
        );
      }

      if (subOrder.stockDecremented && subOrder.traderId) {
        await this.restoreSubOrderStock(tx, subOrder, subOrder.traderId);
      }
      // Items never handed to a trader still hold their checkout reservation.
      for (const { orderItem } of subOrder.subOrderItems) {
        if (!orderItem.reservedSupplierId || !orderItem.itemId) continue;
        await tx.supplierListing.updateMany({
          where: {
            itemId: orderItem.itemId,
            supplierId: orderItem.reservedSupplierId,
            reservedStock: { gte: orderItem.quantity },
          },
          data: { reservedStock: { decrement: orderItem.quantity } },
        });
        await tx.orderItem.update({
          where: { id: orderItem.id },
          data: { reservedSupplierId: null },
        });
      }

      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.CANCELLED,
          cancellationReason: trimmed,
          stockDecremented: false,
        },
      });

      if (subOrder.traderId) {
        const current = await tx.subOrderAssignment.findFirst({
          where: { subOrderId, traderId: subOrder.traderId, status: { in: ["ACCEPTED", "PENDING"] } },
          orderBy: { assignedAt: "desc" },
        });
        if (current) {
          await tx.subOrderAssignment.update({
            where: { id: current.id },
            data: { status: "CANCELLED", rejectionReason: trimmed, respondedAt: new Date() },
          });
        }
      }
      return subOrder;
    });

    await this.cancelShippingInvoiceSafely(subOrderId);

    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        adminId,
        cancelled.status,
        SubOrderStatus.CANCELLED,
        { reason: trimmed, orderId: cancelled.orderId, byAdmin: true },
        cancelled.traderId ?? undefined
      );
      if (cancelled.traderId) {
        await this.notificationsService.create({
          traderId: cancelled.traderId,
          type: NotificationType.ORDER_STATUS_CHANGED,
          title: "تم إلغاء طلب",
          message: `الإدارة لغت جزء من الطلب ${cancelled.order.orderNumber}. السبب: ${trimmed}. متجهزش الشحنة، والمخزون رجع لرصيدك.`,
          link: `/dashboard/sub-orders/${subOrderId}`,
          metadata: { subOrderId, orderId: cancelled.orderId },
        });
      }
      await this.notificationsService.notifySubOrderStatusChanged(
        subOrderId,
        cancelled.order.userId,
        SubOrderStatus.CANCELLED,
        cancelled.order.orderNumber
      );
    } catch (error) {
      this.logger.error(`Post-cancel follow-up failed for SubOrder ${subOrderId}:`, error);
    }

    try {
      await this.updateOrderStatusBasedOnSubOrders(cancelled.orderId);
    } catch (error) {
      this.logger.error(`Order status refresh failed after cancelling ${subOrderId}:`, error);
    }
    return { message: "SubOrder cancelled", subOrderId };
  }

  /**
   * Create SubOrders using most availability strategy
   * Only creates the FIRST SubOrder initially - subsequent SubOrders are created sequentially after acceptance
   */
  private async createSubOrdersWithMostAvailabilityStrategy(
    orderId: string,
    order: any,
    initialStatus: SubOrderStatus
  ): Promise<void> {
    // Get all order items
    const allItems = order.orderItems.map((item: any) => ({
      id: item.id,
      itemId: item.itemId,
      quantity: item.quantity,
      price: item.price as DecimalLike,
      subtotal: item.subtotal as DecimalLike,
    }));

    if (allItems.length === 0) {
      this.logger.warn(`No items found for order ${orderId}`);
      return;
    }

    // Find trader with most availability for ALL items
    const bestTrader = await this.findTraderWithMostAvailability(allItems);

    if (!bestTrader) {
      throw new BadRequestException(
        `No trader found for order ${orderId}. Cannot create SubOrder.`
      );
    }

    // Calculate totals for the first SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

    for (const orderItem of order.orderItems) {
      if (!bestTrader.orderItemIds.includes(orderItem.id)) continue;
      if (!orderItem.itemId) continue;

      total = total.plus(toDecimal(orderItem.subtotal));

      // Get internal price from listing
      if (!itemTraderMap.has(orderItem.itemId)) {
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: orderItem.itemId,
            supplierId: bestTrader.traderId,
            status: "ACTIVE",
          },
        });

        if (listing) {
          itemTraderMap.set(orderItem.itemId, {
            internalPrice: toDecimal(listing.supplierPrice),
          });
        }
      }

      const traderInfo = itemTraderMap.get(orderItem.itemId);
      if (traderInfo) {
        internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
        adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
      }
    }

    // Create ONLY the first SubOrder
    const subOrderData: any = {
      orderId,
      traderId: null, // Will be assigned immediately
      status: initialStatus,
      total: round2(total).toNumber(),
      internalPrice: round2(internalPrice).toNumber(),
      adminMargin: round2(adminMargin).toNumber(),
      subOrderItems: {
        create: bestTrader.orderItemIds.map((orderItemId) => ({
          orderItemId,
        })),
      },
    };

    const subOrder = await this.prisma.subOrder.create({
      data: subOrderData,
    });

    this.logger.log(
      `[WORKFLOW] Created first SubOrder ${subOrder.id} for order ${orderId} | Status: ${initialStatus} | Items: ${bestTrader.orderItemIds.length} | Total: ${round2(total).toNumber()} EGP | Internal Price: ${round2(internalPrice).toNumber()} EGP | Admin Margin (Commission): ${round2(adminMargin).toNumber()} EGP | Trader: ${bestTrader.traderId} | Score: ${bestTrader.combinedScore.toFixed(2)}`
    );

    // Assign immediately
    if (initialStatus === SubOrderStatus.CONFIRMED) {
      try {
        this.logger.log(
          `[WORKFLOW] Order ${orderId} is CONFIRMED → Assigning SubOrder ${subOrder.id} to trader ${bestTrader.traderId}`
        );
        await this.assignSubOrderToTrader(subOrder.id, bestTrader.traderId, "automatic");
        this.logger.log(
          `[WORKFLOW] SubOrder ${subOrder.id} ASSIGNED to trader ${bestTrader.traderId} → Status: ASSIGNED | Waiting for trader acceptance`
        );
      } catch (error) {
        this.logger.error(
          `[WORKFLOW ERROR] Failed to assign SubOrder ${subOrder.id} to trader ${bestTrader.traderId}:`,
          error
        );
        // Don't throw - SubOrder is created, can be assigned manually later or via assignConfirmedSubOrders
      }
    } else {
      this.logger.log(
        `[WORKFLOW] SubOrder ${subOrder.id} status: ${initialStatus} → Will be assigned after payment confirmation`
      );
    }

    // Note: Subsequent SubOrders will be created by assignRemainingItems() after this SubOrder is accepted
  }

  /**
   * Create SubOrders using best per item strategy (existing logic)
   */
  private async createSubOrdersWithBestPerItemStrategy(
    orderId: string,
    order: any,
    initialStatus: SubOrderStatus
  ): Promise<void> {
    // Group items by trader (based on best availability)
    const itemTraderMap = new Map<
      string,
      {
        traderId: string;
        listingId: string;
        internalPrice: Decimal;
        supplierScore: number;
      }
    >();

    // For each order item, find the best trader (highest availability/score)
    for (const orderItem of order.orderItems) {
      if (!orderItem.itemId) continue;

      // Get destination section from order
      const destinationSectionId = order.destinationSectionId;

      // Build where clause - filter traders by section if destination section is specified
      const whereClause: any = {
          itemId: orderItem.itemId,
          status: "ACTIVE",
          stock: { gte: orderItem.quantity },
          supplier: {
            isActive: true,
            isVerified: true,
          },
      };

      // If destination section is specified, filter traders by sections they serve
      if (destinationSectionId) {
        whereClause.supplier = {
          ...whereClause.supplier,
          sections: {
            some: {
              sectionId: destinationSectionId,
            },
          },
        };
      }

      // Get all active listings for this item (filtered by section if applicable)
      const listings = await this.prisma.supplierListing.findMany({
        where: whereClause,
        include: {
          supplier: {
            include: {
              sections: {
                include: {
                  section: true,
                },
              },
            },
          },
        },
      });

      if (listings.length === 0) {
        throw new BadRequestException(
          `No available trader for item ${orderItem.itemId} with quantity ${orderItem.quantity}`
        );
      }

      // Filter out listings without suppliers (shouldn't happen due to where clause, but safety check)
      const validListings = listings.filter((l) => l.supplier);

      if (validListings.length === 0) {
        throw new BadRequestException(
          `No available active trader for item ${orderItem.itemId} with quantity ${orderItem.quantity}`
        );
      }

      // Sort by supplierScore (desc) and select the best
      validListings.sort((a, b) => (b.supplierScore || 0) - (a.supplierScore || 0));

      const bestListing = validListings[0];
      itemTraderMap.set(orderItem.id, {
        traderId: bestListing.supplierId,
        listingId: bestListing.id,
        internalPrice: toDecimal(bestListing.supplierPrice),
        supplierScore: bestListing.supplierScore || 0,
      });
    }

    // Group order items by trader
    const traderItemsMap = new Map<
      string,
      {
        orderItemIds: string[];
        total: Decimal;
        internalPrice: Decimal;
        adminMargin: Decimal;
      }
    >();

    for (const orderItem of order.orderItems) {
      const traderInfo = itemTraderMap.get(orderItem.id);
      if (!traderInfo) continue;

      if (!traderItemsMap.has(traderInfo.traderId)) {
        traderItemsMap.set(traderInfo.traderId, {
          orderItemIds: [],
          total: toDecimal(0),
          internalPrice: toDecimal(0),
          adminMargin: toDecimal(0),
        });
      }

      const group = traderItemsMap.get(traderInfo.traderId)!;
      group.orderItemIds.push(orderItem.id);
      group.total = group.total.plus(toDecimal(orderItem.subtotal));
      group.internalPrice = group.internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
      group.adminMargin = group.adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
    }

    // Validate that we have at least one trader group
    if (traderItemsMap.size === 0) {
      throw new BadRequestException(
        `No traders available for order ${orderId}. Cannot create SubOrders.`
      );
    }

    // [WORKFLOW CHANGE] Create ONLY the first SubOrder (sequential creation)
    // Subsequent SubOrders will be created when previous ones are accepted/rejected
    const firstTraderEntry = Array.from(traderItemsMap.entries())[0];
    if (!firstTraderEntry) {
      throw new BadRequestException(
        `No traders available for order ${orderId}. Cannot create first SubOrder.`
      );
    }

    const [firstTraderId, firstGroup] = firstTraderEntry;

    // Get destination section from order
    const destinationSectionId = order.destinationSectionId;

    // Get trader's pickup section (primary warehouse location)
    let sourceSectionId: string | undefined = undefined;
    if (firstTraderId) {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: firstTraderId },
        select: {
          pickupSectionId: true,
          sections: {
            take: 1,
            select: { sectionId: true },
          },
        },
      });
      // Use pickupSectionId if set, otherwise fall back to first section
      sourceSectionId = trader?.pickupSectionId || trader?.sections?.[0]?.sectionId;
    }

    
    const firstSubOrderData: any = {
      orderId,
      traderId: null, // Will be assigned later (no assignment at creation)
      status: initialStatus,
      total: round2(firstGroup.total).toNumber(),
      internalPrice: round2(firstGroup.internalPrice).toNumber(),
      adminMargin: round2(firstGroup.adminMargin).toNumber(),
      // Shipping is billed per shipment at ship time (deliveryFee), never here.
      shippingCost: 0,
      sourceSectionId,
      destinationSectionId,
      subOrderItems: {
        create: firstGroup.orderItemIds.map((orderItemId) => ({
          orderItemId,
        })),
      },
    };

    const firstSubOrder = await this.prisma.subOrder.create({
      data: firstSubOrderData,
    });

    this.logger.log(
      `[WORKFLOW] Created FIRST SubOrder ${firstSubOrder.id} for order ${orderId} | Status: ${initialStatus} | Items: ${firstGroup.orderItemIds.length} | Total: ${round2(firstGroup.total).toNumber()} EGP | Internal Price: ${round2(firstGroup.internalPrice).toNumber()} EGP | Admin Margin (Commission): ${round2(firstGroup.adminMargin).toNumber()} EGP | Target Trader Group: ${firstTraderId}`
    );

    // Log remaining items for future SubOrders
    const remainingTraderGroups = Array.from(traderItemsMap.entries()).slice(1);
    if (remainingTraderGroups.length > 0) {
      this.logger.log(
        `[WORKFLOW] Order ${orderId} has ${remainingTraderGroups.length} more SubOrders to be created sequentially after first SubOrder is processed`
      );
    }
  }

  /**
   * [WORKFLOW] Create next SubOrder for remaining order items
   * Called after previous SubOrder is accepted or rejected
   * ALWAYS uses "Most Availability" strategy (BIGGEST ORDER FIRST)
   */
  async createNextSubOrder(orderId: string, extraExcludedTraderIds: string[] = []): Promise<void> {
    this.logger.log(`[WORKFLOW] ===== Creating next SubOrder for order ${orderId} =====`);

    // Get all order items and their SubOrder assignments
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          include: {
            item: true,
            subOrderItem: {
              include: {
                subOrder: {
                  include: {
                    trader: true,
                  },
                },
              },
            },
          },
        },
        subOrders: {
          include: {
            trader: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    this.logger.log(`[WORKFLOW] Order ${orderId} has ${order.orderItems.length} total items and ${order.subOrders.length} existing SubOrders`);

    // Find order items that don't have an active SubOrder
    const unassignedOrderItems = order.orderItems.filter((orderItem: any) => {
      if (!orderItem.subOrderItem) {
        this.logger.log(`[WORKFLOW] Item ${orderItem.item?.name || orderItem.id} has NO SubOrder - unassigned`);
        return true; // No SubOrder assigned yet
      }
      
      // Check if the current SubOrder is rejected or cancelled
      const subOrderStatus = orderItem.subOrderItem.subOrder.status;
      const isInactive = subOrderStatus === SubOrderStatus.REJECTED || subOrderStatus === SubOrderStatus.CANCELLED;
      
      if (isInactive) {
        this.logger.log(`[WORKFLOW] Item ${orderItem.item?.name || orderItem.id} SubOrder is ${subOrderStatus} - unassigned`);
      }
      
      return isInactive;
    });

    if (unassignedOrderItems.length === 0) {
      this.logger.log(`[WORKFLOW] ✅ No remaining items for order ${orderId}. All items are assigned to active SubOrders.`);
      return;
    }

    // Free previous rejected/cancelled links so we can recreate SubOrderItems without hitting the unique constraint
    const unassignedOrderItemIds = unassignedOrderItems.map((item: any) => item.id);
    if (unassignedOrderItemIds.length > 0) {
      await this.prisma.subOrderItem.deleteMany({
        where: {
          orderItemId: { in: unassignedOrderItemIds },
          subOrder: {
            status: {
              in: [SubOrderStatus.REJECTED, SubOrderStatus.CANCELLED],
            },
          },
        },
      });
    }

    this.logger.log(
      `[WORKFLOW] Found ${unassignedOrderItems.length} unassigned items for order ${orderId}. Items: ${unassignedOrderItems
        .map((i: any) => i.item?.name || i.id)
        .join(", ")}`
    );

    // Build exclusion list: explicitly passed trader + any trader who rejected for this order
    const excludedTraderIds = new Set<string>(extraExcludedTraderIds.filter(Boolean));

    const rejectedTraderIdsFromSubOrders = order.subOrders
      .filter((so) => so.status === SubOrderStatus.REJECTED && so.traderId)
      .map((so) => so.traderId as string);
    rejectedTraderIdsFromSubOrders.forEach((id) => excludedTraderIds.add(id));

    const rejectedAssignments = await this.prisma.subOrderAssignment.findMany({
      where: {
        subOrder: { orderId },
        status: "REJECTED",
      },
      select: { traderId: true },
    });
    rejectedAssignments.forEach((assignment) => {
      if (assignment.traderId) {
        excludedTraderIds.add(assignment.traderId);
      }
    });

    const rejectedTraderIds = Array.from(excludedTraderIds);

    this.logger.log(
      `[WORKFLOW] Excluding ${rejectedTraderIds.length} rejected traders: ${rejectedTraderIds.join(", ")}`
    );

    // ALWAYS use "Most Availability" strategy (BIGGEST ORDER FIRST to minimize SubOrder count)
    await this.createNextSubOrderWithMostAvailability(orderId, order, unassignedOrderItems, rejectedTraderIds);
  }


  /**
   * [WORKFLOW Helper] Create next SubOrder using "Most Availability" strategy
   * Finds trader with MOST items available (BIGGEST ORDER FIRST)
   */
  private async createNextSubOrderWithMostAvailability(
    orderId: string,
    order: any,
    unassignedOrderItems: any[],
    excludeTraderIds: string[] = []
  ): Promise<void> {
    this.logger.log(`[WORKFLOW] Finding trader with MOST availability for ${unassignedOrderItems.length} items (excluding ${excludeTraderIds.length} traders)`);

    // Prepare items for findTraderWithMostAvailability
    const items = unassignedOrderItems.map((item: any) => ({
      id: item.id,
      itemId: item.itemId,
      quantity: item.quantity,
      price: item.price,
      subtotal: item.subtotal,
    }));

    // Find trader with most items available (excluding rejected traders)
    const bestTrader = await this.findTraderWithMostAvailability(items, excludeTraderIds);

    if (!bestTrader) {
      this.logger.warn(
        `[WORKFLOW] ❌ No trader found for ${unassignedOrderItems.length} unassigned items in order ${orderId} after excluding ${excludeTraderIds.length} trader(s)`
      );
      return;
    }

    this.logger.log(
      `[WORKFLOW] ✅ Found trader ${bestTrader.traderId} with ${bestTrader.itemCount} items available (score: ${bestTrader.combinedScore.toFixed(2)})`
    );

    // Calculate totals for this SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

    for (const orderItem of unassignedOrderItems) {
      if (!bestTrader.orderItemIds.includes(orderItem.id)) continue;
      if (!orderItem.itemId) continue;

      total = total.plus(toDecimal(orderItem.subtotal));

      // Get internal price from listing
      if (!itemTraderMap.has(orderItem.itemId)) {
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: orderItem.itemId,
            supplierId: bestTrader.traderId,
            status: "ACTIVE",
          },
        });

        if (listing) {
          itemTraderMap.set(orderItem.itemId, {
            internalPrice: toDecimal(listing.supplierPrice),
          });
        }
      }

      const traderInfo = itemTraderMap.get(orderItem.itemId);
      if (traderInfo) {
        internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
        adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
      }
    }

    // Get destination section from order
    const destinationSectionId = order.destinationSectionId;

    // Get trader's pickup section (primary warehouse location)
    let sourceSectionId: string | undefined = undefined;
    if (bestTrader.traderId) {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: bestTrader.traderId },
        select: {
          pickupSectionId: true,
          sections: {
            take: 1,
            select: { sectionId: true },
          },
        },
      });
      // Use pickupSectionId if set, otherwise fall back to first section
      sourceSectionId = trader?.pickupSectionId || trader?.sections?.[0]?.sectionId;
    }


    // Create the next SubOrder
    const subOrderData: any = {
      orderId,
      traderId: null, // Will be assigned
      status: SubOrderStatus.CONFIRMED,
      total: round2(total).toNumber(),
      internalPrice: round2(internalPrice).toNumber(),
      adminMargin: round2(adminMargin).toNumber(),
      // Shipping is billed per shipment at ship time (deliveryFee), never here.
      shippingCost: 0,
      sourceSectionId,
      destinationSectionId,
      subOrderItems: {
        create: bestTrader.orderItemIds.map((orderItemId) => ({
          orderItemId,
        })),
      },
    };

    const subOrder = await this.prisma.subOrder.create({
      data: subOrderData,
    });

    this.logger.log(
      `[WORKFLOW] ✅ Created NEXT SubOrder ${subOrder.id} for order ${orderId} | Status: CONFIRMED | Items: ${bestTrader.itemCount} | Total: ${round2(total).toNumber()} EGP | Trader: ${bestTrader.traderId}`
    );

    // Auto-assign the SubOrder immediately in automatic mode
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    if (assignmentMode === "automatic") {
      try {
        await this.assignSubOrderToTrader(subOrder.id, bestTrader.traderId, "automatic");
        this.logger.log(
          `[WORKFLOW] ✅ SubOrder ${subOrder.id} ASSIGNED to trader ${bestTrader.traderId} → Status: ASSIGNED | Waiting for trader acceptance`
        );
      } catch (error) {
        this.logger.error(
          `[WORKFLOW ERROR] Failed to assign SubOrder ${subOrder.id} to trader ${bestTrader.traderId}:`,
          error
        );
      }
    } else {
      this.logger.log(
        `[WORKFLOW] SubOrder ${subOrder.id} created in MANUAL mode → Waiting for admin to assign trader`
      );
    }
  }

  /**
   * Confirm SubOrders for an order
   */
  async confirmSubOrdersForOrder(orderId: string): Promise<void> {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.PENDING,
      },
    });

    if (subOrders.length === 0) {
      this.logger.log(`[WORKFLOW] No pending SubOrders to confirm for order ${orderId}`);
      return;
    }

    this.logger.log(
      `[WORKFLOW] Payment confirmed for order ${orderId} → Confirming ${subOrders.length} SubOrder(s) | Status: PENDING → CONFIRMED`
    );

    await this.prisma.subOrder.updateMany({
      where: {
        orderId,
        status: SubOrderStatus.PENDING,
      },
      data: {
        status: SubOrderStatus.CONFIRMED,
      },
    });

    this.logger.log(`[WORKFLOW] ${subOrders.length} SubOrder(s) confirmed for order ${orderId} → Triggering assignment`);

    // Trigger assignment for confirmed SubOrders
    await this.assignConfirmedSubOrders(orderId);
  }

  /**
   * Assign CONFIRMED SubOrders automatically
   * Public method to allow cron jobs and other services to trigger reassignment.
   * When `tx` is supplied, reads and assignments run on that transaction client.
   */
  async assignConfirmedSubOrders(
    orderId: string,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const prisma = tx ?? this.prisma;

    const confirmedSubOrders = await prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.CONFIRMED,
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

    for (const subOrder of confirmedSubOrders) {
      // Find the best trader for this SubOrder's items
      const bestTrader = await this.findBestTraderForSubOrder(subOrder.id, tx);

      if (bestTrader) {
        await this.assignSubOrderToTrader(subOrder.id, bestTrader.traderId, "automatic", undefined, tx);
      } else {
        this.logger.warn(
          `No suitable trader found for SubOrder ${subOrder.id}, admin must assign manually`
        );
        // Notify admin (could add notification here)
      }
    }
  }

  /**
   * Get assignment weights from system settings
   */
  private async getAssignmentWeights(): Promise<{
    availability: number;
    distance: number;
    price: number;
  }> {
    const settings = await this.prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "assignment_availability_weight",
            "assignment_distance_weight",
            "assignment_price_weight",
          ],
        },
      },
    });

    const getValue = (key: string, defaultValue: number) => {
      const setting = settings.find((s) => s.key === key);
      return setting ? parseFloat(setting.value) || defaultValue : defaultValue;
    };

    return {
      availability: getValue("assignment_availability_weight", 50),
      distance: getValue("assignment_distance_weight", 30),
      price: getValue("assignment_price_weight", 20),
    };
  }

  /**
   * Get availability calculation weights from system settings
   */
  private async getAvailabilityWeights(): Promise<{
    acceptance: number;
    stock: number;
    completion: number;
  }> {
    const settings = await this.prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "availability_acceptance_weight",
            "availability_stock_weight",
            "availability_completion_weight",
          ],
        },
      },
    });

    const getValue = (key: string, defaultValue: number) => {
      const setting = settings.find((s) => s.key === key);
      return setting ? parseFloat(setting.value) || defaultValue : defaultValue;
    };

    return {
      acceptance: getValue("availability_acceptance_weight", 40),
      stock: getValue("availability_stock_weight", 30),
      completion: getValue("availability_completion_weight", 30),
    };
  }

  /**
   * Calculate acceptance rate for a trader (0-100)
   * Acceptance rate = (ACCEPTED + SHIPPED + DELIVERED) / (ACCEPTED + SHIPPED + DELIVERED + REJECTED + CANCELLED)
   * ASSIGNED orders are pending and don't count
   */
  private async calculateAcceptanceRate(traderId: string): Promise<number> {
    const stats = await this.prisma.subOrder.groupBy({
      by: ["status"],
      where: {
        traderId,
        status: {
          in: ["ACCEPTED", "SHIPPED", "DELIVERED", "REJECTED", "CANCELLED"],
        },
      },
      _count: true,
    });

    const accepted = stats
      .filter((s) => ["ACCEPTED", "SHIPPED", "DELIVERED"].includes(s.status))
      .reduce((sum, s) => sum + s._count, 0);
    const rejected = stats
      .filter((s) => ["REJECTED", "CANCELLED"].includes(s.status))
      .reduce((sum, s) => sum + s._count, 0);

    const total = accepted + rejected;
    if (total === 0) return 100; // New trader, assume perfect acceptance

    return Math.round((accepted / total) * 100 * 100) / 100;
  }

  /**
   * Calculate stock availability for a trader (0-100)
   */
  private async calculateStockAvailability(traderId: string): Promise<number> {
    const listings = await this.prisma.supplierListing.findMany({
      where: {
        supplierId: traderId,
        status: "ACTIVE",
      },
      select: {
        stock: true,
        reservedStock: true,
      },
    });

    if (listings.length === 0) return 0;

    // Calculate average stock level (considering reserved stock)
    const availabilities = listings.map((l) => {
      const totalStock = (l.stock || 0) + (l.reservedStock || 0);
      if (totalStock === 0) return 0;
      return ((l.stock || 0) / totalStock) * 100;
    });

    const avg = availabilities.reduce((sum, a) => sum + a, 0) / availabilities.length;
    return Math.round(avg * 100) / 100;
  }

  /**
   * Calculate completion rate for a trader (0-100)
   */
  private async calculateCompletionRate(traderId: string): Promise<number> {
    const stats = await this.prisma.subOrder.groupBy({
      by: ["status"],
      where: {
        traderId,
        status: {
          in: ["ACCEPTED", "SHIPPED", "DELIVERED", "DELIVERY_FAILED"],
        },
      },
      _count: true,
    });

    const delivered = stats
      .filter((s) => s.status === "DELIVERED")
      .reduce((sum, s) => sum + s._count, 0);
    const totalAccepted = stats.reduce((sum, s) => sum + s._count, 0);

    if (totalAccepted === 0) return 100; // No accepted orders yet, assume perfect completion

    return Math.round((delivered / totalAccepted) * 100 * 100) / 100;
  }

  /**
   * Calculate availability score for a trader (0-100)
   */
  private async calculateTraderAvailabilityScore(traderId: string): Promise<number> {
    const weights = await this.getAvailabilityWeights();

    const acceptanceRate = await this.calculateAcceptanceRate(traderId);
    const stockAvailability = await this.calculateStockAvailability(traderId);
    const completionRate = await this.calculateCompletionRate(traderId);

    const score =
      (acceptanceRate * weights.acceptance) / 100 +
      (stockAvailability * weights.stock) / 100 +
      (completionRate * weights.completion) / 100;

    return Math.round(score * 100) / 100;
  }

  /**
   * Calculate distance score for a trader (0-100, normalized)
   * Closer distance = higher score
   */
  private async calculateDistanceScore(
    traderId: string,
    destinationSectionId: string
  ): Promise<number> {
    if (!destinationSectionId) return 50; // No destination, neutral score

    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { pickupSectionId: true },
    });

    if (!trader || !trader.pickupSectionId) return 50; // No pickup section, neutral score

    try {
      const distanceKm = await this.sectionsService.getDistance(
        trader.pickupSectionId,
        destinationSectionId
      );

      // Normalize distance: closer = higher score
      // Assume max distance of 1000km for normalization (Egypt max ~800km)
      const maxDistance = 1000;
      const normalizedScore = Math.max(0, 100 - (distanceKm / maxDistance) * 100);
      return Math.round(normalizedScore * 100) / 100;
    } catch (error) {
      this.logger.warn(`Failed to calculate distance for trader ${traderId}: ${error}`);
      return 50; // Neutral score on error
    }
  }

  /**
   * Calculate price score for listings (0-100, normalized relative to allPrices)
   * Lower price = higher score
   */
  private calculatePriceScore(listings: any[], allPrices?: DecimalLike[]): number {
    if (listings.length === 0) return 0;

    // Calculate average price per unit for this trader
    const totalPrice = listings.reduce((sum, l) => sum.plus(toDecimal(l.supplierPrice || 0)), toDecimal(0));
    const avgPrice = totalPrice.div(listings.length);

    // Normalize relative to all traders' prices if provided
    if (allPrices && allPrices.length > 0) {
      const minPrice = Decimal.min(...allPrices.map((p) => toDecimal(p)));
      const maxPrice = Decimal.max(...allPrices.map((p) => toDecimal(p)));
      if (maxPrice.equals(minPrice)) return 100; // All same price
      const normalizedScore = maxPrice.minus(avgPrice).div(maxPrice.minus(minPrice)).times(100);
      return round2(normalizedScore).toNumber();
    }

    // Fallback: use heuristic (lower is better)
    // Assume max reasonable price of 100000 EGP for normalization
    const maxPrice = toDecimal(100000);
    const normalizedScore = Decimal.max(0, toDecimal(100).minus(avgPrice.div(maxPrice).times(100)));
    return round2(normalizedScore).toNumber();
  }

  /**
   * Find the best trader for a SubOrder based on: Availability % > Distance > Price
   * Uses admin-configurable weights for each factor
   */
  private async findBestTraderForSubOrder(
    subOrderId: string,
    tx?: Prisma.TransactionClient
  ): Promise<{ traderId: string; score: number } | null> {
    const prisma = tx ?? this.prisma;

    const subOrder = await prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { destinationSectionId: true },
        },
        subOrderItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
          },
        },
      },
    });

    if (!subOrder || subOrder.subOrderItems.length === 0) {
      return null;
    }

    const destinationSectionId = subOrder.order?.destinationSectionId;

    // Get all items and their quantities
    const itemQuantities = new Map<string, number>();
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      if (itemId) {
        const currentQty = itemQuantities.get(itemId) || 0;
        itemQuantities.set(itemId, currentQty + subOrderItem.orderItem.quantity);
      }
    }

    // Find traders who can fulfill ALL items in this SubOrder
    const itemIds = Array.from(itemQuantities.keys());
    const allListings = await prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: {
          include: {
            sections: {
              select: { sectionId: true, isActive: true },
            },
          },
        },
      },
    });

    // Group listings by trader
    const traderListingsMap = new Map<
      string,
      Array<{ itemId: string; listing: any; quantity: number }>
    >();

    for (const listing of allListings) {
      if (!listing.supplier) continue; // Skip inactive traders

      // Filter by active sections if destination section is specified
      // If trader has deactivated a section (isActive = false), don't assign to that section
      // If trader has no section records, they can deliver to all sections (backward compatibility)
      if (destinationSectionId) {
        const traderSection = listing.supplier.sections.find(
          (ts) => ts.sectionId === destinationSectionId
        );
        // If trader has explicitly deactivated this section, skip
        if (traderSection && !traderSection.isActive) {
          continue;
        }
        // If no trader section record exists, allow (all sections deliverable by default)
      }

      const quantity = itemQuantities.get(listing.itemId) || 0;
      if ((listing.stock || 0) < quantity) continue; // Skip if insufficient stock

      if (!traderListingsMap.has(listing.supplierId)) {
        traderListingsMap.set(listing.supplierId, []);
      }

      traderListingsMap.get(listing.supplierId)!.push({
        itemId: listing.itemId,
        listing,
        quantity,
      });
    }

    // Find traders who have ALL required items
    // First pass: collect all traders and their average prices for normalization
    const eligibleTraderPrices: Decimal[] = [];

    for (const [traderId, listings] of traderListingsMap.entries()) {
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const hasAllItems = itemIds.every((id) => traderItemIds.has(id));

      if (hasAllItems) {
        // Calculate average price for this trader
        const listingsArray = listings.map((l) => l.listing);
        const totalPrice = listingsArray.reduce((sum, l) => sum.plus(toDecimal(l.supplierPrice || 0)), toDecimal(0));
        const avgPrice = listingsArray.length > 0 ? totalPrice.div(listingsArray.length) : toDecimal(0);
        if (avgPrice.gt(0)) {
          eligibleTraderPrices.push(avgPrice);
        }
      }
    }

    const eligibleTraders: Array<{
      traderId: string;
      listings: any[];
      availabilityScore: number;
      distanceScore: number;
      priceScore: number;
      combinedScore: number;
    }> = [];

    const assignmentWeights = await this.getAssignmentWeights();

    for (const [traderId, listings] of traderListingsMap.entries()) {
      // Check if this trader has all items
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const hasAllItems = itemIds.every((id) => traderItemIds.has(id));

      if (hasAllItems) {
        // Calculate all scores
        const availabilityScore = await this.calculateTraderAvailabilityScore(traderId);
        const distanceScore = await this.calculateDistanceScore(traderId, destinationSectionId || undefined);
        const priceScore = this.calculatePriceScore(listings.map((l) => l.listing), eligibleTraderPrices);

        // Calculate combined score with weights
        const combinedScore =
          (availabilityScore * assignmentWeights.availability) / 100 +
          (distanceScore * assignmentWeights.distance) / 100 +
          (priceScore * assignmentWeights.price) / 100;

        eligibleTraders.push({
          traderId,
          listings: listings.map((l) => l.listing),
          availabilityScore,
          distanceScore,
          priceScore,
          combinedScore,
        });
      }
    }

    if (eligibleTraders.length === 0) {
      return null;
    }

    // Sort by combined score (desc) and return the best
    eligibleTraders.sort((a, b) => b.combinedScore - a.combinedScore);

    this.logger.log(
      `[ASSIGNMENT] Best trader for SubOrder ${subOrderId}: ${eligibleTraders[0].traderId} ` +
        `(availability: ${eligibleTraders[0].availabilityScore.toFixed(2)}, ` +
        `distance: ${eligibleTraders[0].distanceScore.toFixed(2)}, ` +
        `price: ${eligibleTraders[0].priceScore.toFixed(2)}, ` +
        `combined: ${eligibleTraders[0].combinedScore.toFixed(2)})`
    );

    return {
      traderId: eligibleTraders[0].traderId,
      score: eligibleTraders[0].combinedScore,
    };
  }

  /**
   * Assign a SubOrder to a trader (called by automatic or manual assignment).
   * When `tx` is supplied, all reads and the state mutation run on that
   * transaction client so callers (e.g. timeout cron) can serialize the
   * unreserve/timeout/reassign sequence.
   */
  async assignSubOrderToTrader(
    subOrderId: string,
    traderId: string,
    mode: "automatic" | "manual",
    adminId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const prisma = tx ?? this.prisma;

    const subOrder = await prisma.subOrder.findUnique({
      where: { id: subOrderId },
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
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Guardrail: Only CONFIRMED SubOrders can be assigned
    if (subOrder.status !== SubOrderStatus.CONFIRMED) {
      if (subOrder.status === SubOrderStatus.ASSIGNED || subOrder.status === SubOrderStatus.ACCEPTED) {
        throw new BadRequestException("Cannot reassign SubOrder after it has been assigned/accepted");
      }
      throw new BadRequestException(
        `SubOrder must be CONFIRMED before assignment. Current status: ${subOrder.status}`
      );
    }

    // Verify trader exists, is active and is verified — a deactivated or
    // unverified trader must never receive an assignment, even manually.
    const trader = await prisma.traderProfile.findUnique({
      where: { id: traderId, isActive: true, isVerified: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found, inactive or unverified");
    }

    // Verify trader can fulfill all items in SubOrder
    const itemQuantities = new Map<string, number>();
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      if (itemId) {
        const currentQty = itemQuantities.get(itemId) || 0;
        itemQuantities.set(itemId, currentQty + subOrderItem.orderItem.quantity);
      }
    }

    // Check stock availability for all items, and price the sub-order from
    // THIS trader's listings.
    let traderCost = toDecimal(0);
    const listingPriceByItem = new Map<string, unknown>();
    for (const [itemId, quantity] of itemQuantities.entries()) {
      const listing = await prisma.supplierListing.findFirst({
        where: {
          itemId,
          supplierId: traderId,
          status: "ACTIVE",
          stock: { gte: quantity },
        },
      });

      if (!listing) {
        throw new BadRequestException(
          `Trader ${traderId} does not have sufficient stock for item ${itemId} (required: ${quantity})`
        );
      }
      listingPriceByItem.set(itemId, listing.supplierPrice);
    }
    // Per line: the priced supplier is paid the price locked at checkout
    // (lockedUnitCost), anyone else its current listing price.
    const relocked: string[] = [];
    // What this trader is actually paid per line, written back to the order
    // items on commit so the supplier view and reports show the real price.
    const paidUnitByOrderItem = new Map<string, number>();
    for (const soi of subOrder.subOrderItems) {
      const oi: any = soi.orderItem;
      if (!oi?.itemId) continue;
      const c = lockedUnitCost(oi, traderId, listingPriceByItem.get(oi.itemId));
      if (oi.id) paidUnitByOrderItem.set(oi.id, c.unit);
      traderCost = traderCost.plus(toDecimal(c.unit).times(oi.quantity));
      if (c.locked && c.listingPrice !== c.unit) relocked.push(`${oi.itemId}: listing ${c.listingPrice} → locked ${c.unit}`);
    }
    if (relocked.length) {
      this.logger.warn(`SubOrder ${subOrderId}: priced supplier ${traderId} paid the checkout price, not its current listing (${relocked.join("; ")})`);
    }

    // The trader is owed their own price, and the platform keeps the rest. The
    // sub-order used to keep whatever it was priced at on creation, so a
    // parked, reassigned or manually assigned sub-order carried someone else's
    // price — wrong commission, or a negative margin that only failed at delivery.
    const saleTotal = toDecimal(subOrder.total);
    const platformMargin = round2(saleTotal.minus(traderCost));
    if (platformMargin.lt(0)) {
      throw new BadRequestException(
        `سعر التاجر (${round2(traderCost).toNumber()} ج) أعلى من سعر البيع للعميل (${round2(saleTotal).toNumber()} ج). الإسناد ده هيخسّر المنصة ${platformMargin.neg().toNumber()} ج.`
      );
    }

    // Set attempt order (no reassignment in new flow, so always 1)
    const attemptOrder = 1;

    // Get trader's average score for items in this SubOrder
    const listings = await prisma.supplierListing.findMany({
      where: {
        itemId: { in: Array.from(itemQuantities.keys()) },
        supplierId: traderId,
        status: "ACTIVE",
      },
    });

    const avgScore =
      listings.length > 0
        ? listings.reduce((sum, l) => sum + (l.supplierScore || 0), 0) / listings.length
        : 0;

    // The supplier's pickup point: computeDeliveryFee prices the shipment from
    // it when the supplier ships.
    const traderWithSections = await prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: {
        sections: {
          take: 1,
          select: { sectionId: true },
        },
      },
    });

    const sourceSectionId =
      traderWithSections?.pickupSectionId || traderWithSections?.sections?.[0]?.sectionId || undefined;

    // FORCED ASSIGNMENT: Since stock is available, automatically accept the suborder
    // Stock was already verified above, so we can safely accept immediately.
    // Assignment never changes what the customer pays: shipping is billed
    // separately per shipment when the supplier ships (computeDeliveryFee).
    const commitAssignment = async (client: any) => {
      // Lock the parent so concurrent assignments of sibling sub-orders
      // serialise.
      await client.$queryRaw`SELECT id FROM orders WHERE id = ${subOrder.orderId} FOR UPDATE`;

      // Create assignment history record (forced assignment - stock available means auto-acceptance)
      await client.subOrderAssignment.create({
        data: {
          subOrderId,
          traderId,
          supplierScore: avgScore,
          attemptOrder,
          status: "ACCEPTED", // Keep ACCEPTED in assignment history for tracking
          assignedAt: new Date(),
          respondedAt: new Date(), // Set immediately since we're auto-accepting
        },
      });

      // Update SubOrder to ASSIGNED status (forced assignment - stock available means auto-acceptance)
      // Trader can now directly move to SHIPPED without ACCEPTED step
      // Also record the source section (the shipment is priced from it at ship time)
      await client.subOrder.update({
        where: { id: subOrderId },
        data: {
          traderId,
          status: SubOrderStatus.ASSIGNED,
          assignedAt: new Date(),
          rejectedAt: null,
          rejectionReason: null,
          sourceSectionId: sourceSectionId || null,
          stockDecremented: true,
          internalPrice: round2(traderCost).toNumber(),
          adminMargin: platformMargin.toNumber(),
        },
      });
      for (const [orderItemId, unit] of paidUnitByOrderItem) {
        await client.orderItem.update({ where: { id: orderItemId }, data: { internalSupplierPrice: unit } });
      }

      // Decrement stock for all items immediately (forced acceptance) and
      // convert any checkout reservation on this supplier's listing.
      // RACE-SAFETY: guarded decrement so concurrent assignments cannot oversell.
      await this.decrementSubOrderStock(client, subOrder, traderId, {
        releaseReservation: true,
      });
    };

    if (tx) {
      await commitAssignment(tx);
    } else {
      await this.prisma.$transaction(commitAssignment);
    }

    this.logger.log(
      `Assigned SubOrder ${subOrderId} to trader ${traderId} (mode: ${mode}${adminId ? `, admin: ${adminId}` : ""}) | Status: ASSIGNED (forced assignment - stock available) | Stock decremented`
    );

    // Tell the newly assigned supplier they have work (scoped by traderId so it
    // shows in their portal), then tell admins it was taken.
    try {
      await this.notificationsService.notifySubOrderAssigned(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to notify trader ${traderId} about SubOrder ${subOrderId} assignment:`, error);
    }
    try {
      await this.notificationsService.notifySubOrderAccepted(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to notify trader ${traderId} about SubOrder ${subOrderId} acceptance:`, error);
    }

    // Log activity: who assigned it and how, for the order's history.
    try {
      await this.activityLogsService.create({
        userId: mode === "manual" ? adminId : undefined,
        traderId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "subOrder",
        entityId: subOrderId,
        action: "assigned",
        description: `SubOrder ${subOrderId} assigned to trader ${traderId} (${mode})`,
        metadata: { orderId: subOrder.orderId, traderId, mode },
      });
      await this.activityLogsService.logSubOrderAccepted(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to log SubOrder acceptance activity:`, error);
    }

    // Update main Order status based on SubOrder statuses
    try {
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`Failed to update order status after SubOrder ${subOrderId} acceptance:`, error);
      // Don't throw - acceptance was successful, order status update can be retried
    }
  }

  /**
   * Trader accepts a SubOrder
   */
  async acceptSubOrder(subOrderId: string, traderId: string): Promise<void> {
    const subOrder = await this.prisma.subOrder.findUnique({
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

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Guardrail: Only ASSIGNED SubOrders can be accepted
    if (subOrder.status !== SubOrderStatus.ASSIGNED) {
      throw new BadRequestException(
        `SubOrder must be ASSIGNED before acceptance. Current status: ${subOrder.status}`
      );
    }

    // Guardrail: Only the assigned trader can accept
    if (subOrder.traderId !== traderId) {
      throw new ForbiddenException("This SubOrder is not assigned to you");
    }

    let expired = false;

    await this.prisma.$transaction(async (tx) => {
      // Lock the SubOrder row and the pending assignment so concurrent
      // accept/reject/timeout calls serialize.
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;

      const latestAssignment = await tx.subOrderAssignment.findFirst({
        where: {
          subOrderId,
          traderId,
          status: "PENDING",
        },
        orderBy: { assignedAt: "desc" },
      });

      if (!latestAssignment) {
        // Idempotency: a forced assignment already decremented stock and created
        // an ACCEPTED assignment. Nothing more to do.
        const acceptedAssignment = await tx.subOrderAssignment.findFirst({
          where: {
            subOrderId,
            traderId,
            status: "ACCEPTED",
          },
          orderBy: { assignedAt: "desc" },
        });
        if (acceptedAssignment && subOrder.stockDecremented) {
          return;
        }
        throw new BadRequestException(
          "No pending assignment found for this SubOrder. It may have already been processed or expired."
        );
      }

      await tx.$queryRaw`SELECT id FROM sub_order_assignments WHERE id = ${latestAssignment.id} FOR UPDATE`;

      // Check if assignment has expired
      if (latestAssignment.timeoutAt && new Date(latestAssignment.timeoutAt) < new Date()) {
        // Mark assignment as TIMEOUT and make the SubOrder available for reassignment.
        await tx.subOrderAssignment.update({
          where: { id: latestAssignment.id },
          data: {
            status: "TIMEOUT",
            respondedAt: new Date(),
          },
        });

        await tx.subOrder.update({
          where: { id: subOrderId },
          data: {
            status: SubOrderStatus.CONFIRMED,
            traderId: null,
          },
        });

        if (subOrder.stockDecremented) {
          await this.restoreSubOrderStock(tx, subOrder, traderId);
          await tx.subOrder.update({
            where: { id: subOrderId },
            data: { stockDecremented: false },
          });
        } else {
          await this.releaseSubOrderReservation(tx, subOrder, traderId);
        }

        expired = true;
        return;
      }

      // Update SubOrder status to ASSIGNED (forced assignment means auto-acceptance)
      // Keep acceptedAt for backward compatibility
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.ASSIGNED, // Use ASSIGNED instead of ACCEPTED
          acceptedAt: new Date(), // Keep for backward compatibility
        },
      });

      await tx.subOrderAssignment.update({
        where: { id: latestAssignment.id },
        data: {
          status: "ACCEPTED",
          respondedAt: new Date(),
        },
      });

      // Decrement stock for all items (only on acceptance) and convert the
      // checkout reservation. Skip if stock was already decremented by a forced
      // assignment to avoid double-decrementing.
      if (!subOrder.stockDecremented) {
        await this.decrementSubOrderStock(tx, subOrder, traderId, {
          releaseReservation: true,
        });
        await tx.subOrder.update({
          where: { id: subOrderId },
          data: { stockDecremented: true },
        });
      }
    });

    if (expired) {
      throw new BadRequestException(
        "This assignment has expired. The SubOrder will be reassigned to another trader."
      );
    }

    this.logger.log(
      `[WORKFLOW] Trader ${traderId} ACCEPTED SubOrder ${subOrderId} | Status: ASSIGNED → ACCEPTED | Stock decremented for ${subOrder.subOrderItems.length} item(s)`
    );

    // Notify admin/order owner
    try {
      await this.notificationsService.notifySubOrderAccepted(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to send SubOrder acceptance notification:`, error);
    }

    // Log activity
    try {
      await this.activityLogsService.logSubOrderAccepted(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to log SubOrder acceptance activity:`, error);
    }

    // [WORKFLOW] Create next SubOrder for remaining items (sequential creation)
    try {
      await this.createNextSubOrder(subOrder.orderId);
    } catch (error) {
      this.logger.error(`[WORKFLOW] Failed to create next SubOrder after SubOrder ${subOrderId} acceptance:`, error);
      // Don't throw - acceptance was successful, next SubOrder creation can be retried
    }

    // Update main Order status based on SubOrder statuses
    try {
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`Failed to update order status after SubOrder ${subOrderId} acceptance:`, error);
      // Don't throw - acceptance was successful, order status update can be retried
    }
  }

  /**
   * Trader rejects a SubOrder
   */
  async rejectSubOrder(subOrderId: string, traderId: string, reason: string): Promise<void> {
    const subOrder = await this.prisma.subOrder.findUnique({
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

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    const rejectingTraderId = subOrder.traderId;

    // Guardrail: Only ASSIGNED SubOrders can be rejected
    if (subOrder.status !== SubOrderStatus.ASSIGNED) {
      throw new BadRequestException(
        `SubOrder must be ASSIGNED before rejection. Current status: ${subOrder.status}`
      );
    }

    // Guardrail: Only the assigned trader can reject
    if (subOrder.traderId !== traderId) {
      throw new ForbiddenException("This SubOrder is not assigned to you");
    }

    // Guardrail: Rejection reason is required
    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException("Rejection reason is required");
    }

    let expired = false;

    await this.prisma.$transaction(async (tx) => {
      // Lock the SubOrder row and the pending assignment so concurrent
      // accept/reject/timeout calls serialize.
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;

      const latestAssignment = await tx.subOrderAssignment.findFirst({
        where: {
          subOrderId,
          traderId,
          status: "PENDING",
        },
        orderBy: { assignedAt: "desc" },
      });

      if (!latestAssignment) {
        throw new BadRequestException(
          "No pending assignment found for this SubOrder. It may have already been processed or expired."
        );
      }

      await tx.$queryRaw`SELECT id FROM sub_order_assignments WHERE id = ${latestAssignment.id} FOR UPDATE`;

      // Check if assignment has expired
      if (latestAssignment.timeoutAt && new Date(latestAssignment.timeoutAt) < new Date()) {
        // Mark assignment as TIMEOUT and make the SubOrder available for reassignment.
        await tx.subOrderAssignment.update({
          where: { id: latestAssignment.id },
          data: {
            status: "TIMEOUT",
            respondedAt: new Date(),
          },
        });

        await tx.subOrder.update({
          where: { id: subOrderId },
          data: {
            status: SubOrderStatus.CONFIRMED,
            traderId: null,
          },
        });

        if (subOrder.stockDecremented) {
          await this.restoreSubOrderStock(tx, subOrder, traderId);
          await tx.subOrder.update({
            where: { id: subOrderId },
            data: { stockDecremented: false },
          });
        } else {
          await this.releaseSubOrderReservation(tx, subOrder, traderId);
        }

        expired = true;
        return;
      }

      // Update SubOrder status - clear traderId so it can be reassigned
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.REJECTED,
          traderId: null, // Clear trader assignment so it can be reassigned
          rejectedAt: new Date(),
          rejectionCount: { increment: 1 },
          rejectionReason: reason,
        },
      });

      await tx.subOrderAssignment.update({
        where: { id: latestAssignment.id },
        data: {
          status: "REJECTED",
          respondedAt: new Date(),
          rejectionReason: reason,
        },
      });

      // Release reserved stock and, if the stock was already decremented on
      // acceptance, restore physical stock.
      if (subOrder.stockDecremented) {
        await this.restoreSubOrderStock(tx, subOrder, traderId);
        await tx.subOrder.update({
          where: { id: subOrderId },
          data: { stockDecremented: false },
        });
      } else {
        await this.releaseSubOrderReservation(tx, subOrder, traderId);
      }
    });

    if (expired) {
      throw new BadRequestException(
        "This assignment has expired. The SubOrder will be reassigned to another trader."
      );
    }

    this.logger.log(`[WORKFLOW] ✅ Trader ${traderId} rejected SubOrder ${subOrderId}: ${reason}`);

    // Verify the SubOrder was updated correctly
    const updatedSubOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
    });
    this.logger.log(
      `[WORKFLOW] SubOrder ${subOrderId} status after rejection: ${updatedSubOrder?.status}, traderId: ${updatedSubOrder?.traderId || 'null'}`
    );

    // [WORKFLOW] CRITICAL: Create next SubOrder BEFORE updating order status
    // This ensures the order won't be cancelled if there are items to reassign
    let nextSubOrderCreated = false;
    try {
      this.logger.log(
        `[WORKFLOW] 🔄 SubOrder ${subOrderId} rejected by trader ${traderId}. Creating next SubOrder for order ${subOrder.orderId}...`
      );
      await this.createNextSubOrder(subOrder.orderId, rejectingTraderId ? [rejectingTraderId] : []);
      nextSubOrderCreated = true;
      this.logger.log(
        `[WORKFLOW] ✅ Successfully created next SubOrder after rejection of SubOrder ${subOrderId}`
      );
    } catch (error) {
      this.logger.error(
        `[WORKFLOW] ❌ Failed to create next SubOrder after rejection of SubOrder ${subOrderId}:`,
        error
      );
      // Log the full error for debugging
      if (error instanceof Error) {
        this.logger.error(`Error message: ${error.message}`);
        this.logger.error(`Error stack: ${error.stack}`);
      }
      // Don't throw - rejection was successful, next SubOrder creation can be retried manually
    }

    // Update main Order status based on SubOrder statuses (AFTER creating next SubOrder)
    try {
      this.logger.log(
        `[WORKFLOW] Updating order ${subOrder.orderId} status (next SubOrder created: ${nextSubOrderCreated})`
      );
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`[WORKFLOW] ❌ Failed to update order status after SubOrder ${subOrderId} rejection:`, error);
      // Don't throw - rejection was successful, order status update can be retried
    }

    // Notify admin
    try {
      await this.notificationsService.notifySubOrderRejected(subOrderId, traderId, reason);
    } catch (error) {
      this.logger.error(`Failed to send SubOrder rejection notification:`, error);
    }

    // Reliability penalty for rejecting an assigned SubOrder
    await this.applyReliabilityEvent(traderId, "REJECTION");

    // Log activity
    try {
      await this.activityLogsService.logSubOrderRejected(subOrderId, traderId, reason);
    } catch (error) {
      this.logger.error(`Failed to log SubOrder rejection activity:`, error);
    }
  }

  /**
   * Atomically decrement physical stock for a SubOrder's items.
   * Optionally converts an existing reservedStock reservation at the same time.
   */
  private async decrementSubOrderStock(
    tx: any,
    subOrder: any,
    traderId: string,
    opts: { releaseReservation?: boolean } = {}
  ): Promise<void> {
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      const qty = subOrderItem.orderItem.quantity;
      if (!itemId || !qty) continue;

      const decrementResult = await tx.supplierListing.updateMany({
        where: { itemId, supplierId: traderId, stock: { gte: qty } },
        data: { stock: { decrement: qty } },
      });
      if (decrementResult.count === 0) {
        throw new BadRequestException(
          `Insufficient stock for item ${itemId} (concurrent update). Required: ${qty}.`
        );
      }

      if (opts.releaseReservation) {
        // Convert the checkout reservation, wherever it was taken. Checkout
        // reserves on the supplier its planner chose, which is not always the
        // trader that ends up with the order: releasing only on `traderId` left
        // that reservation stuck forever. Clearing reservedSupplierId marks it
        // converted, so cancelling the order later cannot release it again and
        // eat another order's reservation.
        const reservedOn = subOrderItem.orderItem.reservedSupplierId;
        if (reservedOn) {
          const releaseResult = await tx.supplierListing.updateMany({
            where: { itemId, supplierId: reservedOn, reservedStock: { gte: qty } },
            data: { reservedStock: { decrement: qty } },
          });
          if (releaseResult.count === 0) {
            this.logger.warn(
              `No checkout reservation to convert for item ${itemId} on supplier ${reservedOn}`
            );
          }
          await tx.orderItem.update({
            where: { id: subOrderItem.orderItem.id },
            data: { reservedSupplierId: null },
          });
        }
      }
    }
  }

  /**
   * Restore physical stock for a SubOrder that had stock decremented.
   */
  async restoreSubOrderStock(
    tx: any,
    subOrder: any,
    traderId: string
  ): Promise<void> {
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      const qty = subOrderItem.orderItem.quantity;
      if (!itemId || !qty) continue;

      await tx.supplierListing.updateMany({
        where: { itemId, supplierId: traderId },
        data: { stock: { increment: qty } },
      });
    }
  }

  /**
   * Release a pending stock reservation without touching physical stock.
   */
  async releaseSubOrderReservation(
    tx: any,
    subOrder: any,
    traderId: string
  ): Promise<void> {
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      const qty = subOrderItem.orderItem.quantity;
      if (!itemId || !qty) continue;

      const result = await tx.supplierListing.updateMany({
        where: { itemId, supplierId: traderId, reservedStock: { gte: qty } },
        data: { reservedStock: { decrement: qty } },
      });
      if (result.count === 0) {
        this.logger.warn(
          `No reserved stock to release for item ${itemId} on trader ${traderId}`
        );
      }
    }
  }

  /**
   * Find next trader for SubOrder (excluding previously assigned traders)
   */
  private async findNextTraderForSubOrder(
    subOrderId: string,
    excludeTraderId: string
  ): Promise<{ traderId: string; score: number } | null> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: { item: true },
            },
          },
        },
        assignmentHistory: {
          select: { traderId: true },
        },
      },
    });

    if (!subOrder || subOrder.subOrderItems.length === 0) {
      return null;
    }

    // Get all previously attempted traders
    const attemptedTraderIds = new Set(
      subOrder.assignmentHistory.map((a) => a.traderId).concat(excludeTraderId)
    );

    // Get item quantities
    const itemQuantities = new Map<string, number>();
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      if (itemId) {
        const currentQty = itemQuantities.get(itemId) || 0;
        itemQuantities.set(itemId, currentQty + subOrderItem.orderItem.quantity);
      }
    }

    const itemIds = Array.from(itemQuantities.keys());
    const allListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplierId: { notIn: Array.from(attemptedTraderIds) as string[] }, // Exclude attempted traders
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: true,
      },
    });

    // Group by trader and find eligible traders
    const traderListingsMap = new Map<string, any[]>();
    for (const listing of allListings) {
      if (!listing.supplier) continue;

      const quantity = itemQuantities.get(listing.itemId) || 0;
      if (listing.stock < quantity) continue;

      if (!traderListingsMap.has(listing.supplierId)) {
        traderListingsMap.set(listing.supplierId, []);
      }

      traderListingsMap.get(listing.supplierId)!.push(listing);
    }

    const eligibleTraders: Array<{ traderId: string; avgScore: number }> = [];

    for (const [traderId, listings] of traderListingsMap.entries()) {
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const hasAllItems = itemIds.every((id) => traderItemIds.has(id));

      if (hasAllItems) {
        const avgScore = listings.reduce((sum, l) => sum + (l.supplierScore || 0), 0) / listings.length;
        eligibleTraders.push({ traderId, avgScore });
      }
    }

    if (eligibleTraders.length === 0) {
      return null;
    }

    eligibleTraders.sort((a, b) => b.avgScore - a.avgScore);
    return eligibleTraders[0] ? { traderId: eligibleTraders[0].traderId, score: eligibleTraders[0].avgScore } : null;
  }

  /**
   * Get available traders for a SubOrder (for manual assignment)
   */
  async getAvailableTradersForSubOrder(subOrderId: string): Promise<any[]> {
    const subOrder = await this.prisma.subOrder.findUnique({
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

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Get item quantities
    const itemQuantities = new Map<string, number>();
    for (const subOrderItem of subOrder.subOrderItems) {
      const itemId = subOrderItem.orderItem.itemId;
      if (itemId) {
        const currentQty = itemQuantities.get(itemId) || 0;
        itemQuantities.set(itemId, currentQty + subOrderItem.orderItem.quantity);
      }
    }

    const itemIds = Array.from(itemQuantities.keys());
    const allListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
      },
    });

    // Group by trader and find eligible traders
    const traderListingsMap = new Map<string, any[]>();
    for (const listing of allListings) {
      if (!listing.supplier) continue;

      const quantity = itemQuantities.get(listing.itemId) || 0;
      if (listing.stock < quantity) continue;

      if (!traderListingsMap.has(listing.supplierId)) {
        traderListingsMap.set(listing.supplierId, []);
      }

      traderListingsMap.get(listing.supplierId)!.push(listing);
    }

    const eligibleTraders: any[] = [];

    for (const [traderId, listings] of traderListingsMap.entries()) {
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const hasAllItems = itemIds.every((id) => traderItemIds.has(id));

      if (hasAllItems) {
        const avgScore = listings.reduce((sum, l) => sum + (l.supplierScore || 0), 0) / listings.length;
        const trader = listings[0].supplier;

        // What this trader would be paid, and what that leaves the platform —
        // assignSubOrderToTrader refuses a trader whose margin is negative.
        // Priced supplier: the checkout-locked price (lockedUnitCost), as assignment pays.
        const priceOf = new Map(listings.map((l) => [l.itemId, l.supplierPrice]));
        const traderCost = subOrder.subOrderItems.reduce((sum: number, soi: any) => {
          const oi = soi.orderItem;
          if (!oi?.itemId) return sum;
          return sum + lockedUnitCost(oi, traderId, priceOf.get(oi.itemId)).unit * oi.quantity;
        }, 0);
        const round2 = (n: number) => Math.round(n * 100) / 100;

        eligibleTraders.push({
          id: traderId,
          user: trader.user,
          companyName: trader.companyName,
          avgScore: Math.round(avgScore * 100) / 100,
          canFulfill: true,
          isCurrent: subOrder.traderId === traderId,
          traderCost: round2(traderCost),
          platformMargin: round2(Number(subOrder.total) - traderCost),
        });
      }
    }

    // Sort by score (desc)
    eligibleTraders.sort((a, b) => b.avgScore - a.avgScore);

    return eligibleTraders;
  }

  /**
   * Get SubOrder by ID with full details
   */
  async getSubOrderById(subOrderId: string, userId?: string, userRole?: string): Promise<any> {
    // A supplier only ever gets the trimmed view of a sub-order assigned to
    // them: no platform margin, no payment receipt, no billing, no customer
    // email, no assignment history naming other suppliers.
    if (userRole === "TRADER") {
      const trader = userId
        ? await this.prisma.traderProfile.findUnique({ where: { userId } })
        : null;
      if (!trader) {
        throw new ForbiddenException("You do not have access to this SubOrder");
      }
      const own = await this.prisma.subOrder.findUnique({
        where: { id: subOrderId },
        include: TRADER_SUB_ORDER_INCLUDE,
      });
      if (!own) {
        throw new NotFoundException("SubOrder not found");
      }
      if (own.traderId !== trader.id) {
        throw new ForbiddenException("You do not have access to this SubOrder");
      }
      return toTraderSubOrderView(own);
    }

    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: {
                  include: {
                    category: true,
                  },
                },
              },
            },
          },
        },
        assignmentHistory: {
          include: {
            trader: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          },
          orderBy: { assignedAt: "desc" },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Ownership checks, default-deny. ADMIN sees everything; TRADER was
    // handled above; a CUSTOMER sees only their own sub-order, and only the
    // stripped view (no supplier identity, assignment trail, cost or margin).
    if (userRole === "ADMIN") {
      return subOrder;
    }
    if (userRole === "CUSTOMER" && userId && subOrder.order?.userId === userId) {
      return toCustomerSubOrderView(subOrder);
    }
    throw new ForbiddenException("You do not have access to this SubOrder");
  }

  /**
   * Get all SubOrders for an order
   */
  async getSubOrdersByOrder(
    orderId: string,
    userId?: string,
    userRole?: string
  ): Promise<any[]> {
    const where: any = { orderId };

    if (userRole !== "ADMIN" && userRole !== "CUSTOMER" && userRole !== "TRADER") {
      // Default-deny: an unlisted role never falls through to the unscoped query.
      throw new ForbiddenException("You do not have access to this order");
    }

    if (userRole === "CUSTOMER") {
      if (!userId) {
        throw new ForbiddenException("You do not have access to this order");
      }
      // A customer may only read sub-orders of an order they own.
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { userId: true },
      });
      if (!order || order.userId !== userId) {
        throw new ForbiddenException("You do not have access to this order");
      }
    } else if (userRole === "TRADER") {
      if (!userId) {
        throw new ForbiddenException("You do not have access to this order");
      }
      // A trader may only see their own sub-orders within a split order,
      // never sibling sub-orders assigned to other traders.
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (!trader) {
        throw new NotFoundException("Trader profile not found");
      }
      const own = await this.prisma.subOrder.findMany({
        where: { orderId, traderId: trader.id },
        include: TRADER_SUB_ORDER_INCLUDE,
        orderBy: { createdAt: "asc" },
      });
      return own.map(toTraderSubOrderView);
    }
    // ADMIN: no additional constraint

    const subOrders = await this.prisma.subOrder.findMany({
      where,
      include: {
        trader: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: {
                  include: {
                    category: true,
                  },
                },
              },
            },
          },
        },
        assignmentHistory: {
          include: {
            trader: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          },
          orderBy: { assignedAt: "desc" },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return userRole === "CUSTOMER"
      ? subOrders.map((so) => toCustomerSubOrderView(so))
      : subOrders;
  }

  /**
   * Update SubOrder status (TRADER only)
   * Valid transitions: ASSIGNED → SHIPPED → DELIVERED (or DELIVERY_FAILED)
   */
  async updateSubOrderStatus(
    subOrderId: string,
    traderId: string,
    newStatus: "SHIPPED" | "DELIVERED",
    userId?: string,
    options?: { skipFinancialLogging?: boolean; shippingClass?: string }
  ): Promise<any> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: { select: SAFE_USER_SELECT },
          },
        },
        trader: {
          include: {
            user: { select: SAFE_USER_SELECT },
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Validate trader owns the SubOrder
    if (subOrder.traderId !== traderId) {
      throw new ForbiddenException("You can only update status of your own SubOrders");
    }

    // Validate status transitions
    const validTransitions: Record<string, string[]> = {
      ASSIGNED: ["SHIPPED"], // Forced assignment accepts automatically, so ASSIGNED → SHIPPED
      ACCEPTED: ["SHIPPED"], // Backward compatibility for old ACCEPTED orders
      SHIPPED: ["DELIVERED"],
      DELIVERED: [], // Final status (payment logged automatically)
    };

    const allowedStatuses = validTransitions[subOrder.status] || [];
    if (!allowedStatuses.includes(newStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${subOrder.status} to ${newStatus}. Valid transitions: ${allowedStatuses.join(", ") || "none (final status)"}`
      );
    }

    if (options?.shippingClass && newStatus !== "SHIPPED") {
      throw new BadRequestException("حجم الشحنة بيتحدد وقت الشحن بس");
    }

    // Prepare update data with timestamps
    const updateData: any = {
      status: newStatus,
    };

    if (newStatus === "SHIPPED") {
      updateData.shippedAt = new Date();
      const fee = await this.computeDeliveryFee(subOrderId, options?.shippingClass);
      updateData.shippingClass = fee.shippingClass;
      updateData.deliveryFee = fee.deliveryFee.toNumber();
      updateData.deliveryFeeSetAt = new Date();
    } else if (newStatus === "DELIVERED") {
      updateData.deliveredAt = new Date();
    }

    // Update SubOrder status
    // Conditional on the status we validated against: a concurrent write (a
    // late failure report, a second delivery click, an admin cancel) must never
    // be silently overwritten.
    const persist = async (db: any) => {
      await this.claimSubOrderStatus(db, subOrderId, subOrder.status, newStatus, traderId);
      return db.subOrder.update({
        where: { id: subOrderId },
        data: updateData,
        include: {
          order: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
          trader: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
        },
      });
    };

    const updatedSubOrder = await this.prisma.$transaction((tx) => persist(tx));

    // The shipment is priced: issue its separate shipping invoice and tell the
    // customer, after the status commit. Best-effort — the delivery path
    // upserts the invoice again, so a failure here self-heals.
    if (newStatus === "SHIPPED") {
      await this.afterDeliveryFeeChanged(subOrderId);
    }

    // The courier collected the shipping fee with the parcel: settle the
    // separate shipping invoice. Best-effort — never fails the delivery.
    if (newStatus === "DELIVERED") {
      try {
        await this.invoiceService.markShippingInvoicePaid(subOrderId);
      } catch (error) {
        this.logger.error(`Failed to settle shipping invoice for SubOrder ${subOrderId}:`, error);
      }
    }

    // Accrue commission and log payment when SubOrder is DELIVERED
    if (newStatus === "DELIVERED" && !options?.skipFinancialLogging) {
      // Successful delivery slowly restores trader reliability
      if (subOrder.traderId) {
        await this.applyReliabilityEvent(subOrder.traderId, "DELIVERED");
      }
      try {
        // Accrue commission
        await this.commissionService.accrueCommission(subOrderId);
        this.logger.log(
          `Commission accrued for SubOrder ${subOrderId} upon DELIVERED status`
        );
      } catch (commissionError) {
        this.logger.error(
          `Failed to accrue commission for SubOrder ${subOrderId}:`,
          commissionError
        );
        // Don't fail the status update if commission accrual fails
      }

      // Delivery settles any order with a balance at the door (COD, DEPOSIT, waived hold)
      try {
        const order = updatedSubOrder.order;
        if (order && settlesOnDelivery(order)) {
          // Fetch full subOrder with all relations for payment logging
          const fullSubOrder = await this.prisma.subOrder.findUnique({
            where: { id: subOrderId },
            include: {
              order: {
                include: {
                  user: { select: SAFE_USER_SELECT },
                },
              },
              trader: {
                include: {
                  user: {
                    select: { id: true },
                  },
                },
              },
            },
          });
          if (fullSubOrder) {
            await this.logPaymentForDeliveredBalance(subOrderId, fullSubOrder, traderId);
          }
        }
      } catch (paymentError) {
        this.logger.error(
          `Failed to log delivered payment for SubOrder ${subOrderId}:`,
          paymentError
        );
        // Don't fail the status update if payment logging fails
      }
    }

    // DEPRECATED: Old CASH_RECEIVED logic removed - payment is now logged automatically on DELIVERED
    // This block removed because newStatus can never be CASH_RECEIVED (it's not in the allowed types)

    // Log activity
    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        userId,
        subOrder.status,
        newStatus,
        undefined,
        traderId
      );
    } catch (error) {
      this.logger.error("Failed to log SubOrder status change:", error);
    }

    // Send notification to customer
    try {
      await this.notificationsService.notifySubOrderStatusChanged(
        subOrderId,
        subOrder.order.userId,
        newStatus,
        subOrder.order.orderNumber
      );
    } catch (error) {
      this.logger.error("Failed to send notification:", error);
    }

    this.logger.log(
      `SubOrder ${subOrderId} status updated from ${subOrder.status} to ${newStatus} by trader ${traderId}`
    );

    // Update main Order status based on SubOrder statuses
    try {
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`Failed to update order status after SubOrder ${subOrderId} status update:`, error);
      // Don't throw - status update was successful, order status update can be retried
    }

    return updatedSubOrder;
  }

  /**
   * Price one shipment from the platform rate table: the shipment size (the
   * supplier's pick, or the weight/volume suggestion when none is given), the
   * customer's governorate and the distance from the supplier's pickup point.
   */
  async computeDeliveryFee(
    subOrderId: string,
    shippingClass?: string
  ): Promise<{ shippingClass: string; deliveryFee: Decimal }> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: {
        sourceSectionId: true,
        order: { select: { destinationSectionId: true } },
        subOrderItems: { select: { orderItem: { select: { itemId: true, quantity: true } } } },
      },
    });
    if (!subOrder) throw new NotFoundException("SubOrder not found");
    if (!subOrder.order.destinationSectionId) {
      throw new BadRequestException("محافظة التسليم مش متحددة على الطلب — كلّم الإدارة");
    }
    const result = await this.shippingCostService.calculateClassShippingCost(
      {
        destinationSectionId: subOrder.order.destinationSectionId,
        sourceSectionId: subOrder.sourceSectionId || undefined,
        items: subOrder.subOrderItems
          .filter((l) => l.orderItem.itemId)
          .map((l) => ({ itemId: l.orderItem.itemId!, quantity: l.orderItem.quantity })),
      },
      shippingClass
    );
    return { shippingClass: result.shippingClass, deliveryFee: round2(toDecimal(result.cost)) };
  }

  /** Tell the customer what this shipment's shipping costs. Best-effort. */
  async notifyDeliveryFee(subOrderId: string, invoiceId: string | null): Promise<void> {
    try {
      const so = await this.prisma.subOrder.findUniqueOrThrow({
        where: { id: subOrderId },
        select: { deliveryFee: true, orderId: true, order: { select: { orderNumber: true, userId: true } } },
      });
      if (!so.order.userId || so.deliveryFee == null) return;
      const fee = round2(toDecimal(so.deliveryFee)).toNumber();
      await this.notificationsService.create({
        userId: so.order.userId,
        type: "ORDER_STATUS_CHANGED" as any,
        title: "تم تحديد مصاريف الشحن",
        message: `مصاريف شحن طلبك رقم ${so.order.orderNumber} هي ${fee} ج، وتُدفع للمندوب عند الاستلام بفاتورة منفصلة.`,
        link: invoiceId ? `/invoice/${invoiceId}` : `/orders/${so.orderId}`,
        metadata: { orderId: so.orderId, subOrderId, deliveryFee: fee, reason: "DELIVERY_FEE_SET" },
      });
    } catch (error) {
      this.logger.error(`Delivery-fee notification failed for SubOrder ${subOrderId}: ${(error as Error).message}`);
    }
  }

  private static readonly FEE_EDITABLE = new Set<string>(["SHIPPED", "DELIVERY_FAILED"]);
  private static readonly SHIPPING_CLASSES = ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"] as const;

  private assertFeeEditable(status: string) {
    if (status === "DELIVERED" || status === "CASH_RECEIVED") {
      throw new BadRequestException("مصاريف الشحن اتقفلت بعد التسليم");
    }
    if (!SubOrdersService.FEE_EDITABLE.has(status)) {
      throw new BadRequestException("الشحنة لسه ماتشحنتش");
    }
  }

  /** Price every shipment size for this sub-order (supplier owner or admin). */
  async getShippingQuotes(subOrderId: string, caller: { traderId?: string; isAdmin: boolean }) {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { traderId: true } });
    if (!so) throw new NotFoundException("SubOrder not found");
    if (!caller.isAdmin && (!caller.traderId || so.traderId !== caller.traderId)) {
      throw new ForbiddenException("You can only quote your own SubOrders");
    }
    const suggested = await this.computeDeliveryFee(subOrderId);
    const quotes = [];
    for (const shippingClass of SubOrdersService.SHIPPING_CLASSES) {
      const q = await this.computeDeliveryFee(subOrderId, shippingClass);
      quotes.push({ shippingClass, cost: q.deliveryFee.toNumber() });
    }
    return { suggestedClass: suggested.shippingClass, quotes };
  }

  /** Supplier corrects the shipment size after shipping, before delivery. */
  async repickDeliveryFee(subOrderId: string, traderId: string, shippingClass: string, userId: string) {
    const so = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: { traderId: true, status: true, shippingClass: true, deliveryFee: true, deliveryFeeOverriddenAt: true },
    });
    if (!so) throw new NotFoundException("SubOrder not found");
    if (so.traderId !== traderId) throw new ForbiddenException("You can only update your own SubOrders");
    this.assertFeeEditable(so.status);
    // An admin override is final for the supplier: a re-pick must never
    // silently replace the price the platform agreed with the customer.
    if (so.deliveryFeeOverriddenAt) {
      throw new BadRequestException("سعر الشحن اتحدد من الإدارة — كلّم الإدارة لو محتاج تغيّره");
    }
    const fee = await this.computeDeliveryFee(subOrderId, shippingClass);
    const { count } = await this.prisma.subOrder.updateMany({
      where: { id: subOrderId, status: so.status, deliveryFeeOverriddenAt: null },
      data: { shippingClass: fee.shippingClass, deliveryFee: fee.deliveryFee.toNumber(), deliveryFeeSetAt: new Date() },
    });
    if (count === 0) throw new ConflictException("SubOrder changed; reload and try again");
    const previous = so.deliveryFee == null ? null : round2(toDecimal(so.deliveryFee)).toNumber();
    const next = fee.deliveryFee.toNumber();
    try {
      await this.activityLogsService.create({
        userId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "subOrder",
        entityId: subOrderId,
        action: "delivery_fee_repicked",
        description: `Supplier re-picked shipment size ${so.shippingClass ?? "-"} → ${fee.shippingClass} (${previous ?? 0} → ${next} EGP)`,
        metadata: { previousClass: so.shippingClass, nextClass: fee.shippingClass, previous, next },
      });
    } catch (error) {
      this.logger.error(`Failed to log delivery fee re-pick for SubOrder ${subOrderId}:`, error);
    }
    await this.afterDeliveryFeeChanged(subOrderId, { notify: previous !== next });
    return { shippingClass: fee.shippingClass, deliveryFee: next };
  }

  /** Admin sets the fee by hand (e.g. a dispute with the customer). */
  async overrideDeliveryFee(subOrderId: string, adminId: string, amount: number, reason: string) {
    const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { status: true, deliveryFee: true } });
    if (!so) throw new NotFoundException("SubOrder not found");
    this.assertFeeEditable(so.status);
    const fee = round2(toDecimal(amount));
    const now = new Date();
    const { count } = await this.prisma.subOrder.updateMany({
      where: { id: subOrderId, status: so.status },
      data: { deliveryFee: fee.toNumber(), deliveryFeeSetAt: now, deliveryFeeOverriddenAt: now },
    });
    if (count === 0) throw new ConflictException("SubOrder changed; reload and try again");
    const previous = so.deliveryFee == null ? null : round2(toDecimal(so.deliveryFee)).toNumber();
    try {
      await this.activityLogsService.create({
        userId: adminId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "subOrder",
        entityId: subOrderId,
        action: "delivery_fee_overridden",
        description: `Admin set shipping fee ${previous ?? 0} → ${fee.toNumber()} EGP: ${reason}`,
        metadata: { previous: previous ?? 0, next: fee.toNumber(), reason },
      });
    } catch (error) {
      this.logger.error(`Failed to log delivery fee override for SubOrder ${subOrderId}:`, error);
    }
    await this.afterDeliveryFeeChanged(subOrderId, { notify: previous !== fee.toNumber() });
    return { deliveryFee: fee.toNumber() };
  }

  /**
   * Issue/refresh the shipping invoice, then tell the customer — unless the
   * fee did not actually change (`notify: false`). Never fails the caller.
   */
  private async afterDeliveryFeeChanged(subOrderId: string, opts: { notify: boolean } = { notify: true }): Promise<void> {
    let invoiceId: string | null = null;
    try {
      invoiceId = (await this.invoiceService.upsertShippingInvoice(subOrderId)).id;
    } catch (error) {
      this.logger.error(`Shipping invoice failed for SubOrder ${subOrderId}: ${(error as Error).message}`);
    }
    if (opts.notify) await this.notifyDeliveryFee(subOrderId, invoiceId);
    await this.compareDeliveryFeeWithEstimate(subOrderId);
  }

  /**
   * Final fee vs the checkout estimate (docs/STORE.md "Shipping estimate"):
   * stores the estimate and the variance on the sub-order and alerts admins
   * above shipping_estimate_warn_pct. Best-effort; never fails the fee change.
   */
  async compareDeliveryFeeWithEstimate(subOrderId: string): Promise<void> {
    try {
      const so = await this.prisma.subOrder.findUnique({
        where: { id: subOrderId },
        select: {
          traderId: true,
          deliveryFee: true,
          deliveryFeeEstimate: true,
          order: { select: { orderNumber: true, shippingEstimateDetail: true } },
          subOrderItems: { select: { orderItem: { select: { itemId: true } } } },
        },
      });
      if (!so || so.deliveryFee === null) return;
      const estimate =
        so.deliveryFeeEstimate !== null
          ? Number(so.deliveryFeeEstimate)
          : estimateForShipment(so.order?.shippingEstimateDetail, {
              traderId: so.traderId,
              itemIds: so.subOrderItems.map((l) => l.orderItem.itemId).filter(Boolean) as string[],
            });
      if (estimate === null) return; // placed before estimates existed
      const pct = variancePct(estimate, so.deliveryFee);
      await this.prisma.subOrder.update({
        where: { id: subOrderId },
        data: { deliveryFeeEstimate: estimate, deliveryFeeVariancePct: pct },
      });
      const threshold = await getNumericSetting(this.prisma, SHIPPING_ESTIMATE_WARN_KEY, SHIPPING_ESTIMATE_WARN_DEFAULT);
      if (exceedsWarn(pct, threshold)) {
        await this.notificationsService.create({
          type: NotificationType.SYSTEM_ALERT,
          title: "رسوم شحن تختلف عن التقدير",
          message: `رسوم شحن شحنة من الطلب ${so.order?.orderNumber ?? ""} (${Number(so.deliveryFee)} ج) تختلف عن التقدير وقت الطلب (${estimate} ج) بنسبة ${pct}%.`,
          metadata: { subOrderId, estimate, final: Number(so.deliveryFee), variancePct: pct },
        });
      }
    } catch (error) {
      this.logger.warn(`Estimate comparison failed for SubOrder ${subOrderId}: ${(error as Error).message}`);
    }
  }

  /**
   * A cancelled shipment's unpaid shipping invoice is void. Called after the
   * cancellation commits; best-effort, so it never fails the cancellation.
   */
  async cancelShippingInvoiceSafely(subOrderId: string): Promise<void> {
    try {
      await this.invoiceService.cancelShippingInvoice(subOrderId);
    } catch (error) {
      this.logger.error(`Failed to cancel shipping invoice for SubOrder ${subOrderId}:`, error);
    }
  }

  /**
   * Atomically move a sub-order out of `expected` into `next`: a single
   * `UPDATE … WHERE id = ? AND status = ?`. Zero rows means someone else moved
   * it first (a late failure report, a second delivery click, an admin
   * cancel), so fail with 409 instead of overwriting their outcome.
   * (Prisma's `update` with a non-unique filter is read-then-write on MySQL,
   * so it is NOT a safe guard — this must stay `updateMany`.)
   */
  private async claimSubOrderStatus(
    db: any,
    subOrderId: string,
    expected: SubOrderStatus | string,
    next: SubOrderStatus | string,
    traderId?: string
  ): Promise<void> {
    const { count } = await db.subOrder.updateMany({
      // traderId: the trader authorised on the read must still hold the
      // shipment. An admin reassigning it meanwhile leaves the status as is,
      // so a status-only guard let the previous trader's in-flight "ship"
      // mark the new trader's shipment SHIPPED.
      where: { id: subOrderId, status: expected, ...(traderId ? { traderId } : {}) },
      data: { status: next },
    });
    if (count === 0) {
      throw new ConflictException(
        `SubOrder ${subOrderId} is no longer ${expected}; reload and try again`
      );
    }
  }

  /**
   * The last live parcel of an order whose balance is paid at the door (COD,
   * a bank-transfer DEPOSIT, or a waived hold) was delivered: the money is in,
   * so the order becomes PAID and its invoice follows. Dues were accrued just
   * before this by CommissionService (deposit share already netted there).
   */
  private async logPaymentForDeliveredBalance(
    subOrderId: string,
    subOrder: any,
    traderId: string
  ): Promise<void> {
    const netAmount = subOrder.total;

    this.logger.log(
      `SubOrder ${subOrderId} delivered - balance collected at the door: ${netAmount} EGP.`
    );

    const awaitingDelivery = await this.prisma.subOrder.count({
      where: { orderId: subOrder.orderId, status: { notIn: ['DELIVERED', 'CASH_RECEIVED', 'CANCELLED', 'REJECTED'] } },
    });
    if (awaitingDelivery > 0) return;

    // Update Order paymentStatus to PAID for COD orders when delivered
    // This ensures revenue is counted in analytics
    try {
      await this.prisma.order.update({
        where: { id: subOrder.orderId },
        data: {
          paymentStatus: 'PAID',
        },
      });
      this.logger.log(
        `Order ${subOrder.orderId} paymentStatus updated to PAID (balance collected on delivery)`
      );
      track('store.order_paid', { props: { orderId: subOrder.orderId } });

      // Keep the customer invoice in sync with the order's payment status.
      try {
        await this.invoiceService.updateInvoiceStatusByOrder(subOrder.orderId);
      } catch (invErr) {
        this.logger.error(
          `Failed to sync invoice status for order ${subOrder.orderId}:`,
          invErr
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to update Order ${subOrder.orderId} paymentStatus:`,
        error
      );
    }

    // Commission is now tracked via CommissionRecord (created by DeliveryNotesService when delivery is confirmed)
    // TraderLedger aggregates monthly commission data
    // Invoices are only used for commission settlement (monthly CommissionInvoice)
    // LedgerEntry has been deprecated
  }

  /**
   * DEPRECATED: Confirm cash payment for SubOrder (TRADER only)
   * Payment is now automatically logged when status becomes DELIVERED for COD orders
   * Commission tracking is now handled via CommissionRecord and TraderLedger
   */
  async confirmCashPaymentForSubOrder(
    subOrderId: string,
    traderId: string,
    userId: string
  ): Promise<any> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            subOrders: true,
          },
        },
        trader: {
          include: {
            user: {
              select: { id: true },
            },
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Validate trader owns the SubOrder
    if (subOrder.traderId !== traderId) {
      throw new ForbiddenException("You can only confirm payment for your own SubOrders");
    }

    // Validate SubOrder is DELIVERED (can only confirm cash after delivery)
    if (subOrder.status !== "DELIVERED") {
      throw new BadRequestException(
        `SubOrder must be DELIVERED before confirming cash payment. Current status: ${subOrder.status}`
      );
    }

    const netAmount = subOrder.total;

    this.logger.log(
      `Cash payment confirmation for SubOrder ${subOrderId}: ${netAmount} EGP`
    );

    // Commission tracking is now handled via:
    // 1. CommissionRecord (created when delivery is confirmed)
    // 2. TraderLedger (monthly aggregation)
    // LedgerEntry has been deprecated

    this.logger.warn(
      `confirmCashPaymentForSubOrder called for SubOrder ${subOrderId} - This method is deprecated. Commission is tracked via CommissionRecord.`
    );

    return {
      message: "DEPRECATED: Cash payment confirmation is no longer needed. Commission tracking is automatic via CommissionRecord.",
      subOrderId,
      amount: netAmount,
    };
  }

  /**
   * Report delivery failure (TRADER only)
   * Updates SubOrder status to DELIVERY_FAILED with mandatory reason
   */
  /** Admins must hear about every failed delivery — they own the reschedule decision. */
  private async notifyAdminsOfDeliveryFailure(
    subOrder: { id: string; orderId: string; order: { orderNumber: string } },
    reason: string,
    cancelled: boolean
  ): Promise<void> {
    try {
      await this.notificationsService.notifyAdminsSubOrderDeliveryFailed(
        subOrder.id,
        subOrder.orderId,
        subOrder.order.orderNumber,
        reason,
        cancelled
      );
    } catch (error) {
      this.logger.error(`Failed to notify admins about delivery failure of SubOrder ${subOrder.id}:`, error);
    }
  }

  /**
   * Admin decision on a supplier's customer-fault delivery-failure report
   * (deliveryFailureReason.penaltyStatus = PENDING_REVIEW). CONFIRM applies
   * the wallet penalty and the trust event exactly once; DISMISS clears it
   * with no effect on the customer. The status flip happens under the
   * sub-order row lock, so two concurrent decisions cannot both apply it.
   */
  async reviewCustomerFaultPenalty(
    subOrderId: string,
    adminUserId: string,
    action: "CONFIRM" | "DISMISS",
    note?: string
  ): Promise<{ subOrderId: string; penaltyStatus: "APPLIED" | "DISMISSED" }> {
    const penaltyStatus = action === "CONFIRM" ? "APPLIED" : "DISMISSED";
    const customerId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
      const subOrder = await tx.subOrder.findUnique({
        where: { id: subOrderId },
        select: { deliveryFailureReason: true, order: { select: { userId: true } } },
      });
      if (!subOrder) {
        throw new NotFoundException("SubOrder not found");
      }
      const failure =
        subOrder.deliveryFailureReason && typeof subOrder.deliveryFailureReason === "object"
          ? (subOrder.deliveryFailureReason as Record<string, any>)
          : null;
      if (!failure || failure.penaltyStatus !== "PENDING_REVIEW") {
        throw new BadRequestException(
          "No customer-fault delivery failure is awaiting review on this SubOrder"
        );
      }
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          deliveryFailureReason: {
            ...failure,
            penaltyStatus,
            reviewedBy: adminUserId,
            reviewedAt: new Date().toISOString(),
            reviewNote: note ?? null,
          },
        },
      });
      return subOrder.order.userId;
    });

    if (penaltyStatus === "APPLIED") {
      await this.applyCustomerTrustEvent(customerId);
      await this.applyFailedDeliveryPenalty(customerId, subOrderId);
    }
    this.logger.log(
      `Customer-fault delivery failure on SubOrder ${subOrderId} ${penaltyStatus} by admin ${adminUserId}`
    );
    return { subOrderId, penaltyStatus };
  }

  /** Debit a customer's wallet by the configured penalty for a customer-fault delivery failure. */
  async applyFailedDeliveryPenalty(userId: string, subOrderId: string): Promise<void> {
    try {
      const penalty = await getNumericSetting(this.prisma, POLICY_KEYS.WALLET_PENALTY_FAILED_DELIVERY, 0);
      if (penalty > 0) {
        await this.walletService.applyEntry({
          userId,
          type: "DEBIT",
          reason: "PENALTY_FAILED_DELIVERY",
          amount: penalty,
          reference: subOrderId,
          description: "Customer-fault delivery failure penalty",
          createdById: "SYSTEM",
        });
      }
    } catch (err) {
      // Penalty must never block the delivery-failure flow; swallow and continue.
    }
  }

  async reportDeliveryFailure(
    subOrderId: string,
    traderId: string,
    reason: string,
    notes?: string,
    options: { reportedByAdmin?: boolean } = {}
  ): Promise<any> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: { select: SAFE_USER_SELECT },
          },
        },
        trader: {
          include: {
            user: { select: SAFE_USER_SELECT },
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Validate trader owns the SubOrder
    if (subOrder.traderId !== traderId) {
      throw new ForbiddenException("You can only report delivery failure for your own SubOrders");
    }

    // Validate SubOrder is SHIPPED
    if (subOrder.status !== "SHIPPED") {
      throw new BadRequestException(
        `SubOrder must be in SHIPPED status to report delivery failure. Current status: ${subOrder.status}`
      );
    }

    // Validate reason is provided
    if (!reason || reason.trim() === "") {
      throw new BadRequestException("Delivery failure reason is mandatory");
    }

    // Attribution: every reason except OTHER points at the customer (no-show,
    // refusal, payment/site not ready). Customer-fault failures must never
    // punish the supplier — they feed the customer's trust counter instead.
    const customerFault = reason !== "OTHER";
    // A supplier's word alone never debits the customer's wallet or feeds the
    // trust auto-block: a customer-fault report from the supplier is held as
    // PENDING_REVIEW until an admin confirms it (reviewCustomerFaultPenalty).
    // An admin recording the failure themselves is the confirmation.
    const penaltyStatus = customerFault
      ? options.reportedByAdmin
        ? "APPLIED"
        : "PENDING_REVIEW"
      : undefined;

    // If already rescheduled once, cancel the SubOrder instead of marking as DELIVERY_FAILED
    if (subOrder.reScheduledAt) {
      // Status-guarded so a report racing a DELIVERED confirmation cannot
      // cancel a delivered sub-order; the goods go back to the supplier, so
      // their stock is restored in the same transaction.
      const cancelledSubOrder = await this.prisma.$transaction(async (tx) => {
        await this.claimSubOrderStatus(tx, subOrderId, SubOrderStatus.SHIPPED, SubOrderStatus.CANCELLED);
        const cancelled = await tx.subOrder.update({
          where: { id: subOrderId },
          data: {
            status: SubOrderStatus.CANCELLED,
            cancellationReason: `Cancelled due to customer: Delivery failed after reschedule. Reason: ${reason}${notes ? ` - ${notes}` : ""}`,
            deliveryFailureReason: {
              reason,
              notes: notes || null,
              customerFault,
              ...(penaltyStatus ? { penaltyStatus } : {}),
              reportedAt: new Date().toISOString(),
            },
          },
          include: {
            order: {
              include: {
                user: { select: SAFE_USER_SELECT },
              },
            },
            trader: {
              include: {
                user: { select: SAFE_USER_SELECT },
              },
            },
          },
        });
        // Same restore as every other cancel/reject path; the flag flip is
        // guarded so the stock can only ever be given back once.
        const flipped = cancelled.traderId
          ? await tx.subOrder.updateMany({
              where: { id: subOrderId, stockDecremented: true },
              data: { stockDecremented: false },
            })
          : { count: 0 };
        if (flipped.count === 1) {
          const lines = await tx.subOrderItem.findMany({
            where: { subOrderId },
            include: { orderItem: true },
          });
          await this.restoreSubOrderStock(tx, { subOrderItems: lines }, cancelled.traderId!);
        }
        return cancelled;
      });

      await this.cancelShippingInvoiceSafely(subOrderId);

      if (penaltyStatus === "APPLIED") {
        await this.applyCustomerTrustEvent(subOrder.order.userId);
        await this.applyFailedDeliveryPenalty(subOrder.order.userId, subOrderId);
      }

      await this.notifyAdminsOfDeliveryFailure(subOrder, reason, true);

      // Log activity
      try {
        await this.activityLogsService.logSubOrderStatusChanged(
          subOrderId,
          undefined,
          subOrder.status,
          "CANCELLED",
          undefined,
          traderId
        );
      } catch (error) {
        this.logger.error("Failed to log SubOrder status change:", error);
      }

      // Send notification to customer
      try {
        await this.notificationsService.notifySubOrderStatusChanged(
          subOrderId,
          subOrder.order.userId,
          "CANCELLED",
          subOrder.order.orderNumber
        );
      } catch (error) {
        this.logger.error("Failed to send notification:", error);
      }

      this.logger.log(
        `SubOrder ${subOrderId} CANCELLED due to customer after second delivery failure. Reason: ${reason}`
      );

      // Update main Order status
      try {
        await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
      } catch (error) {
        this.logger.error(`Failed to update order status after cancellation:`, error);
      }

      return cancelledSubOrder;
    }

    // Update SubOrder to DELIVERY_FAILED (first failure - can be rescheduled).
    // Status-guarded: a late report must never overwrite DELIVERED.
    const updatedSubOrder = await this.prisma.$transaction(async (tx) => {
      await this.claimSubOrderStatus(tx, subOrderId, SubOrderStatus.SHIPPED, SubOrderStatus.DELIVERY_FAILED);
      return tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.DELIVERY_FAILED,
          deliveryFailedAt: new Date(),
          deliveryFailureReason: {
            reason,
            notes: notes || null,
            customerFault,
            ...(penaltyStatus ? { penaltyStatus } : {}),
            reportedAt: new Date().toISOString(),
          },
        },
        include: {
          order: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
          trader: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
        },
      });
    });

    // Attribution decides who pays for the failed trip: a customer-fault
    // failure feeds the customer's trust counter; anything else is a supplier
    // reliability penalty (the pre-existing behavior). Applied only once the
    // guarded write above has actually happened.
    if (penaltyStatus === "APPLIED") {
      await this.applyCustomerTrustEvent(subOrder.order.userId);
      await this.applyFailedDeliveryPenalty(subOrder.order.userId, subOrderId);
    } else if (!customerFault) {
      await this.applyReliabilityEvent(traderId, "DELIVERY_FAILURE");
    }

    await this.notifyAdminsOfDeliveryFailure(subOrder, reason, false);

    // Log activity
    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        undefined,
        subOrder.status,
        "DELIVERY_FAILED",
        { reason, notes },
        traderId
      );
    } catch (error) {
      this.logger.error("Failed to log SubOrder status change:", error);
    }

    // Send notification to customer
    try {
      await this.notificationsService.notifySubOrderStatusChanged(
        subOrderId,
        subOrder.order.userId,
        "DELIVERY_FAILED",
        subOrder.order.orderNumber
      );
    } catch (error) {
      this.logger.error("Failed to send notification:", error);
    }

    this.logger.log(
      `SubOrder ${subOrderId} marked as DELIVERY_FAILED by trader ${traderId}. Reason: ${reason}`
    );

    // Update main Order status
    try {
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`Failed to update order status after delivery failure:`, error);
    }

    return updatedSubOrder;
  }

  /**
   * Reschedule failed delivery (ADMIN only)
   * Updates SubOrder from DELIVERY_FAILED to RE_SCHEDULED, then to ASSIGNED for retry
   */
  async rescheduleFailedDelivery(
    subOrderId: string,
    adminId: string,
    newDeliveryDate?: Date,
    notes?: string
  ): Promise<any> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: { select: SAFE_USER_SELECT },
          },
        },
        trader: true,
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    // Validate SubOrder is DELIVERY_FAILED
    if (subOrder.status !== "DELIVERY_FAILED") {
      throw new BadRequestException(
        `SubOrder must be in DELIVERY_FAILED status to reschedule. Current status: ${subOrder.status}`
      );
    }

    // Validate that this SubOrder hasn't been rescheduled before (only one reschedule allowed)
    if (subOrder.reScheduledAt) {
      throw new BadRequestException(
        "This SubOrder has already been rescheduled once. Only one reschedule attempt is allowed."
      );
    }

    // Update SubOrder to RE_SCHEDULED, then to ASSIGNED for retry
    const updatedSubOrder = await this.prisma.$transaction(async (tx) => {
      // First, mark as RE_SCHEDULED (guarded: only from DELIVERY_FAILED)
      await this.claimSubOrderStatus(tx, subOrderId, SubOrderStatus.DELIVERY_FAILED, SubOrderStatus.RE_SCHEDULED);
      const reScheduled = await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.RE_SCHEDULED,
          reScheduledAt: new Date(),
        },
      });

      // Then, move to ASSIGNED for retry (keep same trader or allow reassignment)
      const assigned = await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.ASSIGNED,
          assignedAt: new Date(),
          // Keep traderId - same trader can retry, or admin can reassign manually
          // Back off the road: the next ship re-prices the shipment.
          ...SubOrdersService.CLEARED_DELIVERY_FEE,
        },
        include: {
          order: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
          trader: {
            include: {
              user: { select: SAFE_USER_SELECT },
            },
          },
        },
      });

      return assigned;
    });

    // The failed shipment's unpaid invoice is void; re-shipping revives it.
    await this.cancelShippingInvoiceSafely(subOrderId);

    // Log activity
    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        adminId,
        "DELIVERY_FAILED",
        "ASSIGNED"
      );
    } catch (error) {
      this.logger.error("Failed to log SubOrder status change:", error);
    }

    // Send notification. The sub-order moves back to ASSIGNED, but the
    // customer-facing event is the reschedule.
    try {
      await this.notificationsService.notifySubOrderStatusChanged(
        subOrderId,
        subOrder.order.userId,
        "RE_SCHEDULED",
        subOrder.order.orderNumber
      );
    } catch (error) {
      this.logger.error("Failed to send notification:", error);
    }

    if (subOrder.traderId) {
      try {
        await this.notificationsService.notifySubOrderRescheduled(
          subOrderId,
          subOrder.traderId,
          subOrder.order.orderNumber
        );
      } catch (error) {
        this.logger.error("Failed to notify trader about reschedule:", error);
      }
    }

    this.logger.log(
      `SubOrder ${subOrderId} rescheduled from DELIVERY_FAILED to ASSIGNED by admin ${adminId}`
    );

    // Update main Order status
    try {
      await this.updateOrderStatusBasedOnSubOrders(subOrder.orderId);
    } catch (error) {
      this.logger.error(`Failed to update order status after reschedule:`, error);
    }

    return updatedSubOrder;
  }

  /**
   * Get accepted SubOrders for a trader (TRADER only)
   * Returns ASSIGNED SubOrders (forced assignment means they're accepted)
   */
  async getAcceptedSubOrdersForTrader(traderId: string): Promise<any[]> {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: {
          in: ["ASSIGNED", "ACCEPTED"], // ASSIGNED (new flow) or ACCEPTED (backward compatibility)
        },
      },
      include: TRADER_SUB_ORDER_INCLUDE,
      orderBy: { acceptedAt: "desc" },
    });
    return subOrders.map(toTraderSubOrderView);
  }

  /**
   * Get all SubOrders for a trader with optional status filter
   */
  /**
   * A trader's sub-orders. `status` narrows to one status or a list (an
   * order-tab like "to ship" spans ASSIGNED, ACCEPTED, RE_SCHEDULED); without
   * it every status the trader can see. `search` words must ALL match, each
   * against the order number, customer name/phone or an item name.
   *
   * Without `paging` the plain array (web trader portal). With it the page
   * plus `counts` per visible status: those respect `search` but not the
   * status filter, so the app's tabs show their totals.
   */
  async getSubOrdersForTrader(traderId: string, status?: SubOrderStatus | SubOrderStatus[]): Promise<any[]>;
  async getSubOrdersForTrader(
    traderId: string,
    status: SubOrderStatus | SubOrderStatus[] | undefined,
    paging: PageRequest,
    opts?: TraderSubOrderListOptions,
  ): Promise<PagedWithCounts<any>>;
  async getSubOrdersForTrader(
    traderId: string,
    status?: SubOrderStatus | SubOrderStatus[],
    paging?: PageRequest | null,
    opts?: TraderSubOrderListOptions,
  ): Promise<any[] | PagedWithCounts<any>>;
  async getSubOrdersForTrader(
    traderId: string,
    status?: SubOrderStatus | SubOrderStatus[],
    paging?: PageRequest | null,
    opts: TraderSubOrderListOptions = {},
  ): Promise<any[] | PagedWithCounts<any>> {
    const statuses = status === undefined ? [] : Array.isArray(status) ? status : [status];
    for (const s of statuses) {
      if (!Object.values(SubOrderStatus).includes(s)) {
        throw new BadRequestException(`Unknown sub-order status: ${s}`);
      }
    }

    const search = traderSubOrderSearchWhere(opts.search ?? []);
    // Without a status filter: every sub-order assigned to the trader
    // (PENDING / CONFIRMED are not assigned yet).
    const visibleWhere: Prisma.SubOrderWhereInput = {
      traderId,
      status: { in: [...TRADER_VISIBLE_SUB_ORDER_STATUSES] },
      ...search,
    };
    const where: Prisma.SubOrderWhereInput = statuses.length
      ? { traderId, status: statuses.length === 1 ? statuses[0] : { in: statuses }, ...search }
      : visibleWhere;

    if (paging) {
      // The filter is inside the visible set (the app's tabs): the total is
      // read off the per-status counts, so one groupBy replaces a COUNT.
      const derivable = statuses.every((s) => TRADER_VISIBLE_SUB_ORDER_STATUSES.includes(s));
      const [rows, groups, filteredTotal] = await Promise.all([
        this.prisma.subOrder.findMany({
          where,
          include: TRADER_SUB_ORDER_INCLUDE,
          // id breaks createdAt ties so pages never overlap or skip rows.
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: paging.skip,
          take: paging.limit,
        }),
        this.prisma.subOrder.groupBy({ by: ["status"], where: visibleWhere, _count: { _all: true } }),
        derivable ? Promise.resolve(null) : this.prisma.subOrder.count({ where }),
      ]);
      const counts = statusCounts(groups as any, TRADER_VISIBLE_SUB_ORDER_STATUSES);
      const total = filteredTotal ?? totalFromCounts(counts, statuses);
      return pagedWithCounts(rows.map(toTraderSubOrderView), total, paging, counts);
    }

    const subOrders = await this.prisma.subOrder.findMany({
      where,
      include: TRADER_SUB_ORDER_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return subOrders.map(toTraderSubOrderView);
  }

  /**
   * Calculate timeout for assignment (from system settings)
   */
  private calculateTimeout(): Date {
    // Default 30 minutes, can be configured via system settings
    const timeoutMinutes = 30;
    const timeout = new Date();
    timeout.setMinutes(timeout.getMinutes() + timeoutMinutes);
    return timeout;
  }

  // ============================================================================
  // HELPER METHODS FOR MOST AVAILABILITY ASSIGNMENT STRATEGY
  // ============================================================================

  /**
   * Get unassigned order items (not in any ACCEPTED SubOrder)
   */
  private async getUnassignedOrderItems(orderId: string): Promise<Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>> {
    // Get all order items
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: true,
        subOrders: {
          where: {
            status: SubOrderStatus.ACCEPTED,
          },
          include: {
            subOrderItems: {
              include: {
                orderItem: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return [];
    }

    // Get item IDs that are already in ACCEPTED SubOrders
    const assignedOrderItemIds = new Set<string>();
    for (const subOrder of order.subOrders) {
      for (const subOrderItem of subOrder.subOrderItems) {
        assignedOrderItemIds.add(subOrderItem.orderItemId);
      }
    }

    // Return order items that are not assigned
    const unassignedItems = order.orderItems.filter((item) => !assignedOrderItemIds.has(item.id));
    return unassignedItems;
  }

  /**
   * Get item IDs in a SubOrder
   */
  private async getItemsInSubOrder(subOrderId: string): Promise<string[]> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: true,
          },
        },
      },
    });

    if (!subOrder) {
      return [];
    }

    return subOrder.subOrderItems
      .map((soi) => soi.orderItem.itemId)
      .filter((itemId): itemId is string => itemId !== null);
  }

  /**
   * Check if trader can fulfill all items with sufficient stock
   */
  private async canTraderFulfillItems(
    traderId: string,
    itemQuantities: Map<string, number>
  ): Promise<boolean> {
    for (const [itemId, quantity] of itemQuantities.entries()) {
      const listing = await this.prisma.supplierListing.findFirst({
        where: {
          itemId,
          supplierId: traderId,
          status: "ACTIVE",
          stock: { gte: quantity },
          supplier: {
            isActive: true,
            isVerified: true,
          },
        },
      });

      if (!listing) {
        return false;
      }
    }
    return true;
  }

  /**
   * Get trader's average supplierScore for given items
   */
  private async getTraderAvailabilityScore(
    traderId: string,
    itemIds: string[]
  ): Promise<number> {
    if (itemIds.length === 0) {
      return 0;
    }

    const listings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        supplierId: traderId,
        status: "ACTIVE",
      },
    });

    if (listings.length === 0) {
      return 0;
    }

    const totalScore = listings.reduce((sum, l) => sum + (l.supplierScore || 0), 0);
    return totalScore / listings.length;
  }

  /**
   * Find trader with most availability for unassigned items
   * Uses combined score: (itemCount * weight_count) + (avgSupplierScore * weight_quality)
   */
  /**
   * Supplier gating + scoring context, read once per assignment pass.
   */
  private async getSupplierGatingContext(): Promise<{
    creditLimitDefault: number;
    staleDays: number;
    reliabilityMin: number;
  }> {
    const settings = await getNumericSettings(this.prisma, [
      POLICY_KEYS.CREDIT_LIMIT_DEFAULT,
      POLICY_KEYS.LISTING_STALE_DAYS,
      POLICY_KEYS.RELIABILITY_MIN_SCORE,
    ]);
    return {
      creditLimitDefault: settings[POLICY_KEYS.CREDIT_LIMIT_DEFAULT],
      staleDays: settings[POLICY_KEYS.LISTING_STALE_DAYS],
      reliabilityMin: settings[POLICY_KEYS.RELIABILITY_MIN_SCORE],
    };
  }

  /**
   * Business gates applied to candidate listings before assignment ranking:
   *  1. Credit gate  — suppliers at/over their effective credit limit are excluded
   *     until they settle their commission invoice.
   *  2. Reliability gate — suppliers below the minimum reliability score are
   *     excluded from automatic assignment (admin can still assign manually).
   *  3. Staleness penalty — listings not updated within listing_stale_days get a
   *     50% score haircut so fresh, confirmed stock wins ties.
   * Each surviving listing gains `effectiveScore` (supplierScore × reliability ×
   * staleness factor) which the ranking uses instead of raw supplierScore.
   */
  private filterAndScoreListings(
    listings: any[],
    ctx: { creditLimitDefault: number; staleDays: number; reliabilityMin: number }
  ): any[] {
    const now = Date.now();
    const gated: any[] = [];

    for (const listing of listings) {
      const supplier = listing.supplier;
      if (!supplier) continue;

      const limit = effectiveCreditLimit(supplier.creditLimit, ctx.creditLimitDefault);
      if ((supplier.commissionBalance ?? 0) >= limit) {
        this.logger.debug(
          `Gating: supplier ${supplier.companyName} excluded (credit limit ${limit} reached)`
        );
        continue;
      }

      const reliability = supplier.reliabilityScore ?? 100;
      if (reliability < ctx.reliabilityMin) {
        this.logger.debug(
          `Gating: supplier ${supplier.companyName} excluded (reliability ${reliability} < ${ctx.reliabilityMin})`
        );
        continue;
      }

      let factor = reliability / 100;
      if (ctx.staleDays > 0) {
        const ageDays = (now - new Date(listing.updatedAt).getTime()) / 86400000;
        if (ageDays > ctx.staleDays) factor *= 0.5;
      }

      gated.push({ ...listing, effectiveScore: (listing.supplierScore || 0) * factor });
    }

    return gated;
  }

  /**
   * Reliability event tracking: rejections and delivery failures lower the
   * trader's score; successful deliveries slowly restore it. Crossing the
   * warning (60) or exclusion (reliability_min_score) thresholds notifies the
   * trader, and exclusion alerts admins. Never throws.
   */
  private async applyReliabilityEvent(
    traderId: string,
    event: "REJECTION" | "DELIVERY_FAILURE" | "DELIVERED"
  ): Promise<void> {
    try {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: traderId },
        select: { id: true, companyName: true, reliabilityScore: true },
      });
      if (!trader) return;

      const delta = event === "REJECTION" ? -5 : event === "DELIVERY_FAILURE" ? -8 : +1;
      const before = trader.reliabilityScore ?? 100;
      const after = Math.max(0, Math.min(100, before + delta));
      if (after === before) return;

      await this.prisma.traderProfile.update({
        where: { id: traderId },
        data: {
          reliabilityScore: after,
          ...(event === "REJECTION" ? { totalRejections: { increment: 1 } } : {}),
          ...(event === "DELIVERY_FAILURE" ? { totalDeliveryFailures: { increment: 1 } } : {}),
        },
      });

      const { reliabilityMin } = await this.getSupplierGatingContext();

      // Escalating penalties: warning at 60, auto-exclusion below the configured minimum
      if (before >= 60 && after < 60) {
        emitNotificationCreated(await this.prisma.notification.create({
          data: {
            traderId,
            type: "SYSTEM_ALERT",
            title: "تنبيه: انخفاض مؤشر الاعتمادية",
            message: `مؤشر اعتماديتك انخفض إلى ${Math.round(after)}/100 بسبب الرفض أو فشل التسليم المتكرر. استمرار الانخفاض هيقلل ترتيبك في إسناد الطلبات وقد يوقفه.`,
            metadata: { reliabilityScore: after },
          },
        }));
      }

      if (before >= reliabilityMin && after < reliabilityMin) {
        emitNotificationCreated(await this.prisma.notification.create({
          data: {
            traderId,
            type: "SYSTEM_ALERT",
            title: "تم إيقاف الإسناد التلقائي لحسابك",
            message: `مؤشر اعتماديتك (${Math.round(after)}/100) نزل تحت الحد الأدنى (${reliabilityMin}). راجع فريق المنصّة لإعادة التفعيل.`,
            metadata: { reliabilityScore: after },
          },
        }));
        const admins = await this.prisma.user.findMany({
          where: { role: "ADMIN", isActive: true },
          select: { id: true },
        });
        if (admins.length) {
          await this.prisma.notification.createMany({
            data: admins.map((a) => ({
              userId: a.id,
              type: "SYSTEM_ALERT" as any,
              title: "مورّد خرج من الإسناد التلقائي",
              message: `المورّد «${trader.companyName}» نزلت اعتماديته إلى ${Math.round(after)}/100 (تحت الحد ${reliabilityMin}) وتم استبعاده من الإسناد التلقائي.`,
              metadata: { traderId, reliabilityScore: after },
            })),
          });
        }
      }
    } catch (error) {
      this.logger.error(
        `applyReliabilityEvent(${event}) failed for trader ${traderId}: ${(error as Error).message}`
      );
    }
  }

  /**
   * Customer-fault delivery failure: increment the customer's counter and
   * escalate WARNING → BLOCKED at the configured thresholds. Transitions are
   * event-driven (only evaluated when a new failure lands), so an admin trust
   * reset is not immediately re-derived away. Admins are notified on every
   * escalation; a BLOCKED customer can no longer place orders.
   */
  private async applyCustomerTrustEvent(userId: string): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, failedDeliveries: true, trustStatus: true },
      });
      if (!user) return;

      const thresholds = await getNumericSettings(this.prisma, [
        POLICY_KEYS.CUSTOMER_FAILED_WARNING_THRESHOLD,
        POLICY_KEYS.CUSTOMER_FAILED_BLOCK_THRESHOLD,
      ]);
      const warnAt = thresholds[POLICY_KEYS.CUSTOMER_FAILED_WARNING_THRESHOLD];
      const blockAt = thresholds[POLICY_KEYS.CUSTOMER_FAILED_BLOCK_THRESHOLD];

      const failed = (user.failedDeliveries ?? 0) + 1;
      let trustStatus = user.trustStatus as string;
      let justBlocked = false;
      let justWarned = false;

      if (trustStatus !== "BLOCKED" && blockAt > 0 && failed >= blockAt) {
        trustStatus = "BLOCKED";
        justBlocked = true;
      } else if (trustStatus === "NORMAL" && warnAt > 0 && failed >= warnAt) {
        trustStatus = "WARNING";
        justWarned = true;
      }

      await this.prisma.user.update({
        where: { id: userId },
        data: {
          failedDeliveries: failed,
          trustStatus: trustStatus as any,
          ...(justBlocked ? { blockedAt: new Date() } : {}),
        },
      });

      if (justBlocked || justWarned) {
        const admins = await this.prisma.user.findMany({
          where: { role: "ADMIN", isActive: true },
          select: { id: true },
        });
        if (admins.length) {
          await this.prisma.notification.createMany({
            data: admins.map((a) => ({
              userId: a.id,
              type: "SYSTEM_ALERT" as any,
              title: justBlocked ? "تم حظر عميل تلقائياً" : "تحذير: عميل متكرر فشل التوصيل",
              message: justBlocked
                ? `العميل «${user.name}» (${user.email}) اتحظر تلقائياً بعد ${failed} مرات فشل توصيل بسببه (مش بيرد / رافض الاستلام). راجع تاريخه من لوحة العملاء.`
                : `العميل «${user.name}» (${user.email}) فشل توصيل ${failed} طلبات بسببه. لو اتكررت هيتحظر تلقائياً.`,
              metadata: { customerId: userId, failedDeliveries: failed, trustStatus },
            })),
          });
        }
      }

      this.logger.log(
        `Customer trust event for user ${userId}: failedDeliveries=${failed}, trustStatus=${trustStatus}`
      );
    } catch (error) {
      this.logger.error(
        `applyCustomerTrustEvent failed for user ${userId}: ${(error as Error).message}`
      );
    }
  }

  private async findTraderWithMostAvailability(
    orderItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>,
    excludeTraderIds: string[] = []
  ): Promise<{
    traderId: string;
    itemIds: string[];
    orderItemIds: string[];
    itemCount: number;
    avgScore: number;
    combinedScore: number;
  } | null> {
    if (orderItems.length === 0) {
      return null;
    }

    // Get assignment strategy weights from system settings
    // Priority: Availability (70%) then Price/Quality (30%)
    // الأولوية: التوفر (70%) ثم السعر/الجودة (30%)
    const availabilityWeightSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "assignment_availability_weight" },
    });
    const qualityWeightSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "assignment_quality_weight" },
    });

    const weightCount = availabilityWeightSetting ? parseFloat(availabilityWeightSetting.value) : 0.7;
    const weightQuality = qualityWeightSetting ? parseFloat(qualityWeightSetting.value) : 0.3;

    // Build item quantities map
    const itemQuantities = new Map<string, number>();
    const itemToOrderItemMap = new Map<string, string[]>(); // itemId -> orderItemIds

    for (const orderItem of orderItems) {
      if (!orderItem.itemId) continue;

      const currentQty = itemQuantities.get(orderItem.itemId) || 0;
      itemQuantities.set(orderItem.itemId, currentQty + orderItem.quantity);

      if (!itemToOrderItemMap.has(orderItem.itemId)) {
        itemToOrderItemMap.set(orderItem.itemId, []);
      }
      itemToOrderItemMap.get(orderItem.itemId)!.push(orderItem.id);
    }

    const itemIds = Array.from(itemQuantities.keys());

    if (itemIds.length === 0) {
      return null;
    }

    // Get all listings for these items
    const rawListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplierId: excludeTraderIds.length > 0 ? { notIn: excludeTraderIds } : undefined,
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: true,
      },
    });

    // Apply business gates (credit limit, reliability, staleness)
    const gatingCtx = await this.getSupplierGatingContext();
    const allListings = this.filterAndScoreListings(rawListings, gatingCtx);

    // Group listings by trader
    const traderListingsMap = new Map<string, Array<{ itemId: string; listing: any; quantity: number }>>();

    for (const listing of allListings) {
      if (!listing.supplier) continue;

      const quantity = itemQuantities.get(listing.itemId) || 0;
      if (listing.stock < quantity) continue; // Skip if insufficient stock

      if (!traderListingsMap.has(listing.supplierId)) {
        traderListingsMap.set(listing.supplierId, []);
      }

      traderListingsMap.get(listing.supplierId)!.push({
        itemId: listing.itemId,
        listing,
        quantity,
      });
    }

    // Calculate scores for each trader
    const traderScores: Array<{
      traderId: string;
      itemIds: string[];
      orderItemIds: string[];
      itemCount: number;
      avgScore: number;
      combinedScore: number;
    }> = [];

    for (const [traderId, listings] of traderListingsMap.entries()) {
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const fulfilledItemIds = itemIds.filter((id) => traderItemIds.has(id));

      if (fulfilledItemIds.length === 0) continue;

      // Calculate average effective score (supplierScore × reliability × staleness) for fulfilled items
      const avgScore =
        listings.reduce((sum, l) => sum + (l.listing.effectiveScore ?? l.listing.supplierScore ?? 0), 0) / listings.length;

      // Calculate combined score
      const combinedScore = fulfilledItemIds.length * weightCount + avgScore * weightQuality;

      // Collect all orderItemIds for these items
      const orderItemIds: string[] = [];
      for (const itemId of fulfilledItemIds) {
        const oids = itemToOrderItemMap.get(itemId) || [];
        orderItemIds.push(...oids);
      }

      traderScores.push({
        traderId,
        itemIds: fulfilledItemIds,
        orderItemIds,
        itemCount: fulfilledItemIds.length,
        avgScore,
        combinedScore,
      });
    }

    if (traderScores.length === 0) {
      return null;
    }

    // Sort by combined score (desc) and return the best
    traderScores.sort((a, b) => b.combinedScore - a.combinedScore);
    return traderScores[0];
  }

  /**
   * Find best trader for each item using best_per_item strategy
   * Groups items by trader to create minimal SubOrders
   * Returns array of { traderId, orderItemIds, itemCount, avgScore }
   */
  private async findTradersForItemsUsingBestPerItem(
    orderItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>,
    excludeTraderIds: string[] = []
  ): Promise<Array<{
    traderId: string;
    orderItemIds: string[];
    itemIds: string[];
    itemCount: number;
    avgScore: number;
  }>> {
    if (orderItems.length === 0) {
      return [];
    }

    // For each item, find the best trader (highest supplierScore)
    const itemTraderMap = new Map<string, string>(); // itemId -> bestTraderId
    const itemOrderItemMap = new Map<string, string[]>(); // itemId -> orderItemIds

    // Build itemId to orderItemIds map
    for (const orderItem of orderItems) {
      if (!orderItem.itemId) continue;

      if (!itemOrderItemMap.has(orderItem.itemId)) {
        itemOrderItemMap.set(orderItem.itemId, []);
      }
      itemOrderItemMap.get(orderItem.itemId)!.push(orderItem.id);
    }

    const itemIds = Array.from(itemOrderItemMap.keys());

    // Get all listings for these items
    const rawPerItemListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplierId: excludeTraderIds.length > 0 ? { notIn: excludeTraderIds } : undefined,
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: true,
      },
      orderBy: {
        supplierScore: "desc", // Get best scores first
      },
    });

    // Apply business gates (credit limit, reliability, staleness), re-rank by effective score
    const perItemCtx = await this.getSupplierGatingContext();
    const allListings = this.filterAndScoreListings(rawPerItemListings, perItemCtx).sort(
      (a, b) => (b.effectiveScore ?? 0) - (a.effectiveScore ?? 0)
    );

    // For each item, find the best trader (highest score with sufficient stock)
    for (const itemId of itemIds) {
      // Get required quantity for this item
      const requiredQty = orderItems
        .filter(oi => oi.itemId === itemId)
        .reduce((sum, oi) => sum + oi.quantity, 0);

      // Find best listing for this item with sufficient stock
      const bestListing = allListings.find(
        listing => listing.itemId === itemId && listing.stock >= requiredQty
      );

      if (bestListing) {
        itemTraderMap.set(itemId, bestListing.supplierId);
      }
    }

    // Group items by trader
    const traderItemsMap = new Map<string, string[]>(); // traderId -> itemIds
    const traderOrderItemsMap = new Map<string, string[]>(); // traderId -> orderItemIds

    for (const [itemId, traderId] of itemTraderMap.entries()) {
      if (!traderItemsMap.has(traderId)) {
        traderItemsMap.set(traderId, []);
        traderOrderItemsMap.set(traderId, []);
      }

      traderItemsMap.get(traderId)!.push(itemId);
      
      // Add all orderItemIds for this itemId
      const oids = itemOrderItemMap.get(itemId) || [];
      traderOrderItemsMap.get(traderId)!.push(...oids);
    }

    // Calculate avgScore for each trader
    const result: Array<{
      traderId: string;
      orderItemIds: string[];
      itemIds: string[];
      itemCount: number;
      avgScore: number;
    }> = [];

    for (const [traderId, itemIds] of traderItemsMap.entries()) {
      const orderItemIds = traderOrderItemsMap.get(traderId) || [];

      // Get listings for this trader to calculate avgScore
      const traderListings = allListings.filter(
        l => l.supplierId === traderId && itemIds.includes(l.itemId)
      );

      const avgScore = traderListings.length > 0
        ? traderListings.reduce((sum, l) => sum + (l.effectiveScore ?? l.supplierScore ?? 0), 0) / traderListings.length
        : 0;

      result.push({
        traderId,
        orderItemIds,
        itemIds,
        itemCount: itemIds.length,
        avgScore,
      });
    }

    // Sort by avgScore (desc) for priority assignment
    result.sort((a, b) => b.avgScore - a.avgScore);

    return result;
  }

  /**
   * Create optimal suborder groupings that minimize the number of suborders
   * Priority: Minimize suborder count (primary goal)
   * Secondary: Consider price (lower total cost is better)
   * Uses greedy algorithm: Start with trader who can fulfill most items, then repeat for remaining items
   */
  private async createOptimalSubOrdersGrouping(
    orderItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>,
    excludeTraderIds: string[] = []
  ): Promise<Array<{
    traderId: string;
    orderItemIds: string[];
    itemIds: string[];
    itemCount: number;
    totalPrice: Decimal;
    avgScore: number;
  }>> {
    if (orderItems.length === 0) {
      return [];
    }

    // Build item quantities map and item to orderItemIds map
    const itemQuantities = new Map<string, number>();
    const itemToOrderItemMap = new Map<string, string[]>(); // itemId -> orderItemIds
    const orderItemMap = new Map<string, { itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>();

    for (const orderItem of orderItems) {
      if (!orderItem.itemId) continue;
      orderItemMap.set(orderItem.id, orderItem);

      const currentQty = itemQuantities.get(orderItem.itemId) || 0;
      itemQuantities.set(orderItem.itemId, currentQty + orderItem.quantity);

      if (!itemToOrderItemMap.has(orderItem.itemId)) {
        itemToOrderItemMap.set(orderItem.itemId, []);
      }
      itemToOrderItemMap.get(orderItem.itemId)!.push(orderItem.id);
    }

    const itemIds = Array.from(itemQuantities.keys());
    if (itemIds.length === 0) {
      return [];
    }

    // Get all listings for these items
    const rawGroupingListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplierId: excludeTraderIds.length > 0 ? { notIn: excludeTraderIds } : undefined,
        supplier: {
          isActive: true,
          isVerified: true,
        },
      },
      include: {
        supplier: true,
      },
    });

    // Apply business gates (credit limit, reliability, staleness)
    const groupingCtx = await this.getSupplierGatingContext();
    const allListings = this.filterAndScoreListings(rawGroupingListings, groupingCtx);

    // Build trader-item availability map: traderId -> Set of itemIds they can fulfill
    const traderItemMap = new Map<string, Set<string>>();
    const traderListingMap = new Map<string, Map<string, any>>(); // traderId -> (itemId -> listing)

    for (const listing of allListings) {
      if (!listing.supplier) continue;

      const quantity = itemQuantities.get(listing.itemId) || 0;
      if (listing.stock < quantity) continue; // Skip if insufficient stock

      if (!traderItemMap.has(listing.supplierId)) {
        traderItemMap.set(listing.supplierId, new Set());
        traderListingMap.set(listing.supplierId, new Map());
      }

      traderItemMap.get(listing.supplierId)!.add(listing.itemId);
      traderListingMap.get(listing.supplierId)!.set(listing.itemId, listing);
    }

    // Greedy algorithm: repeatedly select trader who can fulfill most remaining items
    const remainingItems = new Set(itemIds);
    const result: Array<{
      traderId: string;
      orderItemIds: string[];
      itemIds: string[];
      itemCount: number;
      totalPrice: Decimal;
      avgScore: number;
    }> = [];

    while (remainingItems.size > 0) {
      let bestTraderId: string | null = null;
      let bestItemCount = 0;
      let bestTotalPrice: Decimal | null = null;
      let bestItemIds: string[] = [];

      // Find trader who can fulfill the most remaining items
      for (const [traderId, availableItems] of traderItemMap.entries()) {
        const fulfilledItems = Array.from(availableItems).filter(itemId => remainingItems.has(itemId));
        const fulfilledCount = fulfilledItems.length;

        if (fulfilledCount === 0) continue;

        // Calculate total price for these items from this trader
        const listings = traderListingMap.get(traderId)!;
        let totalPrice = toDecimal(0);
        for (const itemId of fulfilledItems) {
          const listing = listings.get(itemId);
          if (listing) {
            const quantity = itemQuantities.get(itemId) || 0;
            totalPrice = totalPrice.plus(toDecimal(listing.supplierPrice).times(quantity));
          }
        }

        // Select trader with most items, or if tie, lower price
        if (
          fulfilledCount > bestItemCount ||
          (fulfilledCount === bestItemCount && (bestTotalPrice === null || totalPrice.lt(bestTotalPrice)))
        ) {
          bestTraderId = traderId;
          bestItemCount = fulfilledCount;
          bestTotalPrice = totalPrice;
          bestItemIds = fulfilledItems;
        }
      }

      if (!bestTraderId || bestItemIds.length === 0) {
        // No trader can fulfill remaining items
        this.logger.warn(`Cannot fulfill all items. Remaining items: ${Array.from(remainingItems).join(", ")}`);
        break;
      }

      // Collect all orderItemIds for these items
      const orderItemIds: string[] = [];
      for (const itemId of bestItemIds) {
        const oids = itemToOrderItemMap.get(itemId) || [];
        orderItemIds.push(...oids);
      }

      // Calculate average score for this trader
      const listings = traderListingMap.get(bestTraderId)!;
      const traderListings = Array.from(listings.values());
      const avgScore = traderListings.length > 0
        ? traderListings.reduce((sum, l) => sum + (l.effectiveScore ?? l.supplierScore ?? 0), 0) / traderListings.length
        : 0;

      result.push({
        traderId: bestTraderId,
        orderItemIds,
        itemIds: bestItemIds,
        itemCount: bestItemIds.length,
        totalPrice: bestTotalPrice,
        avgScore,
      });

      // Remove fulfilled items from remaining items
      for (const itemId of bestItemIds) {
        remainingItems.delete(itemId);
      }
    }

    return result;
  }

  /**
   * Handle rejection using most availability strategy - create new SubOrder with subset
   */
  private async handleRejectionWithMostAvailabilityStrategy(
    rejectedSubOrderId: string,
    rejectedTraderId: string,
    orderId: string
  ): Promise<void> {
    // Check assignment mode at the start of the function
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    // Get all rejected traders for this order (from all REJECTED SubOrders)
    // Query all REJECTED SubOrders and their assignment history
    const rejectedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.REJECTED,
      },
      include: {
        assignmentHistory: {
          where: {
            status: "REJECTED",
          },
          select: { traderId: true },
        },
      },
    });

    // Also get rejected assignments directly from SubOrderAssignment table
    // First get all REJECTED SubOrders for this order, then get their assignments
    const rejectedSubOrderIds = rejectedSubOrders.map(so => so.id);
    const rejectedAssignments = rejectedSubOrderIds.length > 0 ? await this.prisma.subOrderAssignment.findMany({
      where: {
        subOrderId: {
          in: rejectedSubOrderIds,
        },
        status: "REJECTED",
      },
      select: { traderId: true },
    }) : [];

    // Collect all rejected trader IDs (including the one who just rejected)
    const rejectedTraderIds = new Set<string>([rejectedTraderId]);
    
    // Add from SubOrder assignment history
    for (const subOrder of rejectedSubOrders) {
      for (const assignment of subOrder.assignmentHistory) {
        if (assignment.traderId) {
          rejectedTraderIds.add(assignment.traderId);
        }
      }
    }
    
    // Add from direct SubOrderAssignment query
    for (const assignment of rejectedAssignments) {
      if (assignment.traderId) {
        rejectedTraderIds.add(assignment.traderId);
      }
    }

    this.logger.log(
      `Processing rejection for SubOrder ${rejectedSubOrderId}. Excluding ${rejectedTraderIds.size} rejected trader(s) from future assignments: ${Array.from(rejectedTraderIds).join(", ")}`
    );

    // CRITICAL: Delete SubOrderItems from all REJECTED SubOrders before creating new ones
    // This is required because orderItemId has a unique constraint - each orderItemId can only be in one SubOrderItem at a time
    if (rejectedSubOrderIds.length > 0) {
      const deletedItems = await this.prisma.subOrderItem.deleteMany({
        where: {
          subOrderId: {
            in: rejectedSubOrderIds,
          },
        },
      });
      
      this.logger.log(
        `Deleted ${deletedItems.count} SubOrderItems from ${rejectedSubOrderIds.length} REJECTED SubOrder(s) to allow reassignment`
      );
    }

    // Recursively process unassigned items
    await this.processUnassignedItemsAfterRejection(orderId, Array.from(rejectedTraderIds), assignmentMode);
  }

  /**
   * Recursively process unassigned items after a rejection, creating SubOrders for remaining traders
   */
  private async processUnassignedItemsAfterRejection(
    orderId: string,
    excludedTraderIds: string[],
    assignmentMode: string
  ): Promise<void> {
    // Get all unassigned items from the order (items from REJECTED SubOrders are considered unassigned)
    const unassignedItems = await this.getUnassignedOrderItems(orderId);

    // Debug: Get all SubOrders to see what's happening
    const allSubOrders = await this.prisma.subOrder.findMany({
      where: { orderId },
      include: {
        subOrderItems: {
          select: { orderItemId: true },
        },
      },
    });
    
    this.logger.log(
      `[DEBUG] Order ${orderId} has ${allSubOrders.length} total SubOrders: ${allSubOrders.map(so => `${so.id} (${so.status})`).join(", ")}`
    );
    
    const acceptedSubOrdersCount = allSubOrders.filter(so => so.status === SubOrderStatus.ASSIGNED || so.status === SubOrderStatus.ACCEPTED).length;
    const rejectedSubOrdersCount = allSubOrders.filter(so => so.status === SubOrderStatus.REJECTED).length;
    this.logger.log(
      `[DEBUG] Order ${orderId} has ${acceptedSubOrdersCount} ACCEPTED SubOrders and ${rejectedSubOrdersCount} REJECTED SubOrders`
    );

    this.logger.log(
      `Checking unassigned items for order ${orderId}. Found ${unassignedItems.length} unassigned items. Excluding traders: ${excludedTraderIds.join(", ")}`
    );
    
    if (unassignedItems.length > 0) {
      this.logger.log(
        `[DEBUG] Unassigned items: ${unassignedItems.map(item => `Item ${item.id} (Qty: ${item.quantity})`).join(", ")}`
      );
    }

    if (unassignedItems.length === 0) {
      this.logger.warn(
        `All items for order ${orderId} are already assigned. This might be incorrect if there are REJECTED SubOrders.`
      );
      return;
    }

    this.logger.log(
      `Processing ${unassignedItems.length} unassigned items for order ${orderId} (excluding ${excludedTraderIds.length} rejected trader(s): ${excludedTraderIds.join(", ")})`
    );

    // Get assignment strategy to determine how to process unassigned items
    const assignmentStrategySetting = await this.prisma.systemSetting.findUnique({
      where: { key: "assignment_strategy" },
    });
    const assignmentStrategy = assignmentStrategySetting?.value || "best_per_item";

    // For hybrid strategy, use best_per_item for remaining items after rejection
    if (assignmentStrategy === "hybrid") {
      this.logger.log(
        `Using best_per_item strategy for ${unassignedItems.length} unassigned items after rejection (hybrid mode)`
      );
      await this.processUnassignedItemsUsingBestPerItem(orderId, unassignedItems, excludedTraderIds, assignmentMode);
      return;
    }

    // For most_availability strategy, find trader with most availability for unassigned items (excluding rejected traders)
    const bestTrader = await this.findTraderWithMostAvailability(unassignedItems, excludedTraderIds);

    if (!bestTrader) {
      this.logger.warn(
        `No trader found for ${unassignedItems.length} unassigned items in order ${orderId} after excluding ${excludedTraderIds.length} rejected trader(s). Creating SubOrder without trader assignment for manual assignment.`
      );
      // Even if no trader found, create SubOrder in CONFIRMED status for manual assignment
      // حتى لو لم نجد تاجر، ننشئ SubOrder في حالة CONFIRMED للتعيين اليدوي
      await this.createSubOrderForUnassignedItemsWithoutTrader(orderId, unassignedItems);
      return;
    }

    this.logger.log(
      `Found best trader ${bestTrader.traderId} for ${bestTrader.orderItemIds.length} items (item count: ${bestTrader.itemCount}, avg score: ${bestTrader.avgScore.toFixed(2)}, combined score: ${bestTrader.combinedScore.toFixed(2)})`
    );

    // Get order for pricing calculations
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          where: {
            id: { in: bestTrader.orderItemIds },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check if there are any ACCEPTED SubOrders
    const acceptedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.ACCEPTED,
      },
    });

    // Calculate totals for the new SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

    for (const orderItem of order.orderItems) {
      if (!bestTrader.orderItemIds.includes(orderItem.id)) continue;
      if (!orderItem.itemId) continue;

      total = total.plus(toDecimal(orderItem.subtotal));

      // Get internal price from listing
      if (!itemTraderMap.has(orderItem.itemId)) {
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: orderItem.itemId,
            supplierId: bestTrader.traderId,
            status: "ACTIVE",
          },
        });

        if (listing) {
          itemTraderMap.set(orderItem.itemId, {
            internalPrice: toDecimal(listing.supplierPrice),
          });
        }
      }

      const traderInfo = itemTraderMap.get(orderItem.itemId);
      if (traderInfo) {
        internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
        adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
      }
    }

    // Create new SubOrder with items the trader can fulfill
    this.logger.log(
      `[DEBUG] About to create SubOrder for order ${orderId} with ${bestTrader.orderItemIds.length} items. Total: ${round2(total).toNumber()}, Internal: ${round2(internalPrice).toNumber()}, Margin: ${round2(adminMargin).toNumber()}`
    );
    
    try {
      const newSubOrderData: any = {
        orderId,
        traderId: null,
        status: SubOrderStatus.CONFIRMED,
        total: round2(total).toNumber(),
        internalPrice: round2(internalPrice).toNumber(),
        adminMargin: round2(adminMargin).toNumber(),
        subOrderItems: {
          create: bestTrader.orderItemIds.map((orderItemId) => ({
            orderItemId,
          })),
        },
      };

      const newSubOrder = await this.prisma.subOrder.create({
        data: newSubOrderData,
      });

      this.logger.log(
        `✅ Successfully created new SubOrder ${newSubOrder.id} for order ${orderId} with ${bestTrader.orderItemIds.length} unassigned items (trader: ${bestTrader.traderId})`
      );

      // Only assign automatically if mode is automatic
      if (assignmentMode === "automatic") {
        // Assign immediately in automatic mode
        this.logger.log(
          `[DEBUG] Assignment mode is automatic, assigning SubOrder ${newSubOrder.id} to trader ${bestTrader.traderId}`
        );
        await this.assignSubOrderToTrader(newSubOrder.id, bestTrader.traderId, "automatic");
        this.logger.log(
          `✅ Automatically assigned SubOrder ${newSubOrder.id} to trader ${bestTrader.traderId} (automatic mode)`
        );
      } else {
        // In manual mode, leave SubOrder in CONFIRMED status for admin to assign manually
        this.logger.log(
          `SubOrder ${newSubOrder.id} created in CONFIRMED status. Waiting for manual assignment (manual mode)`
        );
      }

      // Recursively process any remaining unassigned items
      this.logger.log(
        `[DEBUG] Recursively processing remaining unassigned items for order ${orderId}`
      );
      await this.processUnassignedItemsAfterRejection(orderId, excludedTraderIds, assignmentMode);
    } catch (error) {
      this.logger.error(
        `❌ Failed to create SubOrder for order ${orderId} with trader ${bestTrader.traderId}:`,
        error
      );
      if (error instanceof Error) {
        this.logger.error(`Error message: ${error.message}`);
        this.logger.error(`Error stack: ${error.stack}`);
      }
      throw error; // Re-throw to be caught by the caller
    }
  }

  /**
   * Create SubOrder for unassigned items without trader assignment (for manual assignment)
   * ينشئ طلب فرعي للمنتجات غير المعينة بدون تاجر (للتعيين اليدوي)
   */
  private async createSubOrderForUnassignedItemsWithoutTrader(
    orderId: string,
    unassignedItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>
  ): Promise<void> {
    this.logger.log(
      `Creating SubOrder for ${unassignedItems.length} unassigned items without trader assignment (manual assignment required)`
    );

    // Get order for pricing calculations
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          where: {
            id: { in: unassignedItems.map(item => item.id) },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check if there are any ACCEPTED SubOrders
    const acceptedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.ACCEPTED,
      },
    });

    // Calculate totals for the new SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    for (const orderItem of order.orderItems) {
      total = total.plus(toDecimal(orderItem.subtotal));
      // For unassigned items without trader, we can't calculate internal price
      // We'll set it to 0 and admin can update it later
      adminMargin = adminMargin.plus(toDecimal(orderItem.subtotal)); // Full amount as margin for now
    }

    // Create SubOrder without trader assignment
    try {
      const newSubOrderData: any = {
        orderId,
        traderId: null, // No trader assigned
        status: SubOrderStatus.CONFIRMED, // CONFIRMED status for manual assignment
        total: round2(total).toNumber(),
        internalPrice: round2(internalPrice).toNumber(),
        adminMargin: round2(adminMargin).toNumber(),
        subOrderItems: {
          create: unassignedItems.map((item) => ({
            orderItemId: item.id,
          })),
        },
      };

      const newSubOrder = await this.prisma.subOrder.create({
        data: newSubOrderData,
      });

      this.logger.log(
        `✅ Created SubOrder ${newSubOrder.id} for order ${orderId} with ${unassignedItems.length} unassigned items (no trader assigned - manual assignment required)`
      );
    } catch (error) {
      this.logger.error(
        `❌ Failed to create SubOrder for order ${orderId} without trader:`,
        error
      );
      if (error instanceof Error) {
        this.logger.error(`Error message: ${error.message}`);
        this.logger.error(`Error stack: ${error.stack}`);
      }
      throw error;
    }
  }

  /**
   * Process unassigned items after rejection using best_per_item strategy (for hybrid mode)
   */
  private async processUnassignedItemsUsingBestPerItem(
    orderId: string,
    unassignedItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>,
    excludedTraderIds: string[],
    assignmentMode: string
  ): Promise<void> {
    this.logger.log(
      `Processing ${unassignedItems.length} unassigned items using best_per_item strategy (excluding ${excludedTraderIds.length} rejected traders)`
    );

    // Get best traders for items using best_per_item strategy (excluding rejected traders)
    const traderGroups = await this.findTradersForItemsUsingBestPerItem(unassignedItems, excludedTraderIds);

    if (traderGroups.length === 0) {
      this.logger.warn(
        `No traders found for ${unassignedItems.length} unassigned items in order ${orderId} after excluding ${excludedTraderIds.length} rejected trader(s). Creating SubOrder without trader assignment for manual assignment.`
      );
      
      // Even if no trader found, create SubOrder in CONFIRMED status for manual assignment
      // حتى لو لم نجد تاجر، ننشئ SubOrder في حالة CONFIRMED للتعيين اليدوي
      await this.createSubOrderForUnassignedItemsWithoutTrader(orderId, unassignedItems);
      return;
    }

    this.logger.log(
      `Found ${traderGroups.length} trader group(s) for unassigned items: ${traderGroups.map(g => `Trader ${g.traderId} (${g.itemCount} items, avg score: ${g.avgScore.toFixed(2)})`).join(", ")}`
    );

    // Get order for pricing calculations
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check if there are any ACCEPTED SubOrders
    const acceptedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.ACCEPTED,
      },
    });

    // Process only the first trader group (best quality)
    // After acceptance, we'll recursively process remaining items
    const traderGroup = traderGroups[0];
    const { traderId, orderItemIds, itemCount, avgScore } = traderGroup;

    // Calculate totals for this SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

    for (const orderItem of order.orderItems) {
      if (!orderItemIds.includes(orderItem.id)) continue;
      if (!orderItem.itemId) continue;

      total = total.plus(toDecimal(orderItem.subtotal));

      // Get internal price from listing
      if (!itemTraderMap.has(orderItem.itemId)) {
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: orderItem.itemId,
            supplierId: traderId,
            status: "ACTIVE",
          },
        });

        if (listing) {
          itemTraderMap.set(orderItem.itemId, {
            internalPrice: toDecimal(listing.supplierPrice),
          });
        }
      }

      const traderInfo = itemTraderMap.get(orderItem.itemId);
      if (traderInfo) {
        internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
        adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
      }
    }

    // Create SubOrder
    try {
      const newSubOrderData: any = {
        orderId,
        traderId: null,
        status: SubOrderStatus.CONFIRMED,
        total: round2(total).toNumber(),
        internalPrice: round2(internalPrice).toNumber(),
        adminMargin: round2(adminMargin).toNumber(),
        subOrderItems: {
          create: orderItemIds.map((orderItemId) => ({
            orderItemId,
          })),
        },
      };

      const newSubOrder = await this.prisma.subOrder.create({
        data: newSubOrderData,
      });

      this.logger.log(
        `✅ Created new SubOrder ${newSubOrder.id} for order ${orderId} with ${orderItemIds.length} items (trader: ${traderId}, avg score: ${avgScore.toFixed(2)}) after rejection`
      );

      // Only assign automatically if mode is automatic
      if (assignmentMode === "automatic") {
        await this.assignSubOrderToTrader(newSubOrder.id, traderId, "automatic");
        this.logger.log(
          `✅ Automatically assigned SubOrder ${newSubOrder.id} to trader ${traderId} (automatic mode)`
        );
      } else {
        this.logger.log(
          `SubOrder ${newSubOrder.id} created in CONFIRMED status. Waiting for manual assignment (manual mode)`
        );
      }

      // Recursively process any remaining unassigned items
      const stillUnassignedItems = await this.getUnassignedOrderItems(orderId);
      if (stillUnassignedItems.length > 0) {
        this.logger.log(
          `[DEBUG] Recursively processing ${stillUnassignedItems.length} remaining unassigned items for order ${orderId}`
        );
        await this.processUnassignedItemsUsingBestPerItem(orderId, stillUnassignedItems, excludedTraderIds, assignmentMode);
      }
    } catch (error) {
      this.logger.error(
        `❌ Failed to create SubOrder for order ${orderId} with trader ${traderId}:`,
        error
      );
      if (error instanceof Error) {
        this.logger.error(`Error message: ${error.message}`);
        this.logger.error(`Error stack: ${error.stack}`);
      }
      throw error;
    }
  }

  /**
   * Assign remaining items after a SubOrder is accepted
   */
  private async assignRemainingItems(orderId: string): Promise<void> {
    const assignmentStrategySetting = await this.prisma.systemSetting.findUnique({
      where: { key: "assignment_strategy" },
    });
    const assignmentStrategy = assignmentStrategySetting?.value || "best_per_item";

    // Only use most_availability or hybrid strategy
    if (assignmentStrategy !== "most_availability" && assignmentStrategy !== "hybrid") {
      return;
    }

    const unassignedItems = await this.getUnassignedOrderItems(orderId);

    if (unassignedItems.length === 0) {
      this.logger.log(`All items for order ${orderId} are already assigned`);
      return;
    }

    this.logger.log(`Assigning remaining ${unassignedItems.length} items for order ${orderId} using ${assignmentStrategy} strategy`);

    // For hybrid strategy, use best_per_item for remaining items
    // For most_availability, continue with most_availability
    if (assignmentStrategy === "hybrid") {
      // Use best_per_item strategy for remaining items
      await this.assignRemainingItemsUsingBestPerItem(orderId, unassignedItems);
      return;
    }

    // Most availability strategy - find trader with most availability for remaining items
    const bestTrader = await this.findTraderWithMostAvailability(unassignedItems);

    if (!bestTrader) {
      this.logger.warn(`No trader found for remaining items in order ${orderId}`);
      return;
    }

    // Get order for pricing calculations
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          where: {
            id: { in: bestTrader.orderItemIds },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check if there are any ACCEPTED SubOrders
    const acceptedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.ACCEPTED,
      },
    });

    // Calculate totals for the new SubOrder
    let total = toDecimal(0);
    let internalPrice = toDecimal(0);
    let adminMargin = toDecimal(0);

    const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

    for (const orderItem of order.orderItems) {
      if (!bestTrader.orderItemIds.includes(orderItem.id)) continue;
      if (!orderItem.itemId) continue;

      total = total.plus(toDecimal(orderItem.subtotal));

      // Get internal price from listing
      if (!itemTraderMap.has(orderItem.itemId)) {
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: orderItem.itemId,
            supplierId: bestTrader.traderId,
            status: "ACTIVE",
          },
        });

        if (listing) {
          itemTraderMap.set(orderItem.itemId, {
            internalPrice: toDecimal(listing.supplierPrice),
          });
        }
      }

      const traderInfo = itemTraderMap.get(orderItem.itemId);
      if (traderInfo) {
        internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
        adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
      }
    }

    // Create new SubOrder
    const subOrderData: any = {
      orderId,
      traderId: null, // Will be assigned immediately
      status: SubOrderStatus.CONFIRMED,
      total: round2(total).toNumber(),
      internalPrice: round2(internalPrice).toNumber(),
      adminMargin: round2(adminMargin).toNumber(),
      subOrderItems: {
        create: bestTrader.orderItemIds.map((orderItemId) => ({
          orderItemId,
        })),
      },
    };

    const subOrder = await this.prisma.subOrder.create({
      data: subOrderData,
    });

    this.logger.log(
      `Created SubOrder ${subOrder.id} for order ${orderId} with ${bestTrader.orderItemIds.length} remaining items (trader: ${bestTrader.traderId})`
    );

    // Check assignment mode - only assign automatically if mode is automatic
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    if (assignmentMode === "automatic") {
      // Assign immediately in automatic mode
      await this.assignSubOrderToTrader(subOrder.id, bestTrader.traderId, "automatic");
      this.logger.log(
        `Automatically assigned SubOrder ${subOrder.id} to trader ${bestTrader.traderId} (automatic mode)`
      );
    } else {
      // In manual mode, leave SubOrder in CONFIRMED status for admin to assign manually
      this.logger.log(
        `SubOrder ${subOrder.id} created in CONFIRMED status. Waiting for manual assignment (manual mode)`
      );
    }

    // Recursively assign any remaining items (will respect assignment mode)
    await this.assignRemainingItems(orderId);
  }

  /**
   * Assign remaining items using best_per_item strategy (for hybrid mode)
   * Creates SubOrders for each trader-item grouping sequentially
   */
  private async assignRemainingItemsUsingBestPerItem(
    orderId: string,
    unassignedItems: Array<{ id: string; itemId: string | null; quantity: number; price: DecimalLike; subtotal: DecimalLike }>
  ): Promise<void> {
    this.logger.log(`Using best_per_item strategy for ${unassignedItems.length} remaining items in order ${orderId}`);

    // Get best traders for items using best_per_item strategy
    const traderGroups = await this.findTradersForItemsUsingBestPerItem(unassignedItems);

    if (traderGroups.length === 0) {
      this.logger.warn(`No traders found for remaining items in order ${orderId} using best_per_item strategy`);
      return;
    }

    this.logger.log(
      `Found ${traderGroups.length} trader group(s) for remaining items: ${traderGroups.map(g => `Trader ${g.traderId} (${g.itemCount} items, avg score: ${g.avgScore.toFixed(2)})`).join(", ")}`
    );

    // Get order for pricing calculations
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check assignment mode
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    // Check if there are any ACCEPTED SubOrders
    const acceptedSubOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.ACCEPTED,
      },
    });

    // Create SubOrders for each trader group (sequentially, starting with best quality)
    for (let i = 0; i < traderGroups.length; i++) {
      const traderGroup = traderGroups[i];
      const { traderId, orderItemIds, itemCount, avgScore } = traderGroup;

      // Calculate totals for this SubOrder
      let total = toDecimal(0);
      let internalPrice = toDecimal(0);
      let adminMargin = toDecimal(0);

      const itemTraderMap = new Map<string, { internalPrice: Decimal }>();

      for (const orderItem of order.orderItems) {
        if (!orderItemIds.includes(orderItem.id)) continue;
        if (!orderItem.itemId) continue;

        total = total.plus(toDecimal(orderItem.subtotal));

        // Get internal price from listing
        if (!itemTraderMap.has(orderItem.itemId)) {
          const listing = await this.prisma.supplierListing.findFirst({
            where: {
              itemId: orderItem.itemId,
              supplierId: traderId,
              status: "ACTIVE",
            },
          });

          if (listing) {
            itemTraderMap.set(orderItem.itemId, {
              internalPrice: toDecimal(listing.supplierPrice),
            });
          }
        }

        const traderInfo = itemTraderMap.get(orderItem.itemId);
        if (traderInfo) {
          internalPrice = internalPrice.plus(traderInfo.internalPrice.times(orderItem.quantity));
          adminMargin = adminMargin.plus(toDecimal(orderItem.price).minus(traderInfo.internalPrice).times(orderItem.quantity));
        }
      }


      // Create SubOrder
      const subOrderData: any = {
        orderId,
        traderId: null,
        status: SubOrderStatus.CONFIRMED,
        total: round2(total).toNumber(),
        internalPrice: round2(internalPrice).toNumber(),
        adminMargin: round2(adminMargin).toNumber(),
        subOrderItems: {
          create: orderItemIds.map((orderItemId) => ({
            orderItemId,
          })),
        },
      };

      const subOrder = await this.prisma.subOrder.create({
        data: subOrderData,
      });

      this.logger.log(
        `Created SubOrder ${subOrder.id} for order ${orderId} with ${orderItemIds.length} items (trader: ${traderId}, avg score: ${avgScore.toFixed(2)}) [${i + 1}/${traderGroups.length}]`
      );

      // Only assign the first SubOrder automatically in automatic mode
      // Others remain CONFIRMED for sequential assignment
      if (i === 0 && assignmentMode === "automatic") {
        await this.assignSubOrderToTrader(subOrder.id, traderId, "automatic");
        this.logger.log(
          `Automatically assigned SubOrder ${subOrder.id} to trader ${traderId} (automatic mode) [1/${traderGroups.length}]`
        );
        // Note: Remaining SubOrders will be assigned after this one is accepted
        // via acceptSubOrder -> assignRemainingItems
      } else {
        this.logger.log(
          `SubOrder ${subOrder.id} created in CONFIRMED status. ${assignmentMode === "automatic" ? "Waiting for previous SubOrder acceptance" : "Waiting for manual assignment"} [${i + 1}/${traderGroups.length}]`
        );
      }

      // Only assign first SubOrder immediately, others will be assigned sequentially
      if (i === 0) {
        break;
      }
    }
  }

  /**
   * Update main Order status based on SubOrder statuses
   * Updates Order status automatically when SubOrder status changes
   * تحديث حالة الطلب الرئيسي بناءً على حالة الطلبات الفرعية
   */
  private async updateOrderStatusBasedOnSubOrders(orderId: string): Promise<void> {
    try {
      // Get all SubOrders for this order
      const subOrders = await this.prisma.subOrder.findMany({
        where: { orderId },
        select: { status: true },
      });

      if (subOrders.length === 0) {
        this.logger.warn(`No SubOrders found for order ${orderId}`);
        return;
      }

      // Get current order status and order items
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { 
          status: true, 
          orderNumber: true,
          orderItems: {
            include: {
              subOrderItem: {
                include: {
                  subOrder: true,
                },
              },
            },
          },
        },
      });

      if (!order) {
        this.logger.warn(`Order ${orderId} not found`);
        return;
      }

      // Count SubOrders by status
      const statusCounts = {
        PENDING: 0,
        CONFIRMED: 0,
        ASSIGNED: 0,
        ACCEPTED: 0, // DEPRECATED: kept for backward compatibility
        SHIPPED: 0,
        DELIVERED: 0,
        DELIVERY_FAILED: 0,
        RE_SCHEDULED: 0,
        CASH_RECEIVED: 0, // DEPRECATED: kept for backward compatibility
        REJECTED: 0,
        CANCELLED: 0,
      };

      for (const subOrder of subOrders) {
        statusCounts[subOrder.status as keyof typeof statusCounts]++;
      }

      const totalSubOrders = subOrders.length;
      const activeSubOrders = totalSubOrders - statusCounts.REJECTED - statusCounts.CANCELLED;


      // Check if there are any unassigned items (items with no active SubOrder)
      const hasUnassignedItems = order.orderItems.some((orderItem: any) => {
        if (!orderItem.subOrderItem) {
          return true; // No SubOrder assigned yet
        }
        // Check if current SubOrder is rejected or cancelled
        const subOrderStatus = orderItem.subOrderItem.subOrder.status;
        // Only a trader's rejection frees items for reassignment. A cancelled
        // sub-order is final: counting it here left an order whose every part
        // was cancelled sitting in CONFIRMED with nothing left to do.
        return subOrderStatus === SubOrderStatus.REJECTED;
      });

      // Decision rules live in deriveOrderStatus (unit-tested); this method
      // only gathers the inputs and persists the result.
      const newOrderStatus = deriveOrderStatus({
        current: order.status,
        subOrderStatuses: subOrders.map((so) => so.status),
        hasUnassignedItems,
      });

      if (newOrderStatus === OrderStatus.CANCELLED && order.status !== OrderStatus.CANCELLED) {
        this.logger.warn(
          `[WORKFLOW] Order ${orderId}: All SubOrders rejected/cancelled and no items to reassign. Cancelling order.`
        );
      }

      // Only update if status changed
      if (newOrderStatus !== order.status) {
        await this.prisma.order.update({
          where: { id: orderId },
          data: {
            status: newOrderStatus,
            // Money held for an order nobody can fulfil goes back to the
            // wallet: the retry cron (orders/wallet-refund.ts) credits it
            // exactly once, or just clears the flag when nothing is held.
            ...(newOrderStatus === OrderStatus.CANCELLED ? { walletRefundPending: true } : {}),
          },
        });

        this.logger.log(
          `Order ${orderId} status updated from ${order.status} to ${newOrderStatus} based on SubOrder statuses (${totalSubOrders} total, ${activeSubOrders} active)`
        );

        // Notify customer about order status change
        try {
          const orderWithUser = await this.prisma.order.findUnique({
            where: { id: orderId },
            select: { userId: true, orderNumber: true },
          });

          if (orderWithUser) {
            await this.notificationsService.notifyOrderStatusChanged(
              orderId,
              orderWithUser.orderNumber,
              newOrderStatus,
              orderWithUser.userId,
              undefined
            );

            // Log activity
            await this.activityLogsService.logOrderStatusChanged(
              orderId,
              undefined,
              orderWithUser.orderNumber,
              order.status,
              newOrderStatus
            );
          }
        } catch (error) {
          this.logger.error(`Failed to send order status change notification or log activity:`, error);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to update order status for order ${orderId}:`, error);
      // Don't throw - this is a background update, shouldn't fail the main operation
    }
  }
}

