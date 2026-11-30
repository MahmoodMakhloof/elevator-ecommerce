import { SAFE_USER_SELECT } from "../common/safe-user.select";
import { Injectable, BadRequestException, NotFoundException, ForbiddenException, ConflictException, Logger, Optional } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { labelParam, msg, notificationI18n } from '../notifications/notification-i18n';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus, ProjectQuoteStatus } from '@prisma/client';
import { CommissionService } from '../commissions/commission.service';
import { DeliveryNotesService } from '../delivery-notes/delivery-notes.service';
import { SettingsService } from '../settings/settings.service';
import { escapeHtml } from '../common/html.util';
import { paymentMethodLabelAr } from '../common/payment-method-label';
import { computeSupplierView } from '../sub-orders/supplier-view.util';
import {
  renderInvoiceShell,
  formatEGP,
  formatInvoiceDate,
} from '../common/invoice-template';
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
  gt,
} from '../common/money.util';

/**
 * Valid status transitions for ProjectOrders
 * Maps current status to array of allowed next statuses
 * 
 * State Machine:
 * PENDING → CONFIRMED → SHIPPED → DELIVERED (terminal)
 *        ↓          ↓         ↓
 *        └──────────┴─────────┴→ CANCELLED (terminal)
 * 
 * Note: PROCESSING status exists in schema but is not used in this flow
 * Traders can confirm orders (PENDING → CONFIRMED) to accept them
 */
const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'], // Legacy support
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [], // Terminal state - no transitions allowed
  CANCELLED: [], // Terminal state - no transitions allowed
  // Derived for marketplace Orders only; a project order never enters it.
  DELIVERY_FAILED: [],
};

/**
 * Supplier-side money for a project order, with the same semantics as a
 * sub-order's supplierView: owed = their own item prices; collect = the
 * customer's total unless the order was prepaid. Project orders carry no
 * deposit, and an unset payment method is settled in cash on delivery.
 */
function projectOrderSupplierView(projectOrder: any, supplierTotal: Decimal) {
  const view = computeSupplierView({
    subOrder: {
      total: toDecimal(projectOrder.total ?? 0).minus(projectOrder.shippingCost ?? 0),
      shippingCost: projectOrder.shippingCost ?? 0,
      internalPrice: supplierTotal,
    },
    order: {
      total: projectOrder.total,
      paymentMethod: projectOrder.paymentMethod ?? 'CASH_ON_DELIVERY',
      paymentStatus: projectOrder.paymentStatus,
      // ProjectOrder carries no deposit fields at all (schema has none) —
      // always null, same as today; the COD default above is unaffected.
      depositPercent: null,
      depositStatus: null,
    },
  });
  return {
    amountOwedToSupplier: view.amountOwedToSupplier,
    amountToCollectFromCustomer: view.amountToCollectFromCustomer,
  };
}

@Injectable()
export class ProjectOrdersService {
  private readonly logger = new Logger(ProjectOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly settingsService: SettingsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  /** Tell the customer their project order moved; never blocks the change. */
  private async notifyCustomerOfStatus(projectOrder: { id: string; orderNumber: string; userId: string; projectId: string }, status: OrderStatus, reason?: string) {
    if (!this.notificationsService) return;
    const titles: Partial<Record<OrderStatus, string>> = {
      CONFIRMED: 'تم تأكيد طلب المشروع',
      SHIPPED: 'تم شحن طلب المشروع',
      DELIVERED: 'تم تسليم طلب المشروع',
      CANCELLED: 'تم إلغاء طلب المشروع',
    };
    try {
      await this.notificationsService.create({
        userId: projectOrder.userId,
        type: 'ORDER_STATUS_CHANGED',
        title: titles[status] ?? 'تحديث حالة طلب المشروع',
        message: `تم تحديث حالة طلب المشروع ${projectOrder.orderNumber} إلى ${status}${reason ? ` — ${reason}` : ''}`,
        link: `/projects/${projectOrder.projectId}`,
        metadata: {
          projectOrderId: projectOrder.id,
          projectId: projectOrder.projectId,
          status,
          // Arabic shows the raw status code (as stored); other languages a label.
          ...notificationI18n('projectOrder.title', 'projectOrder.body', {
            title: msg(titles[status] ? `projectOrder.status.${status}` : 'projectOrder.status.UPDATED'),
            orderNumber: projectOrder.orderNumber,
            statusCode: status,
            status: labelParam('orderStatus', status),
            reasonSuffix: reason ? ` — ${reason}` : '',
          }),
        },
      });
    } catch (error) {
      this.logger.error(`Failed to notify customer about project order ${projectOrder.orderNumber}: ${(error as Error).message}`);
    }
  }

  /**
   * Get project order details with authorization check
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns Project order with full details
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   */
  async getProjectOrderDetails(projectOrderId: string, traderId: string) {
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        commissionRecords: {
          select: {
            id: true,
            margin: true,
            status: true,
            accruedAt: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 1,
        },
        deliveryNote: {
          select: {
            id: true,
            deliveryNoteNumber: true,
            status: true,
            deliveredAt: true,
          },
        },
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // Authorization check: trader can only access their own orders
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException('You are not authorized to access this project order');
    }

    // Ensure backward compatibility by providing default values for new fields
    return this.normalizeProjectOrderResponse(projectOrder);
  }

  /**
   * Normalize project order response to ensure backward compatibility
   * Provides default values for nullable fields added in status management feature
   * 
   * This method ensures that:
   * - All new status tracking fields (shippedAt, deliveredAt, etc.) default to null
   * - Commission fields have appropriate defaults (false for boolean, null for numbers)
   * - Related records (commissionRecord, deliveryNote) are explicitly null if not present
   * - Existing ProjectOrders without these fields can be queried without errors
   * 
   * @param projectOrder - Raw project order from database
   * @returns Normalized project order with default values for all new fields
   * @private
   */
  private normalizeProjectOrderResponse(projectOrder: any) {
    // Every caller of this is a trader route: the supplier sees their own
    // prices (items are stored at supplier price) and what to collect, never
    // the marked-up customer total, the platform's commission or its rate.
    const supplierTotal = round2(
      (projectOrder.items ?? []).reduce(
        (acc, item) => acc.plus(toDecimal(item.unitPrice ?? 0).mul(item.quantity)),
        toDecimal(0)
      )
    );
    const supplierView = projectOrderSupplierView(projectOrder, supplierTotal);

    const {
      total: _customerTotal,
      commissionAmount: _commissionAmount,
      commissionRate: _commissionRate,
      commissionRecords,
      user,
      ...rest
    } = projectOrder;
    const latestRecord = commissionRecords?.[0];

    return {
      ...rest,
      // The supplier's total for this order (Σ supplier unit price × qty).
      total: toNumber(supplierTotal),
      supplierTotal: toNumber(supplierTotal),
      items: (projectOrder.items ?? []).map((item: any) => ({
        ...item,
        supplierPrice: toNumber(toDecimal(item.unitPrice ?? 0)),
        supplierSubtotal: toNumber(round2(toDecimal(item.unitPrice ?? 0).mul(item.quantity))),
      })),
      user: user ? { id: user.id, name: user.name, phone: user.phone } : user,
      supplierView,
      // Status tracking fields - provide null as default (already nullable in schema)
      shippedAt: projectOrder.shippedAt ?? null,
      deliveredAt: projectOrder.deliveredAt ?? null,
      deliveryFailedAt: projectOrder.deliveryFailedAt ?? null,
      deliveryFailureReason: projectOrder.deliveryFailureReason ?? null,
      cancellationReason: projectOrder.cancellationReason ?? null,
      commissionAccrued: projectOrder.commissionAccrued ?? false,

      // Ensure related records are null if not present; no margin on them.
      commissionRecord: latestRecord
        ? { id: latestRecord.id, status: latestRecord.status, accruedAt: latestRecord.accruedAt ?? null }
        : null,
      deliveryNote: projectOrder.deliveryNote ?? null,
    };
  }

  /**
   * Validate if a status transition is allowed
   * 
   * @param currentStatus - Current order status
   * @param newStatus - Target status to transition to
   * @returns true if transition is valid, false otherwise
   * 
   * @example
   * validateStatusTransition('CONFIRMED', 'SHIPPED') // returns true
   * validateStatusTransition('DELIVERED', 'SHIPPED') // returns false
   */
  validateStatusTransition(
    currentStatus: OrderStatus,
    newStatus: OrderStatus,
  ): boolean {
    // Get allowed transitions for current status
    const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus] || [];
    
    // Check if new status is in the allowed list
    return allowedTransitions.includes(newStatus);
  }

  /**
   * Check if a status is a terminal state (no further transitions allowed)
   * 
   * @param status - Status to check
   * @returns true if status is terminal (DELIVERED or CANCELLED)
   */
  isTerminalState(status: OrderStatus): boolean {
    return status === 'DELIVERED' || status === 'CANCELLED';
  }

  /**
   * Get allowed next statuses for a given current status
   * 
   * @param currentStatus - Current order status
   * @returns Array of allowed next statuses
   */
  getAllowedNextStatuses(currentStatus: OrderStatus): OrderStatus[] {
    return VALID_STATUS_TRANSITIONS[currentStatus] || [];
  }

  /**
   * Validate status transition and throw exception if invalid
   * 
   * @param currentStatus - Current order status
   * @param newStatus - Target status to transition to
   * @throws BadRequestException if transition is invalid
   */
  private validateStatusTransitionOrThrow(
    currentStatus: OrderStatus,
    newStatus: OrderStatus,
  ): void {
    if (!this.validateStatusTransition(currentStatus, newStatus)) {
      const allowedStatuses = this.getAllowedNextStatuses(currentStatus);
      
      if (this.isTerminalState(currentStatus)) {
        throw new BadRequestException(
          `Cannot change status from ${currentStatus}. This is a terminal state and cannot be modified.`
        );
      }
      
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${newStatus}. ` +
        `Allowed transitions: ${allowedStatuses.length > 0 ? allowedStatuses.join(', ') : 'none'}`
      );
    }
  }

  /**
   * Update project order status with validation and side effects
   * 
   * @param projectOrderId - Project order ID
   * @param newStatus - Target status
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   * @throws BadRequestException if status transition is invalid
   * 
   * Side effects:
   * - SHIPPED: Creates delivery note, sets shippedAt timestamp
   * - DELIVERED: Sets deliveredAt timestamp, triggers commission accrual
   * - CANCELLED: Sets cancellationReason (if provided)
   */
  async updateStatus(
    projectOrderId: string,
    newStatus: OrderStatus,
    traderId: string,
    cancellationReason?: string,
    extraUpdate: Record<string, any> = {},
  ) {
    // 1. Get project order with authorization check
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
        trader: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // 2. Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException(
        'You are not authorized to update this project order'
      );
    }

    // 3. Validate status transition
    this.validateStatusTransitionOrThrow(projectOrder.status, newStatus);

    // 4. Prepare update data based on new status
    const updateData: any = {
      ...extraUpdate,
      status: newStatus,
    };

    // Set appropriate timestamp based on status
    if (newStatus === OrderStatus.SHIPPED) {
      updateData.shippedAt = new Date();
    } else if (newStatus === OrderStatus.DELIVERED) {
      updateData.deliveredAt = new Date();
    } else if (newStatus === OrderStatus.CANCELLED) {
      updateData.cancellationReason = cancellationReason || 'Cancelled by trader';
    }

    // 5. Update project order and reconcile stock atomically.
    //    - CONFIRMED: convert the checkout-style reservation into a real
    //      stock decrement (stock -= qty, reservedStock -= qty).
    //    - CANCELLED from PENDING: release the reservation (reservedStock -= qty).
    //    - CANCELLED from CONFIRMED/SHIPPED: restore already-decremented stock
    //      (stock += qty).
    const [updatedOrder] = await this.prisma.$transaction(async (tx) => {
      // Claim the transition from the status validated above. Every stock
      // movement below is keyed off that status, so a second request (double
      // submit, retry, or a cancel racing a delivery-failure report) that read
      // the same status must not run them again: it matches nothing here and
      // gets a 409 instead of restoring or consuming stock twice.
      const claimed = await tx.projectOrder.updateMany({
        where: { id: projectOrderId, status: projectOrder.status, traderId },
        data: { status: newStatus },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('The project order changed meanwhile — reload it and try again');
      }
      const updatedOrder = await tx.projectOrder.update({
        where: { id: projectOrderId },
        data: updateData,
        include: {
          items: {
            include: {
              item: true,
            },
          },
          user: { select: SAFE_USER_SELECT },
          trader: true,
          deliveryNote: true,
          commissionRecords: true,
        },
      });

      if (
        newStatus === OrderStatus.CONFIRMED &&
        projectOrder.status === OrderStatus.PENDING
      ) {
        for (const item of projectOrder.items) {
          if (!item.itemId) continue;
          const result = await tx.supplierListing.updateMany({
            where: {
              supplierId: projectOrder.traderId,
              itemId: item.itemId,
              stock: { gte: item.quantity },
              reservedStock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
              reservedStock: { decrement: item.quantity },
            },
          });
          if (result.count === 0) {
            throw new BadRequestException(
              `Insufficient reserved stock for item ${item.itemId} (concurrent update).`
            );
          }
        }
      }

      if (newStatus === OrderStatus.CANCELLED) {
        if (projectOrder.status === OrderStatus.PENDING) {
          for (const item of projectOrder.items) {
            if (!item.itemId) continue;
            await tx.supplierListing.updateMany({
              where: {
                supplierId: projectOrder.traderId,
                itemId: item.itemId,
                reservedStock: { gte: item.quantity },
              },
              data: {
                reservedStock: { decrement: item.quantity },
              },
            });
          }
        } else if (
          projectOrder.status === OrderStatus.CONFIRMED ||
          projectOrder.status === OrderStatus.SHIPPED
        ) {
          for (const item of projectOrder.items) {
            if (!item.itemId) continue;
            await tx.supplierListing.updateMany({
              where: {
                supplierId: projectOrder.traderId,
                itemId: item.itemId,
              },
              data: {
                stock: { increment: item.quantity },
              },
            });
          }
        }

        // When the last active project order is cancelled the award is void:
        // revert the parent project so it can be re-quoted instead of staying
        // ORDERED forever with nothing in flight.
        const remainingActive = await tx.projectOrder.count({
          where: {
            projectId: projectOrder.projectId,
            id: { not: projectOrderId },
            status: { not: OrderStatus.CANCELLED },
          },
        });
        if (remainingActive === 0) {
          const reverted = await tx.project.updateMany({
            where: { id: projectOrder.projectId, status: "ORDERED" },
            // PENDING_QUOTES, not QUOTED: under the quotation model QUOTED
            // means "a live ProjectQuote is waiting for the customer", and
            // the quote this award came from is superseded just below.
            // Landing on QUOTED left the project invisible in admin's queue
            // while the customer stared at an empty quote card — exactly the
            // state 20260921130000_backfill_pending_quotes migrates away.
            data: { status: "PENDING_QUOTES", assignedTraderId: null },
          });
          if (reverted.count > 0) {
            // The accepted quote is what the award was built on. Leaving it
            // ACCEPTED told the customer "طلبك دخل التنفيذ" for an order that
            // no longer exists, and broke the one-active-quote invariant the
            // moment admin published a replacement. Supersede it with the
            // award, so the project is genuinely back to "awaiting a quote".
            await tx.projectQuote.updateMany({
              where: {
                projectId: projectOrder.projectId,
                status: ProjectQuoteStatus.ACCEPTED,
              },
              data: { status: ProjectQuoteStatus.SUPERSEDED },
            });
          }
        }
      }

      return [updatedOrder];
    });

    await this.notifyCustomerOfStatus(
      projectOrder,
      newStatus,
      newStatus === OrderStatus.CANCELLED ? updateData.cancellationReason : undefined,
    );

    // 6. Handle side effects based on status
    if (newStatus === OrderStatus.SHIPPED) {
      // Create delivery note when order is shipped
      await this.createDeliveryNoteForProjectOrder(projectOrderId, traderId);
    } else if (newStatus === OrderStatus.DELIVERED) {
      // Trigger commission accrual when order is delivered
      await this.triggerCommissionAccrual(projectOrderId);
    }

    // Return normalized response for backward compatibility
    return this.normalizeProjectOrderResponse(updatedOrder);
  }

  /**
   * Report delivery failure for a shipped project order
   * 
   * @param projectOrderId - Project order ID
   * @param reason - Failure reason code
   * @param notes - Additional notes
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   * @throws BadRequestException if order is not in SHIPPED status
   */
  async reportDeliveryFailure(
    projectOrderId: string,
    reason: string,
    notes: string | undefined,
    traderId: string,
  ) {
    // 1. Get project order with authorization check
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // 2. Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException(
        'You are not authorized to update this project order'
      );
    }

    // 3. Validate current status is SHIPPED
    if (projectOrder.status !== OrderStatus.SHIPPED) {
      throw new BadRequestException(
        `Cannot report delivery failure for project order with status ${projectOrder.status}. Must be SHIPPED.`
      );
    }

    // 4. A failed delivery cancels the order through the SAME path as a
    //    trader cancellation: stock is restored, the project award is voided
    //    when nothing else is live, and the customer is notified. Project
    //    orders have no DELIVERY_FAILED state, so CANCELLED is used.
    const trimmedNotes = notes?.trim() || '';
    return this.updateStatus(
      projectOrderId,
      OrderStatus.CANCELLED,
      traderId,
      `Delivery failed: ${reason}${trimmedNotes ? ` — ${trimmedNotes}` : ''}`,
      {
        deliveryFailedAt: new Date(),
        deliveryFailureReason: {
          reason,
          notes: trimmedNotes,
          reportedAt: new Date().toISOString(),
        },
      },
    );
  }

  /**
   * Cancel a project order
   * 
   * @param projectOrderId - Project order ID
   * @param reason - Cancellation reason
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   */
  async cancelProjectOrder(
    projectOrderId: string,
    reason: string,
    traderId: string,
  ) {
    return this.updateStatus(
      projectOrderId,
      OrderStatus.CANCELLED,
      traderId,
      reason,
    );
  }

  /**
   * Create delivery note for project order when shipped
   * Delegates to DeliveryNotesService for consistent delivery note creation
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID
   * @private
   */
  private async createDeliveryNoteForProjectOrder(
    projectOrderId: string,
    traderId: string,
  ) {
    return this.deliveryNotesService.createDeliveryNote(
      { projectOrderId, traderId },
      undefined // no notes
    );
  }

  /**
   * Trigger commission accrual after delivery
   * This is called asynchronously and errors are logged but don't block status update
   * 
   * @param projectOrderId - Project order ID
   * @private
   */
  private async triggerCommissionAccrual(projectOrderId: string): Promise<void> {
    try {
      // Get project order to check payment method
      const projectOrder = await this.prisma.projectOrder.findUnique({
        where: { id: projectOrderId },
        select: { id: true, paymentMethod: true, paymentStatus: true },
      });

      // Accrue commission
      await this.commissionService.accrueProjectOrderCommission(projectOrderId);

      // Update paymentStatus to PAID for COD orders when delivered
      // This ensures revenue is counted in analytics.
      //
      // Only COD: the supplier marks DELIVERED themselves, so on any other
      // method that mark is not evidence the customer paid — PAID there comes
      // from finance, never from a supplier's self-report. Project-order
      // accrual books dues the supplier owes (ACCRUED), never a payable the
      // platform owes the supplier, so this mark cannot release money either.
      if (projectOrder?.paymentMethod === 'CASH_ON_DELIVERY' && projectOrder.paymentStatus !== 'PAID') {
        await this.prisma.projectOrder.update({
          where: { id: projectOrderId },
          data: {
            paymentStatus: 'PAID',
          },
        });
        console.log(`ProjectOrder ${projectOrderId} paymentStatus updated to PAID (COD delivered)`);
      }
    } catch (error) {
      // Log error but don't throw - commission can be retried manually
      console.error(`Failed to accrue commission for ProjectOrder ${projectOrderId}:`, error);
    }
  }

  /**
   * Generate invoice HTML for project order
   * Includes: order number, customer info, trader info, item list with prices, totals, status
   * Reuses SubOrder invoice template structure
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns HTML string
   */
  async generateInvoiceHTML(projectOrderId: string, traderId: string): Promise<string> {
    // Get project order with full details
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        project: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException('You are not authorized to view this project order');
    }

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    // Format address helper
    const formatAddress = (address: any): string => {
      if (!address) return 'غير متوفر';
      if (typeof address === 'string') return address;
      if (typeof address === 'object') {
        const parts = [
          address.street,
          address.city,
          address.governorate,
          address.postalCode,
        ].filter(Boolean);
        return parts.join(', ') || 'غير متوفر';
      }
      return 'غير متوفر';
    };

    const shippingAddress = projectOrder.shippingAddress;
    const customer = projectOrder.user;
    const trader = projectOrder.trader;

    // Calculate totals
    const supplierTotal = round2(
      projectOrder.items.reduce(
        (acc, item) => acc.plus(toDecimal(item.unitPrice).mul(item.quantity)),
        toDecimal(0)
      )
    );
    const supplierView = projectOrderSupplierView(projectOrder, supplierTotal);
    const shippingCost = toDecimal(projectOrder.shippingCost ?? 0);
    const tax = toDecimal(projectOrder.tax ?? 0);

    // Prepare items with pricing
    const items = projectOrder.items.map((item) => ({
      name: item.item?.name || item.item?.nameAr || 'Unknown Item',
      nameAr: item.item?.nameAr || item.item?.name || 'Unknown Item',
      sku: item.itemId?.slice(0, 8) || 'N/A',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      description: item.item?.descriptionAr || item.item?.description || '-',
    }));

    // Status text in Arabic
    const statusMap = {
      PENDING: 'قيد الانتظار',
      CONFIRMED: 'مؤكد',
      PROCESSING: 'قيد المعالجة',
      SHIPPED: 'تم الشحن',
      DELIVERED: 'تم التسليم',
      CANCELLED: 'ملغي',
    };
    const statusText = statusMap[projectOrder.status] || projectOrder.status;

    const paymentMethodAr = paymentMethodLabelAr(projectOrder.paymentMethod);

    const itemsSubtotal = round2(
      items.reduce((acc, i) => acc.plus(i.totalPrice || 0), toDecimal(0))
    );

    const itemsRows = items
      .map(
        (item) => `
        <tr>
          <td>${escapeHtml(item.nameAr)}${
          item.description && item.description !== '-'
            ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHtml(item.description)}</div>`
            : ''
        }</td>
          <td style="font-family:'Courier New',monospace;color:var(--muted);">${escapeHtml(item.sku)}</td>
          <td class="num">${item.quantity}</td>
          <td class="num">${formatEGP(toNumber(item.unitPrice))}</td>
          <td class="num">${formatEGP(toNumber(item.totalPrice))}</td>
        </tr>`
      )
      .join('');

    const traderCard = trader
      ? `
      <div class="info-card">
        <h3>المورد</h3>
        <div class="row"><span class="k">الشركة</span><span class="v">${escapeHtml(trader.companyName || trader.user?.name || 'تاجر')}</span></div>
        ${trader.phone ? `<div class="row"><span class="k">الهاتف</span><span class="v"><span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(trader.phone)}</span></span></div>` : ''}
        ${trader.city ? `<div class="row"><span class="k">المدينة</span><span class="v">${escapeHtml(trader.city)}${trader.governorate ? `، ${escapeHtml(trader.governorate)}` : ''}</span></div>` : ''}
      </div>`
      : '';

    const bodyHtml = `
      <div class="info-grid">
        <div class="info-card">
          <h3>بيانات العميل</h3>
          <div class="row"><span class="k">الاسم</span><span class="v">${escapeHtml(customer?.name || 'غير متوفر')}</span></div>
          ${customer?.phone ? `<div class="row"><span class="k">الهاتف</span><span class="v">${escapeHtml(customer.phone)}</span></div>` : ''}
          <div class="row"><span class="k">العنوان</span><span class="v">${escapeHtml(formatAddress(shippingAddress))}</span></div>
        </div>
        <div class="info-card">
          <h3>بيانات الطلب</h3>
          <div class="row"><span class="k">رقم الطلب</span><span class="v">${escapeHtml(projectOrder.orderNumber)}</span></div>
          ${projectOrder.project?.name ? `<div class="row"><span class="k">المشروع</span><span class="v">${escapeHtml(projectOrder.project.name)}</span></div>` : ''}
          <div class="row"><span class="k">الحالة</span><span class="v">${escapeHtml(statusText)}</span></div>
          <div class="row"><span class="k">طريقة الدفع</span><span class="v">${paymentMethodAr}</span></div>
          <div class="row"><span class="k">تاريخ الإصدار</span><span class="v">${formatInvoiceDate(projectOrder.createdAt)}</span></div>
        </div>
        ${traderCard}
      </div>

      <table>
        <thead>
          <tr>
            <th>تفاصيل المنتج</th>
            <th>كود الصنف</th>
            <th class="num">الكمية</th>
            <th class="num">سعر الوحدة</th>
            <th class="num">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows || `<tr><td colspan="5" style="text-align:center;color:#94a3b8;">لا توجد أصناف</td></tr>`}
        </tbody>
      </table>

      <p style="font-size:12px;color:var(--muted);margin:14px 0 0;">الأسعار شاملة ضريبة القيمة المضافة إن وجدت</p>
      <div class="totals">
        <div class="box">
          <div class="line"><span>مجموع الأصناف</span><span class="v">${formatEGP(toNumber(itemsSubtotal))}</span></div>
          ${gt(shippingCost, 0) ? `<div class="line"><span>تكلفة الشحن</span><span class="v">${formatEGP(toNumber(shippingCost))}</span></div>` : ''}
          ${gt(tax, 0) ? `<div class="line"><span>الضريبة</span><span class="v">${formatEGP(toNumber(tax))}</span></div>` : ''}
          <div class="line"><span>المطلوب تحصيله من العميل</span><span class="v">${formatEGP(supplierView.amountToCollectFromCustomer)}</span></div>
          <div class="grand"><span>مستحقك</span><span class="v">${formatEGP(supplierView.amountOwedToSupplier)}</span></div>
        </div>
      </div>

      ${projectOrder.notes ? `<div class="note"><strong>ملاحظات:</strong> ${escapeHtml(projectOrder.notes)}</div>` : ''}

      <div style="margin-top:28px;text-align:center;">
        <svg id="barcode" style="height:48px;"></svg>
      </div>
    `;

    const bodyScript = `
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js" integrity="sha384-tOUygabpHGzWXpKv3qJM5f9tSgU6p5f4ooCayrNDwzm3/3/CDMzgHMLQZiMMGghV" crossorigin="anonymous"></script>
      <script>
        (function(){
          function draw(){ try { if (window.JsBarcode) JsBarcode("#barcode", ${JSON.stringify(projectOrder.orderNumber)}, { format:"CODE128", width:1.5, height:44, displayValue:false, lineColor:"#16213F", margin:0 }); } catch(e){} }
          if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(draw, 60); }); else setTimeout(draw, 60);
        })();
      </script>
    `;

    return renderInvoiceShell({
      documentTitle: 'فاتورة طلب مشروع',
      documentSubtitle: 'PROJECT INVOICE',
      invoiceNumber: projectOrder.orderNumber,
      company: companyInfo,
      bodyHtml,
      bodyScript,
    });
  }
}
