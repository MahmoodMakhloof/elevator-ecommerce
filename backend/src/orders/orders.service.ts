import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateOrderDto,
  MAX_ORDER_LINES,
  MAX_ORDER_LINE_QUANTITY,
} from "./dto/create-order.dto";
import {
  Prisma,
  OrderStatus,
  PaymentMethod,
  DepositStatus,
  NotificationType,
  ActivityType,
} from "@prisma/client";
import {
  POLICY_KEYS,
  getNumericSettings,
  getPlatformBankDetails,
} from "../common/platform-settings.util";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { FulfillmentSummary, SubOrdersService } from "../sub-orders/sub-orders.service";
import { buildOrderTimeline } from "./order-timeline.util";
import { ShippingCostService } from "../shipping/shipping-cost.service";
import { SectionsService } from "../sections/sections.service";
import { InvoiceService } from "../payments/invoice.service";
import { LoyaltyService } from "../loyalty/loyalty.service";
import { loadTraderOrders } from "./trader-order-view.util";
import { RECEIPT_UPLOAD_URL } from "./dto/submit-payment-receipt.dto";
import { Decimal, DecimalLike, round2, sum, toDecimal } from "../common/money.util";
import { WalletService } from "../wallet/wallet.service";
import {
  StockShortfall,
  insufficientStockException,
} from "./stock-error.util";
import { stripSupplierIdentity, stripInternalCostFields } from "../common/supplier-privacy";

/** The assignment outcome, or why releasing fulfillment failed outright. */
type FulfillmentSettleOutcome =
  | FulfillmentSummary
  | { status: "FAILED"; assigned: 0; awaitingAssignment: 0; error: string };

const failedFulfillment = (err: unknown): FulfillmentSettleOutcome => ({
  status: "FAILED",
  assigned: 0,
  awaitingAssignment: 0,
  error: err instanceof Error ? err.message : String(err),
});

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
    private loyaltyService: LoyaltyService,
    private walletService: WalletService
  ) {}

  /**
   * Server-side twin of the CreateOrderDto rules: every quantity is a whole
   * number in [1, MAX_ORDER_LINE_QUANTITY], there are at most MAX_ORDER_LINES
   * lines, and no item appears twice.
   */
  private assertValidOrderLines(items: Array<{ itemId?: string; quantity: number }>) {
    if (items.length > MAX_ORDER_LINES) {
      throw new BadRequestException(`Order cannot contain more than ${MAX_ORDER_LINES} items`);
    }
    const seen = new Set<string>();
    for (const item of items) {
      const q = item.quantity;
      if (!Number.isInteger(q) || q < 1 || q > MAX_ORDER_LINE_QUANTITY) {
        throw new BadRequestException("Each item quantity must be a whole number of at least 1");
      }
      if (seen.has(item.itemId!)) {
        throw new BadRequestException("Each item may appear only once per order");
      }
      seen.add(item.itemId!);
    }
  }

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

    // Defense in depth behind the DTO: a zero/negative/fractional quantity
    // would price a line at ≤ 0 and let a buyer net the order total down, and
    // a repeated itemId would double-reserve against one stock check.
    this.assertValidOrderLines(itemBasedOrders);

    let total = toDecimal(0);
    let selectedSupplierId: string | null = null;
    let totalInternalSupplierPrice = toDecimal(0);
    const orderItemsData: any[] = [];

    // Build a grouped supplier plan to minimize number of suppliers and cost
    const itemsForPlan = itemBasedOrders.map((i) => ({
      itemId: i.itemId!,
      quantity: i.quantity,
    }));

    // Display names for every ordered item, loaded once. Both the pre-check
    // below and the in-transaction re-check name the offending product in the
    // rejection instead of echoing a raw id at the customer.
    const itemNames = await this.loadItemDisplayNames(
      itemsForPlan.map((i) => i.itemId)
    );

    // Availability pre-check across ALL lines before any of them is priced in,
    // so a cart holding several out-of-stock products reports every one of them
    // at once instead of one failed checkout attempt per product.
    const pricingByItem = new Map<string, any>();
    const shortfalls: StockShortfall[] = [];
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;

      // Get pricing from pricing engine
      const pricing = await this.pricingEngine.getItemPrice(
        item.itemId,
        userId
      );
      pricingByItem.set(item.itemId, pricing);

      if (pricing.stockAvailability.totalStock < item.quantity) {
        shortfalls.push({
          itemId: item.itemId,
          name: itemNames.get(item.itemId) ?? item.itemId,
          available: Math.max(0, pricing.stockAvailability.totalStock),
          requested: item.quantity,
        });
      }
    }

    if (shortfalls.length > 0) {
      throw insufficientStockException(shortfalls);
    }

    // Plan suppliers only now, with each item's customer price as a ceiling:
    // the planner prefers one supplier for the whole cart, and without the
    // ceiling it would pick a listing the pricing engine ignored as an
    // outlier (e.g. mis-keyed at 50×), selling that line below cost.
    const priceCeilings = new Map<string, Decimal>(
      [...pricingByItem.entries()].map(([itemId, p]) => [itemId, toDecimal(p.finalPrice)])
    );
    const groupedPlan = await this.planSuppliersForOrder(itemsForPlan, priceCeilings);

    // Process new item-based orders
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;

      const pricing = pricingByItem.get(item.itemId);

      // Use grouped plan selection per item
      const chosen = groupedPlan.get(item.itemId!);
      if (!chosen) {
        throw new BadRequestException(
          `No available supplier for item ${item.itemId}`
        );
      }

      const finalPrice = toDecimal(pricing.finalPrice);
      const internalPrice = toDecimal(chosen.internalSupplierPrice ?? 0);
      const subtotal = round2(finalPrice.times(item.quantity));
      total = total.plus(subtotal);
      if (!selectedSupplierId) {
        selectedSupplierId = chosen.supplierId;
      }
      totalInternalSupplierPrice = totalInternalSupplierPrice.plus(
        internalPrice.times(item.quantity)
      );

      // The platform's spread on this line against the supplier the planner
      // actually chose. Zero is a legitimate at-cost sale. Negative would pay
      // the supplier more than the customer pays, and accrual refuses a
      // negative margin at delivery, so the loss would go unrecorded: refuse
      // the checkout instead, before any stock is reserved.
      const calculatedAdminMargin = finalPrice.minus(internalPrice);
      if (calculatedAdminMargin.lt(0)) {
        this.logger.error(
          `Refusing checkout: item ${item.itemId} priced ${finalPrice} below chosen supplier ${chosen.supplierId} cost ${internalPrice}`
        );
        throw new ConflictException(
          `سعر "${itemNames.get(item.itemId) ?? item.itemId}" اتغيّر. حدّث السلة وحاول تاني.`
        );
      }

      orderItemsData.push({
        itemId: item.itemId,
        quantity: item.quantity,
        price: finalPrice,
        subtotal,
        internalSupplierPrice: internalPrice,
        adminMargin: calculatedAdminMargin,
        reservedSupplierId: chosen.supplierId,
      });
    }

    // ── Loyalty discount ─────────────────────────────────────────────────
    // Funded entirely from the platform margin (never from suppliers), hard-
    // capped by the margin guard so a discounted order can't lose money.
    // The discount is distributed across item prices proportionally to each
    // item's margin contribution, so sub-order totals/margins — and therefore
    // supplier commissions — absorb it automatically downstream.
    const orderMarginForLoyalty = orderItemsData.reduce(
      (acc, oi) => acc.plus(toDecimal(oi.adminMargin ?? 0).times(oi.quantity)),
      toDecimal(0)
    );
    const { tier: loyaltyTier, discount: loyaltyDiscountNumber } =
      await this.loyaltyService.computeOrderDiscount(
        userId,
        total,
        orderMarginForLoyalty
      );
    const loyaltyDiscount = toDecimal(loyaltyDiscountNumber);

    if (loyaltyDiscount.gt(0) && orderMarginForLoyalty.gt(0)) {
      let allocated = toDecimal(0);
      for (let i = 0; i < orderItemsData.length; i++) {
        const oi = orderItemsData[i];
        const itemMarginTotal = toDecimal(oi.adminMargin ?? 0).times(
          oi.quantity
        );
        const isLast = i === orderItemsData.length - 1;
        // Last item absorbs the rounding remainder so Σ shares === discount exactly
        const share = isLast
          ? loyaltyDiscount.minus(allocated)
          : Decimal.min(
              round2(
                loyaltyDiscount.times(itemMarginTotal).div(orderMarginForLoyalty)
              ),
              loyaltyDiscount.minus(allocated)
            );
        allocated = allocated.plus(share);
        if (share.lte(0)) continue;

        oi.subtotal = round2(toDecimal(oi.subtotal).minus(share));
        oi.price = round2(toDecimal(oi.subtotal).div(oi.quantity));
        oi.adminMargin = round2(
          toDecimal(oi.price).minus(toDecimal(oi.internalSupplierPrice))
        );
      }
      total = total.minus(loyaltyDiscount);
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

    // This method only ever handles item-based (parts) orders — see the
    // itemBasedOrders guard above — and every one of them ships somewhere.
    // An unresolved destination (no destinationSectionId, and no section
    // name-matches shippingAddress.governorate) must not fall through to
    // free (0-cost) shipping: reject it outright.
    if (!destinationSectionId) {
      throw new BadRequestException(
        "اختار محافظة صحيحة — مابنشحنش من غير محافظة معروفة.",
      );
    }

    // A governorate closed for parts orders ships nothing at all — hidden at
    // checkout (SectionsService.findAll ordersEnabled filter) and rejected
    // here as a defense-in-depth server-side gate.
    await this.assertOrdersEnabled(destinationSectionId);

    // SECURITY: Never trust a client-supplied shipping cost — a buyer could send
    // 0 (or a negative value) to zero out / reduce their order total. Real
    // shipping is computed server-side. Never trust a client-supplied fee.
    let calculatedShippingCost = toDecimal(0);
    // Store a server-calculated estimate; the supplier finalizes shipment size.
    if (destinationSectionId && itemBasedOrders.length > 0) {
      try {
        const shippingItems = itemBasedOrders.map((item) => ({
          itemId: item.itemId!,
          quantity: item.quantity,
        }));

        const shippingResult = await this.shippingCostService.calculateClassShippingCost({
          items: shippingItems,
          destinationSectionId,
          sourceSectionId: undefined, // Will be calculated per suborder later
        });

        calculatedShippingCost = toDecimal(shippingResult.cost);
        this.logger.log(`Calculated shipping cost: ${calculatedShippingCost} EGP for order items`);
      } catch (error) {
        this.logger.warn(`Could not calculate shipping cost: ${error.message}`);
        throw new BadRequestException("تعذر حساب الشحن. راجع المحافظة وبيانات الأصناف.");
      }
    }

    // Add shipping cost and round total to integer
    total = round2(total.plus(calculatedShippingCost));
    if (!total.gt(0)) {
      throw new BadRequestException("Order total must be greater than zero");
    }

    // Honour the requested payment method. There is no online payment: an order
    // is either collected in cash on delivery or paid by bank transfer, and a
    // transfer is verified by an admin from the receipt the customer uploads.
    const requestedMethod =
      (dto.paymentMethod as PaymentMethod) || PaymentMethod.CASH_ON_DELIVERY;
    const paymentMethod: PaymentMethod = requestedMethod;

    // Calculate admin margin (round to integer)
    const adminMargin = round2(total.minus(calculatedShippingCost).minus(totalInternalSupplierPrice));

    // Fake-order protection: orders above the customer's tiered cap aren't
    // rejected — they're held pending money in hand so a supplier is never
    // committed to a large unpaid order from an unproven buyer. A customer who
    // opted to prepay the whole order by transfer is held the same way.
    const deposit = await this.resolvePaymentHold(
      userId,
      total,
      paymentMethod,
      dto.bankTransferAmount
    );
    const depositRequired = deposit.depositStatus === DepositStatus.PENDING;

    // A held order waits in PENDING until an admin confirms the money arrived;
    // otherwise it is CONFIRMED and fulfillment starts immediately.
    const initialOrderStatus = depositRequired ? "PENDING" : "CONFIRMED";
    const initialPaymentStatus = "PENDING"; // stays PENDING until paid in full

    // Create order with items in a transaction. Lock the chosen supplier listings
    // and re-check stock atomically to prevent overselling under concurrency.
    const chosenSupplierByItem = new Map<string, string>();
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;
      const chosen = groupedPlan.get(item.itemId);
      if (chosen) {
        chosenSupplierByItem.set(item.itemId, chosen.supplierId);
      }
    }

    // Retry on order-number unique constraint collisions. The random suffix makes
    // collisions unlikely, but under high concurrency Date.now() can collide.
    const maxRetries = 5;
    let order: any;
    let lastError: any;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      try {
        order = await this.prisma.$transaction(async (tx) => {
          // Lock chosen supplier listings, ALWAYS in the same order.
          //
          // These used to be taken in cart order, so two shoppers whose carts
          // shared products in opposite order grabbed the same rows in
          // opposite order and deadlocked. Sorting by itemId gives every
          // transaction one global ordering, which makes that impossible.
          const lockOrder = [...chosenSupplierByItem.entries()].sort(
            ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)
          );
          for (const [itemId, supplierId] of lockOrder) {
            await tx.$queryRaw`SELECT id FROM supplier_listings WHERE itemId = ${itemId} AND supplierId = ${supplierId} FOR UPDATE`;
          }

          // Re-check available stock after locking. Available = physical stock minus
          // reservations already held by pending orders. A shortfall here means
          // another customer reserved the units between pricing and commit, so
          // the rejection says exactly that rather than blaming the cart.
          const racedShortfalls: StockShortfall[] = [];
          for (const item of itemBasedOrders) {
            if (!item.itemId) continue;
            const supplierId = chosenSupplierByItem.get(item.itemId);
            if (!supplierId) continue;
            const listing = await tx.supplierListing.findUnique({
              where: {
                itemId_supplierId: {
                  itemId: item.itemId,
                  supplierId,
                },
              },
              select: { stock: true, reservedStock: true },
            });
            const available = (listing?.stock || 0) - (listing?.reservedStock || 0);
            if (available < item.quantity) {
              racedShortfalls.push({
                itemId: item.itemId,
                name: itemNames.get(item.itemId) ?? item.itemId,
                available: Math.max(0, available),
                requested: item.quantity,
              });
            }
          }

          if (racedShortfalls.length > 0) {
            throw insufficientStockException(racedShortfalls, {
              concurrent: true,
            });
          }

          // Re-check the loyalty monthly cap under a lock (M12).
          // computeOrderDiscount read "used this month" before this transaction,
          // so two checkouts by the same customer placed together could each
          // spend the same remaining cap. assertMonthlyCapInTx locks the user
          // row FOR UPDATE and re-reads the month's usage on this tx; the second
          // checkout waits here and then sees the first order. Item prices were
          // already built around the discount, so it cannot be shrunk in place:
          // an exhausted cap fails the checkout (409) and the retry recomputes.
          //
          // LOCK ORDER — listings (sorted by itemId) first, then the user row.
          // Every checkout already touches the user row after the listings: the
          // order INSERT below takes a shared FK lock on users(userId). Taking
          // the explicit lock at the same point keeps one global order
          // (listings → user) for discounted and undiscounted checkouts alike.
          // Locking the user first would invert it against an undiscounted
          // checkout by the same customer (listing held, waiting for the FK
          // lock on the user row held by us, while we wait for the listing) —
          // a deadlock. Different customers never share a user row.
          if (loyaltyDiscount.gt(0)) {
            await this.loyaltyService.assertMonthlyCapInTx(tx, userId, loyaltyDiscount);
          }

          // Create the order first so we have an order id, then reserve stock.
          const createdOrder = await tx.order.create({
            data: {
              orderNumber,
          userId,
          traderId: selectedSupplierId,
          paymentMethod: paymentMethod,
          shippingAddress: dto.shippingAddress,
          billingAddress: dto.billingAddress,
          notes: dto.notes,
          shippingCost: calculatedShippingCost.toNumber(),
          destinationSectionId,
          status: initialOrderStatus,
          paymentStatus: initialPaymentStatus,
          stockReservedAtCheckout: true,
          total: total.toNumber(),
          internalSupplierPrice:
            totalInternalSupplierPrice.gt(0)
              ? totalInternalSupplierPrice.toNumber()
              : null,
          adminMargin: adminMargin.toNumber(),
          depositStatus: deposit.depositStatus,
          depositPercent: deposit.depositPercent,
          depositAmount: deposit.depositAmount,
          loyaltyTier,
          loyaltyDiscount: loyaltyDiscount.toNumber(),
          orderItems: {
            create: orderItemsData.map((oi) => ({
              ...oi,
              price: oi.price.toNumber(),
              subtotal: oi.subtotal.toNumber(),
              internalSupplierPrice: oi.internalSupplierPrice.toNumber(),
              adminMargin: oi.adminMargin?.toNumber() ?? null,
            })),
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

      // Reserve stock for every item so concurrent checkouts cannot oversell the
      // same physical inventory. The reservation is released on cancellation and
      // converted to a real decrement when the supplier accepts the sub-order.
      for (const item of itemBasedOrders) {
        if (!item.itemId) continue;
        const supplierId = chosenSupplierByItem.get(item.itemId);
        if (!supplierId) continue;
        await tx.supplierListing.update({
          where: {
            itemId_supplierId: {
              itemId: item.itemId,
              supplierId,
            },
          },
          data: {
            reservedStock: { increment: item.quantity },
          },
        });
      }

      return createdOrder;
        });
        break; // success
      } catch (err: any) {
        lastError = err;
        // Retry on order-number unique constraint collisions.
        if (err.code === "P2002" && err.meta?.target?.includes("orderNumber")) {
          continue;
        }
        // ...and on a lost deadlock/write-conflict race (P2034). Sorted lock
        // ordering above should prevent these, but MySQL can still pick this
        // transaction as the victim under gap-lock contention, and a retry is
        // exactly the right answer — the alternative is a raw 500 at checkout.
        if (err.code === "P2034" && attempt < maxRetries - 1) {
          this.logger.warn(
            `Checkout transaction lost a write conflict (attempt ${attempt + 1}/${maxRetries}); retrying`
          );
          continue;
        }
        throw err;
      }
    }

    if (!order) {
      throw new InternalServerErrorException(
        `Failed to create order after ${maxRetries} attempts due to order-number collisions`,
      );
    }

    // Deposit-held orders DON'T create sub-orders or notify suppliers yet — no
    // supplier is committed until the money is confirmed. OrdersService.settleDeposit
    // releases this same fulfillment once an admin confirms the receipt.
    const releaseFulfillment = !depositRequired;
    if (releaseFulfillment) {
      // Create SubOrders for this order
      try {
        const fulfillment = await this.subOrdersService.createSubOrdersForOrder(order.id);
        this.logger.log(`SubOrders created for order ${order.id}`);
        await this.alertIfAwaitingAssignment(order.id, order.orderNumber, fulfillment);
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
        // Admin-only: the supplier hears about it once the sub-order is
        // actually assigned to them (notifySubOrderAssigned).
        await this.notificationsService.notifyOrderCreated(
          order.id,
          order.orderNumber,
          userName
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
      if (depositRequired) {
        await this.logOrderEvent(order.id, undefined, "deposit_required", {
          depositAmount: deposit.depositAmount,
          depositPercent: deposit.depositPercent,
        });
      }
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    // Return order. This is the checkout response for the customer who just
    // placed it: the assigned supplier's identity (Order.traderId, a plain
    // scalar column `include` cannot omit) and the internal cost trail
    // (Order/OrderItem.internalSupplierPrice/adminMargin) were never stripped
    // here — the same category of leak fixed on findAll/findOne, just caught
    // later, on the create path.
    return {
      order: stripInternalCostFields(stripSupplierIdentity(order)),
      paymentMethod: paymentMethod,
      depositRequired,
      deposit: depositRequired
        ? {
            percent: deposit.depositPercent,
            amount: deposit.depositAmount,
            // A 100% hold is a voluntary full bank transfer, not a COD-cap
            // deposit — nothing was "exceeded" and it isn't a عربون, so it gets
            // its own wording rather than reusing the tiered-deposit message.
            message:
              deposit.depositPercent >= 1
                ? "بانتظار تأكيد استلام التحويل البنكي بكامل قيمة الطلب. سيتم تأكيد الطلب وبدء التنفيذ فور مراجعة الإدارة للإيصال."
                : "هذا الطلب يتجاوز حد الدفع عند الاستلام لحسابك. مطلوب دفع عربون لتأكيد الطلب قبل بدء التنفيذ.",
          }
        : null,
      companyAccount: depositRequired
        ? await getPlatformBankDetails(this.prisma)
        : null,
    };
  }

  /** Blocks new orders while the customer's wallet carries debt (negative balance). */
  async assertWalletNotInDebt(userId: string): Promise<void> {
    const wallet = await this.prisma.customerWallet.findUnique({ where: { userId } });
    if (wallet && toDecimal(wallet.balance).lt(-0.005)) {
      throw new BadRequestException(
        "Your wallet has an outstanding balance. Please settle it before placing new orders.",
      );
    }
  }

  /**
   * How much money the platform must hold before releasing fulfillment.
   *
   * A bank-transfer customer who chose to prepay the whole order is held as a
   * 100% deposit, so admin confirmation of their receipt both releases the
   * order and marks it paid. Everything else falls through to the tiered COD
   * cap, which may or may not require a partial deposit.
   */
  async resolvePaymentHold(
    userId: string,
    total: DecimalLike,
    paymentMethod: PaymentMethod,
    bankTransferAmount: "FULL" | "DEPOSIT" | undefined
  ): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }> {
    if (
      paymentMethod === PaymentMethod.BANK_TRANSFER &&
      bankTransferAmount === "FULL"
    ) {
      return {
        depositStatus: DepositStatus.PENDING,
        depositPercent: 1,
        depositAmount: toDecimal(total).toDecimalPlaces(0).toNumber(),
      };
    }
    return this.resolveDepositRequirement(userId, total);
  }

  /**
   * Tiered COD cap → deposit decision for a customer placing a COD order.
   * Cap = base + (delivered orders × increment), capped at max. Orders within
   * the cap need no deposit; orders above it are held pending a deposit of
   * `order_deposit_percent` of the total. base = 0 disables the feature.
   */
  private async resolveDepositRequirement(
    userId: string,
    total: DecimalLike
  ): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }> {
    const totalDec = toDecimal(total);
    const none = {
      depositStatus: DepositStatus.NOT_REQUIRED,
      depositPercent: 0,
      depositAmount: 0,
    };

    const settings = await getNumericSettings(this.prisma, [
      POLICY_KEYS.ORDER_DEPOSIT_ENABLED,
      POLICY_KEYS.COD_CAP_BASE,
      POLICY_KEYS.COD_CAP_INCREMENT,
      POLICY_KEYS.COD_CAP_MAX,
      POLICY_KEYS.ORDER_DEPOSIT_PERCENT,
    ]);

    if (settings[POLICY_KEYS.ORDER_DEPOSIT_ENABLED] !== 1) return none; // switched off by the admin
    const base = settings[POLICY_KEYS.COD_CAP_BASE];
    if (!base || base <= 0) return none; // feature disabled

    const deliveredOrders = await this.prisma.order.count({
      where: { userId, status: "DELIVERED" },
    });

    const increment = settings[POLICY_KEYS.COD_CAP_INCREMENT] || 0;
    const max = settings[POLICY_KEYS.COD_CAP_MAX] || 0;
    let cap = toDecimal(base).plus(toDecimal(deliveredOrders).times(increment));
    if (max > 0) cap = Decimal.min(cap, max);

    if (totalDec.lte(cap)) return none;

    const percent = settings[POLICY_KEYS.ORDER_DEPOSIT_PERCENT] || 0;
    if (percent <= 0) return none; // deposit disabled but cap set → let it through
    // Clamp below 1: settleDeposit reads a CONFIRMed depositPercent >= 1 as
    // "the whole order was paid by bank transfer at checkout" (the only other
    // producer of depositPercent, in resolvePaymentHold above) and marks the
    // order PAID outright. order_deposit_percent is an admin-editable raw
    // SystemSetting with no upper-bound validation, so a misconfiguration to
    // 1 or more must never let a genuinely partial tiered deposit read as a
    // full prepayment.
    const clampedPercent = Math.min(percent, 0.99);
    if (clampedPercent !== percent) {
      this.logger.warn(
        `order_deposit_percent is misconfigured to ${percent} (>= 1); clamped to ${clampedPercent} for this deposit`
      );
    }
    return {
      depositStatus: DepositStatus.PENDING,
      depositPercent: clampedPercent,
      // Deposits are quoted to customers in whole pounds ("عربون X ج").
      depositAmount: totalDec.times(clampedPercent).toDecimalPlaces(0).toNumber(),
    };
  }

  /** Notify the buyer (and admins) that a deposit is required to release the order. */
  private async notifyDepositRequired(
    orderId: string,
    orderNumber: string,
    userId: string,
    deposit: { depositPercent: number; depositAmount: number }
  ): Promise<void> {
    // A 100% hold is a voluntary full bank transfer, not a COD-cap deposit:
    // nothing was exceeded and it isn't a عربون, so it needs its own copy
    // rather than reusing the tiered-deposit wording below.
    const isFullPrepayment = deposit.depositPercent >= 1;

    await this.notificationsService.create({
      userId,
      type: "SYSTEM_ALERT" as any,
      title: isFullPrepayment ? "بانتظار تأكيد التحويل البنكي" : "مطلوب عربون لتأكيد الطلب",
      message: isFullPrepayment
        ? `طلبك رقم ${orderNumber} بانتظار تأكيد استلام تحويلك البنكي بقيمة ${deposit.depositAmount} ج. سيتم تأكيد الطلب وبدء التنفيذ فور مراجعة الإيصال.`
        : `طلبك رقم ${orderNumber} يتجاوز حد الدفع عند الاستلام لحسابك. مطلوب عربون ${Math.round(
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
          title: isFullPrepayment ? "طلب بانتظار تأكيد تحويل بنكي" : "طلب كبير بانتظار عربون",
          message: isFullPrepayment
            ? `الطلب ${orderNumber} محجوز بانتظار تأكيد تحويل بنكي بقيمة ${deposit.depositAmount} ج. لن يُسند لمورد قبل مراجعة الإيصال.`
            : `الطلب ${orderNumber} محجوز بانتظار عربون ${deposit.depositAmount} ج. لن يُسند لمورد قبل تأكيد العربون.`,
          metadata: { orderId, depositAmount: deposit.depositAmount },
        })),
      });
    }
  }

  /**
   * The customer attaches proof that they transferred the money to the platform
   * account. This does not release anything — an admin verifies the funds
   * arrived and settles the order. Re-uploading over a submitted-but-unverified
   * receipt is allowed so a customer can correct a bad photo without waiting
   * for a rejection.
   */
  private async updateHeldPayment(args: Prisma.OrderUpdateArgs) {
    try { return await this.prisma.order.update(args); }
    catch (error: any) {
      if (error?.code === 'P2025') throw new BadRequestException('Payment state changed; reload the order before retrying');
      throw error;
    }
  }

  async submitPaymentReceipt(
    userId: string,
    orderId: string,
    receiptUrl: string,
    reference?: string
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        orderNumber: true,
        depositStatus: true,
        status: true,
      },
    });
    if (!order || order.userId !== userId) {
      throw new NotFoundException("Order not found");
    }
    this.assertOwnReceiptUrl(receiptUrl);
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') throw new BadRequestException('Cannot change payment for a terminal order');
    if (
      order.depositStatus !== DepositStatus.PENDING &&
      order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED
    ) {
      throw new BadRequestException(
        `Cannot submit a payment receipt while the order payment is ${order.depositStatus}`
      );
    }

    const updated = await this.updateHeldPayment({
      where: { id: orderId, depositStatus: order.depositStatus, status: { notIn: ['CANCELLED', 'DELIVERED'] } },
      data: {
        depositStatus: DepositStatus.RECEIPT_SUBMITTED,
        paymentReceiptUrl: receiptUrl,
        paymentReceiptRef: reference ?? null,
        paymentReceiptAt: new Date(),
        paymentReceiptRejectedReason: null,
      },
    });

    try {
      await this.notificationsService.create({
        userId: order.userId,
        type: NotificationType.SYSTEM_ALERT,
        title: "تم استلام إيصال التحويل",
        message: `استلمنا إيصال تحويل طلبك رقم ${order.orderNumber}. جاري التحقق من وصول المبلغ لحساب المنصة.`,
        metadata: { orderId },
      });
      await this.notificationsService.create({
        type: NotificationType.SYSTEM_ALERT,
        title: "إيصال تحويل جديد للمراجعة",
        message: `العميل أرفق إيصال تحويل للطلب ${order.orderNumber}. راجعه من صفحة عربون الطلبات.`,
        metadata: { orderId },
      });
    } catch (err) {
      this.logger.error(`Receipt-submitted notification failed for order ${orderId}:`, err);
    }

    await this.logOrderEvent(orderId, userId, "payment_receipt_submitted", {
      reference: reference ?? null,
    });
    this.logger.log(`Payment receipt submitted for order ${order.orderNumber}`);
    // Minimal acknowledgement only — the raw order row carries supplier ids,
    // supplier cost and platform margin. The client refetches the order view.
    return {
      id: updated.id,
      orderNumber: updated.orderNumber,
      paymentStatus: updated.paymentStatus,
      depositStatus: updated.depositStatus,
      paymentReceiptAt: updated.paymentReceiptAt,
      paymentReceiptRef: updated.paymentReceiptRef,
    };
  }

  /**
   * The DTO pins the receipt URL to the private receipts path; an absolute URL
   * must also point at this API (BACKEND_URL), never an attacker-chosen host.
   */
  private assertOwnReceiptUrl(receiptUrl: string) {
    if (!RECEIPT_UPLOAD_URL.test(receiptUrl)) {
      throw new BadRequestException("Receipt must be an image uploaded through /upload/receipt");
    }
    if (!/^https?:\/\//i.test(receiptUrl)) return;
    const backendUrl = process.env.BACKEND_URL;
    if (!backendUrl) return;
    try {
      if (new URL(receiptUrl).origin !== new URL(backendUrl).origin) {
        throw new BadRequestException("Receipt must be an image uploaded through /upload/receipt");
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException("Receipt must be an image uploaded through /upload/receipt");
    }
  }

  /**
   * Admin settles a held order. CONFIRM = the money arrived in the platform
   * account; WAIVE = exceptionally released without payment; REJECT = the
   * receipt didn't check out, so the order drops back to awaiting payment and
   * the customer is told why.
   *
   * CONFIRM and WAIVE both release the fulfillment that was deferred at
   * checkout. A confirmed transfer that covered the whole total also settles
   * the order's payment status.
   */
  async settleDeposit(
    orderId: string,
    adminId: string,
    action: "CONFIRM" | "WAIVE" | "REJECT",
    reason?: string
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
        depositPercent: true,
      },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') throw new BadRequestException('Cannot change payment for a terminal order');
    if (
      order.depositStatus !== DepositStatus.PENDING &&
      order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED
    ) {
      throw new BadRequestException(
        `Order payment is not awaiting settlement (current: ${order.depositStatus}). Nothing to settle.`
      );
    }

    if (action === "REJECT") {
      if (!reason?.trim()) {
        throw new BadRequestException("A reason is required when rejecting a receipt");
      }
      if (order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED) {
        throw new BadRequestException(
          `No receipt awaiting verification (status ${order.depositStatus})`
        );
      }

      const rejected = await this.updateHeldPayment({
        where: { id: orderId, depositStatus: order.depositStatus, status: { notIn: ['CANCELLED', 'DELIVERED'] } },
        data: {
          depositStatus: DepositStatus.PENDING,
          paymentReceiptUrl: null,
          paymentReceiptRef: null,
          paymentReceiptAt: null,
          paymentReceiptRejectedReason: reason.trim(),
        },
      });

      try {
        await this.notificationsService.create({
          userId: order.userId,
          type: NotificationType.SYSTEM_ALERT,
          title: "لم يتم تأكيد إيصال التحويل",
          message: `لم نتمكن من تأكيد إيصال تحويل طلبك رقم ${order.orderNumber}. السبب: ${reason.trim()}. برجاء إعادة رفع الإيصال.`,
          metadata: { orderId },
        });
      } catch (err) {
        this.logger.error(`Receipt-rejected notification failed for order ${orderId}:`, err);
      }

      await this.logOrderEvent(orderId, adminId, "payment_receipt_rejected", {
        reason: reason.trim(),
      });
      this.logger.log(
        `Payment receipt rejected for order ${order.orderNumber} by ${adminId}: ${reason.trim()}`
      );
      return { message: "Receipt rejected", action, reason: reason.trim() };
    }

    // A transfer that covered the whole total settles the payment outright;
    // a partial deposit leaves the balance to collect on delivery.
    const paidInFull =
      action === "CONFIRM" && Number(order.depositPercent) >= 1;

    await this.updateHeldPayment({
      where: { id: orderId, depositStatus: order.depositStatus, status: { notIn: ['CANCELLED', 'DELIVERED'] } },
      data: {
        depositStatus:
          action === "WAIVE" ? DepositStatus.WAIVED : DepositStatus.CONFIRMED,
        depositConfirmedAt: new Date(),
        depositConfirmedBy: adminId,
        status: "CONFIRMED",
        ...(paidInFull ? { paymentStatus: "PAID" as const } : {}),
      },
    });
    // Logged before release so the history reads in the order it happened.
    if (order.status !== "CONFIRMED") {
      try {
        await this.activityLogsService.logOrderStatusChanged(
          orderId,
          adminId,
          order.orderNumber,
          order.status,
          "CONFIRMED"
        );
      } catch (err) {
        this.logger.error(`Failed to log status change for order ${orderId}:`, err);
      }
    }

    // Release the held fulfillment. For a fully-paid order releasePaidOrder
    // does this and raises the customer invoice; otherwise create the sub-orders
    // directly. Both are idempotent.
    // The admin is told what actually happened. This used to swallow every
    // failure and answer "Deposit settled" while nobody had the order, and the
    // customer was told it was being prepared.
    let fulfillment: FulfillmentSettleOutcome;
    try {
      if (paidInFull) {
        fulfillment = (await this.releasePaidOrder(orderId)).fulfillment;
      } else {
        fulfillment = await this.subOrdersService.createSubOrdersForOrder(orderId);
        await this.alertIfAwaitingAssignment(orderId, order.orderNumber, fulfillment);
      }
    } catch (err) {
      this.logger.error(
        `Failed to release fulfillment for order ${orderId} after deposit ${action}:`,
        err
      );
      fulfillment = failedFulfillment(err);
      await this.alertIfAwaitingAssignment(orderId, order.orderNumber, fulfillment);
    }

    await this.logOrderEvent(
      orderId,
      adminId,
      action === "WAIVE" ? "deposit_waived" : "deposit_confirmed",
      { depositAmount: order.depositAmount, fulfillment }
    );

    try {
      // A fully prepaid order already got its own message from releasePaidOrder.
      if (!paidInFull) {
        const preparing = fulfillment.status === "ASSIGNED";
        await this.notificationsService.create({
          userId: order.userId,
          type: "SYSTEM_ALERT" as any,
          title: "تم تأكيد طلبك",
          message: preparing
            ? action === "WAIVE"
              ? `تم إعفاء العربون وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`
              : `تم استلام المبلغ وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`
            : action === "WAIVE"
              ? `تم تأكيد طلبك رقم ${order.orderNumber}، وجاري توفير المنتج من أحد الموردين. هنبلغك أول ما يبدأ تجهيزه.`
              : `تم استلام المبلغ لطلبك رقم ${order.orderNumber}، وجاري توفير المنتج من أحد الموردين. هنبلغك أول ما يبدأ تجهيزه.`,
          metadata: { orderId },
        });
      }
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

    return { message: "Deposit settled", action, depositAmount: order.depositAmount, fulfillment };
  }

  /**
   * Release fulfillment for a card order once Paymob confirms payment.
   * Idempotent: safe to call multiple times for the same order.
   */
  async releasePaidOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        status: true,
        paymentStatus: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    if (order.paymentStatus !== "PAID") {
      throw new BadRequestException("Order is not paid");
    }

    // createSubOrdersForOrder is idempotent (no-ops if sub-orders already exist).
    let fulfillment: FulfillmentSettleOutcome;
    try {
      fulfillment = await this.subOrdersService.createSubOrdersForOrder(orderId);
      this.logger.log(`SubOrders created for paid order ${orderId}`);
    } catch (err) {
      this.logger.error(`Failed to release fulfillment for paid order ${orderId}:`, err);
      fulfillment = failedFulfillment(err);
    }
    await this.alertIfAwaitingAssignment(orderId, order.orderNumber, fulfillment);

    // Ensure a customer invoice exists.
    try {
      await this.invoiceService.createInvoiceForOrder(orderId);
    } catch (err) {
      this.logger.error(`Failed to create invoice for paid order ${orderId}:`, err);
    }

    try {
      await this.notificationsService.create({
        userId: order.userId,
        type: NotificationType.PAYMENT_RECEIVED,
        title: "تم تأكيد الدفع",
        message:
          fulfillment.status === "ASSIGNED"
            ? `تم استلام الدفع وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`
            : `تم استلام الدفع لطلبك رقم ${order.orderNumber}، وجاري توفير المنتج من أحد الموردين. هنبلغك أول ما يبدأ تجهيزه.`,
        metadata: { orderId },
      });
      await this.activityLogsService.logOrderStatusChanged(
        orderId,
        order.userId,
        order.orderNumber,
        order.status,
        "CONFIRMED"
      );
    } catch (err) {
      this.logger.error(`Post-payment notification failed for order ${orderId}:`, err);
    }

    return { message: "Payment confirmed and fulfillment released", fulfillment };
  }

  /**
   * Tell admins an order has money in hand but items no trader has taken, so
   * it is assigned by hand instead of silently waiting.
   */
  private async alertIfAwaitingAssignment(
    orderId: string,
    orderNumber: string,
    fulfillment: FulfillmentSettleOutcome
  ): Promise<void> {
    if (fulfillment.status === "ASSIGNED") return;
    const detail =
      fulfillment.status === "FAILED"
        ? `حصل خطأ أثناء إنشاء الطلبات الفرعية (${fulfillment.error}).`
        : `${fulfillment.awaitingAssignment} جزء لسه من غير مورد (مفيش مخزون كافي عند أي تاجر).`;
    try {
      await this.notificationsService.create({
        type: NotificationType.SYSTEM_ALERT,
        title: "طلب بانتظار إسناد",
        message: `الطلب ${orderNumber}: ${detail} أسنده يدويًا من صفحة الطلب. النظام هيعيد المحاولة كل نص ساعة.`,
        link: `/dashboard/orders/${orderId}`,
        metadata: { orderId, fulfillment },
      });
    } catch (err) {
      this.logger.error(`Awaiting-assignment alert failed for order ${orderId}:`, err);
    }
  }

  /** Record an order-level step for the order's history. Best-effort. */
  private async logOrderEvent(
    orderId: string,
    userId: string | undefined,
    action: string,
    metadata: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.activityLogsService.create({
        userId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "order",
        entityId: orderId,
        action,
        description: `Order ${orderId}: ${action}`,
        metadata,
      });
    } catch (err) {
      this.logger.error(`Failed to log ${action} for order ${orderId}:`, err);
    }
  }

  /**
   * Everything that happened to an order and its sub-orders — who did it and
   * why — plus the path each part took (admin only).
   */
  async getOrderTimeline(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        createdAt: true,
        user: { select: { name: true } },
        subOrders: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            trader: { select: { companyName: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const subOrderIds = order.subOrders.map((so) => so.id);
    const [logs, assignments] = await Promise.all([
      this.prisma.activityLog.findMany({
        where: {
          OR: [
            { entityType: "order", entityId: orderId },
            { entityType: { in: ["subOrder", "sub_order"] }, entityId: { in: subOrderIds } },
          ],
        },
        include: {
          user: { select: { name: true, role: true } },
          trader: { select: { id: true, companyName: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.subOrderAssignment.findMany({
        where: { subOrderId: { in: subOrderIds } },
        include: { trader: { select: { companyName: true } } },
        orderBy: { assignedAt: "asc" },
      }),
    ]);

    // Trader ids that appear only inside metadata (e.g. reassignment from/to).
    const traderIds = new Set<string>();
    for (const log of logs) {
      const meta: any = log.metadata ?? {};
      for (const id of [meta.fromTraderId, meta.toTraderId, meta.traderId, log.traderId]) {
        if (typeof id === "string") traderIds.add(id);
      }
    }
    const traders = traderIds.size
      ? await this.prisma.traderProfile.findMany({
          where: { id: { in: Array.from(traderIds) } },
          select: { id: true, companyName: true },
        })
      : [];
    const traderNames = Object.fromEntries(traders.map((t) => [t.id, t.companyName]));

    const timeline = buildOrderTimeline({
      order: {
        id: order.id,
        status: order.status,
        createdAt: order.createdAt,
        customerName: order.user?.name,
      },
      subOrders: order.subOrders.map((so) => ({
        id: so.id,
        status: so.status,
        createdAt: so.createdAt,
        traderName: so.trader?.companyName,
      })),
      logs: logs.map((log) => ({
        createdAt: log.createdAt,
        entityType: log.entityType,
        entityId: log.entityId,
        action: log.action,
        metadata: log.metadata,
        userName: log.user?.name,
        userRole: log.user?.role,
        traderId: log.traderId,
        traderName: log.trader?.companyName,
      })),
      assignments: assignments.map((a) => ({
        subOrderId: a.subOrderId,
        assignedAt: a.assignedAt,
        traderName: a.trader?.companyName,
      })),
      traderNames,
    });

    return {
      order: { id: order.id, orderNumber: order.orderNumber, status: order.status },
      ...timeline,
    };
  }

  /** Orders held awaiting money — either not yet paid, or a receipt to review. */
  async findPendingDeposit() {
    return this.prisma.order.findMany({
      where: {
        depositStatus: {
          in: [DepositStatus.PENDING, DepositStatus.RECEIPT_SUBMITTED],
        },
        status: { notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED] },
      },
      orderBy: [{ paymentReceiptAt: "desc" }, { createdAt: "desc" }],
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { select: { id: true, quantity: true } },
      },
    });
  }

  /**
   * itemId → Arabic-preferred display name, for customer-facing rejections.
   * Missing ids are simply absent from the map; callers fall back to the id.
   */
  private async loadItemDisplayNames(
    itemIds: string[]
  ): Promise<Map<string, string>> {
    const ids = Array.from(new Set(itemIds.filter(Boolean)));
    if (ids.length === 0) return new Map();

    const items = await this.prisma.item.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, nameAr: true },
    });

    return new Map(
      items.map((i) => [i.id, (i.nameAr || i.name || i.id) as string])
    );
  }

  // Heuristic planner: prefer single supplier who can fulfill all items.
  // Otherwise, greedily cover remaining items with suppliers covering the most items, tie-breaking by lower total internal price.
  private async planSuppliersForOrder(
    items: { itemId: string; quantity: number }[],
    priceCeilings?: Map<string, Decimal>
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
    const viable = listings.filter((l) => {
      if (!l.supplier?.isActive || !l.supplier?.isVerified) return false;
      // Never plan a supplier who costs more than the customer pays.
      const ceiling = priceCeilings?.get(l.itemId);
      if (ceiling && toDecimal(l.supplierPrice).gt(ceiling)) return false;
      const available = (l.stock || 0) - (l.reservedStock || 0);
      return available >= (qtyMap.get(l.itemId) || 1);
    });

    // Build supplier -> items mapping and item -> supplier candidates
    const supplierToItems = new Map<string, Set<string>>();
    const itemToBestBySupplier = new Map<
      string,
      Map<
        string,
        {
          listingId: string;
          price: Decimal;
          shippingCost: Decimal;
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
        price: toDecimal(l.supplierPrice),
        shippingCost: toDecimal(l.shippingCost ?? 0),
        score: l.supplierScore || 0,
      };
      // Prefer lower total cost (price + shipping)
      const candidateTotalCost = candidate.price.plus(candidate.shippingCost);
      const existingTotalCost = existing
        ? existing.price.plus(existing.shippingCost)
        : null;
      if (!existingTotalCost || candidateTotalCost.lt(existingTotalCost)) {
        m.set(l.supplierId, candidate);
      }
    }

    const allItems = new Set(itemIds);

    // If a single supplier can cover all items, choose one with minimal total cost
    const singleSupplierOptions: {
      supplierId: string;
      items: Set<string>;
      totalCost: Decimal;
      avgScore: number;
    }[] = [];
    for (const [supplierId, set] of supplierToItems.entries()) {
      if (set.size === allItems.size) {
        let totalCost = toDecimal(0);
        let scoreSum = 0;
        let feasible = true;
        for (const itemId of allItems) {
          const best = itemToBestBySupplier.get(itemId)?.get(supplierId);
          if (!best) {
            feasible = false;
            break;
          }
          totalCost = totalCost.plus(
            best.price.plus(best.shippingCost).times(qtyMap.get(itemId) || 1)
          );
          scoreSum += best.score || 0;
        }
        if (feasible) {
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
        (a, b) =>
          a.totalCost.minus(b.totalCost).toNumber() ||
          b.avgScore - a.avgScore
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
          internalSupplierPrice: best.price.toNumber(),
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
      let bestCost: Decimal | null = null;

      for (const [supplierId, itemsSet] of supplierToItems.entries()) {
        const coverItems = Array.from(itemsSet).filter((i) => remaining.has(i));
        const coverCount = coverItems.length;
        if (coverCount === 0) continue;
        let cost = toDecimal(0);
        let feasible = true;
        for (const itemId of coverItems) {
          const best = itemToBestBySupplier.get(itemId)?.get(supplierId);
          if (!best) {
            feasible = false;
            break;
          }
          cost = cost.plus(
            best.price.plus(best.shippingCost).times(qtyMap.get(itemId) || 1)
          );
        }
        if (!feasible) continue;
        if (
          coverCount > bestCover ||
          (coverCount === bestCover && (!bestCost || cost.lt(bestCost)))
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
            const entries = Array.from(candidates.entries()).sort((a, b) =>
              a[1].price
                .plus(a[1].shippingCost)
                .minus(b[1].price.plus(b[1].shippingCost))
                .toNumber()
            );
            const [supplierId, cand] = entries[0];
            plan.set(itemId, {
              supplierId,
              listingId: cand.listingId,
              internalSupplierPrice: cand.price.toNumber(),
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
          internalSupplierPrice: best.price.toNumber(),
          supplierScore: best.score,
        });
        remaining.delete(itemId);
      }
    }

    return plan;
  }

  async findAll(userId: string, userRole: string) {
    const where: any = {};

    // Default-deny. This used to be "CUSTOMER does X, TRADER does Y", with
    // every other role falling through to an unscoped `where: {}` — which
    // handed FINANCE, CABIN_MANUFACTURER (and any TRADER whose profile row was
    // missing) every order in the platform, customer contact details included.
    // Each role that may read marketplace orders is now listed explicitly.
    if (userRole === "ADMIN") {
      // Sees all — the only role that legitimately does.
    } else if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      // Only orders the supplier fulfils part of, trimmed to their own part.
      // No profile means no assignments, not "no filter".
      const traderId = await this.findTraderProfileId(userId);
      if (!traderId) return [];
      return loadTraderOrders(this.prisma, traderId);
    } else {
      // FINANCE, CABIN_MANUFACTURER, and anything added to UserRole later:
      // marketplace orders are not theirs to read. They reach their own work
      // through /wallet/admin and /cabin/manufacturer respectively.
      return [];
    }

    const orders = await this.prisma.order.findMany({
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
                // Customers only ever see Montra: the order list never needs
                // to know which suppliers stock an item, let alone reveal
                // them, and no customer-facing screen reads this field — so
                // it is skipped entirely rather than loaded and stripped.
                // Admin still needs it for the marketplace order list.
                ...(userRole === "CUSTOMER"
                  ? {}
                  : {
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
                    }),
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (userRole === "CUSTOMER") {
      // Order.traderId ("the selected supplier") is a plain scalar column,
      // not a relation — `include` can't omit it, so it has to be dropped
      // from the result explicitly. `OrderItem.reservedSupplierId` gets the
      // same identity treatment (stripSupplierIdentity), and internal cost
      // fields (what the supplier is paid, and the platform's margin) get
      // the cost treatment (stripInternalCostFields) — both are recursive,
      // so a single pass over the whole order covers orderItems too.
      return orders.map((o) => stripInternalCostFields(stripSupplierIdentity(o as any)));
    }

    return orders;
  }

  /** The caller's supplier profile id, or null when they have none. */
  private async findTraderProfileId(userId: string): Promise<string | null> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    return trader?.id ?? null;
  }

  async findOne(id: string, userId: string, userRole: string) {
    if (userRole === "TRADER") {
      // A supplier may read an order only if they own a sub-order of it, and
      // only their own part of it.
      // A missing profile is a deny, not a skip.
      const traderId = await this.findTraderProfileId(userId);
      const [own] = traderId
        ? await loadTraderOrders(this.prisma, traderId, id)
        : [];
      if (!own) {
        throw new NotFoundException("Order not found");
      }
      return own;
    }
    // Default-deny, same shape as findAll: FINANCE, CABIN_MANUFACTURER and any
    // future role get the same 404 as a missing order, never full access.
    if (userRole !== "CUSTOMER" && userRole !== "ADMIN") {
      throw new NotFoundException("Order not found");
    }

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
                // Customers only ever see Montra: this lists every supplier
                // currently stocking the item — not just the one fulfilling
                // this order — so it would hand the customer a directory of
                // competing suppliers. No customer-facing screen reads this
                // field, so it is skipped entirely rather than loaded and
                // stripped. Admin and the assigned trader still need it.
                ...(userRole === "CUSTOMER"
                  ? {}
                  : {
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
                    }),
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
            // Customers only ever see Montra: the fulfilling supplier's
            // identity never enters this payload. Admin and the assigned
            // trader still need it, so it is only skipped for CUSTOMER.
            ...(userRole === "CUSTOMER"
              ? {}
              : {
                  trader: {
                    include: {
                      user: {
                        select: {
                          name: true,
                        },
                      },
                    },
                  },
                }),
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

    // Suppliers were answered above; ADMIN reads anything; a CUSTOMER reads
    // only their own. Unlisted roles never got this far.
    if (userRole === "CUSTOMER" && order.userId !== userId) {
      throw new NotFoundException("Order not found");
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
              // Customers only ever see Montra: the fulfilling supplier's
              // identity never enters this payload.
              ...(userRole === "CUSTOMER"
                ? {}
                : {
                    trader: {
                      include: {
                        user: {
                          select: {
                            name: true,
                          },
                        },
                      },
                    },
                  }),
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

    let customerSafeOrder: any = order;
    if (userRole === "CUSTOMER") {
      // Order.traderId ("the selected supplier") and SubOrder.traderId are
      // plain scalar columns, not relations — `include` can't omit them, so
      // they survive every `include` change above. `OrderItem.
      // reservedSupplierId` is the same shape of leak. A single recursive
      // pass over the whole order strips all of them, plus internal cost
      // fields on the order, its items and its sub-orders.
      customerSafeOrder = stripInternalCostFields(stripSupplierIdentity(order as any));
    }

    // Money still owed (no receipt yet, or one awaiting review) → the order
    // page needs the transfer instructions again, same as at checkout.
    // Anything settled has nothing left to pay, so skip the lookup.
    const companyAccount =
      order.depositStatus === DepositStatus.PENDING ||
      order.depositStatus === DepositStatus.RECEIPT_SUBMITTED
        ? await getPlatformBankDetails(this.prisma)
        : null;

    return { ...customerSafeOrder, companyAccount };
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
    SHIPPED: ["DELIVERED", "DELIVERY_FAILED", "CANCELLED"],
    // Not terminal: a failed delivery is rescheduled (back to work in
    // progress), retried, or cancelled.
    DELIVERY_FAILED: ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
    DELIVERED: [],
    CANCELLED: [],
  };

  async updateStatus(
    id: string,
    status: OrderStatus,
    userId: string,
    userRole: string
  ) {
    // SECURITY: only an admin drives the PARENT order. Customers must never
    // self-mark DELIVERED (which flags the order paid and accrues commission
    // for undelivered goods); suppliers must never touch it either, because
    // cancelling here cancels EVERY other supplier's sub-order and releases
    // their stock. Suppliers move their own shipment through
    // PATCH /sub-orders/:id/status, which is scoped to their assignment.
    //
    // Checked before the lookup so every non-admin gets the same 403 whether
    // or not the order exists, and so a refused call costs no query. The route
    // is also @Roles("ADMIN") — this is the second line of defence, covering
    // internal callers that bypass the guard.
    if (userRole !== "ADMIN") {
      throw new ForbiddenException(
        "You are not allowed to change the order status."
      );
    }
    const order = await this.findOne(id, userId, userRole);
    const oldStatus = order.status;

    return this.applyStatusChange(id, status, userId, "ADMIN", "admin");
  }

  /**
   * A customer calling off their own order before anyone has shipped it.
   *
   * There was no way to do this at all: updateStatus refuses every non-admin,
   * so a buyer who changed their mind had to open a support ticket, and the
   * realistic alternative — refusing the courier at the door — is recorded as
   * a customer-fault failed delivery, which feeds the trust-blocking system.
   * The platform was penalising customers for a cancellation it gave them no
   * way to perform.
   *
   * Runs through the same transition as an admin cancellation, so sub-orders
   * are cancelled, stock reservations released and a confirmed deposit
   * refunded exactly as they would be.
   */
  async cancelOwnOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, status: true },
    });

    // 404, not 403: never confirm another customer's order exists.
    if (!order || order.userId !== userId) {
      throw new NotFoundException("Order not found");
    }

    // Only before fulfilment is under way. Once a supplier is packing or has
    // shipped, calling it off is a conversation, not a button — and
    // applyStatusChange refuses in-transit cancellation anyway.
    const cancellable: OrderStatus[] = ["PENDING", "CONFIRMED"];
    if (!cancellable.includes(order.status as OrderStatus)) {
      throw new BadRequestException(
        "مينفعش تلغي الطلب في المرحلة دي. تواصل مع خدمة العملاء."
      );
    }

    return this.applyStatusChange(
      orderId,
      "CANCELLED" as OrderStatus,
      userId,
      "ADMIN",
      "customer"
    );
  }

  /**
   * The actual transition. `lookupRole` is what findOne is scoped with (always
   * ADMIN — the caller has already proven its own right to act); `cancelledBy`
   * only shapes the audit trail and the supplier's notification, so a customer
   * cancellation does not read as an admin one.
   */
  private async applyStatusChange(
    id: string,
    status: OrderStatus,
    userId: string,
    lookupRole: string,
    cancelledBy: "admin" | "customer"
  ) {
    const userRole = lookupRole;
    const order = await this.findOne(id, userId, userRole);
    const oldStatus = order.status;

    // Validate the transition against the state machine to block illegal jumps
    // and resurrection of terminal orders.
    // A repeat of the current status used to rewrite the row, re-notify the
    // customer and log another change — an admin double-click on "cancel"
    // sent a second cancellation notice. Refuse it, as the customer route does.
    if (oldStatus === status) {
      throw new BadRequestException(`الطلب حالته ${status} بالفعل.`);
    }
    {
      const allowed =
        OrdersService.ORDER_STATUS_TRANSITIONS[oldStatus as OrderStatus] ?? [];
      if (!allowed.includes(status)) {
        throw new BadRequestException(
          `Cannot change order status from ${oldStatus} to ${status}.`
        );
      }
    }

    const releasingReservation =
      status === "CANCELLED" && oldStatus !== "CANCELLED";

    if (releasingReservation) {
      // Goods already on the road or delivered cannot be cancelled away: the
      // delivery has to be recorded as failed first, so stock and money follow.
      const inTransit = await this.prisma.subOrder.count({
        where: { orderId: id, status: { in: ["SHIPPED", "DELIVERED", "CASH_RECEIVED"] } },
      });
      if (inTransit > 0) {
        throw new BadRequestException(
          "مينفعش تلغي الطلب: فيه شحنة في الطريق أو اتسلمت. سجّل فشل التسليم للشحنة دي الأول."
        );
      }
    }

    // The mirror of the in-transit cancel guard above. Marking the parent
    // DELIVERED only rewrites Order.status: a sub-order still with (or waiting
    // for) a supplier would stay open forever, and a checkout reservation that
    // was never converted would hold that stock unsellable for good. Supplier
    // deliveries go through PATCH /sub-orders/:id/status, which books stock
    // and commission and rolls the parent up on its own.
    if (status === "DELIVERED" && oldStatus !== "DELIVERED") {
      const unfinished = await this.prisma.subOrder.count({
        where: {
          orderId: id,
          // REJECTED: every trader refused and no one holds it; the roll-up
          // and repricing already treat it as inactive, and admins cannot
          // cancel it, so it must not block closing the order.
          status: { notIn: ["DELIVERED", "CASH_RECEIVED", "CANCELLED", "REJECTED"] },
        },
      });
      const reservation = await this.prisma.order.findUnique({
        where: { id },
        select: { stockReservedAtCheckout: true },
      });
      const heldLines = reservation?.stockReservedAtCheckout
        ? await this.prisma.orderItem.count({
            where: { orderId: id, reservedSupplierId: { not: null } },
          })
        : 0;
      if (unfinished > 0 || heldLines > 0) {
        throw new BadRequestException(
          "مينفعش تعلّم الطلب إنه اتسلّم: فيه شحنات لسه ماخلصتش أو مخزون لسه محجوز للطلب. سلّم أو الغي كل شحنة من صفحة الشحنات الأول."
        );
      }
    }

    // Atomically update the status, cancel the sub-orders still with traders
    // (returning their stock) and release any checkout reservations. Cancelling
    // used to leave assigned sub-orders live and their stock decremented.
    let cancelledSubOrders: Array<{ id: string; traderId: string | null; previousStatus: string }> = [];
    let refundedDeposit = 0;
    await this.prisma.$transaction(async (tx) => {
      // Give back money the platform is actually holding. Only a CONFIRMED
      // deposit has funds in hand — PENDING/RECEIPT_SUBMITTED were never
      // verified, WAIVED and NOT_REQUIRED never existed. Cancelling used to
      // leave depositStatus untouched, stranding a verified bank transfer in
      // the platform's account with no refund path and no audit trail.
      const depositData: Record<string, unknown> = {};
      if (
        releasingReservation &&
        order.depositStatus === DepositStatus.CONFIRMED
      ) {
        const amount = round2(toDecimal(order.depositAmount ?? 0)).toNumber();
        if (amount > 0) {
          const wallet = await tx.customerWallet.upsert({
            where: { userId: order.userId },
            create: { userId: order.userId },
            update: {},
          });
          // Keyed on the order so a retried cancellation re-reads the existing
          // entry instead of refunding twice.
          await this.walletService.applyEntryTx(tx, wallet.id, {
            type: "CREDIT",
            reason: "REFUND",
            amount,
            reference: order.orderNumber,
            idempotencyKey: `order-deposit-refund:${id}`,
            description: `استرداد مبلغ الطلب الملغي ${order.orderNumber}`,
            createdById: userId,
          });
          refundedDeposit = amount;
        }
        depositData.depositStatus = DepositStatus.REFUNDED;
        // A 100% bank transfer had marked the order PAID at settlement; the
        // money is going back, so that must not survive the cancellation.
        if (Number(order.depositPercent ?? 0) >= 1) {
          depositData.paymentStatus = "REFUNDED";
        }
      }

      await tx.order.update({
        where: { id },
        data: { status, ...depositData },
      });

      if (releasingReservation) {
        cancelledSubOrders = await this.subOrdersService.cancelOpenSubOrdersInTx(
          tx,
          id,
          cancelledBy === "customer"
            ? "Order cancelled by the customer"
            : "Order cancelled by admin"
        );
        await this.releaseCheckoutReservationsInTx(id, tx);
      }
    });

    for (const cancelled of cancelledSubOrders) {
      try {
        await this.activityLogsService.logSubOrderStatusChanged(
          cancelled.id,
          userId,
          cancelled.previousStatus,
          "CANCELLED",
          {
            reason:
              cancelledBy === "customer"
                ? "Order cancelled by the customer"
                : "Order cancelled by admin",
          },
          cancelled.traderId ?? undefined
        );
        if (cancelled.traderId) {
          await this.notificationsService.create({
            traderId: cancelled.traderId,
            type: NotificationType.ORDER_STATUS_CHANGED,
            title: "تم إلغاء طلب",
            message:
              cancelledBy === "customer"
                ? `العميل لغى الطلب رقم ${order.orderNumber}. متجهزش الشحنة، والمخزون رجع لرصيدك.`
                : `الإدارة لغت الطلب رقم ${order.orderNumber}. متجهزش الشحنة، والمخزون رجع لرصيدك.`,
            metadata: { orderId: id, subOrderId: cancelled.id },
          });
        }
      } catch (err) {
        this.logger.error(`Post-cancel follow-up failed for sub-order ${cancelled.id}:`, err);
      }
    }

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
   * Manually assign a trader to an order item (admin only).
   * The unreserve-old / create-assignment / reserve-new sequence runs inside a
   * single transaction with row locking so concurrent assignments cannot double-
   * reserve or oversell the same inventory.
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

    // Run the mutation atomically with row locking.
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock the order row to prevent concurrent cancellation/status changes.
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;

      // Re-fetch the order item inside the transaction.
      const orderItemTx = await tx.orderItem.findFirst({
        where: { orderId, itemId },
      });
      if (!orderItemTx) {
        throw new NotFoundException(
          `Order item with itemId ${itemId} not found in order ${orderId}`
        );
      }

      // Check if assignment already exists for this order item
      const existingAssignment = await tx.orderAssignment.findFirst({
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

      // Lock the target and (if different) the old supplier listing rows in a
      // consistent order to avoid deadlocks between concurrent assignments.
      const supplierIdsToLock = [traderId];
      if (
        existingAssignment?.supplierId &&
        existingAssignment.supplierId !== traderId
      ) {
        supplierIdsToLock.push(existingAssignment.supplierId);
      }
      supplierIdsToLock.sort();
      for (const supplierId of supplierIdsToLock) {
        await tx.$queryRaw`SELECT id FROM supplier_listings WHERE itemId = ${itemId} AND supplierId = ${supplierId} FOR UPDATE`;
      }

      // If assignment exists and is PENDING, reject old assignment and unreserve stock
      let wasChanged = false;
      if (existingAssignment && existingAssignment.status === "PENDING") {
        wasChanged = true;

        // Guarded decrement: never drive reservedStock below zero.
        await tx.supplierListing.updateMany({
          where: {
            itemId: itemId,
            supplierId: existingAssignment.supplierId,
            reservedStock: { gte: orderItemTx.quantity },
          },
          data: {
            reservedStock: { decrement: orderItemTx.quantity },
          },
        });

        // Mark old assignment as REJECTED
        await tx.orderAssignment.update({
          where: { id: existingAssignment.id },
          data: {
            status: "REJECTED",
            respondedAt: new Date(),
          },
        });
      }

      // Check effective stock availability (gross stock minus existing reservations).
      const listingTx = await tx.supplierListing.findUnique({
        where: { id: listing.id },
        select: { stock: true, reservedStock: true },
      });
      const availableStock =
        (listingTx?.stock || 0) - (listingTx?.reservedStock || 0);
      if (availableStock < orderItemTx.quantity) {
        throw new BadRequestException(
          `Insufficient stock. Available: ${availableStock}, Required: ${orderItemTx.quantity}`
        );
      }

      // Get timeout setting
      const timeoutSetting = await tx.systemSetting.findUnique({
        where: { key: "supplier_accept_timeout_minutes" },
      });
      const timeoutMinutes = timeoutSetting
        ? parseInt(timeoutSetting.value, 10)
        : 60; // default 60 minutes

      const timeoutAt = new Date();
      timeoutAt.setMinutes(timeoutAt.getMinutes() + timeoutMinutes);

      // Create assignment
      const assignment = await tx.orderAssignment.create({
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

      // Reserve stock for the new assignment.
      await tx.supplierListing.update({
        where: { id: listing.id },
        data: {
          reservedStock: { increment: orderItemTx.quantity },
        },
      });

      return { assignment, wasChanged };
    });

    if (result.wasChanged) {
      this.logger.log(
        `Admin ${adminId} changed assignment for order ${orderId}, item ${itemId} to trader ${traderId}`
      );
    }

    this.logger.log(
      `Manually assigned trader ${traderId} to order ${orderId}, item ${itemId} by admin ${adminId}`
    );

    return {
      assignment: result.assignment,
      wasChanged: result.wasChanged,
      warning: result.wasChanged
        ? "Previous assignment was replaced. The previous trader has been notified."
        : undefined,
    };
  }

  /**
   * Release stock reservations held by a cancelled order.
   * Called from updateStatus when an order moves to CANCELLED.
   */
  async releaseCheckoutReservations(orderId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.releaseCheckoutReservationsInTx(orderId, tx);
    });
  }

  /**
   * Internal helper: release checkout reservations inside an existing transaction.
   * Locks each supplier listing row and guards the decrement with
   * `reservedStock >= quantity` so the field never goes negative.
   */
  private async releaseCheckoutReservationsInTx(
    orderId: string,
    tx: any
  ): Promise<void> {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { stockReservedAtCheckout: true },
    });
    if (!order?.stockReservedAtCheckout) return;

    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: { itemId: true, quantity: true, reservedSupplierId: true },
    });

    for (const item of items) {
      if (!item.itemId || !item.reservedSupplierId) continue;

      // Lock the listing row so concurrent reservation changes serialize.
      await tx.$queryRaw`SELECT id FROM supplier_listings WHERE itemId = ${item.itemId} AND supplierId = ${item.reservedSupplierId} FOR UPDATE`;

      const result = await tx.supplierListing.updateMany({
        where: {
          itemId: item.itemId,
          supplierId: item.reservedSupplierId,
          reservedStock: { gte: item.quantity },
        },
        data: {
          reservedStock: { decrement: item.quantity },
        },
      });

      if (result.count === 0) {
        this.logger.warn(
          `Could not release checkout reservation for order ${orderId}, item ${item.itemId}: reservedStock < ${item.quantity}`
        );
      }
    }

    await tx.order.update({
      where: { id: orderId },
      data: { stockReservedAtCheckout: false },
    });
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
    await this.assertOrdersEnabled(destinationSectionId);
    try {
      const result = await this.shippingCostService.calculateClassShippingCost({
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

  /**
   * A governorate with `ordersEnabled === false` ships no parts orders at
   * all. An unknown destinationSectionId is rejected here too, rather than
   * silently passing through to fail later (or not fail at all).
   */
  private async assertOrdersEnabled(destinationSectionId: string): Promise<void> {
    const section = await this.prisma.section.findUnique({
      where: { id: destinationSectionId },
      select: { ordersEnabled: true },
    });
    if (!section) {
      throw new BadRequestException('المحافظة دي مش موجودة');
    }
    if (section.ordersEnabled === false) {
      throw new BadRequestException('مابنشحنش للمحافظة دي حالياً');
    }
  }
}
