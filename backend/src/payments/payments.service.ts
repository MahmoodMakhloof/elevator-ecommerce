import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PaymobService } from "./paymob.service";
import { DepositService } from "./deposit.service";
import { InvoiceService } from "./invoice.service";
import { LedgerService } from "./ledger.service";
import { OrdersService } from "../orders/orders.service";
import { v4 as uuidv4 } from "uuid";

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private paymobService: PaymobService,
    private depositService: DepositService,
    private invoiceService: InvoiceService,
    private ledgerService: LedgerService,
    @Inject(forwardRef(() => OrdersService))
    private ordersService: OrdersService
  ) {}

  /**
   * Create payment with Paymob (primary method)
   */
  async createPayment(params: {
    orderId?: string;
    subOrderId?: string;
    userId: string; // backward compatibility (payer)
    fromUserId?: string;
    toUserId?: string | null;
    financialTransferId?: string | null;
    traderId?: string | null;
    amount: number;
    paymentType?:
      | "CUSTOMER_DEPOSIT_PLATFORM"
      | "CUSTOMER_ORDER_PLATFORM"
      | "PLATFORM_ORDER_TRADER"
      | "PLATFORM_TRANSFER_TRADER"
      | "TRADER_TRANSFER_PLATFORM";
    billingData: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
      apartment?: string;
      floor?: string;
      building?: string;
      postalCode?: string;
      state?: string;
    };
  }) {
    const {
      orderId,
      subOrderId,
      userId,
      fromUserId: fromUserIdParam,
      toUserId: toUserIdParam,
      financialTransferId = null,
      traderId = null,
      amount,
      paymentType = "CUSTOMER_ORDER_PLATFORM",
      billingData,
    } = params;

    const platformUserId = await this.ledgerService.getPlatformUserId();
    const fromUserId = fromUserIdParam || userId;
    const toUserId = toUserIdParam ?? null;

    // Validate required billing fields are not blank
    if (!billingData.firstName?.trim()) {
      throw new BadRequestException(
        "First name is required and cannot be blank"
      );
    }
    if (!billingData.lastName?.trim()) {
      throw new BadRequestException(
        "Last name is required and cannot be blank"
      );
    }
    if (!billingData.email?.trim()) {
      throw new BadRequestException("Email is required and cannot be blank");
    }
    if (!billingData.phone?.trim()) {
      throw new BadRequestException(
        "Phone number is required and cannot be blank"
      );
    }

    // Verify order exists if provided
    let order: any = null;
    if (orderId) {
      order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { orderItems: { include: { item: true } } },
      });

      if (!order) {
        throw new NotFoundException("Order not found");
      }
    }

    // Generate idempotency key
    const idempotencyKey = uuidv4();
    const merchantOrderId = order
      ? `${order.orderNumber}-${Date.now()}`
      : `${Date.now()}`;

    // Create payment record
    // Deposit payments use ONLINE gateway, others use CASH_ON_DELIVERY
    // Note: Order.paymentMethod is always CASH_ON_DELIVERY
    // Payment.paymentMethod indicates how THIS specific payment is made (String from gateway)
    const paymentMethod =
      paymentType === "CUSTOMER_DEPOSIT_PLATFORM"
        ? "online"
        : "cash_on_delivery";
    
    const payment = await this.prisma.payment.create({
      data: {
        orderId: orderId || null,
        subOrderId: subOrderId || null,
        userId: fromUserId, // backward compatibility
        fromUserId,
        toUserId,
        financialTransferId,
        traderId,
        amount,
        currency: "EGP",
        paymentType,
        paymentMethod,
        status: "PENDING",
        idempotencyKey,
        hmacValidated: false,
      },
    });

    try {
      // Prepare items for Paymob
      const items = order
        ? order.orderItems.map((item) => ({
            name: item.item?.name || "Order Item",
            amount_cents: Math.round(item.price * 100),
            description: item.item?.description || "",
            quantity: item.quantity,
          }))
        : [];

      // In development, skip Paymob API and use simulation page
      const isDevelopment = process.env.NODE_ENV !== "production";
      let iframeUrl: string;

      if (isDevelopment) {
        // Dev mode: Skip Paymob API call, redirect to simulation page
        const frontendUrl = process.env.FRONTEND_URL || process.env.CLIENT_APP_URL || "http://localhost:3001";
        iframeUrl = `${frontendUrl}/marketplace/dev/simulate-payment?orderId=${orderId}&paymentId=${payment.id}`;
        
        // Save dev data (no real Paymob call)
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            paymobOrderId: `DEV-${Date.now()}`,
            paymobPaymentKey: `DEV-KEY-${payment.id}`,
            paymobIframeUrl: iframeUrl,
            paymobIntegrationId: "DEV",
          },
        });

        this.logger.log(`[DEV] Payment created with simulation URL: ${payment.id} for order ${orderId}`);
      } else {
        // Production: Use real Paymob API
        // Normalize phone number for Paymob (must start with 01 for Egypt)
        let normalizedPhone = billingData.phone.replace(/\s+/g, "");
        if (normalizedPhone.startsWith("+20")) {
          normalizedPhone = "0" + normalizedPhone.substring(3);
        } else if (!normalizedPhone.startsWith("0")) {
          normalizedPhone = "0" + normalizedPhone;
        }

        // Initiate Paymob payment
        const paymobResult = await this.paymobService.initiatePayment({
          merchantOrderId,
          amountCents: Math.round(amount * 100),
          currency: "EGP",
          billingData: {
            first_name: billingData.firstName,
            last_name: billingData.lastName,
            email: billingData.email,
            phone_number: normalizedPhone,
            street: billingData.address || "NA",
            city: billingData.city || "Cairo",
            country: "EG",
            apartment: (billingData as any).apartment || "1",
            floor: (billingData as any).floor || "1",
            building: (billingData as any).building || "1",
            postal_code: billingData.postalCode || "11511",
            state: billingData.state || billingData.city || "Cairo",
          },
          items,
        });

        // Update payment with Paymob data
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            paymobOrderId: paymobResult.paymobOrderId.toString(),
            paymobPaymentKey: paymobResult.paymentKey,
            paymobIframeUrl: paymobResult.iframeUrl,
            paymobIntegrationId: process.env.PAYMOB_INTEGRATION_ID,
          },
        });

        this.logger.log(`Payment created: ${payment.id} for order ${orderId}`);
        iframeUrl = paymobResult.iframeUrl;
      }

      return {
        paymentId: payment.id,
        iframeUrl,
        amount,
        currency: "EGP",
      };
    } catch (error) {
      this.logger.error("Failed to create Paymob payment:", error);

      // Update payment as failed with detailed provider response
      const providerError = (error?.response?.data as any) || {
        message: error?.message,
      };
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          errorMessage:
            typeof providerError === "string"
              ? providerError
              : JSON.stringify(providerError),
          failedAt: new Date(),
        },
      });

      throw new InternalServerErrorException("Failed to create payment");
    }
  }

  /**
   * Verify Paymob return (HMAC) and update payment/order accordingly
   */
  async verifyPaymobReturn(data: any) {
  try {
    this.logger.log("Paymob callback received");
    this.logger.debug(data);

    const mapped = {
      amount_cents: data.amount_cents,
      created_at: data.created_at,
      currency: data.currency,
      error_occured: data.error_occured,
      has_parent_transaction: data.has_parent_transaction,
      id: data.id,
      integration_id: data.integration_id,
      is_3d_secure: data.is_3d_secure,
      is_auth: data.is_auth,
      is_capture: data.is_capture,
      is_refunded: data.is_refunded,
      is_standalone_payment: data.is_standalone_payment,
      is_voided: data.is_voided,
      order: data.order,
      owner: data.owner,
      pending: data.pending,
      success: data.success,
      source_data_pan: data.source_data?.pan,
      source_data_sub_type: data.source_data?.sub_type,
      source_data_type: data.source_data?.type,
      hmac: data.hmac,
    };

    this.logger.log(mapped);

    const isValid = this.paymobService.validateHMAC(mapped);

    if (!isValid) {
      this.logger.error("Invalid Paymob HMAC");
      return { success: false };
    }

    const paymobOrderId = String(data.order);
    const paymobTransactionId = String(data.id);

    const payment = await this.prisma.payment.findFirst({
      where: { paymobOrderId },
    });

    if (!payment) {
      return { success: false, message: "Payment not found" };
    }

    if (data.success === true || data.success === "true") {
      await this.handlePaymentSuccess({
        paymentId: payment.id,
        paymobTransactionId,
        paymobOrderId,
      });
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          callbackReceived: true,
          callbackData: data,
          failedAt: new Date(),
        },
      });
    }

    return { success: true };
  } catch (e) {
    this.logger.error("verifyPaymobReturn error", e);
    return { success: false };
  }
}

  /**
   * Get payment by ID
   */
  async getPayment(paymentId: string) {
    return this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  /**
   * Get payments for order
   */
  async getPaymentsByOrder(orderId: string) {
    return this.prisma.payment.findMany({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Create order with deposit check (no automatic payment creation)
   * This method only creates deposit record if required, but does NOT create payment
   * Payment should be created separately when customer explicitly initiates payment
   */
  async createOrderWithPayment(params: {
    userId: string;
    orderId: string;
    billingData?: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
    };
  }) {
    const { userId, orderId } = params;

    // Load order and compute totals
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { orderItems: true },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const orderTotal = order.total;

    // Step 1: Check if deposit is required
    const depositRequirement =
      await this.depositService.calculateDepositRequirement({
        userId,
        orderTotal,
      });

    // Step 2: Create deposit record ONLY if required
    let deposit = null;
    if (depositRequirement.required) {
      // Create deposit with expiry from settings (will use default if not provided)
      deposit = await this.depositService.createDeposit({
        userId,
        orderId,
        orderTotal,
      });
      this.logger.log(
        `Deposit record created for order ${orderId}: ${depositRequirement.amount} EGP (${depositRequirement.percentage}%)`
      );
    }

    // Return deposit info - payment will be created separately when customer initiates payment
    return {
      deposit, // null if not required
      requiresDeposit: depositRequirement.required,
      depositAmount: depositRequirement.amount,
      totalAmount: orderTotal,
    };
  }

  /**
   * Initiate payment for order (called when customer explicitly requests payment)
   * Creates payment via Paymob and returns iframe URL
   */
  async initiatePaymentForOrder(params: {
    orderId: string;
    userId: string;
    billingData: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
    };
  }) {
    const { orderId, userId, billingData } = params;

    // Load order
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { orderItems: true, payments: true },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check if deposit is required
    const depositRequirement =
      await this.depositService.calculateDepositRequirement({
        userId,
        orderTotal: order.total,
      });

    // Calculate total paid so far
    const totalPaid = order.payments
      .filter((p) => p.status === "COMPLETED")
      .reduce((sum, p) => sum + p.amount, 0);

    // Determine payment amount and type
    let paymentAmount: number;
    let paymentType:
      | "CUSTOMER_DEPOSIT_PLATFORM"
      | "CUSTOMER_ORDER_PLATFORM"
      | "PLATFORM_ORDER_TRADER"
      | "PLATFORM_TRANSFER_TRADER"
      | "TRADER_TRANSFER_PLATFORM";

    if (depositRequirement.required) {
      // If deposit is required, check if deposit was already paid
      if (order.depositPaid) {
        // Deposit already paid, this is the remaining/full payment
        const remaining = order.total - totalPaid;
        if (remaining <= 0) {
          throw new BadRequestException("Order is already fully paid");
        }
        paymentAmount = remaining;
        paymentType = "CUSTOMER_ORDER_PLATFORM";
      } else {
        // Deposit not paid yet, create deposit payment
        paymentAmount = depositRequirement.amount;
        paymentType = "CUSTOMER_DEPOSIT_PLATFORM";
      }
    } else {
      // No deposit required, check if order is already paid
      if (totalPaid >= order.total) {
        throw new BadRequestException("Order is already fully paid");
      }
      // Full payment
      paymentAmount = order.total - totalPaid;
      paymentType = "CUSTOMER_ORDER_PLATFORM";
    }

    // Create payment via Paymob
    const paymentResult = await this.createPayment({
      orderId,
      userId,
      amount: paymentAmount,
      paymentType,
      billingData,
    });

    this.logger.log(
      `Payment initiated for order ${orderId}: ${paymentType} payment of ${paymentAmount} EGP`
    );

    return {
      payment: paymentResult,
      paymentType,
      paymentAmount,
      requiresDeposit: depositRequirement.required,
      depositAmount: depositRequirement.amount,
      totalAmount: order.total,
      iframeUrl: paymentResult.iframeUrl,
    };
  }

  /**
   * Calculate order payment status based on sum of all completed payments
   * Returns "PAID" if sum >= order.total, "DEPOSIT_PAID" if deposit was paid but not full, "PENDING" otherwise
   */
  private async calculateOrderPaymentStatus(orderId: string): Promise<{
    status: "PAID" | "DEPOSIT_PAID" | "PENDING";
    totalPaid: number;
    orderTotal: number;
    remaining: number;
  }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: {
          where: { status: "COMPLETED" },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Calculate sum of all completed payments
    const totalPaid = order.payments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = order.total - totalPaid;

    // Determine payment status
    let status: "PAID" | "DEPOSIT_PAID" | "PENDING";
    if (totalPaid >= order.total) {
      status = "PAID";
    } else if (order.depositPaid && totalPaid > 0) {
      status = "DEPOSIT_PAID";
    } else {
      status = "PENDING";
    }

    return {
      status,
      totalPaid,
      orderTotal: order.total,
      remaining,
    };
  }

  /**
   * Confirm cash on delivery payment (called by trader)
   */
  async confirmCashPayment(params: {
    orderId: string;
    userId: string; // Trader user ID
    amount: number;
  }) {
    const { orderId, userId: traderUserId, amount } = params;

    // Get order with payments and trader info
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: {
          where: { status: "COMPLETED" },
          orderBy: { createdAt: "desc" },
        },
        deposit: true,
        trader: {
          include: {
            user: {
              select: {
                id: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Verify trader has permission (order must be assigned to this trader)
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: traderUserId },
    });

    if (!trader) {
      throw new ForbiddenException("Trader profile not found");
    }

    if (!order.traderId || order.traderId !== trader.id) {
      throw new ForbiddenException(
        "You are not authorized to confirm payment for this order"
      );
    }

    // Calculate total paid so far
    const totalPaid = order.payments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = order.total - totalPaid;

    // Validate amount matches remaining
    if (Math.abs(amount - remaining) > 0.01) {
      throw new BadRequestException(
        `Payment amount ${amount} does not match remaining balance ${remaining}`
      );
    }

    // Check if already fully paid
    if (totalPaid >= order.total) {
      throw new BadRequestException("Order is already fully paid");
    }

    // Create cash payment record
    const payment = await this.prisma.payment.create({
      data: {
        orderId,
        userId: order.userId,
        fromUserId: order.userId,
        toUserId: null,
        amount,
        currency: "EGP",
        paymentType: "CUSTOMER_ORDER_PLATFORM",
        paymentMethod: "CASH_ON_DELIVERY",
        status: "COMPLETED",
        paidAt: new Date(),
        completedAt: new Date(),
        idempotencyKey: `cash-${orderId}-${Date.now()}`,
        notes: `Cash payment confirmed by trader`,
      },
    });

    // Calculate new payment status using helper method
    const paymentStatusInfo = await this.calculateOrderPaymentStatus(orderId);
    
    // If order is fully paid, mark it as DELIVERED (completed)
    const shouldMarkAsDelivered = paymentStatusInfo.status === "PAID" && order.status !== "DELIVERED" && order.status !== "CANCELLED";

    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: paymentStatusInfo.status,
        ...(shouldMarkAsDelivered && { status: "DELIVERED" }),
      },
    });

    // Log payment received in ledger
    await this.ledgerService.logPaymentReceived({
      userId: order.userId,
      orderId,
      paymentId: payment.id,
      amount,
      description: `Cash on delivery payment confirmed (${payment.paymentType})`,
    });

    // Update client invoice status if exists
    let clientInvoice;
    if (paymentStatusInfo.status === "PAID") {
      await this.invoiceService.updateInvoiceStatusByOrder(orderId);
      
      // Get the updated invoice to send to customer
      const invoices = await this.prisma.invoice.findMany({
        where: { orderId, invoiceType: "CLIENT" },
        orderBy: { createdAt: "desc" },
        take: 1,
      });
      clientInvoice = invoices[0];

      // Create supplier invoice when order is fully paid
      if (order.traderId && order.trader) {
        try {
          await this.invoiceService.createSupplierInvoice({
            orderId,
            traderId: order.traderId,
            paymentId: payment.id,
          });
          this.logger.log(
            `Supplier invoice created for order ${orderId}, trader ${order.traderId}`
          );
        } catch (error) {
          // Log error but don't fail the payment confirmation
          this.logger.error(
            `Failed to create supplier invoice for order ${orderId}:`,
            error
          );
        }
      }
    } else {
      // Create or update invoice for partial payment
      clientInvoice = await this.invoiceService.createClientInvoice({
        orderId,
        userId: order.userId,
        paymentId: payment.id,
      });
    }

    // Send invoice to customer (async, don't block payment confirmation)
    if (clientInvoice) {
      try {
        const invoiceLink = await this.invoiceService.sendInvoiceToCustomer(clientInvoice.id);
        this.logger.log(
          `Invoice link generated for customer: ${invoiceLink.invoiceLink}`
        );
      } catch (error) {
        // Log error but don't fail payment confirmation
        this.logger.error(
          `Failed to send invoice to customer for order ${orderId}:`,
          error
        );
      }
    }

    this.logger.log(
      `Cash payment confirmed: ${amount} EGP for order ${orderId} by trader ${traderUserId}`
    );

    return {
      payment,
      order: await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { payments: true },
      }),
    };
  }

  /**
   * Handle successful payment (called from webhook)
   */
  async handlePaymentSuccess(params: {
    paymentId: string;
    paymobTransactionId: string;
    paymobOrderId: string;
  }) {
    const { paymentId, paymobTransactionId, paymobOrderId } = params;

    // Use longer timeout (30 seconds) for complex transaction with multiple operations
    return this.prisma.$transaction(
      async (tx) => {
        // Get payment details
        const payment = await tx.payment.findUnique({
          where: { id: paymentId },
          include: { order: true },
        });

        if (!payment) {
          throw new NotFoundException("Payment not found");
        }

        // Update payment status
        await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: "COMPLETED",
            paymobTransactionId,
            paymobOrderId,
            completedAt: new Date(),
            paidAt: new Date(),
          },
        });

        // If this is a deposit payment, mark deposit as paid
        if (payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM") {
        if (payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM") {
        if (payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM") {
          // Update order with deposit paid
          await tx.order.update({
            where: { id: payment.orderId },
            data: {
              depositPaid: true,
              depositAmount: payment.amount,
            },
          });
        }

        // Calculate payment status based on sum of all completed payments
        const allCompletedPayments = await tx.payment.findMany({
          where: {
            orderId: payment.orderId,
            status: "COMPLETED",
          },
        });

        const totalPaid = allCompletedPayments.reduce((sum, p) => sum + p.amount, 0);
        const orderTotal = payment.order.total;

        // Determine payment status based on sum
        let newPaymentStatus: "PAID" | "DEPOSIT_PAID" | "PENDING";
        if (totalPaid >= orderTotal) {
          newPaymentStatus = "PAID";
        } else {
          // Check if deposit was paid
          const orderAfterDeposit = await tx.order.findUnique({
            where: { id: payment.orderId },
            select: { depositPaid: true },
          });
          if (orderAfterDeposit?.depositPaid && totalPaid > 0) {
            newPaymentStatus = "DEPOSIT_PAID";
          } else {
            newPaymentStatus = "PENDING";
          }
        }

        // Update order payment status and auto-confirm if deposit was paid
        const updateData: any = {
          paymentStatus: newPaymentStatus,
        };

        // Auto-confirm order when deposit is paid (reserves the order)
        if (
          payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM" &&
          payment.order.status === "PENDING"
        ) {
          updateData.status = "CONFIRMED";
        }

        await tx.order.update({
          where: { id: payment.orderId },
          data: updateData,
        });

        this.logger.log(
          `[WORKFLOW] Payment completed for order ${payment.orderId} | Payment Type: ${payment.paymentType} | Amount: ${payment.amount} EGP | Total Paid: ${totalPaid}/${orderTotal} EGP | Payment Status: ${newPaymentStatus} | Order Status: ${updateData.status || payment.order.status}`
        );

        // Return payment for post-transaction operations
        return { payment };
      },
      {
        maxWait: 10000, // Maximum time to wait for transaction (10 seconds)
        timeout: 30000, // Maximum time transaction can run (30 seconds)
      }
    ).then(async (result) => {
      const { payment } = result;

      // Post-transaction operations (can fail without affecting payment status)
      try {
        // If deposit payment, mark deposit as paid and create assignments
        if (payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM") {
          const deposit = await this.depositService.getDepositByOrder(
            payment.orderId
          );
          if (deposit) {
            await this.depositService.markDepositPaid(
              deposit.id,
              paymentId,
              paymobOrderId
            );

            // Log deposit paid in ledger (separate entry for deposit tracking)
            try {
              await this.ledgerService.logDepositPaid({
              userId: payment.userId,
              orderId: payment.orderId,
              subOrderId: payment.subOrderId || null,
                depositId: deposit.id,
                amount: deposit.amount,
              fromUserId: payment.fromUserId,
              toUserId: payment.toUserId,
              });
              this.logger.log(
                `Deposit paid logged in ledger: ${deposit.amount} EGP for order ${payment.orderId}`
              );
            } catch (ledgerError) {
              this.logger.error(
                `Failed to log deposit paid in ledger for order ${payment.orderId}:`,
                ledgerError
              );
              // Don't fail payment processing if ledger logging fails
            }

            // Confirm SubOrders for order now that deposit is paid
            // SubOrders will move from PENDING_PAYMENT to CONFIRMED and trigger assignment
            try {
              this.logger.log(
                `[WORKFLOW] Deposit payment confirmed for order ${payment.orderId} → Creating/confirming SubOrders`
              );
              await this.ordersService.createAssignmentsForOrder(payment.orderId);
              this.logger.log(
                `[WORKFLOW] SubOrders confirmed for order ${payment.orderId} after deposit payment → Ready for assignment`
              );
            } catch (assignError) {
              this.logger.error(
                `[WORKFLOW ERROR] Failed to confirm SubOrders for order ${payment.orderId} after deposit payment:`,
                assignError
              );
              // Don't fail payment processing if SubOrder confirmation fails
            }
          }
        } else if (payment.paymentType === "CUSTOMER_ORDER_PLATFORM") {
          // For FULL payment (no deposit case), confirm SubOrders after payment success
          // Order should already be CONFIRMED, but confirm SubOrders if needed
          try {
            this.logger.log(
              `[WORKFLOW] Full payment confirmed for order ${payment.orderId} → Creating/confirming SubOrders`
            );
            await this.ordersService.createAssignmentsForOrder(payment.orderId);
            this.logger.log(
              `[WORKFLOW] SubOrders confirmed for order ${payment.orderId} after full payment → Ready for assignment`
            );
          } catch (assignError) {
            this.logger.error(
              `[WORKFLOW ERROR] Failed to confirm SubOrders for order ${payment.orderId} after full payment:`,
              assignError
            );
            // Don't fail payment processing if SubOrder confirmation fails
          }
        }

        // Log payment received in ledger (async, can fail silently)
        // Note: DEPOSIT payments are logged separately as DEPOSIT_PAID, so we skip them here
        if (payment.paymentType !== "CUSTOMER_DEPOSIT_PLATFORM") {
          await this.ledgerService.logPaymentReceived({
            userId: payment.userId,
            orderId: payment.orderId,
            subOrderId: payment.subOrderId || null,
            paymentId: payment.id,
            amount: payment.amount,
            description: `${payment.paymentType} payment successful`,
            fromUserId: payment.fromUserId,
            toUserId: payment.toUserId,
            financialTransferId: payment.financialTransferId || null,
          });
        }

        // Generate or update client invoice (async, can fail silently)
        // For order payments (non-deposit), update existing invoice status instead of creating new one if needed
        let invoice;
        if (payment.paymentType === "CUSTOMER_ORDER_PLATFORM") {
          // Update existing invoice status to PAID (order-level payment)
          invoice = await this.invoiceService.updateInvoiceStatusByOrder(
            payment.orderId
          );
        } else {
          // Create or update invoice for DEPOSIT
          invoice = await this.invoiceService.createClientInvoice({
            orderId: payment.orderId,
            userId: payment.userId,
            paymentId: payment.id,
          });
        }

        if (invoice) {
          this.logger.log(
            `Payment ${paymentId} processed successfully. Invoice: ${invoice.invoiceNumber}`
          );
          return { payment, invoice };
        }

        return { payment };
      } catch (error) {
        // Log error but don't fail - payment is already processed
        this.logger.error(
          `Error in post-transaction operations for payment ${paymentId}:`,
          error
        );
        // Return payment even if ledger/invoice failed
        return { payment };
      }
    });
  }

  async listPayments(userId: string, userRole: string) {
    const where: any = {};

    if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      // Get trader's related orders
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (trader) {
        where.order = { traderId: trader.id };
      }
    }
    // ADMIN sees all

    return this.prisma.payment.findMany({
      where,
      include: {
        order: {
          select: {
            orderNumber: true,
            total: true,
          },
        },
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Create payment record from confirmed financial transfer (payout/payin)
   */
  async createPaymentFromTransfer(params: {
    transfer: any;
    orderId?: string | null;
    subOrderId?: string | null;
  }) {
    const { transfer, orderId = null, subOrderId = null } = params;
    const isPayout = transfer.direction === "PAYOUT";
    const paymentType = isPayout
      ? "PLATFORM_TRANSFER_TRADER"
      : "TRADER_TRANSFER_PLATFORM";

    const fromUserId: string = transfer.fromUserId;
    const toUserId: string | null = transfer.toUserId || null;
    const platformUserId = await this.ledgerService.getPlatformUserId();

    const payment = await this.prisma.payment.create({
      data: {
        orderId,
        subOrderId,
        userId: fromUserId || platformUserId, // backward compatibility
        fromUserId: fromUserId || platformUserId,
        toUserId,
        financialTransferId: transfer.id,
        traderId: transfer.traderId || null,
        amount: transfer.amount,
        currency: transfer.currency || "EGP",
        paymentType,
        paymentMethod: `manual_${(transfer.method || "transfer").toLowerCase?.() || "transfer"}`,
        status: "COMPLETED",
        paidAt: new Date(),
        completedAt: new Date(),
        idempotencyKey: `transfer-${transfer.id}-${Date.now()}`,
        hmacValidated: false,
      },
    });

    // Log ledger entry based on direction
    if (isPayout) {
      await this.ledgerService.logTraderPayout({
        platformUserId: fromUserId || platformUserId,
        traderUserId: toUserId || transfer.toUser?.id,
        traderId: transfer.traderId || null,
        orderId: orderId || undefined,
        subOrderId: subOrderId || undefined,
        paymentId: payment.id,
        amount: transfer.amount,
        payoutMethod: `TRANSFER_${transfer.method || "MANUAL"}`,
        financialTransferId: transfer.id,
      });
    } else {
      await this.ledgerService.logTraderToPlatformPayment({
        platformUserId: toUserId || platformUserId,
        traderUserId: fromUserId,
        traderId: transfer.traderId || null,
        orderId: orderId || undefined,
        subOrderId: subOrderId || undefined,
        paymentId: payment.id,
        amount: transfer.amount,
        description: `PAYIN transfer confirmed: ${transfer.referenceNote || ""}`,
        financialTransferId: transfer.id,
      });
    }

    return payment;
  }

  async runPaymobHealthCheck() {
    try {
      const authToken = await this.paymobService.authenticate();
      const order = await this.paymobService.createOrder({
        authToken,
        merchantOrderId: `HEALTH-${Date.now()}`,
        amountCents: 1000,
        currency: "EGP",
        items: [],
      });
      const key = await this.paymobService.generatePaymentKey({
        authToken,
        orderId: order.id,
        amountCents: 1000,
        currency: "EGP",
        billingData: {
          first_name: "Test",
          last_name: "User",
          email: "test@example.com",
          phone_number: "+201234567890",
          street: "Test Street",
          city: "Cairo",
          country: "EG",
        },
      });
      const iframeUrl = this.paymobService.getIframeUrl(key);
      return { ok: true, orderId: order.id, paymentKey: key, iframeUrl };
    } catch (error: any) {
      const providerError = error?.response?.data || error?.message;
      return { ok: false, error: providerError };
    }
  }

  /**
   * Retry payment for an existing order
   */
  async retryPayment(params: {
    orderId: string;
    userId: string;
    billingData: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
      apartment?: string;
      floor?: string;
      building?: string;
      postalCode?: string;
      state?: string;
    };
  }) {
    const { orderId, userId, billingData } = params;

    // Validate required billing fields are not blank
    if (!billingData.firstName?.trim()) {
      throw new BadRequestException(
        "First name is required and cannot be blank"
      );
    }
    if (!billingData.lastName?.trim()) {
      throw new BadRequestException(
        "Last name is required and cannot be blank"
      );
    }
    if (!billingData.email?.trim()) {
      throw new BadRequestException("Email is required and cannot be blank");
    }
    if (!billingData.phone?.trim()) {
      throw new BadRequestException(
        "Phone number is required and cannot be blank"
      );
    }

    // Find the order with payment and deposit info
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: { include: { item: true } },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        deposit: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Security: Verify user owns this order
    if (order.userId !== userId) {
      throw new ForbiddenException("You cannot retry payment for this order");
    }

    // Validate order is eligible for retry
    if (order.status === "CANCELLED") {
      throw new BadRequestException("Cannot retry payment for cancelled order");
    }

    if (
      order.paymentStatus === "PAID" ||
      order.paymentStatus === "DEPOSIT_PAID"
    ) {
      throw new BadRequestException("Order payment already completed");
    }

    // Check if deposit is expired
    if (order.deposit?.status === "EXPIRED") {
      throw new BadRequestException(
        "Deposit period has expired. Please create a new order."
      );
    }

    // Determine payment amount (deposit if required, or full amount)
    const paymentAmount = order.deposit?.required
      ? order.deposit.amount
      : order.total;

    const paymentType = order.deposit?.required
      ? "CUSTOMER_DEPOSIT_PLATFORM"
      : "CUSTOMER_ORDER_PLATFORM";

    // Create new payment attempt
    const result = await this.createPayment({
      orderId,
      userId,
      amount: paymentAmount,
      paymentType,
      billingData,
    });

    this.logger.log(
      `Payment retry initiated for order ${order.orderNumber} (${orderId})`
    );

    return result;
  }

  async diagnosePaymobConfig() {
    return this.paymobService.diagnoseConfiguration();
  }

  /**
   * Get payment analytics for admin dashboard
   */
  async getPaymentAnalytics(params?: {
    startDate?: Date;
    endDate?: Date;
    days?: number;
  }) {
    const days = params?.days || 30;
    const startDate =
      params?.startDate || new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const endDate = params?.endDate || new Date();

    // Log date range for debugging
    this.logger.log(`Payment Analytics: Fetching payments from ${startDate.toISOString()} to ${endDate.toISOString()} (${days} days)`);

    // Get all payments in date range
    const payments = await this.prisma.payment.findMany({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        order: {
          include: {
            user: {
              select: {
                email: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    this.logger.log(`Payment Analytics: Found ${payments.length} payments in date range`);

    // Get all deposits in date range
    const deposits = await this.prisma.deposit.findMany({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    this.logger.log(`Payment Analytics: Found ${deposits.length} deposits in date range`);

    // Calculate overview metrics
    const successfulPayments = payments.filter((p) => p.status === "COMPLETED");
    const failedPayments = payments.filter((p) => p.status === "FAILED");
    const pendingPayments = payments.filter((p) => p.status === "PENDING");

    const totalRevenue = successfulPayments.reduce(
      (sum, p) => sum + p.amount,
      0
    );
    const successRate =
      payments.length > 0
        ? (successfulPayments.length / payments.length) * 100
        : 0;

    // Calculate deposit metrics
    const depositsRequired = deposits.filter((d) => d.required);
    const depositsPaid = deposits.filter((d) => d.status === "PAID");
    const depositsExpired = deposits.filter((d) => d.status === "EXPIRED");
    const depositsPending = deposits.filter((d) => d.status === "PENDING");

    const depositConversionRate =
      depositsRequired.length > 0
        ? (depositsPaid.length / depositsRequired.length) * 100
        : 0;

    const averageDepositAmount =
      depositsPaid.length > 0
        ? depositsPaid.reduce((sum, d) => sum + d.amount, 0) /
          depositsPaid.length
        : 0;

    const totalDepositRevenue = depositsPaid.reduce(
      (sum, d) => sum + d.amount,
      0
    );

    // Calculate retry metrics
    const orderPaymentCounts = new Map<string, number>();
    payments.forEach((p) => {
      const count = orderPaymentCounts.get(p.orderId) || 0;
      orderPaymentCounts.set(p.orderId, count + 1);
    });

    const ordersWithRetries = Array.from(orderPaymentCounts.entries()).filter(
      ([, count]) => count > 1
    );
    const totalRetries = ordersWithRetries.reduce(
      (sum, [, count]) => sum + (count - 1),
      0
    );

    const retriedOrders = ordersWithRetries.map(([orderId]) =>
      payments.filter((p) => p.orderId === orderId)
    );
    const successfulRetries = retriedOrders.filter((attempts) =>
      attempts.some((p) => p.status === "COMPLETED")
    ).length;

    const retrySuccessRate =
      ordersWithRetries.length > 0
        ? (successfulRetries / ordersWithRetries.length) * 100
        : 0;

    const averageRetriesPerOrder =
      ordersWithRetries.length > 0
        ? totalRetries / ordersWithRetries.length
        : 0;

    // Calculate daily trends
    const dayMap = new Map<string, any>();
    for (let i = 0; i < days; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      const dateKey = date.toISOString().split("T")[0];
      dayMap.set(dateKey, {
        date: dateKey,
        payments: 0,
        successfulPayments: 0,
        failedPayments: 0,
        revenue: 0,
      });
    }

    payments.forEach((p) => {
      const dateKey = p.createdAt.toISOString().split("T")[0];
      const day = dayMap.get(dateKey);
      if (day) {
        day.payments++;
        if (p.status === "COMPLETED") {
          day.successfulPayments++;
          day.revenue += p.amount;
        } else if (p.status === "FAILED") {
          day.failedPayments++;
        }
      }
    });

    const trends = Array.from(dayMap.values());

    // Calculate payment method stats
    const methodMap = new Map<string, any>();
    payments.forEach((p) => {
      const method = p.paymentMethod || "UNKNOWN";
      if (!methodMap.has(method)) {
        methodMap.set(method, {
          method,
          count: 0,
          successCount: 0,
          totalAmount: 0,
        });
      }
      const stats = methodMap.get(method);
      stats.count++;
      if (p.status === "COMPLETED") {
        stats.successCount++;
        stats.totalAmount += p.amount;
      }
    });

    const paymentMethods = Array.from(methodMap.values()).map((m) => ({
      method: m.method,
      count: m.count,
      successRate: m.count > 0 ? (m.successCount / m.count) * 100 : 0,
      totalAmount: m.totalAmount,
    }));

    // Get recent failures
    const recentFailures = failedPayments.slice(0, 10).map((p) => ({
      id: p.id,
      orderId: p.orderId,
      amount: p.amount,
      errorMessage: p.errorMessage || "Unknown error",
      createdAt: p.createdAt,
      orderNumber: p.order?.orderNumber || "N/A",
      customerEmail: p.order?.user?.email || "N/A",
    }));

    const result = {
      overview: {
        totalPayments: payments.length,
        successfulPayments: successfulPayments.length,
        failedPayments: failedPayments.length,
        pendingPayments: pendingPayments.length,
        totalRevenue,
        successRate,
      },
      deposits: {
        totalDepositsRequired: depositsRequired.length,
        depositsPaid: depositsPaid.length,
        depositsExpired: depositsExpired.length,
        depositsPending: depositsPending.length,
        depositConversionRate,
        averageDepositAmount,
        totalDepositRevenue,
      },
      retries: {
        totalRetries,
        successfulRetries,
        failedRetries: ordersWithRetries.length - successfulRetries,
        retrySuccessRate,
        averageRetriesPerOrder,
        ordersRequiringRetry: ordersWithRetries.length,
      },
      trends,
      paymentMethods,
      recentFailures,
    };

    this.logger.log(`Payment Analytics: Returning analytics with ${result.overview.totalPayments} total payments, ${result.overview.successfulPayments} successful`);

    return result;
  }
}
