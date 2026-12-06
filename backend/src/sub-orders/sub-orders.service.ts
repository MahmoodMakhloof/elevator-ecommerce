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
import { lockedUnitCost } from "../orders/priced-supplier";
import { SupplierSelector } from "../supplier-selection/supplier-selector";
import {
  NEEDS_SOURCING_LABEL,
  SELECTION_REASON_LABELS,
  SKIP_REASON_LABELS,
  SelectionLine,
  SelectionReason,
  isSelectionReason,
} from "../supplier-selection/supplier-selection";
import { track } from '../analytics/track';

/** An order item as a supplier-selection line (unit price = the cost ceiling). */
export function selectionLineOf(oi: {
  id: string;
  itemId: string | null;
  quantity: number;
  price?: unknown;
  pricedSupplierId?: string | null;
  pricedSupplierPrice?: unknown;
  reservedSupplierId?: string | null;
}): SelectionLine {
  const price = Number((oi.price as any)?.toString?.() ?? oi.price);
  return {
    lineId: oi.id,
    itemId: oi.itemId as string,
    quantity: oi.quantity,
    pricedSupplierId: oi.pricedSupplierId ?? null,
    pricedSupplierPrice: oi.pricedSupplierPrice ?? null,
    ceiling: Number.isFinite(price) && price > 0 ? price : null,
    reservedSupplierId: oi.reservedSupplierId ?? null,
  };
}

/**
 * Admin-facing "why this supplier" for a sub-order loaded with its
 * assignmentHistory: the latest live assignment's selectionReason, or
 * needs-sourcing when it waits for a trader.
 */
export function selectionSummaryOf(subOrder: {
  traderId?: string | null;
  status?: string;
  assignmentHistory?: Array<{ traderId: string; status: string; selectionReason?: string | null; selectionNote?: string | null }>;
}): { reason: SelectionReason | null; label: { ar: string; en: string } | null; note: string | null; needsSourcing: boolean } {
  if (!subOrder.traderId) {
    const waiting = subOrder.status === "CONFIRMED";
    return { reason: null, label: waiting ? { ...NEEDS_SOURCING_LABEL } : null, note: null, needsSourcing: waiting };
  }
  const live = (subOrder.assignmentHistory ?? []).find(
    (a) => a.traderId === subOrder.traderId && (a.status === "ACCEPTED" || a.status === "PENDING")
  );
  const reason = isSelectionReason(live?.selectionReason) ? live!.selectionReason as SelectionReason : null;
  return { reason, label: reason ? SELECTION_REASON_LABELS[reason] : null, note: live?.selectionNote ?? null, needsSourcing: false };
}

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
   * Split an order into sub-orders, one per supplier chosen by the ONE
   * supplier selection (supplier-selection/, docs/SUPPLIER_SELECTION.md):
   * checkout's persisted decision or the priced supplier first, then the one
   * fallback (next cheapest eligible supplier). Lines nobody eligible can take
   * wait together on one unassigned "needs sourcing" sub-order, which an admin
   * assigns (audited manual override) or assignParkedSubOrders retries.
   * Idempotent: does nothing once the order has sub-orders.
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

    const orderItems: any[] = order.orderItems as any[];
    if (orderItems.length === 0) {
      this.logger.warn(`No items found for order ${orderId}`);
      return this.getFulfillmentSummary(orderId);
    }

    const selection = await this.selector.select(
      orderItems.filter((oi) => oi.itemId).map((oi) => selectionLineOf(oi)),
      { destinationSectionId: (order as any).destinationSectionId ?? null }
    );
    const decisionOf = new Map(selection.decisions.map((d) => [d.lineId, d]));

    const created: Array<{ id: string; traderId: string; reason: SelectionReason }> = [];
    for (const group of selection.groups) {
      let total = toDecimal(0);
      let internalPrice = toDecimal(0);
      let adminMargin = toDecimal(0);
      for (const oi of orderItems) {
        if (!group.lineIds.includes(oi.id)) continue;
        const unit = toDecimal(decisionOf.get(oi.id)?.unitCost ?? 0);
        total = total.plus(toDecimal(oi.subtotal));
        internalPrice = internalPrice.plus(unit.times(oi.quantity));
        adminMargin = adminMargin.plus(toDecimal(oi.price).minus(unit).times(oi.quantity));
      }
      const subOrder = await this.prisma.subOrder.create({
        data: {
          orderId,
          traderId: null, // set by assignSubOrderToTrader just below
          status: SubOrderStatus.CONFIRMED,
          total: round2(total).toNumber(),
          internalPrice: round2(internalPrice).toNumber(),
          adminMargin: round2(adminMargin).toNumber(),
          // Checkout estimate for this shipment (shown until the real fee is set).
          deliveryFeeEstimate: estimateForShipment((order as any).shippingEstimateDetail, {
            traderId: group.supplierId,
            itemIds: group.itemIds,
          }),
          subOrderItems: {
            create: group.lineIds.map((orderItemId) => ({ orderItemId })),
          },
        } as any,
      });
      created.push({ id: subOrder.id, traderId: group.supplierId, reason: group.reason });
      this.logger.log(
        `Created SubOrder ${subOrder.id} for order ${orderId} | Items: ${group.lineIds.length} | Total: ${round2(total).toNumber()} | Supplier: ${group.supplierId} (${group.reason})`
      );
    }

    // Needs sourcing: lines no eligible supplier can take (and any line whose
    // product is gone) wait on ONE unassigned sub-order. Before, these lines
    // were parked only when NO line had a supplier; otherwise they were left
    // out of every sub-order.
    const unsourced = orderItems.filter((oi) => !oi.itemId || decisionOf.get(oi.id)?.needsSourcing);
    if (unsourced.length > 0) {
      const parkedTotal = unsourced.reduce((sum: Decimal, oi: any) => sum.plus(toDecimal(oi.subtotal)), toDecimal(0));
      await this.prisma.subOrder.create({
        data: {
          orderId,
          traderId: null,
          status: SubOrderStatus.CONFIRMED,
          total: round2(parkedTotal).toNumber(),
          subOrderItems: {
            create: unsourced.map((oi: any) => ({ orderItemId: oi.id })),
          },
        },
      });
      this.logger.warn(
        `Order ${orderId}: ${unsourced.length} line(s) need sourcing (no eligible supplier); parked on an unassigned sub-order`
      );
    }

    // Manual mode (order_assignment_mode = manual): the sub-orders are grouped
    // by the selector's recommendation but wait for an admin to assign them.
    if (!(await this.isAutomaticAssignment())) {
      this.logger.log(`Order ${orderId}: manual assignment mode, ${created.length} sub-order(s) wait for an admin`);
      return this.getFulfillmentSummary(orderId);
    }

    for (const { id, traderId, reason } of created) {
      try {
        await this.assignSubOrderToTrader(id, traderId, "automatic", undefined, undefined, { reason: reason === "MANUAL" ? "FALLBACK" : reason });
      } catch (error) {
        // Stays CONFIRMED without a trader: assignParkedSubOrders retries it.
        this.logger.error(`Failed to assign SubOrder ${id} to trader ${traderId}:`, error);
      }
    }

    return this.getFulfillmentSummary(orderId);
  }

  /** The one supplier selector (docs/SUPPLIER_SELECTION.md). */
  private get selector(): SupplierSelector {
    if (!this._selector) this._selector = new SupplierSelector(this.prisma as any);
    return this._selector;
  }
  private _selector?: SupplierSelector;

  /** order_assignment_mode: "automatic" (default) or "manual". A failed read means automatic. */
  private async isAutomaticAssignment(client: { systemSetting: { findUnique: (a: any) => Promise<any> } } = this.prisma): Promise<boolean> {
    try {
      const row = await client.systemSetting.findUnique({ where: { key: "order_assignment_mode" } });
      return (row?.value || "automatic") !== "manual";
    } catch {
      return true;
    }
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
   * Retry sub-orders waiting for a trader (needs sourcing, or whose automatic
   * assignment failed). Only assigns when ONE eligible supplier can take the
   * whole sub-order (supplier selection, group form); anything else stays
   * for an admin. Off in manual assignment mode.
   */
  async assignParkedSubOrders(): Promise<{ found: number; assigned: number }> {
    if (!(await this.isAutomaticAssignment())) {
      return { found: 0, assigned: 0 };
    }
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
      include: {
        order: { select: { destinationSectionId: true } },
        subOrderItems: { include: { orderItem: true } },
      },
      take: 50,
    });

    let assigned = 0;
    for (const subOrder of parked) {
      const items = subOrder.subOrderItems.map((soi) => soi.orderItem);
      if (items.length === 0 || items.some((oi) => !oi.itemId)) continue;
      try {
        const [best] = await this.selector.rankForGroup(items.map((oi) => selectionLineOf(oi)), {
          destinationSectionId: (subOrder as any).order?.destinationSectionId ?? null,
        });
        if (!best || !best.eligible) continue;
        await this.assignSubOrderToTrader(subOrder.id, best.supplierId, "automatic", undefined, undefined, { reason: best.reason });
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
        message: `سحبت الإدارة الطلب ${withdrawn.orderNumber} منك. السبب: ${reason}. لا تجهّز الشحنة، وقد أُعيد المخزون إلى رصيدك.`,
        link: `/dashboard/sub-orders/${subOrderId}`,
        metadata: { subOrderId, orderId: withdrawn.orderId },
      });
    } catch (error) {
      this.logger.error(`Post-withdrawal follow-up failed for SubOrder ${subOrderId}:`, error);
    }
  }

  /** Statuses in which the supplier may still say «تعذّر التوفير» (nothing has left their hands). */
  private static readonly CANNOT_SOURCE_STATUSES: SubOrderStatus[] = [SubOrderStatus.ASSIGNED, SubOrderStatus.ACCEPTED];

  /**
   * «تعذّر التوفير»: the assigned supplier cannot source the sub-order. In one
   * transaction the stock returns to them, the sub-order waits for a supplier
   * again and the history row records REJECTED with the reason. Then the one
   * supplier selector re-sources it, excluding everyone who already turned it
   * down: the next eligible supplier gets it (automatic mode), otherwise it
   * joins the needs-sourcing queue (ops inbox «طلبات فرعية تحتاج توفير مورّد»).
   * Admins always hear about it; the customer only when it is delayed (queue),
   * and never the supplier's name. No reliability penalty: an honest early
   * «can't» is better than a late failure.
   */
  async cannotSource(subOrderId: string, traderId: string, actorUserId: string, reason: string) {
    const text = reason?.trim();
    if (!text) throw new BadRequestException("Reason is required");
    const withdrawn = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
      const current = await tx.subOrder.findUnique({ where: { id: subOrderId }, select: { traderId: true, status: true } });
      if (!current) throw new NotFoundException("SubOrder not found");
      if (current.traderId !== traderId) throw new ForbiddenException("SubOrder is not assigned to you");
      if (!SubOrdersService.CANNOT_SOURCE_STATUSES.includes(current.status)) {
        throw new BadRequestException(`Cannot report «unable to source» on a ${current.status} sub-order`);
      }
      const w = await this.withdrawAssignmentInTx(tx, subOrderId, text);
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: { rejectedAt: new Date(), rejectionCount: { increment: 1 }, rejectionReason: text },
      });
      const row = await tx.subOrderAssignment.findFirst({
        where: { subOrderId, traderId, status: "CANCELLED" },
        orderBy: { assignedAt: "desc" },
        select: { id: true },
      });
      if (row) await tx.subOrderAssignment.update({ where: { id: row.id }, data: { status: "REJECTED" } });
      return w;
    });
    await this.cancelShippingInvoiceSafely(subOrderId);

    const outcome = await this.resourceAfterRefusal(subOrderId);

    try {
      await this.activityLogsService.create({
        userId: actorUserId,
        traderId,
        type: ActivityType.SYSTEM_EVENT,
        entityType: "subOrder",
        entityId: subOrderId,
        action: "cannot_source",
        description: `SubOrder ${subOrderId}: supplier ${traderId} could not source it (${outcome.reassignedTo ? `re-sourced to ${outcome.reassignedTo}` : "needs sourcing"})`,
        metadata: { orderId: withdrawn.orderId, reason: text, reassignedTo: outcome.reassignedTo },
      });
      await this.notificationsService.create({
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: outcome.reassignedTo ? "أُعيد إسناد طلب فرعي تعذّر توفيره" : "طلب فرعي يحتاج توفير مورّد",
        message: outcome.reassignedTo
          ? `أبلغ المورد بتعذّر توفير جزء من الطلب ${withdrawn.orderNumber} (السبب: ${text})، وأُسند تلقائيًا إلى مورد آخر.`
          : `أبلغ المورد بتعذّر توفير جزء من الطلب ${withdrawn.orderNumber} (السبب: ${text})، ولا يوجد مورد مؤهّل آخر. يحتاج إسنادًا يدويًا.`,
        link: `/dashboard/orders/${withdrawn.orderId}`,
        metadata: { subOrderId, orderId: withdrawn.orderId, reason: text, needsSourcing: !outcome.reassignedTo },
      });
      await this.notificationsService.create({
        traderId,
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: "سُجّل تعذّر التوفير",
        message: `سجّلنا تعذّر توفيرك لجزء من الطلب ${withdrawn.orderNumber}، وأُعيد المخزون إلى رصيدك. لا تجهّز الشحنة.`,
        link: `/dashboard/sub-orders/${subOrderId}`,
        metadata: { subOrderId, orderId: withdrawn.orderId, audience: "work" },
      });
      if (!outcome.reassignedTo && outcome.customerId) {
        await this.notificationsService.create({
          userId: outcome.customerId,
          type: NotificationType.ORDER_STATUS_CHANGED,
          title: "نعمل على توفير جزء من طلبك",
          message: `نعمل على توفير جزء من طلبك رقم ${withdrawn.orderNumber} من مورد آخر، وقد يتأخر تجهيزه قليلًا. سنبلغك فور شحنه.`,
          link: `/orders/${withdrawn.orderId}`,
          metadata: { orderId: withdrawn.orderId, subOrderId },
        });
      }
    } catch (error) {
      this.logger.error(`Follow-up of «cannot source» on SubOrder ${subOrderId} failed:`, error);
    }
    try {
      await this.updateOrderStatusBasedOnSubOrders(withdrawn.orderId);
    } catch (error) {
      this.logger.error(`Order status refresh failed after «cannot source» on ${subOrderId}:`, error);
    }
    return { subOrderId, reassigned: !!outcome.reassignedTo, needsSourcing: !outcome.reassignedTo };
  }

  /**
   * Next eligible supplier for a sub-order that came back, excluding every
   * supplier who refused, could not source it or had it withdrawn. Only in
   * automatic assignment mode; null leaves it in the needs-sourcing queue.
   */
  private async resourceAfterRefusal(subOrderId: string): Promise<{ reassignedTo: string | null; customerId: string | null }> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: { select: { destinationSectionId: true, userId: true } },
        subOrderItems: { include: { orderItem: true } },
        assignmentHistory: { select: { traderId: true, status: true } },
      },
    });
    const customerId = (subOrder as any)?.order?.userId ?? null;
    if (!subOrder || subOrder.traderId) return { reassignedTo: subOrder?.traderId ?? null, customerId };
    try {
      if (!(await this.isAutomaticAssignment())) return { reassignedTo: null, customerId };
      const items = subOrder.subOrderItems.map((soi) => soi.orderItem);
      if (!items.length || items.some((oi) => !oi.itemId)) return { reassignedTo: null, customerId };
      const exclude = [...new Set(subOrder.assignmentHistory.filter((a) => a.status !== "PENDING").map((a) => a.traderId))];
      const [best] = await this.selector.rankForGroup(items.map((oi) => selectionLineOf(oi)), {
        destinationSectionId: (subOrder as any).order?.destinationSectionId ?? null,
        excludeSupplierIds: exclude,
      });
      if (!best || !best.eligible || exclude.includes(best.supplierId)) return { reassignedTo: null, customerId };
      await this.assignSubOrderToTrader(subOrderId, best.supplierId, "automatic", undefined, undefined, { reason: best.reason });
      return { reassignedTo: best.supplierId, customerId };
    } catch (error) {
      this.logger.warn(`Re-sourcing SubOrder ${subOrderId} failed, it waits for an admin: ${(error as Error).message}`);
      return { reassignedTo: null, customerId };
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
      await this.assignSubOrderToTrader(subOrderId, newTraderId, "manual", adminId, tx, { note: reason });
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
          message: `ألغت الإدارة جزءًا من الطلب ${cancelled.order.orderNumber}. السبب: ${trimmed}. لا تجهّز الشحنة، وقد أُعيد المخزون إلى رصيدك.`,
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
   * Assign an order's CONFIRMED, unassigned sub-orders with the supplier
   * selection (group form: one eligible supplier for the whole sub-order).
   * Used after payment confirmation and by the legacy assignment-timeout cron.
   * Suppliers that already timed out on or rejected a sub-order are excluded
   * for it. Does nothing in manual assignment mode. When `tx` is supplied,
   * reads and assignments run on that transaction client.
   */
  async assignConfirmedSubOrders(
    orderId: string,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const prisma = tx ?? this.prisma;
    if (!(await this.isAutomaticAssignment(prisma as any))) {
      this.logger.log(`Order ${orderId}: manual assignment mode, confirmed sub-orders wait for an admin`);
      return;
    }

    const confirmedSubOrders = await prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.CONFIRMED,
        traderId: null,
      },
      include: {
        order: { select: { destinationSectionId: true } },
        subOrderItems: { include: { orderItem: true } },
        assignmentHistory: { where: { status: { in: ["TIMEOUT", "REJECTED"] } }, select: { traderId: true } },
      },
    });

    for (const subOrder of confirmedSubOrders as any[]) {
      const items = (subOrder.subOrderItems ?? []).map((soi: any) => soi.orderItem);
      if (items.length === 0 || items.some((oi: any) => !oi.itemId)) continue;
      const ranked = await this.selector.rankForGroup(
        items.map((oi: any) => selectionLineOf(oi)),
        {
          destinationSectionId: subOrder.order?.destinationSectionId ?? null,
          excludeSupplierIds: (subOrder.assignmentHistory ?? []).map((a: any) => a.traderId),
        },
        prisma as any
      );
      const best = ranked[0];
      if (best?.eligible) {
        await this.assignSubOrderToTrader(subOrder.id, best.supplierId, "automatic", undefined, tx, { reason: best.reason });
      } else {
        this.logger.warn(`No eligible supplier for SubOrder ${subOrder.id}: needs sourcing (admin assigns)`);
      }
    }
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
    tx?: Prisma.TransactionClient,
    selection: { reason?: Exclude<SelectionReason, "MANUAL">; note?: string } = {}
  ): Promise<void> {
    const prisma = tx ?? this.prisma;
    // Why this supplier (docs/SUPPLIER_SELECTION.md): the selector's reason, or
    // MANUAL for an admin's explicit override (with the admin's note).
    const selectionReason: SelectionReason | null = mode === "manual" ? "MANUAL" : selection.reason ?? null;
    const selectionNote = mode === "manual" ? selection.note?.trim() || null : null;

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
          selectionReason,
          selectionNote,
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
        description: `SubOrder ${subOrderId} assigned to trader ${traderId} (${mode}${selectionReason ? `, ${selectionReason}` : ""})`,
        metadata: { orderId: subOrder.orderId, traderId, mode, selectionReason, selectionNote },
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
   * Candidates for an admin's manual (re)assignment, in the order the supplier
   * selection ranks them (docs/SUPPLIER_SELECTION.md). Each row says why it
   * ranks there: `selectionReason` (PRICED/FALLBACK), `recommended` (what
   * automatic assignment would pick), and `skips` (soft gates it fails —
   * coverage, reliability, credit limit — which the admin may override).
   * Suppliers without the stock or not active/verified are not listed.
   */
  async getAvailableTradersForSubOrder(subOrderId: string): Promise<any[]> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: { select: { destinationSectionId: true } },
        subOrderItems: { include: { orderItem: true } },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    const items = subOrder.subOrderItems.map((soi) => soi.orderItem).filter((oi) => oi.itemId);
    if (items.length === 0) return [];
    // The current holder's own stock is already decremented for this
    // sub-order; it is listed (isCurrent) only for context.
    const ranked = await this.selector.rankForGroup(items.map((oi) => selectionLineOf(oi)), {
      destinationSectionId: (subOrder as any).order?.destinationSectionId ?? null,
    });
    const listed = ranked.filter((g) => !g.skips.includes("NO_STOCK") && !g.skips.includes("INACTIVE"));
    const traders = await this.prisma.traderProfile.findMany({
      where: { id: { in: listed.map((g) => g.supplierId) } },
      select: { id: true, companyName: true, user: { select: { id: true, name: true, email: true } } },
    });
    const traderOf = new Map(traders.map((t) => [t.id, t]));
    const r2 = (v: number) => Math.round(v * 100) / 100;

    return listed.map((g, index) => ({
      id: g.supplierId,
      user: traderOf.get(g.supplierId)?.user,
      companyName: traderOf.get(g.supplierId)?.companyName ?? g.companyName,
      avgScore: r2(g.effectiveScore),
      canFulfill: true,
      isCurrent: subOrder.traderId === g.supplierId,
      // What this trader would be paid (lockedUnitCost for the priced
      // supplier) and what that leaves the platform; assignSubOrderToTrader
      // refuses a negative margin.
      traderCost: r2(g.totalCost),
      platformMargin: r2(Number(subOrder.total) - g.totalCost),
      rank: index + 1,
      recommended: index === 0 && g.eligible,
      eligible: g.eligible,
      selectionReason: g.reason,
      reasonLabel: SELECTION_REASON_LABELS[g.reason],
      skips: g.skips.map((code) => ({ code, ...SKIP_REASON_LABELS[code] })),
    }));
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
      return { ...subOrder, selection: selectionSummaryOf(subOrder as any) };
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
      : subOrders.map((so) => ({ ...so, selection: selectionSummaryOf(so as any) }));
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
   * Reliability threshold (and the other gating settings) for reliability
   * events. Supplier choice itself reads them through SupplierSelector.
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

