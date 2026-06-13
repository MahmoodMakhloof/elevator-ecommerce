import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrderStatus, PaymentMethod, DepositStatus } from "@prisma/client";
import {
  POLICY_KEYS,
  getNumericSettings,
} from "../common/platform-settings.util";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { ShippingCostService } from "../shipping/shipping-cost.service";
import { SectionsService } from "../sections/sections.service";
import { InvoiceService } from "../payments/invoice.service";
import { LoyaltyService } from "../loyalty/loyalty.service";

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private activityLogsService: ActivityLogsService,
    private pricingEngine: PricingEngineService,
    private supplierAssign: SupplierAssignService,
    private subOrdersService: SubOrdersService,
    private shippingCostService: ShippingCostService,
    private sectionsService: SectionsService,
    private invoiceService: InvoiceService,
    private loyaltyService: LoyaltyService
  ) {}

  async create(userId: string, dto: CreateOrderDto) {
    // Fake-order protection: a customer auto-blocked for repeated customer-fault
    // delivery failures (no-show / refusal) cannot place new orders. Checked up
    // front so no pricing, planning or supplier work is wasted on the attempt.
    const customer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, trustStatus: true },
    });
    if (customer?.trustStatus === "BLOCKED") {
      throw new ForbiddenException(
        "حسابك موقوف مؤقتاً عن إنشاء طلبات جديدة بسبب تكرار فشل التوصيل بسببك. تواصل مع خدمة العملاء لإعادة التفعيل."
      );
    }

    await this.assertWalletNotInDebt(userId);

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

      // Calculate adminMargin correctly: finalPrice - internalSupplierPrice
      // This ensures consistency even if pricing.adminMargin doesn't match
      const calculatedAdminMargin = pricing.finalPrice - chosen.internalSupplierPrice;
      
      orderItemsData.push({
        itemId: item.itemId,
        quantity: item.quantity,
        price: pricing.finalPrice,
        subtotal,
        internalSupplierPrice: chosen.internalSupplierPrice,
        adminMargin: calculatedAdminMargin > 0 ? calculatedAdminMargin : pricing.adminMargin,
      });
    }

    // ── Loyalty discount ─────────────────────────────────────────────────
    // Funded entirely from the platform margin (never from suppliers), hard-
    // capped by the margin guard so a discounted order can't lose money.
    // The discount is distributed across item prices proportionally to each
    // item's margin contribution, so sub-order totals/margins — and therefore
    // supplier commissions — absorb it automatically downstream.
    const orderMarginForLoyalty = orderItemsData.reduce(
      (sum, oi) => sum + (oi.adminMargin || 0) * oi.quantity,
      0
    );
    const { tier: loyaltyTier, discount: loyaltyDiscount } =
      await this.loyaltyService.computeOrderDiscount(userId, total, orderMarginForLoyalty);

    if (loyaltyDiscount > 0 && orderMarginForLoyalty > 0) {
      let allocated = 0;
      for (let i = 0; i < orderItemsData.length; i++) {
        const oi = orderItemsData[i];
        const itemMarginTotal = (oi.adminMargin || 0) * oi.quantity;
        const isLast = i === orderItemsData.length - 1;
        // Last item absorbs the rounding remainder so Σ shares === discount exactly
        const share = isLast
          ? loyaltyDiscount - allocated
          : Math.min(
              Math.round((loyaltyDiscount * itemMarginTotal) / orderMarginForLoyalty),
              loyaltyDiscount - allocated
            );
        allocated += share;
        if (share <= 0) continue;

        oi.subtotal = Math.round((oi.subtotal - share) * 100) / 100;
        oi.price = Math.round((oi.subtotal / oi.quantity) * 100) / 100;
        oi.adminMargin = Math.round((oi.price - oi.internalSupplierPrice) * 100) / 100;
      }
      total -= loyaltyDiscount;
      this.logger.log(
        `Applied loyalty discount ${loyaltyDiscount} EGP (tier ${loyaltyTier}) for user ${userId}`
      );
    }

    // Extract destination section from dto or shipping address
    let destinationSectionId = dto.destinationSectionId;
    if (!destinationSectionId && dto.shippingAddress?.governorate) {
      // Try to find section by governorate name
      try {
        const sections = await this.sectionsService.findAll(undefined, true);
        const matchingSection = sections.find(
          (s) => s.name.toLowerCase() === dto.shippingAddress.governorate.toLowerCase() ||
                 s.nameAr?.toLowerCase() === dto.shippingAddress.governorate.toLowerCase()
        );
        if (matchingSection) {
          destinationSectionId = matchingSection.id;
        }
      } catch (error) {
        this.logger.warn(`Could not find section for governorate: ${dto.shippingAddress.governorate}`);
      }
    }

    // SECURITY: Never trust a client-supplied shipping cost — a buyer could send
    // 0 (or a negative value) to zero out / reduce their order total. Real
    // shipping is computed server-side per sub-order after trader assignment, so
    // the order-level shipping starts at 0 regardless of what the client sends.
    let calculatedShippingCost = 0;
    // Skip shipping cost calculation at checkout - will be calculated per suborder after trader assignment
    if (false && destinationSectionId && itemBasedOrders.length > 0) {
      try {
        const shippingItems = itemBasedOrders.map((item) => ({
          itemId: item.itemId!,
          quantity: item.quantity,
        }));

        const shippingResult = await this.shippingCostService.calculateShippingCost({
          items: shippingItems,
          destinationSectionId,
          sourceSectionId: undefined, // Will be calculated per suborder later
        });

        calculatedShippingCost = shippingResult.cost;
        this.logger.log(`Calculated shipping cost: ${calculatedShippingCost} EGP for order items`);
      } catch (error) {
        this.logger.warn(`Could not calculate shipping cost: ${error.message}`);
        // Use provided shipping cost or default to 0
      }
    }

    // Add shipping cost and round total to integer
    total = Math.round(total + calculatedShippingCost);

    // Always use CASH_ON_DELIVERY for the order payment method
    const paymentMethod: PaymentMethod = PaymentMethod.CASH_ON_DELIVERY;

    // Calculate admin margin (round to integer)
    const adminMargin = Math.round(total - totalInternalSupplierPrice);

    // Fake-order protection: COD orders above the customer's tiered cap aren't
    // rejected — they're held pending a deposit so a supplier is never committed
    // to a large unpaid order from an unproven buyer.
    const deposit = await this.resolveDepositRequirement(userId, total);
    const depositRequired = deposit.depositStatus === DepositStatus.PENDING;

    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // A deposit-held order waits in PENDING until the deposit is confirmed;
    // otherwise it is CONFIRMED and fulfillment starts immediately.
    const initialOrderStatus = depositRequired ? "PENDING" : "CONFIRMED";
    const initialPaymentStatus = "PENDING"; // Payment status stays PENDING until full payment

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
        shippingCost: calculatedShippingCost,
        destinationSectionId,
        status: initialOrderStatus,
        paymentStatus: initialPaymentStatus,
        total,
        internalSupplierPrice:
          totalInternalSupplierPrice > 0 ? totalInternalSupplierPrice : null,
        adminMargin: adminMargin > 0 ? adminMargin : null,
        depositStatus: deposit.depositStatus,
        depositPercent: deposit.depositPercent,
        depositAmount: deposit.depositAmount,
        loyaltyTier,
        loyaltyDiscount,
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

    // Deposit-held orders DON'T create sub-orders or notify suppliers yet — no
    // supplier is committed to a large unpaid order until the deposit settles.
    // OrdersService.settleDeposit releases this same fulfillment once confirmed.
    if (!depositRequired) {
      // Create SubOrders for this order
      try {
        await this.subOrdersService.createSubOrdersForOrder(order.id);
        this.logger.log(`SubOrders created for order ${order.id}`);
      } catch (err) {
        this.logger.error(`Failed to create SubOrders for order ${order.id}:`, err);
        // Don't fail order creation if SubOrder creation fails
      }
    }

    // Issue the customer invoice (idempotent). Non-fatal: never block checkout
    // on invoice generation — it can be regenerated later from the order.
    try {
      await this.invoiceService.createInvoiceForOrder(order.id);
    } catch (err) {
      this.logger.error(`Failed to create invoice for order ${order.id}:`, err);
    }

    // Do NOT decrement stock here; decrement on supplier acceptance for best practice

    // Create notifications
    try {
      if (depositRequired) {
        await this.notifyDepositRequired(order.id, order.orderNumber, userId, deposit);
      } else {
        const userName = (order as any).user?.name || "Customer";
        await this.notificationsService.notifyOrderCreated(
          order.id,
          order.orderNumber,
          userName,
          Array.from(supplierIds)
        );
      }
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

    // Return order
    return {
      order,
      paymentMethod: paymentMethod,
      depositRequired,
      deposit: depositRequired
        ? {
            percent: deposit.depositPercent,
            amount: deposit.depositAmount,
            message:
              "هذا الطلب يتجاوز حد الدفع عند الاستلام لحسابك. مطلوب دفع عربون لتأكيد الطلب قبل بدء التنفيذ.",
          }
        : null,
    };
  }

  /** Blocks new orders while the customer's wallet carries debt (negative balance). */
  async assertWalletNotInDebt(userId: string): Promise<void> {
    const wallet = await this.prisma.customerWallet.findUnique({ where: { userId } });
    if (wallet && wallet.balance < -0.005) {
      throw new BadRequestException(
        "Your wallet has an outstanding balance. Please settle it before placing new orders.",
      );
    }
  }

  /**
   * Tiered COD cap → deposit decision for a customer placing a COD order.
   * Cap = base + (delivered orders × increment), capped at max. Orders within
   * the cap need no deposit; orders above it are held pending a deposit of
   * `order_deposit_percent` of the total. base = 0 disables the feature.
   */
  private async resolveDepositRequirement(
    userId: string,
    total: number
  ): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }> {
    const none = {
      depositStatus: DepositStatus.NOT_REQUIRED,
      depositPercent: 0,
      depositAmount: 0,
    };

    const settings = await getNumericSettings(this.prisma, [
      POLICY_KEYS.COD_CAP_BASE,
      POLICY_KEYS.COD_CAP_INCREMENT,
      POLICY_KEYS.COD_CAP_MAX,
      POLICY_KEYS.ORDER_DEPOSIT_PERCENT,
    ]);

    const base = settings[POLICY_KEYS.COD_CAP_BASE];
    if (!base || base <= 0) return none; // feature disabled

    const deliveredOrders = await this.prisma.order.count({
      where: { userId, status: "DELIVERED" },
    });

    const increment = settings[POLICY_KEYS.COD_CAP_INCREMENT] || 0;
    const max = settings[POLICY_KEYS.COD_CAP_MAX] || 0;
    let cap = base + deliveredOrders * increment;
    if (max > 0) cap = Math.min(cap, max);

    if (total <= cap) return none;

    const percent = settings[POLICY_KEYS.ORDER_DEPOSIT_PERCENT] || 0;
    if (percent <= 0) return none; // deposit disabled but cap set → let it through
    return {
      depositStatus: DepositStatus.PENDING,
      depositPercent: percent,
      depositAmount: Math.round(total * percent),
    };
  }

  /** Notify the buyer (and admins) that a deposit is required to release the order. */
  private async notifyDepositRequired(
    orderId: string,
    orderNumber: string,
    userId: string,
    deposit: { depositPercent: number; depositAmount: number }
  ): Promise<void> {
    await this.notificationsService.create({
      userId,
      type: "SYSTEM_ALERT" as any,
      title: "مطلوب عربون لتأكيد الطلب",
      message: `طلبك رقم ${orderNumber} يتجاوز حد الدفع عند الاستلام لحسابك. مطلوب عربون ${Math.round(
        deposit.depositPercent * 100
      )}% (${deposit.depositAmount} ج) لتأكيد الطلب وبدء التنفيذ.`,
      metadata: { orderId, depositAmount: deposit.depositAmount },
    });

    const admins = await this.prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    if (admins.length) {
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: "SYSTEM_ALERT" as any,
          title: "طلب كبير بانتظار عربون",
          message: `الطلب ${orderNumber} محجوز بانتظار عربون ${deposit.depositAmount} ج. لن يُسند لمورد قبل تأكيد العربون.`,
          metadata: { orderId, depositAmount: deposit.depositAmount },
        })),
      });
    }
  }

  /**
   * Admin settles a held large-order deposit. CONFIRM = funds received;
   * WAIVE = exceptionally released without payment. Either way the held order
   * is moved to CONFIRMED and its fulfillment (sub-orders + supplier
   * assignment) is released now — the work that was deferred at checkout.
   */
  async settleDeposit(
    orderId: string,
    adminId: string,
    action: "CONFIRM" | "WAIVE"
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        status: true,
        depositStatus: true,
        depositAmount: true,
      },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }
    if (order.depositStatus !== DepositStatus.PENDING) {
      throw new BadRequestException(
        `Order deposit is not pending (current: ${order.depositStatus}). Nothing to settle.`
      );
    }

    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        depositStatus:
          action === "WAIVE" ? DepositStatus.WAIVED : DepositStatus.CONFIRMED,
        depositConfirmedAt: new Date(),
        depositConfirmedBy: adminId,
        status: "CONFIRMED",
      },
    });

    // Release the held fulfillment. createSubOrdersForOrder is idempotent
    // (no-ops if sub-orders already exist) and assigns/notifies suppliers.
    try {
      await this.subOrdersService.createSubOrdersForOrder(orderId);
    } catch (err) {
      this.logger.error(
        `Failed to release fulfillment for order ${orderId} after deposit ${action}:`,
        err
      );
    }

    try {
      await this.notificationsService.create({
        userId: order.userId,
        type: "SYSTEM_ALERT" as any,
        title: "تم تأكيد طلبك",
        message:
          action === "WAIVE"
            ? `تم إعفاء العربون وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`
            : `تم استلام العربون وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`,
        metadata: { orderId },
      });
      await this.activityLogsService.logOrderStatusChanged(
        orderId,
        adminId,
        order.orderNumber,
        order.status,
        "CONFIRMED"
      );
    } catch (err) {
      this.logger.error(`Post-settle notification failed for order ${orderId}:`, err);
    }

    return { message: "Deposit settled", action, depositAmount: order.depositAmount };
  }

  /** Orders held awaiting a large-order deposit (admin queue). */
  async findPendingDeposit() {
    return this.prisma.order.findMany({
      where: { depositStatus: DepositStatus.PENDING },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { select: { id: true, quantity: true } },
      },
    });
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

    // Filter listings that have enough stock. Listings owned by deactivated
    // or unverified traders must never be selected for assignment — this
    // mirrors PricingEngineService.getItemPrice, which excludes them from the
    // public price/stock; otherwise an order could be committed to a trader
    // the platform has disabled.
    const viable = listings.filter(
      (l) =>
        l.supplier?.isActive &&
        l.supplier?.isVerified &&
        (l.stock || 0) >= (qtyMap.get(l.itemId) || 1)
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
        price: l.supplierPrice,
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
        subOrders: {
          include: {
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
            trader: {
              include: {
                user: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
          orderBy: {
            createdAt: "asc",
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

    // Ensure suborders are included in response
    // If Prisma didn't include them, fetch them separately
    try {
      if (!order.subOrders || (Array.isArray(order.subOrders) && order.subOrders.length === 0)) {
        const subOrdersCount = await this.prisma.subOrder.count({
          where: { orderId: id }
        }).catch(() => 0);
        
        if (subOrdersCount > 0) {
          // Fetch suborders separately
          const subOrders = await this.prisma.subOrder.findMany({
            where: { orderId: id },
            include: {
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
              trader: {
                include: {
                  user: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              createdAt: "asc",
            },
          }).catch(() => []);
          
          if (subOrders && subOrders.length > 0) {
            (order as any).subOrders = subOrders;
          }
        }
      }
    } catch (error) {
      // Silently fail - don't crash the server
      this.logger.error(`Error processing suborders for order ${id}:`, error);
    }

    return order;
  }

  // Explicit order-status state machine. Forward progress + cancellation from
  // any non-terminal state are allowed; backward moves and any transition out
  // of a terminal state (DELIVERED/CANCELLED) are rejected.
  private static readonly ORDER_STATUS_TRANSITIONS: Record<
    OrderStatus,
    OrderStatus[]
  > = {
    PENDING: ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
    CONFIRMED: ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
    PROCESSING: ["SHIPPED", "DELIVERED", "CANCELLED"],
    SHIPPED: ["DELIVERED", "CANCELLED"],
    DELIVERED: [],
    CANCELLED: [],
  };

  async updateStatus(
    id: string,
    status: OrderStatus,
    userId: string,
    userRole: string
  ) {
    const order = await this.findOne(id, userId, userRole);
    const oldStatus = order.status;

    // SECURITY: Customers must never drive their own order's fulfilment status
    // (e.g. self-mark DELIVERED, which would flag the order paid and accrue
    // commission for undelivered goods). Only staff/traders manage status.
    if (userRole === "CUSTOMER") {
      throw new ForbiddenException(
        "You are not allowed to change the order status."
      );
    }

    // Validate the transition against the state machine to block illegal jumps
    // and resurrection of terminal orders.
    if (oldStatus !== status) {
      const allowed =
        OrdersService.ORDER_STATUS_TRANSITIONS[oldStatus as OrderStatus] ?? [];
      if (!allowed.includes(status)) {
        throw new BadRequestException(
          `Cannot change order status from ${oldStatus} to ${status}.`
        );
      }
    }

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

  /**
   * Create/confirm SubOrders for order
   * This method ensures SubOrders are created (if not already) and confirms them
   */
  async createAssignmentsForOrder(orderId: string) {
    try {
      // First, ensure SubOrders are created (if not already)
      await this.subOrdersService.createSubOrdersForOrder(orderId);
      
      // Then confirm them (trigger assignment)
      await this.subOrdersService.confirmSubOrdersForOrder(orderId);
      
      this.logger.log(`SubOrders created and confirmed for order ${orderId}`);
    } catch (err) {
      this.logger.error(`Failed to create/confirm SubOrders for order ${orderId}:`, err);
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
        { supplierPrice: "asc" },
      ],
    });

    return listings.map((listing) => ({
      id: listing.supplierId,
      user: listing.supplier.user,
      stock: listing.stock,
      supplierPrice: listing.supplierPrice,
      leadTimeDays: listing.leadTimeDays,
      shippingCost: listing.shippingCost,
      supplierScore: listing.supplierScore || 0, // supplierScore is on the listing, not the trader
      listingId: listing.id,
    }));
  }

  /**
   * Estimate shipping cost for items before order creation (for checkout)
   */
  async estimateShippingCost(items: Array<{ itemId: string; quantity: number }>, destinationSectionId: string) {
    try {
      const result = await this.shippingCostService.calculateShippingCost({
        items,
        destinationSectionId,
        sourceSectionId: undefined, // Will be calculated per suborder after assignment
      });

      return result;
    } catch (error) {
      this.logger.error(`Error estimating shipping cost: ${error.message}`);
      throw new BadRequestException(`Could not estimate shipping cost: ${error.message}`);
    }
  }
}
