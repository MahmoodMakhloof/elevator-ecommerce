import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  ForbiddenException,
  Inject,
  forwardRef,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrderStatus } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PaymentsService } from "../payments/payments.service";
import { InvoiceService } from "../payments/invoice.service";

@Injectable()
export class SubOrdersService {
  private readonly logger = new Logger(SubOrdersService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private activityLogsService: ActivityLogsService,
    @Inject(forwardRef(() => PaymentsService))
    private paymentsService: PaymentsService,
    private invoiceService: InvoiceService
  ) {}

  /**
   * Group order items into SubOrders based on trader availability
   * Groups items by trader with highest availability (not optimization-based)
   */
  async createSubOrdersForOrder(orderId: string): Promise<void> {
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

    // Check if SubOrders already exist
    const existingSubOrders = await this.prisma.subOrder.findMany({
      where: { orderId },
    });

    if (existingSubOrders.length > 0) {
      this.logger.log(`SubOrders already exist for order ${orderId}, skipping creation`);
      return;
    }

    // Group items by trader (based on best availability)
    const itemTraderMap = new Map<
      string,
      {
        traderId: string;
        listingId: string;
        internalPrice: number;
        supplierScore: number;
      }
    >();

    // For each order item, find the best trader (highest availability/score)
    for (const orderItem of order.orderItems) {
      if (!orderItem.itemId) continue;

      // Get all active listings for this item
      const listings = await this.prisma.supplierListing.findMany({
        where: {
          itemId: orderItem.itemId,
          status: "ACTIVE",
          stock: { gte: orderItem.quantity },
          supplier: {
            isActive: true,
          },
        },
        include: {
          supplier: true,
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
        internalPrice: bestListing.minPrice,
        supplierScore: bestListing.supplierScore || 0,
      });
    }

    // Group order items by trader
    const traderItemsMap = new Map<
      string,
      {
        orderItemIds: string[];
        total: number;
        internalPrice: number;
        adminMargin: number;
      }
    >();

    for (const orderItem of order.orderItems) {
      const traderInfo = itemTraderMap.get(orderItem.id);
      if (!traderInfo) continue;

      if (!traderItemsMap.has(traderInfo.traderId)) {
        traderItemsMap.set(traderInfo.traderId, {
          orderItemIds: [],
          total: 0,
          internalPrice: 0,
          adminMargin: 0,
        });
      }

      const group = traderItemsMap.get(traderInfo.traderId)!;
      group.orderItemIds.push(orderItem.id);
      group.total += orderItem.subtotal;
      group.internalPrice += traderInfo.internalPrice * orderItem.quantity;
      group.adminMargin += (orderItem.price - traderInfo.internalPrice) * orderItem.quantity;
    }

    // Validate that we have at least one trader group
    if (traderItemsMap.size === 0) {
      throw new BadRequestException(
        `No traders available for order ${orderId}. Cannot create SubOrders.`
      );
    }

    // Create SubOrders for each trader group
    const initialStatus = order.depositPaid
      ? SubOrderStatus.CONFIRMED
      : SubOrderStatus.PENDING_PAYMENT;

    let subOrderCount = 0;

    for (const [traderId, group] of traderItemsMap.entries()) {
      const isFirstSubOrder = subOrderCount === 0; // First SubOrder gets deposit allocation
      
      const subOrder = await this.prisma.subOrder.create({
        data: {
          orderId,
          traderId: null, // Will be assigned later (no assignment at creation)
          status: initialStatus,
          total: Math.round(group.total),
          internalPrice: Math.round(group.internalPrice),
          adminMargin: Math.round(group.adminMargin),
          hasDepositAllocated: Boolean(isFirstSubOrder && order.depositAmount && order.depositAmount > 0), // Only first SubOrder gets deposit if deposit exists
          subOrderItems: {
            create: group.orderItemIds.map((orderItemId) => ({
              orderItemId,
            })),
          },
        },
      });

      subOrderCount++;

      this.logger.log(
        `Created SubOrder ${subOrder.id} for order ${orderId} with ${group.orderItemIds.length} items (trader group: ${traderId})${isFirstSubOrder && order.depositAmount && order.depositAmount > 0 ? ' [DEPOSIT ALLOCATED]' : ''}`
      );
    }

    // If order is already confirmed (no deposit required) and we created SubOrders, trigger assignment
    if (initialStatus === SubOrderStatus.CONFIRMED && subOrderCount > 0) {
      await this.assignConfirmedSubOrders(orderId);
    } else if (initialStatus === SubOrderStatus.CONFIRMED && subOrderCount === 0) {
      this.logger.warn(
        `Order ${orderId} is confirmed but no SubOrders were created. Cannot trigger assignment.`
      );
    }
  }

  /**
   * Confirm SubOrders for an order (called when deposit is paid or not required)
   */
  async confirmSubOrdersForOrder(orderId: string): Promise<void> {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        orderId,
        status: SubOrderStatus.PENDING_PAYMENT,
      },
    });

    if (subOrders.length === 0) {
      this.logger.log(`No pending SubOrders to confirm for order ${orderId}`);
      return;
    }

    await this.prisma.subOrder.updateMany({
      where: {
        orderId,
        status: SubOrderStatus.PENDING_PAYMENT,
      },
      data: {
        status: SubOrderStatus.CONFIRMED,
      },
    });

    this.logger.log(`Confirmed ${subOrders.length} SubOrders for order ${orderId}`);

    // Trigger assignment for confirmed SubOrders
    await this.assignConfirmedSubOrders(orderId);
  }

  /**
   * Assign CONFIRMED SubOrders based on assignment mode
   */
  private async assignConfirmedSubOrders(orderId: string): Promise<void> {
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    if (assignmentMode === "manual") {
      this.logger.log(
        `Assignment mode is manual, skipping automatic assignment for order ${orderId}`
      );
      return;
    }

    const confirmedSubOrders = await this.prisma.subOrder.findMany({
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
      const bestTrader = await this.findBestTraderForSubOrder(subOrder.id);

      if (bestTrader) {
        await this.assignSubOrderToTrader(subOrder.id, bestTrader.traderId, "automatic");
      } else {
        this.logger.warn(
          `No suitable trader found for SubOrder ${subOrder.id}, admin must assign manually`
        );
        // Notify admin (could add notification here)
      }
    }
  }

  /**
   * Find the best trader for a SubOrder based on item availability and scores
   */
  private async findBestTraderForSubOrder(
    subOrderId: string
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
      },
    });

    if (!subOrder || subOrder.subOrderItems.length === 0) {
      return null;
    }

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
    const allListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId: { in: itemIds },
        status: "ACTIVE",
        supplier: {
          isActive: true,
        },
      },
      include: {
        supplier: true,
      },
    });

    // Group listings by trader
    const traderListingsMap = new Map<
      string,
      Array<{ itemId: string; listing: any; quantity: number }>
    >();

    for (const listing of allListings) {
      if (!listing.supplier) continue; // Skip inactive traders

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

    // Find traders who have ALL required items
    const eligibleTraders: Array<{ traderId: string; avgScore: number; listings: any[] }> = [];

    for (const [traderId, listings] of traderListingsMap.entries()) {
      // Check if this trader has all items
      const traderItemIds = new Set(listings.map((l) => l.itemId));
      const hasAllItems = itemIds.every((id) => traderItemIds.has(id));

      if (hasAllItems) {
        const avgScore =
          listings.reduce((sum, l) => sum + (l.listing.supplierScore || 0), 0) / listings.length;
        eligibleTraders.push({
          traderId,
          avgScore,
          listings: listings.map((l) => l.listing),
        });
      }
    }

    if (eligibleTraders.length === 0) {
      return null;
    }

    // Sort by average score (desc) and return the best
    eligibleTraders.sort((a, b) => b.avgScore - a.avgScore);
    return {
      traderId: eligibleTraders[0].traderId,
      score: eligibleTraders[0].avgScore,
    };
  }

  /**
   * Assign a SubOrder to a trader (called by automatic or manual assignment)
   */
  async assignSubOrderToTrader(
    subOrderId: string,
    traderId: string,
    mode: "automatic" | "manual",
    adminId?: string
  ): Promise<void> {
    const subOrder = await this.prisma.subOrder.findUnique({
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

    // Guardrail: Only CONFIRMED, ASSIGNED, or REJECTED SubOrders can be assigned/reassigned
    // REJECTED is only allowed for manual assignment by admin
    if (
      subOrder.status !== SubOrderStatus.CONFIRMED &&
      subOrder.status !== SubOrderStatus.ASSIGNED &&
      subOrder.status !== SubOrderStatus.REJECTED
    ) {
      if (subOrder.status === SubOrderStatus.ACCEPTED) {
        throw new BadRequestException("Cannot reassign SubOrder after trader has accepted it");
      }
      throw new BadRequestException(
        `SubOrder must be CONFIRMED, ASSIGNED, or REJECTED before assignment. Current status: ${subOrder.status}`
      );
    }

    // REJECTED SubOrders can only be reassigned manually by admin
    if (subOrder.status === SubOrderStatus.REJECTED && mode !== "manual") {
      throw new BadRequestException("REJECTED SubOrders can only be reassigned manually by admin");
    }

    // Verify trader exists and is active
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId, isActive: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found or inactive");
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

    // Check stock availability for all items
    for (const [itemId, quantity] of itemQuantities.entries()) {
      const listing = await this.prisma.supplierListing.findFirst({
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
    }

    // If reassigning (status is ASSIGNED or REJECTED), increment attempt order
    const attemptOrder = (subOrder.status === SubOrderStatus.ASSIGNED || subOrder.status === SubOrderStatus.REJECTED)
      ? subOrder.rejectionCount + 1
      : 1;

    // Get trader's average score for items in this SubOrder
    const listings = await this.prisma.supplierListing.findMany({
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

    // Create assignment history record
    await this.prisma.subOrderAssignment.create({
      data: {
        subOrderId,
        traderId,
        supplierScore: avgScore,
        attemptOrder,
        status: "PENDING",
        assignedAt: new Date(),
        timeoutAt: this.calculateTimeout(),
      },
    });

    // Update SubOrder - clear rejection fields when assigning (whether from REJECTED, ASSIGNED, or CONFIRMED)
    const updateData: any = {
      traderId,
      status: SubOrderStatus.ASSIGNED,
      assignedAt: new Date(),
      rejectedAt: null, // Always clear rejection fields when assigning
      rejectionReason: null,
    };

    await this.prisma.subOrder.update({
      where: { id: subOrderId },
      data: updateData,
    });

    this.logger.log(
      `Assigned SubOrder ${subOrderId} to trader ${traderId} (mode: ${mode}${adminId ? `, admin: ${adminId}` : ""})`
    );

    // Notify trader
    try {
      await this.notificationsService.notifySubOrderAssigned(subOrderId, traderId);
    } catch (error) {
      this.logger.error(`Failed to notify trader ${traderId} about SubOrder ${subOrderId}:`, error);
    }

    // Log activity
    try {
      await this.activityLogsService.logSubOrderAssigned(subOrderId, adminId || "system", traderId);
    } catch (error) {
      this.logger.error(`Failed to log SubOrder assignment activity:`, error);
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

    // Update SubOrder status
    await this.prisma.$transaction(async (tx) => {
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          status: SubOrderStatus.ACCEPTED,
          acceptedAt: new Date(),
        },
      });

      // Update assignment history
      const latestAssignment = await tx.subOrderAssignment.findFirst({
        where: {
          subOrderId,
          traderId,
          status: "PENDING",
        },
        orderBy: { assignedAt: "desc" },
      });

      if (latestAssignment) {
        await tx.subOrderAssignment.update({
          where: { id: latestAssignment.id },
          data: {
            status: "ACCEPTED",
            respondedAt: new Date(),
          },
        });
      }

      // Decrement stock for all items (only on acceptance)
      for (const subOrderItem of subOrder.subOrderItems) {
        const itemId = subOrderItem.orderItem.itemId;
        if (itemId) {
          await tx.supplierListing.updateMany({
            where: {
              itemId,
              supplierId: traderId,
            },
            data: {
              stock: { decrement: subOrderItem.orderItem.quantity },
            },
          });
        }
      }
    });

    this.logger.log(`Trader ${traderId} accepted SubOrder ${subOrderId}`);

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
  }

  /**
   * Trader rejects a SubOrder
   */
  async rejectSubOrder(subOrderId: string, traderId: string, reason: string): Promise<void> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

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

    // Update SubOrder status - clear traderId so it can be reassigned
    await this.prisma.$transaction(async (tx) => {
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

      // Update assignment history
      const latestAssignment = await tx.subOrderAssignment.findFirst({
        where: {
          subOrderId,
          traderId,
          status: "PENDING",
        },
        orderBy: { assignedAt: "desc" },
      });

      if (latestAssignment) {
        await tx.subOrderAssignment.update({
          where: { id: latestAssignment.id },
          data: {
            status: "REJECTED",
            respondedAt: new Date(),
            rejectionReason: reason,
          },
        });
      }
    });

    this.logger.log(`Trader ${traderId} rejected SubOrder ${subOrderId}: ${reason}`);

    // Check assignment mode - if automatic, try next trader
    const assignmentModeSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "order_assignment_mode" },
    });
    const assignmentMode = assignmentModeSetting?.value || "automatic";

    if (assignmentMode === "automatic") {
      // Try to find and assign next trader
      this.logger.log(`Attempting automatic reassignment for SubOrder ${subOrderId} after rejection by trader ${traderId}`);
      const nextTrader = await this.findNextTraderForSubOrder(subOrderId, traderId);

      if (nextTrader) {
        this.logger.log(`Found next trader ${nextTrader.traderId} for SubOrder ${subOrderId}, reassigning...`);
        // Reset status to CONFIRMED before reassigning
        await this.prisma.subOrder.update({
          where: { id: subOrderId },
          data: {
            status: SubOrderStatus.CONFIRMED,
            traderId: null,
            rejectedAt: null, // Clear rejection fields when reassigning
            rejectionReason: null,
          },
        });

        await this.assignSubOrderToTrader(subOrderId, nextTrader.traderId, "automatic");
        this.logger.log(`Successfully reassigned SubOrder ${subOrderId} to trader ${nextTrader.traderId}`);
      } else {
        // No more traders available - status is already REJECTED with traderId = null from transaction above
        // Admin can now reassign it manually
        this.logger.warn(
          `No more traders available for SubOrder ${subOrderId} after rejection by trader ${traderId}. Status is REJECTED. Admin must assign manually.`
        );
        // Could add admin notification here
      }
    } else {
      // Manual mode - SubOrder is already REJECTED with traderId = null from transaction above
      // Admin can now reassign it manually using the assign endpoint
      this.logger.log(`Manual assignment mode - SubOrder ${subOrderId} is REJECTED. Admin must reassign manually.`);
    }

    // Notify admin
    try {
      await this.notificationsService.notifySubOrderRejected(subOrderId, traderId, reason);
    } catch (error) {
      this.logger.error(`Failed to send SubOrder rejection notification:`, error);
    }

    // Log activity
    try {
      await this.activityLogsService.logSubOrderRejected(subOrderId, traderId, reason);
    } catch (error) {
      this.logger.error(`Failed to log SubOrder rejection activity:`, error);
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

        eligibleTraders.push({
          id: traderId,
          user: trader.user,
          avgScore: Math.round(avgScore * 100) / 100,
          canFulfill: true,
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
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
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

    // Permission check for traders
    if (userRole === "TRADER" && userId) {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader && subOrder.traderId !== trader.id) {
        throw new ForbiddenException("You do not have access to this SubOrder");
      }
    }

    return subOrder;
  }

  /**
   * Get all SubOrders for an order
   */
  async getSubOrdersByOrder(orderId: string): Promise<any[]> {
    return this.prisma.subOrder.findMany({
      where: { orderId },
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
  }

  /**
   * Update SubOrder status (TRADER only)
   * Valid transitions: ACCEPTED → SHIPPED → DELIVERED → CASH_RECEIVED
   */
  async updateSubOrderStatus(
    subOrderId: string,
    traderId: string,
    newStatus: "SHIPPED" | "DELIVERED" | "CASH_RECEIVED",
    userId?: string
  ): Promise<any> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          include: {
            user: true,
          },
        },
        trader: {
          include: {
            user: true,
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
      ACCEPTED: ["SHIPPED"],
      SHIPPED: ["DELIVERED"],
      DELIVERED: ["CASH_RECEIVED"],
      CASH_RECEIVED: [], // Final status
    };

    const allowedStatuses = validTransitions[subOrder.status] || [];
    if (!allowedStatuses.includes(newStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${subOrder.status} to ${newStatus}. Valid transitions: ${allowedStatuses.join(", ") || "none (final status)"}`
      );
    }

    // Prepare update data with timestamps
    const updateData: any = {
      status: newStatus,
    };

    if (newStatus === "SHIPPED") {
      updateData.shippedAt = new Date();
    } else if (newStatus === "DELIVERED") {
      updateData.deliveredAt = new Date();
    } else if (newStatus === "CASH_RECEIVED") {
      updateData.cashReceivedAt = new Date();
    }

    // Update SubOrder status
    const updatedSubOrder = await this.prisma.subOrder.update({
      where: { id: subOrderId },
      data: updateData,
      include: {
        order: {
          include: {
            user: true,
          },
        },
        trader: {
          include: {
            user: true,
          },
        },
      },
    });

    // Log activity
    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        userId || traderId,
        subOrder.status,
        newStatus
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

    return updatedSubOrder;
  }

  /**
   * Confirm cash payment for SubOrder (TRADER only)
   * Creates payment record, updates SubOrder status, and generates invoice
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
            payments: {
              where: { status: "COMPLETED" },
            },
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

    // Calculate amount: if this SubOrder has deposit allocated, deduct deposit from total
    // Otherwise, trader pays full SubOrder total
    let amount = subOrder.total;
    if (subOrder.hasDepositAllocated && subOrder.order.depositAmount && subOrder.order.depositAmount > 0) {
      amount = subOrder.total - subOrder.order.depositAmount;
      this.logger.log(
        `Deposit ${subOrder.order.depositAmount} EGP deducted from SubOrder ${subOrderId} payment. Original total: ${subOrder.total}, Amount after deposit: ${amount}`
      );
    }

    // Create payment for the order (payment is at order level)
    const payment = await this.prisma.payment.create({
      data: {
        orderId: subOrder.orderId,
        userId: subOrder.order.userId,
        amount,
        currency: "EGP",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentType: "REMAINING", // Always REMAINING for SubOrder cash payments
        status: "COMPLETED",
        paidAt: new Date(),
        completedAt: new Date(),
        idempotencyKey: `suborder-cash-${subOrderId}-${Date.now()}`,
        notes: `Cash payment confirmed for SubOrder ${subOrderId} by trader`,
      },
    });

    // Update SubOrder status to CASH_RECEIVED
    await this.prisma.subOrder.update({
      where: { id: subOrderId },
      data: {
        status: SubOrderStatus.CASH_RECEIVED,
        cashReceivedAt: new Date(),
      },
    });

    // Generate invoice for SubOrder
    try {
      await this.invoiceService.createSubOrderInvoice({
        subOrderId,
        traderId,
        paymentId: payment.id,
      });
    } catch (error) {
      this.logger.error(`Failed to generate invoice for SubOrder ${subOrderId}:`, error);
    }

    // Check if all SubOrders for the order are paid (CASH_RECEIVED or have payments)
    const allSubOrders = subOrder.order.subOrders;
    const allPaid = allSubOrders.every((so) => {
      if (so.status === "CASH_RECEIVED") return true;
      // Check if there's a payment for this SubOrder
      // For now, if SubOrder is DELIVERED and order has enough payments, consider it paid
      return false;
    });

    // Calculate total payments for order
    const totalPaid = subOrder.order.payments.reduce((sum, p) => sum + p.amount, 0);
    const orderTotal = subOrder.order.total;

    // Update order payment status if fully paid
    if (totalPaid >= orderTotal) {
      await this.prisma.order.update({
        where: { id: subOrder.orderId },
        data: {
          paymentStatus: "PAID",
          status: "DELIVERED",
        },
      });
    }

    // Log activity
    try {
      await this.activityLogsService.logSubOrderStatusChanged(
        subOrderId,
        userId,
        "DELIVERED",
        "CASH_RECEIVED"
      );
    } catch (error) {
      this.logger.error("Failed to log SubOrder cash payment activity:", error);
    }

    // Send notification
    try {
      await this.notificationsService.notifySubOrderStatusChanged(
        subOrderId,
        subOrder.order.userId,
        "CASH_RECEIVED",
        subOrder.order.orderNumber
      );
    } catch (error) {
      this.logger.error("Failed to send notification:", error);
    }

    this.logger.log(
      `Cash payment confirmed for SubOrder ${subOrderId}: ${amount} EGP by trader ${traderId}`
    );

    return {
      payment,
      subOrder: await this.prisma.subOrder.findUnique({
        where: { id: subOrderId },
        include: {
          order: true,
        },
      }),
    };
  }

  /**
   * Get accepted SubOrders for a trader (TRADER only)
   */
  async getAcceptedSubOrdersForTrader(traderId: string): Promise<any[]> {
    return this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "ACCEPTED", // Only accepted SubOrders
      },
      include: {
        order: {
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
          where: {
            status: "ACCEPTED",
          },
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
          take: 1,
        },
      },
      orderBy: { acceptedAt: "desc" },
    });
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
}

