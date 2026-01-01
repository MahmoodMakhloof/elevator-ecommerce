import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
  forwardRef,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { PaymentsService } from "../payments/payments.service";
import { DepositService } from "../payments/deposit.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private activityLogsService: ActivityLogsService,
    private pricingEngine: PricingEngineService,
    private supplierAssign: SupplierAssignService,
    @Inject(forwardRef(() => PaymentsService))
    private paymentsService: PaymentsService,
    private depositService: DepositService,
    private subOrdersService: SubOrdersService
  ) {}

  async create(userId: string, dto: CreateOrderDto) {
    // Validate and get items/products
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException("Order must contain at least one item");
    }

    // Process item-based orders only
    const itemBasedOrders = dto.items.filter((item) => item.itemId);

    if (itemBasedOrders.length === 0) {
      throw new BadRequestException("Each item must have itemId");
    }

    let total = 0;
    let selectedSupplierId: string | null = null;
    let totalInternalSupplierPrice = 0;
    const orderItemsData: any[] = [];
    const supplierIds = new Set<string>();

    // Build a grouped supplier plan to minimize number of suppliers and cost
    const itemsForPlan = itemBasedOrders.map((i) => ({
      itemId: i.itemId!,
      quantity: i.quantity,
    }));

    const groupedPlan = await this.planSuppliersForOrder(itemsForPlan);

    // Process new item-based orders
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;

      // Get pricing from pricing engine
      const pricing = await this.pricingEngine.getItemPrice(
        item.itemId,
        userId
      );

      if (pricing.stockAvailability.totalStock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for item. Available: ${pricing.stockAvailability.totalStock}, Requested: ${item.quantity}`
        );
      }

      // Use grouped plan selection per item
      const chosen = groupedPlan.get(item.itemId!);
      if (!chosen) {
        throw new BadRequestException(
          `No available supplier for item ${item.itemId}`
        );
      }

      const subtotal = Math.round(pricing.finalPrice * item.quantity); // Round to integer
      total += subtotal;
      supplierIds.add(chosen.supplierId);
      if (!selectedSupplierId) {
        selectedSupplierId = chosen.supplierId;
      }
      totalInternalSupplierPrice +=
        (chosen.internalSupplierPrice || 0) * item.quantity;

      orderItemsData.push({
        itemId: item.itemId,
        quantity: item.quantity,
        price: pricing.finalPrice,
        subtotal,
        internalSupplierPrice: chosen.internalSupplierPrice,
        adminMargin: pricing.adminMargin,
      });
    }

    // Add shipping cost and round total to integer
    total = Math.round(total + (dto.shippingCost || 0));

    // Calculate deposit requirement
    const depositRequirement = await this.depositService.calculateDepositRequirement({
      userId,
      orderTotal: total,
    });

    // Always use CASH_ON_DELIVERY for the order payment method
    // Deposit (if required) is paid separately via Paymob
    // Remaining amount is paid cash on delivery
    const paymentMethod: PaymentMethod = PaymentMethod.CASH_ON_DELIVERY;

    // Calculate deposit amount based on requirement
    const depositAmount = depositRequirement.required ? depositRequirement.amount : null;

    // Calculate admin margin (round to integer)
    const adminMargin = Math.round(total - totalInternalSupplierPrice);

    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Determine initial order status:
    // - If deposit is NOT required → CONFIRMED (order is ready to proceed)
    // - If deposit is required → PENDING (wait for deposit payment)
    const initialOrderStatus = depositRequirement.required ? "PENDING" : "CONFIRMED";
    const initialPaymentStatus = depositRequirement.required ? "PENDING" : "PENDING"; // Payment status stays PENDING until full payment

    // Create order with items in a transaction
    const order = await this.prisma.order.create({
      data: {
        orderNumber,
        userId,
        traderId: selectedSupplierId,
        paymentMethod: paymentMethod,
        shippingAddress: dto.shippingAddress,
        billingAddress: dto.billingAddress,
        notes: dto.notes,
        shippingCost: dto.shippingCost || 0,
        depositAmount,
        depositPaid: !depositRequirement.required, // Mark as "paid" if deposit not required
        status: initialOrderStatus,
        paymentStatus: initialPaymentStatus,
        total,
        internalSupplierPrice:
          totalInternalSupplierPrice > 0 ? totalInternalSupplierPrice : null,
        adminMargin: adminMargin > 0 ? adminMargin : null,
        orderItems: {
          create: orderItemsData,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        orderItems: {
          include: {
            item: {
              include: {
                category: {
                  select: {
                    id: true,
                    name: true,
                    nameAr: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    // Create SubOrders for this order
    // SubOrders will be in PENDING_PAYMENT if deposit is required, or CONFIRMED if not
    try {
      await this.subOrdersService.createSubOrdersForOrder(order.id);
      this.logger.log(`SubOrders created for order ${order.id}`);
    } catch (err) {
      this.logger.error(`Failed to create SubOrders for order ${order.id}:`, err);
      // Don't fail order creation if SubOrder creation fails
    }

    // Do NOT decrement stock here; decrement on supplier acceptance for best practice

    // Create notifications
    try {
      const userName = (order as any).user?.name || "Customer";
      await this.notificationsService.notifyOrderCreated(
        order.id,
        order.orderNumber,
        userName,
        Array.from(supplierIds)
      );
    } catch (error) {
      console.error("Failed to create notifications:", error);
    }

    // Log activity
    try {
      const itemsCount = (order as any).orderItems?.length || 0;
      await this.activityLogsService.logOrderCreated(
        order.id,
        userId,
        order.orderNumber,
        {
          total: order.total,
          itemsCount,
        }
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    // Create deposit record if required (but don't create payment yet)
    // Payment will be created when customer explicitly initiates payment
    let deposit = null;
    if (depositRequirement.required) {
      try {
        deposit = await this.paymentsService.createOrderWithPayment({
          userId,
          orderId: order.id,
        });
      } catch (err) {
        // Log error but don't fail order creation
        console.error("Failed to create deposit record:", err);
      }
    }

    // If customer wants to start payment immediately, initiate payment
    if (dto.startPayment === true) {
      try {
        const billingData = dto.billingData || {
          firstName: (order as any).user?.name?.split(" ")[0] || "Customer",
          lastName:
            (order as any).user?.name?.split(" ").slice(1).join(" ") || "",
          email: (order as any).user?.email || "",
          phone: (order as any).user?.phone || "",
          address: dto.shippingAddress?.street || "N/A",
          city: dto.shippingAddress?.city || "Cairo",
        };

        const paymentInit = await this.paymentsService.initiatePaymentForOrder({
          orderId: order.id,
          userId,
          billingData,
        });

        return {
          order,
          payment: paymentInit.payment,
          iframeUrl: paymentInit.iframeUrl,
          requiresDeposit: paymentInit.requiresDeposit,
          depositAmount: paymentInit.depositAmount,
          totalAmount: paymentInit.totalAmount,
        };
      } catch (err) {
        // Return order anyway but include paymentError for UI to optionally retry
        return { 
          order, 
          paymentError: (err as Error).message,
          requiresDeposit: depositRequirement.required,
          depositAmount: depositRequirement.amount,
          depositPercentage: depositRequirement.percentage,
        };
      }
    }

    // Return order with deposit requirement info for frontend
    return {
      order,
      requiresDeposit: depositRequirement.required,
      depositAmount: depositRequirement.amount,
      depositPercentage: depositRequirement.percentage,
      paymentMethod: paymentMethod,
    };
  }

  // Heuristic planner: prefer single supplier who can fulfill all items.
  // Otherwise, greedily cover remaining items with suppliers covering the most items, tie-breaking by lower total internal price.
  private async planSuppliersForOrder(
    items: { itemId: string; quantity: number }[]
  ): Promise<
    Map<
      string,
      {
        supplierId: string;
        listingId: string;
        internalSupplierPrice: number;
        supplierScore?: number;
      }
    >
  > {
    const itemIds = items.map((i) => i.itemId);
    const listings = await this.prisma.supplierListing.findMany({
      where: { itemId: { in: itemIds }, status: "ACTIVE" },
      include: { supplier: true },
    });

    const qtyMap = new Map(items.map((i) => [i.itemId, i.quantity]));

    // Filter listings that have enough stock
    const viable = listings.filter(
      (l) => (l.stock || 0) >= (qtyMap.get(l.itemId) || 1)
    );

    // Build supplier -> items mapping and item -> supplier candidates
    const supplierToItems = new Map<string, Set<string>>();
    const itemToBestBySupplier = new Map<
      string,
      Map<
        string,
        {
          listingId: string;
          price: number;
          shippingCost: number;
          score: number;
        }
      >
    >();

    for (const l of viable) {
      if (!supplierToItems.has(l.supplierId))
        supplierToItems.set(l.supplierId, new Set());
      supplierToItems.get(l.supplierId)!.add(l.itemId);

      if (!itemToBestBySupplier.has(l.itemId))
        itemToBestBySupplier.set(l.itemId, new Map());
      const m = itemToBestBySupplier.get(l.itemId)!;
      const existing = m.get(l.supplierId);
      const candidate = {
        listingId: l.id,
        price: l.minPrice,
        shippingCost: l.shippingCost || 0,
        score: l.supplierScore || 0,
      };
      // Prefer lower total cost (price + shipping)
      const candidateTotalCost = candidate.price + candidate.shippingCost;
      const existingTotalCost = existing
        ? existing.price + existing.shippingCost
        : Infinity;
      if (!existing || candidateTotalCost < existingTotalCost) {
        m.set(l.supplierId, candidate);
      }
    }

    const allItems = new Set(itemIds);

    // If a single supplier can cover all items, choose one with minimal total cost
    const singleSupplierOptions: {
      supplierId: string;
      items: Set<string>;
      totalCost: number;
      avgScore: number;
    }[] = [];
    for (const [supplierId, set] of supplierToItems.entries()) {
      if (set.size === allItems.size) {
        let totalCost = 0;
        let scoreSum = 0;
        for (const itemId of allItems) {
          const best = itemToBestBySupplier.get(itemId)?.get(supplierId);
          if (!best) {
            totalCost = Infinity;
            break;
          }
          totalCost +=
            (best.price + best.shippingCost) * (qtyMap.get(itemId) || 1);
          scoreSum += best.score || 0;
        }
        if (isFinite(totalCost)) {
          singleSupplierOptions.push({
            supplierId,
            items: set,
            totalCost,
            avgScore: scoreSum / (allItems.size || 1),
          });
        }
      }
    }
    if (singleSupplierOptions.length) {
      singleSupplierOptions.sort(
        (a, b) => a.totalCost - b.totalCost || b.avgScore - a.avgScore
      );
      const chosen = singleSupplierOptions[0];
      const plan = new Map<
        string,
        {
          supplierId: string;
          listingId: string;
          internalSupplierPrice: number;
          supplierScore?: number;
        }
      >();
      for (const itemId of allItems) {
        const best = itemToBestBySupplier.get(itemId)!.get(chosen.supplierId)!;
        plan.set(itemId, {
          supplierId: chosen.supplierId,
          listingId: best.listingId,
          internalSupplierPrice: best.price,
          supplierScore: best.score,
        });
      }
      return plan;
    }

    // Greedy cover: choose supplier covering most remaining items, tie-break by lower total cost
    const remaining = new Set(allItems);
    const plan = new Map<
      string,
      {
        supplierId: string;
        listingId: string;
        internalSupplierPrice: number;
        supplierScore?: number;
      }
    >();

    while (remaining.size) {
      let bestSupplier: string | null = null;
      let bestCover = 0;
      let bestCost = Infinity;

      for (const [supplierId, itemsSet] of supplierToItems.entries()) {
        const coverItems = Array.from(itemsSet).filter((i) => remaining.has(i));
        const coverCount = coverItems.length;
        if (coverCount === 0) continue;
        let cost = 0;
        for (const itemId of coverItems) {
          const best = itemToBestBySupplier.get(itemId)?.get(supplierId);
          if (!best) {
            cost = Infinity;
            break;
          }
          cost += (best.price + best.shippingCost) * (qtyMap.get(itemId) || 1);
        }
        if (
          coverCount > bestCover ||
          (coverCount === bestCover && cost < bestCost)
        ) {
          bestSupplier = supplierId;
          bestCover = coverCount;
          bestCost = cost;
        }
      }

      if (!bestSupplier) {
        // Fallback: for each remaining item, pick cheapest supplier
        for (const itemId of Array.from(remaining)) {
          const candidates = itemToBestBySupplier.get(itemId);
          if (candidates && candidates.size) {
            const entries = Array.from(candidates.entries()).sort(
              (a, b) =>
                a[1].price +
                a[1].shippingCost -
                (b[1].price + b[1].shippingCost)
            );
            const [supplierId, cand] = entries[0];
            plan.set(itemId, {
              supplierId,
              listingId: cand.listingId,
              internalSupplierPrice: cand.price,
              supplierScore: cand.score,
            });
          }
          remaining.delete(itemId);
        }
        break;
      }

      // Assign covered items to bestSupplier
      const coverItems = Array.from(supplierToItems.get(bestSupplier)!).filter(
        (i) => remaining.has(i)
      );
      for (const itemId of coverItems) {
        const best = itemToBestBySupplier.get(itemId)!.get(bestSupplier)!;
        plan.set(itemId, {
          supplierId: bestSupplier,
          listingId: best.listingId,
          internalSupplierPrice: best.price,
          supplierScore: best.score,
        });
        remaining.delete(itemId);
      }
    }

    return plan;
  }

  async findAll(userId: string, userRole: string) {
    const where: any = {};

    if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      // Get trader's assigned orders
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        where.traderId = trader.id;
        // Only show orders where deposit is paid (if required)
        // Hide orders with unpaid deposits to prevent premature fulfillment
        where.OR = [
          { deposit: null }, // No deposit requirement
          { deposit: { required: false } }, // Deposit not required
          { depositPaid: true }, // Deposit required and paid
        ];
      }
    }
    // ADMIN sees all

    return this.prisma.order.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        orderItems: {
          include: {
            item: {
              include: {
                supplierListings: {
                  include: {
                    supplier: {
                      include: {
                        user: {
                          select: {
                            name: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string, userId: string, userRole: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        deposit: true, // Include deposit information
        payments: {
          // Include all payment attempts
          orderBy: { createdAt: "desc" },
        },
        orderItems: {
          include: {
            item: {
              include: {
                category: true,
                supplierListings: {
                  where: { status: "ACTIVE" },
                  include: {
                    supplier: {
                      include: {
                        user: {
                          select: {
                            name: true,
                            email: true,
                            phone: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check permissions
    if (userRole === "CUSTOMER" && order.userId !== userId) {
      throw new NotFoundException("Order not found");
    }

    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        const hasItem = order.orderItems.some((item) =>
          item.item?.supplierListings?.some(
            (listing) => listing.supplierId === trader.id
          )
        );
        if (!hasItem) {
          throw new NotFoundException("Order not found");
        }
      }
    }

    return order;
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    userId: string,
    userRole: string
  ) {
    const order = await this.findOne(id, userId, userRole);
    const oldStatus = order.status;

    await this.prisma.order.update({
      where: { id },
      data: { status },
    });

    // Create notification for status change
    try {
      await this.notificationsService.notifyOrderStatusChanged(
        order.id,
        order.orderNumber,
        status,
        order.userId,
        order.traderId || undefined
      );
    } catch (error) {
      console.error("Failed to create notification:", error);
    }

    // Log activity
    try {
      await this.activityLogsService.logOrderStatusChanged(
        order.id,
        userId,
        order.orderNumber,
        oldStatus,
        status
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    return { message: "Order status updated successfully" };
  }

  async calculateDepositRequirement(userId: string, orderTotal: number) {
    return this.depositService.calculateDepositRequirement({
      userId,
      orderTotal,
    });
  }

  /**
   * Create/confirm SubOrders for order after deposit is paid
   * This method is called from PaymentsService.handlePaymentSuccess when deposit payment succeeds
   * It ensures SubOrders are created (if not already) and confirms them
   */
  async createAssignmentsForOrder(orderId: string) {
    try {
      // First, ensure SubOrders are created (if not already)
      await this.subOrdersService.createSubOrdersForOrder(orderId);
      
      // Then confirm them (move from PENDING_PAYMENT to CONFIRMED and trigger assignment)
      await this.subOrdersService.confirmSubOrdersForOrder(orderId);
      
      this.logger.log(`SubOrders created and confirmed for order ${orderId} after deposit payment`);
    } catch (err) {
      this.logger.error(`Failed to create/confirm SubOrders for order ${orderId} after deposit payment:`, err);
      throw err;
    }
  }

  /**
   * Get all assignments for an order
   */
  async getOrderAssignments(orderId: string) {
    const assignments = await this.prisma.orderAssignment.findMany({
      where: { orderId },
      include: {
        supplier: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        item: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return assignments;
  }

  /**
   * Manually assign a trader to an order item (admin only)
   */
  async manuallyAssignTrader(
    orderId: string,
    itemId: string,
    traderId: string,
    adminId: string
  ) {
    // Verify order exists
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { orderItems: true },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Find the order item
    const orderItem = order.orderItems.find((oi) => oi.itemId === itemId);
    if (!orderItem) {
      throw new NotFoundException(
        `Order item with itemId ${itemId} not found in order ${orderId}`
      );
    }

    // Verify trader exists and has a listing for this item
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        supplierListings: {
          where: { itemId, status: "ACTIVE" },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    if (trader.supplierListings.length === 0) {
      throw new BadRequestException(
        `Trader does not have an active listing for item ${itemId}`
      );
    }

    const listing = trader.supplierListings[0];

    // Check if assignment already exists for this order item
    const existingAssignment = await this.prisma.orderAssignment.findFirst({
      where: {
        orderId,
        itemId,
        status: { in: ["PENDING", "ACCEPTED"] },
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

    // If assignment exists and is ACCEPTED, cannot change
    if (existingAssignment?.status === "ACCEPTED") {
      throw new BadRequestException(
        "Cannot change assignment after trader has accepted it"
      );
    }

    // If assignment exists and is PENDING, reject old assignment and create new one
    let wasChanged = false;
    if (existingAssignment && existingAssignment.status === "PENDING") {
      wasChanged = true;

      // Unreserve stock from old trader
      await this.prisma.supplierListing.updateMany({
        where: {
          itemId: itemId,
          supplierId: existingAssignment.supplierId,
        },
        data: {
          reservedStock: { decrement: orderItem.quantity },
        },
      });

      // Mark old assignment as REJECTED
      await this.prisma.orderAssignment.update({
        where: { id: existingAssignment.id },
        data: {
          status: "REJECTED",
          respondedAt: new Date(),
        },
      });

      this.logger.log(
        `Admin ${adminId} changed assignment for order ${orderId}, item ${itemId} from trader ${existingAssignment.supplierId} to ${traderId}`
      );
    }

    // Check stock availability
    if ((listing.stock || 0) < orderItem.quantity) {
      throw new BadRequestException(
        `Insufficient stock. Available: ${listing.stock}, Required: ${orderItem.quantity}`
      );
    }

    // Get timeout setting
    const timeoutSetting = await this.prisma.systemSetting.findUnique({
      where: { key: "supplier_accept_timeout_minutes" },
    });
    const timeoutMinutes = timeoutSetting
      ? parseInt(timeoutSetting.value, 10)
      : 60; // default 60 minutes

    const timeoutAt = new Date();
    timeoutAt.setMinutes(timeoutAt.getMinutes() + timeoutMinutes);

    // Create assignment
    const assignment = await this.prisma.orderAssignment.create({
      data: {
        orderId,
        itemId,
        supplierId: traderId,
        supplierScore: listing.supplierScore || 0,
        attemptOrder: 1,
        status: "PENDING",
        timeoutAt,
      },
      include: {
        supplier: {
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        item: true,
      },
    });

    // Reserve stock
    await this.prisma.supplierListing.update({
      where: { id: listing.id },
      data: {
        reservedStock: { increment: orderItem.quantity },
      },
    });

    this.logger.log(
      `Manually assigned trader ${traderId} to order ${orderId}, item ${itemId} by admin ${adminId}`
    );

    return {
      assignment,
      wasChanged,
      warning: wasChanged
        ? "Previous assignment was replaced. The previous trader has been notified."
        : undefined,
    };
  }

  /**
   * Get available traders for an item with stock and pricing
   */
  async getAvailableTradersForItem(itemId: string, quantity: number = 1) {
    const listings = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
        stock: { gte: quantity },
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
      orderBy: [
        { supplierScore: "desc" },
        { minPrice: "asc" },
      ],
    });

    return listings.map((listing) => ({
      id: listing.supplierId,
      user: listing.supplier.user,
      stock: listing.stock,
      minPrice: listing.minPrice,
      maxPrice: listing.maxPrice,
      leadTimeDays: listing.leadTimeDays,
      shippingCost: listing.shippingCost,
      supplierScore: listing.supplierScore || 0, // supplierScore is on the listing, not the trader
      listingId: listing.id,
    }));
  }
}
