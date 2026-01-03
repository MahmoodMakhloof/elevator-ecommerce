import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FinancialService } from "./financial.service";
import { LedgerService } from "./ledger.service";
import { InvoiceService } from "./invoice.service";

@Injectable()
export class TraderPayoutService {
  private readonly logger = new Logger(TraderPayoutService.name);

  constructor(
    private prisma: PrismaService,
    private financialService: FinancialService,
    private ledgerService: LedgerService,
    private invoiceService: InvoiceService
  ) {}

  /**
   * Calculate trader balance (payable - receivable)
   */
  async calculateTraderBalance(traderId: string): Promise<{
    payable: number;
    receivable: number;
    netBalance: number;
    breakdown: Array<{
      subOrderId: string;
      orderNumber: string;
      depositAmount: number;
      adminMargin: number;
      internalPrice: number;
      status: string;
    }>;
  }> {
    const balance = await this.financialService.getTraderBalance(traderId);
    const breakdown = await this.financialService.getTraderBalanceBreakdown(traderId);

    return {
      payable: balance.payable,
      receivable: balance.receivable,
      netBalance: balance.netBalance,
      breakdown: breakdown.map((item) => ({
        subOrderId: item.subOrderId,
        orderNumber: item.orderNumber,
        depositAmount: item.depositAmount,
        adminMargin: item.adminMargin,
        internalPrice: item.subOrderTotal - item.adminMargin,
        status: item.status,
      })),
    };
  }

  /**
   * Create payout by admin (with receipt image)
   */
  async createPayoutByAdmin(params: {
    traderId: string;
    amount: number;
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    const { traderId, amount, receiptImage, notes, createdBy } = params;

    // Verify trader exists
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    // Get trader balance
    const balance = await this.calculateTraderBalance(traderId);

    // Validate amount doesn't exceed net balance
    if (amount > balance.netBalance) {
      throw new BadRequestException(
        `Amount ${amount} exceeds available balance ${balance.netBalance}`
      );
    }

    // For trader payouts, we need to create a system order first
    // or use an existing order. Since Payment requires orderId, we'll create a minimal system order
    // Alternatively, we can make orderId nullable in schema, but for now let's create a system order
    
    // Create a system order for the payout
    const systemOrder = await this.prisma.order.create({
      data: {
        orderNumber: `PAYOUT-${traderId}-${Date.now()}`,
        userId: trader.userId,
        status: "DELIVERED",
        paymentStatus: "PAID",
        total: amount,
        currency: "EGP",
        notes: `System order for trader payout to ${trader.companyName}`,
      },
    });

    // Create payment record
    const payment = await this.prisma.payment.create({
      data: {
        orderId: systemOrder.id,
        userId: trader.userId,
        amount,
        currency: "EGP",
        paymentType: "FULL",
        paymentMethod: "MANUAL",
        status: "PENDING_CONFIRMATION",
        isTraderPayout: true,
        traderId,
        payoutDirection: "PLATFORM_TO_TRADER",
        receiptImage,
        notes: notes || `Manual payout to trader ${trader.companyName}`,
        idempotencyKey: `payout-${traderId}-${Date.now()}`,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    // Log in ledger
    try {
      await this.ledgerService.logTraderPayout({
        platformUserId: undefined,
        traderUserId: trader.userId,
        traderId,
        orderId: payment.orderId,
        paymentId: payment.id,
        amount,
        payoutMethod: "MANUAL_ADMIN",
      });
      this.logger.log(
        `Trader payout logged in ledger: ${amount} EGP for trader ${traderId}`
      );
    } catch (error) {
      this.logger.error(`Failed to log trader payout in ledger:`, error);
      // Don't fail the payout creation if ledger logging fails
    }

    this.logger.log(
      `Payout created by admin ${createdBy} for trader ${traderId}: ${amount} EGP`
    );

    return payment;
  }

  /**
   * Request payout by trader
   */
  async requestPayoutByTrader(params: {
    traderId: string;
    amount: number;
    notes?: string;
    requestedBy: string;
  }): Promise<any> {
    const { traderId, amount, notes, requestedBy } = params;

    // Verify trader exists and user matches
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    if (trader.userId !== requestedBy) {
      throw new BadRequestException("You can only request payout for your own account");
    }

    // Get trader balance
    const balance = await this.calculateTraderBalance(traderId);

    // Validate amount doesn't exceed net balance
    if (amount > balance.netBalance) {
      throw new BadRequestException(
        `Amount ${amount} exceeds available balance ${balance.netBalance}`
      );
    }

    // Create a system order for the payout request
    const systemOrder = await this.prisma.order.create({
      data: {
        orderNumber: `PAYOUT-REQ-${traderId}-${Date.now()}`,
        userId: trader.userId,
        status: "PENDING",
        paymentStatus: "PENDING",
        total: amount,
        currency: "EGP",
        notes: `System order for trader payout request from ${trader.companyName}`,
      },
    });

    // Create payment record
    const payment = await this.prisma.payment.create({
      data: {
        orderId: systemOrder.id,
        userId: trader.userId,
        amount,
        currency: "EGP",
        paymentType: "FULL",
        paymentMethod: "MANUAL",
        status: "PENDING", // Waiting for admin approval
        isTraderPayout: true,
        traderId,
        payoutDirection: "PLATFORM_TO_TRADER",
        notes: notes || `Payout request from trader ${trader.companyName}`,
        idempotencyKey: `payout-request-${traderId}-${Date.now()}`,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    this.logger.log(
      `Payout requested by trader ${traderId}: ${amount} EGP`
    );

    return payment;
  }

  /**
   * Confirm payout by trader
   */
  async confirmPayoutByTrader(params: {
    paymentId: string;
    traderId: string;
    confirmedBy: string;
  }): Promise<any> {
    const { paymentId, traderId, confirmedBy } = params;

    // Get payment
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        trader: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    if (!payment.isTraderPayout) {
      throw new BadRequestException("This payment is not a trader payout");
    }

    if (payment.traderId !== traderId) {
      throw new BadRequestException("You can only confirm payouts for your own account");
    }

    if (payment.trader?.userId !== confirmedBy) {
      throw new BadRequestException("User mismatch");
    }

    if (payment.status === "COMPLETED" || payment.status === "PAID") {
      throw new BadRequestException("Payment already confirmed");
    }

    // Update payment status
    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: "COMPLETED",
        confirmedBy,
        confirmedAt: new Date(),
        completedAt: new Date(),
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    // Log in ledger based on direction
    try {
      if (payment.payoutDirection === "TRADER_TO_PLATFORM") {
        // Trader paying commission to platform
        await this.ledgerService.logTraderToPlatformPayment({
          traderUserId: payment.trader?.userId || payment.userId,
          traderId,
          orderId: payment.orderId,
          paymentId: payment.id,
          amount: payment.amount,
          commissionAmount: payment.commissionAmount || payment.amount,
          description: `Commission payment confirmed by trader`,
        });
        this.logger.log(
          `Commission payment logged in ledger: ${payment.amount} EGP from trader ${traderId}`
        );
      } else {
        // Platform paying trader (existing behavior)
        await this.ledgerService.logTraderPayout({
          platformUserId: undefined,
          traderUserId: payment.trader?.userId || payment.userId,
          traderId,
          orderId: payment.orderId,
          paymentId: payment.id,
          amount: payment.amount,
          payoutMethod: "MANUAL_TRADER_CONFIRMED",
        });
        this.logger.log(
          `Trader payout logged in ledger: ${payment.amount} EGP for trader ${traderId}`
        );
      }
    } catch (error) {
      this.logger.error(`Failed to log payment in ledger:`, error);
      // Don't fail the confirmation if ledger logging fails
    }

    // Generate invoice (handles both directions)
    try {
      await this.invoiceService.createPayoutInvoiceForDirection({
        paymentId: payment.id,
        traderId,
      });
      this.logger.log(`Invoice generated for payout ${paymentId}`);
    } catch (error) {
      this.logger.error(`Failed to generate invoice for payout ${paymentId}:`, error);
      // Don't fail the confirmation if invoice generation fails
    }

    this.logger.log(
      `Payout confirmed by trader ${traderId}: ${paymentId}, amount: ${payment.amount} EGP, direction: ${payment.payoutDirection || "PLATFORM_TO_TRADER"}`
    );

    return updatedPayment;
  }

  /**
   * Get trader payout history
   */
  async getTraderPayoutHistory(traderId: string): Promise<any[]> {
    return this.prisma.payment.findMany({
      where: {
        isTraderPayout: true,
        traderId,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        invoices: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Get pending payouts (for admins)
   */
  async getPendingPayouts(): Promise<any[]> {
    return this.prisma.payment.findMany({
      where: {
        isTraderPayout: true,
        status: {
          in: ["PENDING", "PENDING_CONFIRMATION"],
        },
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Upload receipt image for existing payout
   */
  async uploadReceiptImage(paymentId: string, receiptImageUrl: string): Promise<any> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    if (!payment.isTraderPayout) {
      throw new BadRequestException("This payment is not a trader payout");
    }

    return this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        receiptImage: receiptImageUrl,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Create trader-to-platform payment (commission payment)
   */
  async createTraderToPlatformPayment(params: {
    traderId: string;
    amount: number;
    commissionAmount: number;
    orderId?: string;
    subOrderId?: string;
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    const { traderId, amount, commissionAmount, orderId, subOrderId, receiptImage, notes, createdBy } = params;

    // Verify trader exists
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    // Validate commission amount matches
    if (Math.abs(amount - commissionAmount) > 0.01) {
      throw new BadRequestException(
        `Payment amount ${amount} must match commission amount ${commissionAmount}`
      );
    }

    // Get trader commission owed
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId);

    // Validate amount doesn't exceed commission owed
    if (amount > commissionOwed.totalOwed) {
      throw new BadRequestException(
        `Amount ${amount} exceeds commission owed ${commissionOwed.totalOwed}`
      );
    }

    // Use provided orderId or create a system order
    let finalOrderId = orderId;
    if (!finalOrderId) {
      const systemOrder = await this.prisma.order.create({
        data: {
          orderNumber: `COMM-${traderId}-${Date.now()}`,
          userId: trader.userId,
          status: "DELIVERED",
          paymentStatus: "PAID",
          total: amount,
          currency: "EGP",
          notes: `System order for trader commission payment from ${trader.companyName}`,
        },
      });
      finalOrderId = systemOrder.id;
    }

    // Create payment record
    const payment = await this.prisma.payment.create({
      data: {
        orderId: finalOrderId,
        userId: trader.userId,
        amount,
        currency: "EGP",
        paymentType: "FULL",
        paymentMethod: "MANUAL",
        status: "PENDING_CONFIRMATION",
        isTraderPayout: true,
        traderId,
        payoutDirection: "TRADER_TO_PLATFORM",
        commissionAmount,
        receiptImage,
        notes: notes || `Commission payment from trader ${trader.companyName}`,
        idempotencyKey: `commission-${traderId}-${Date.now()}`,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    // Log in ledger
    try {
      await this.ledgerService.logTraderToPlatformPayment({
        traderUserId: trader.userId,
        traderId,
        orderId: finalOrderId,
        subOrderId,
        paymentId: payment.id,
        amount,
        commissionAmount,
        description: notes || `Commission payment from trader ${trader.companyName}`,
      });
      this.logger.log(
        `Trader commission payment logged in ledger: ${amount} EGP from trader ${traderId}`
      );
    } catch (error) {
      this.logger.error(`Failed to log commission payment in ledger:`, error);
      // Don't fail the payment creation if ledger logging fails
    }

    this.logger.log(
      `Commission payment created by admin ${createdBy} from trader ${traderId}: ${amount} EGP`
    );

    return payment;
  }

  /**
   * Process commission payment for SubOrders
   * Calculates commission from SubOrders and creates payment
   */
  async processCommissionPayment(params: {
    traderId: string;
    subOrderIds?: string[]; // If provided, only process these SubOrders
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    const { traderId, subOrderIds, receiptImage, notes, createdBy } = params;

    // Get commission owed breakdown
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId, subOrderIds);

    if (commissionOwed.totalOwed <= 0) {
      throw new BadRequestException("No commission owed for this trader");
    }

    // Create payment for total commission
    return this.createTraderToPlatformPayment({
      traderId,
      amount: commissionOwed.totalOwed,
      commissionAmount: commissionOwed.totalOwed,
      receiptImage,
      notes: notes || `Commission payment for ${commissionOwed.breakdown.length} SubOrder(s)`,
      createdBy,
    });
  }

  /**
   * Request commission payment by trader (trader initiates payment to platform)
   */
  async requestCommissionPaymentByTrader(params: {
    traderId: string;
    amount: number;
    commissionAmount: number;
    orderId?: string;
    subOrderId?: string;
    receiptImage?: string;
    notes?: string;
    requestedBy: string;
  }): Promise<any> {
    const {
      traderId,
      amount,
      commissionAmount,
      orderId,
      subOrderId,
      receiptImage,
      notes,
      requestedBy,
    } = params;

    // Verify trader exists and user matches
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    if (trader.userId !== requestedBy) {
      throw new BadRequestException("You can only request commission payment for your own account");
    }

    // Validate commission amount matches
    if (Math.abs(amount - commissionAmount) > 0.01) {
      throw new BadRequestException(
        `Payment amount ${amount} must match commission amount ${commissionAmount}`
      );
    }

    // Get trader commission owed
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId);

    // Validate amount doesn't exceed commission owed
    if (amount > commissionOwed.totalOwed) {
      throw new BadRequestException(
        `Amount ${amount} exceeds commission owed ${commissionOwed.totalOwed}`
      );
    }

    // Use provided orderId or create a system order
    let finalOrderId = orderId;
    if (!finalOrderId) {
      const systemOrder = await this.prisma.order.create({
        data: {
          orderNumber: `COMM-REQ-${traderId}-${Date.now()}`,
          userId: trader.userId,
          status: "PENDING",
          paymentStatus: "PENDING",
          total: amount,
          currency: "EGP",
          notes: `System order for trader commission payment request from ${trader.companyName}`,
        },
      });
      finalOrderId = systemOrder.id;
    }

    // Create payment record (status: PENDING, waiting for admin confirmation)
    const payment = await this.prisma.payment.create({
      data: {
        orderId: finalOrderId,
        userId: trader.userId,
        amount,
        currency: "EGP",
        paymentType: "FULL",
        paymentMethod: "MANUAL",
        status: "PENDING", // Waiting for admin approval
        isTraderPayout: true,
        traderId,
        payoutDirection: "TRADER_TO_PLATFORM",
        commissionAmount,
        receiptImage,
        notes: notes || `Commission payment request from trader ${trader.companyName}`,
        idempotencyKey: `commission-request-${traderId}-${Date.now()}`,
      },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    this.logger.log(
      `Commission payment requested by trader ${traderId}: ${amount} EGP`
    );

    return payment;
  }
}

