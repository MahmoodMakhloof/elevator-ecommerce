import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as crypto from "crypto";

@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);
  private platformUserIdCache: string | null = null;

  constructor(private prisma: PrismaService) {}

  /**
   * Get or create platform system user ID for ledger entries
   * Caches the result for performance
   */
  async getPlatformUserId(): Promise<string> {
    if (this.platformUserIdCache) {
      return this.platformUserIdCache;
    }

    // Try to find an existing ADMIN user with system email
    const systemUser = await this.prisma.user.findFirst({
      where: {
        role: "ADMIN",
        email: {
          in: ["system@platform", "admin@platform", "platform@system"],
        },
      },
    });

    if (systemUser) {
      this.platformUserIdCache = systemUser.id;
      return systemUser.id;
    }

    // If no system user found, use a constant UUID for platform
    // In production, you may want to create an actual system user
    const PLATFORM_SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";

    // Verify this UUID doesn't exist as a user (it shouldn't)
    const existingUser = await this.prisma.user.findUnique({
      where: { id: PLATFORM_SYSTEM_USER_ID },
    });

    if (!existingUser) {
      // Use the constant UUID (ledger entries can have any userId, doesn't need to exist in users table)
      this.platformUserIdCache = PLATFORM_SYSTEM_USER_ID;
      return PLATFORM_SYSTEM_USER_ID;
    }

    // Fallback: use first ADMIN user if constant UUID exists (unlikely)
    const firstAdmin = await this.prisma.user.findFirst({
      where: { role: "ADMIN" },
    });

    if (firstAdmin) {
      this.platformUserIdCache = firstAdmin.id;
      return firstAdmin.id;
    }

    // Last resort: use constant UUID anyway (will work for ledger entries)
    this.platformUserIdCache = PLATFORM_SYSTEM_USER_ID;
    return PLATFORM_SYSTEM_USER_ID;
  }

  /**
   * Calculate checksum for ledger entry (SHA256)
   * Format: entryType|userId|orderId|amount|direction|balanceBefore|balanceAfter|timestamp
   */
  private calculateChecksum(params: {
    entryType: string;
    userId: string;
    orderId?: string;
    amount: number;
    direction: string;
    balanceBefore: number;
    balanceAfter: number;
    timestamp: Date;
  }): string {
    const {
      entryType,
      userId,
      orderId,
      amount,
      direction,
      balanceBefore,
      balanceAfter,
      timestamp,
    } = params;

    const data = [
      entryType,
      userId,
      orderId || "NULL",
      amount.toFixed(2),
      direction,
      balanceBefore.toFixed(2),
      balanceAfter.toFixed(2),
      timestamp.toISOString(),
    ].join("|");

    return crypto.createHash("sha256").update(data).digest("hex");
  }

  /**
   * Get user's current balance from ledger
   */
  async getUserBalance(userId: string): Promise<number> {
    const lastEntry = await this.prisma.ledgerEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    return lastEntry?.balanceAfter || 0;
  }

  /**
   * Create ledger entry for payment received
   */
  async logPaymentReceived(params: {
    orderId?: string | null;
    subOrderId?: string | null;
    paymentId: string;
    amount: number;
    description?: string;
    payerUserId?: string; // customer paying
    collectorUserId?: string; // trader who collected cash (if any)
    fromUserId?: string | null; // explicit from
    toUserId?: string | null; // explicit to
    userId?: string; // legacy compatibility
    financialTransferId?: string | null;
  }) {
    const {
      orderId,
      subOrderId = null,
      paymentId,
      amount,
      description,
      payerUserId,
      collectorUserId,
      financialTransferId = null,
    } = params;

    const platformUserId = await this.getPlatformUserId();
    const fromUserId = params.fromUserId ?? payerUserId ?? params.userId ?? null;
    const toUserId = params.toUserId ?? null; // platform represented as null

    const balanceUserId = params.userId || platformUserId;

    // Get current balance for platform escrow
    const balanceBefore = await this.getUserBalance(balanceUserId);
    const balanceAfter = balanceBefore + amount;
    const timestamp = new Date();

    // Calculate checksum
    const checksum = this.calculateChecksum({
      entryType: "PAYMENT_RECEIVED",
      userId: balanceUserId,
      orderId: orderId || undefined,
      amount,
      direction: "IN",
      balanceBefore,
      balanceAfter,
      timestamp,
    });

    // Create ledger entry
    const entry = await this.prisma.ledgerEntry.create({
      data: {
        entryType: "PAYMENT_RECEIVED",
        userId: balanceUserId,
        fromUserId,
        toUserId,
        orderId: orderId || null,
        subOrderId,
        paymentId,
        financialTransferId,
        amount,
        direction: "IN",
        balanceBefore,
        balanceAfter,
        checksum,
        description: description || (orderId ? `Payment received for order ${orderId}` : "Payment received"),
        metadata: JSON.stringify({
          paymentId,
          payerUserId: payerUserId || null,
          collectorUserId: collectorUserId || null,
          platformUserId,
          timestamp: timestamp.toISOString(),
        }),
      },
    });

    this.logger.log(
      `Ledger entry created: PAYMENT_RECEIVED - ${amount} EGP to platform${orderId ? ` for order ${orderId}` : ""}`
    );
    return entry;
  }

  /**
   * Create ledger entry for deposit paid
   */
  async logDepositPaid(params: {
    orderId: string;
    subOrderId?: string | null;
    depositId: string;
    amount: number;
    payerUserId?: string;
    fromUserId?: string | null;
    toUserId?: string | null;
    userId?: string; // legacy compatibility
  }) {
    const { orderId, depositId, amount, payerUserId, subOrderId = null } = params;

    const platformUserId = await this.getPlatformUserId();
    const balanceUserId = params.userId || platformUserId;
    const fromUserId = params.fromUserId ?? payerUserId ?? params.userId ?? null;
    const toUserId = params.toUserId ?? null;

    const balanceBefore = await this.getUserBalance(balanceUserId);
    const balanceAfter = balanceBefore + amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "DEPOSIT_PAID",
      userId: balanceUserId,
      orderId,
      amount,
      direction: "IN",
      balanceBefore,
      balanceAfter,
      timestamp,
    });

    return this.prisma.ledgerEntry.create({
      data: {
        entryType: "DEPOSIT_PAID",
        userId: balanceUserId,
        fromUserId,
        toUserId,
        orderId,
        subOrderId,
        amount,
        direction: "IN",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Deposit paid for order ${orderId}`,
        metadata: JSON.stringify({
          depositId,
          payerUserId: payerUserId || null,
          platformUserId,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * @deprecated Use logCommissionReceived instead. Commission is platform revenue (IN), not a deduction (OUT).
   * This method is kept for backwards compatibility but should not be used in new code.
   */
  async logCommissionDeducted(params: {
    userId: string;
    orderId: string;
    amount: number;
    commissionRate: number;
  }) {
    this.logger.warn(
      `logCommissionDeducted is deprecated. Use logCommissionReceived instead. Called for order ${params.orderId}`
    );
    // Convert to logCommissionReceived
    return this.logCommissionReceived({
      platformUserId: params.userId,
      orderId: params.orderId,
      amount: params.amount,
      commissionRate: params.commissionRate,
    });
  }

  /**
   * Create ledger entry for commission received (platform revenue)
   */
  async logCommissionReceived(params: {
    platformUserId?: string;
    orderId: string;
    subOrderId?: string;
    amount: number;
    commissionRate: number;
  }) {
    const { platformUserId, orderId, subOrderId, amount, commissionRate } = params;

    // Use platform user ID (defaults to system platform user)
    const userId = platformUserId || (await this.getPlatformUserId());

    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore + amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "COMMISSION_RECEIVED",
      userId,
      orderId,
      amount,
      direction: "IN",
      balanceBefore,
      balanceAfter,
      timestamp,
    });

    return this.prisma.ledgerEntry.create({
      data: {
        entryType: "COMMISSION_RECEIVED",
        userId,
        fromUserId: platformUserId || null, // if provided
        toUserId: userId,
        orderId,
        amount,
        direction: "IN",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Platform commission received (${commissionRate}%) for order ${orderId}${subOrderId ? `, sub-order ${subOrderId}` : ""}`,
        relatedEntityId: subOrderId,
        relatedEntityType: subOrderId ? "subOrder" : undefined,
        metadata: JSON.stringify({
          commissionRate,
          subOrderId: subOrderId || null,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * Create ledger entry for refund
   */
  async logRefund(params: {
    userId: string;
    orderId: string;
    paymentId?: string;
    amount: number;
    reason: string;
  }) {
    const { userId, orderId, paymentId, amount, reason } = params;

    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore - amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "REFUND",
      userId,
      orderId,
      amount,
      direction: "OUT",
      balanceBefore,
      balanceAfter,
      timestamp,
    });

    return this.prisma.ledgerEntry.create({
      data: {
        entryType: "REFUND",
        userId,
        orderId,
        paymentId,
        amount,
        direction: "OUT",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Refund: ${reason}`,
        metadata: JSON.stringify({
          reason,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * Create ledger entry for trader payout
   * This reduces platform balance (OUT from platform), not trader balance
   */
  async logTraderPayout(params: {
    platformUserId?: string;
    traderUserId?: string;
    traderId?: string;
    orderId?: string;
    subOrderId?: string;
    paymentId?: string; // Payment ID for manual payouts
    amount: number;
    payoutMethod: string;
    financialTransferId?: string; // Link to financial transfer
  }) {
    const { platformUserId, traderUserId, traderId, orderId, subOrderId, paymentId, amount, payoutMethod, financialTransferId } = params;

    // Use platform user ID for balance calculation (OUT from platform)
    const userId = platformUserId || (await this.getPlatformUserId());

    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore - amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "TRADER_PAYOUT",
      userId,
      orderId,
      amount,
      direction: "OUT",
      balanceBefore,
      balanceAfter,
      timestamp,
    });

    // Build description with trader info if available
    let description = `Trader payout via ${payoutMethod}`;
    if (traderId) {
      description += ` (trader: ${traderId})`;
    }
    if (paymentId) {
      description += ` [Payment: ${paymentId}]`;
    }

    return this.prisma.ledgerEntry.create({
      data: {
        entryType: "TRADER_PAYOUT",
        userId, // Platform balance (OUT from platform)
        fromUserId: userId,
        toUserId: traderUserId || null,
        orderId,
        paymentId, // Link to Payment record
        financialTransferId: params.financialTransferId, // Link to Financial Transfer
        amount,
        direction: "OUT",
        balanceBefore,
        balanceAfter,
        checksum,
        description,
        relatedEntityId: traderId || subOrderId || paymentId,
        relatedEntityType: paymentId ? "payment" : traderId ? "trader" : subOrderId ? "subOrder" : undefined,
        metadata: JSON.stringify({
          payoutMethod,
          traderUserId: traderUserId || null,
          traderId: traderId || null,
          subOrderId: subOrderId || null,
          paymentId: paymentId || null,
          financialTransferId: params.financialTransferId || null,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * Create ledger entry for trader-to-platform payment (PAYIN)
   * This increases platform balance (IN to platform), decreases trader balance (OUT from trader)
   */
  async logTraderToPlatformPayment(params: {
    platformUserId?: string;
    traderUserId: string;
    traderId?: string;
    orderId?: string;
    subOrderId?: string;
    paymentId?: string;
    amount: number;
    commissionAmount?: number;
    description?: string;
    financialTransferId?: string; // Link to financial transfer
  }) {
    const {
      platformUserId,
      traderUserId,
      traderId,
      orderId,
      subOrderId,
      paymentId,
      amount,
      commissionAmount,
      description: customDescription,
      financialTransferId,
    } = params;

    const timestamp = new Date();

    // Log platform side (IN to platform)
    const platformUserId_final = platformUserId || (await this.getPlatformUserId());
    const platformBalanceBefore = await this.getUserBalance(platformUserId_final);
    const platformBalanceAfter = platformBalanceBefore + amount;

    const platformChecksum = this.calculateChecksum({
      entryType: "PAYIN",
      userId: platformUserId_final,
      orderId,
      amount,
      direction: "IN",
      balanceBefore: platformBalanceBefore,
      balanceAfter: platformBalanceAfter,
      timestamp,
    });

    const platformDescription =
      customDescription ||
      `Trader pay-in to platform${traderId ? ` ${traderId}` : ""}${commissionAmount ? ` (commission ${commissionAmount} EGP)` : ""}`;

    // Log trader side (OUT from trader)
    const traderBalanceBefore = await this.getUserBalance(traderUserId);
    const traderBalanceAfter = traderBalanceBefore - amount;

    const traderChecksum = this.calculateChecksum({
      entryType: "PAYIN",
      userId: traderUserId,
      orderId,
      amount,
      direction: "OUT",
      balanceBefore: traderBalanceBefore,
      balanceAfter: traderBalanceAfter,
      timestamp,
    });

    const traderDescription =
      customDescription ||
      `Pay-in to platform${commissionAmount ? ` (${commissionAmount} EGP)` : ""}`;

    // Create both ledger entries in a transaction
    return this.prisma.$transaction(async (tx) => {
      // Platform entry (IN)
      const platformEntry = await tx.ledgerEntry.create({
        data: {
          entryType: "PAYIN",
          userId: platformUserId_final,
          fromUserId: traderUserId,
          toUserId: platformUserId_final,
          orderId,
          paymentId,
          financialTransferId, // Link to financial transfer
          amount,
          direction: "IN",
          balanceBefore: platformBalanceBefore,
          balanceAfter: platformBalanceAfter,
          checksum: platformChecksum,
          description: platformDescription,
          relatedEntityId: traderId || subOrderId || paymentId,
          relatedEntityType: paymentId ? "payment" : traderId ? "trader" : subOrderId ? "subOrder" : undefined,
          metadata: JSON.stringify({
            traderUserId,
            traderId: traderId || null,
            subOrderId: subOrderId || null,
            paymentId: paymentId || null,
            commissionAmount: commissionAmount || null,
            financialTransferId: financialTransferId || null,
            timestamp: timestamp.toISOString(),
          }),
        },
      });

      // Trader entry (OUT)
      const traderEntry = await tx.ledgerEntry.create({
        data: {
          entryType: "PAYIN",
          userId: traderUserId,
          fromUserId: traderUserId,
          toUserId: platformUserId_final,
          orderId,
          paymentId,
          financialTransferId, // Link to financial transfer
          amount,
          direction: "OUT",
          balanceBefore: traderBalanceBefore,
          balanceAfter: traderBalanceAfter,
          checksum: traderChecksum,
          description: traderDescription,
          relatedEntityId: traderId || subOrderId || paymentId,
          relatedEntityType: paymentId ? "payment" : traderId ? "trader" : subOrderId ? "subOrder" : undefined,
          metadata: JSON.stringify({
            platformUserId: platformUserId_final,
            traderId: traderId || null,
            subOrderId: subOrderId || null,
            paymentId: paymentId || null,
            commissionAmount: commissionAmount || null,
            financialTransferId: financialTransferId || null,
            timestamp: timestamp.toISOString(),
          }),
        },
      });

      return { platformEntry, traderEntry };
    });
  }

  /**
   * Log two-way transaction atomically (both platform and trader sides)
   * Ensures balance consistency across both accounts
   */
  async logTwoWayTransaction(params: {
    platformUserId?: string;
    traderUserId: string;
    traderId?: string;
    orderId?: string;
    subOrderId?: string;
    paymentId?: string;
    amount: number;
    direction: "PLATFORM_TO_TRADER" | "TRADER_TO_PLATFORM";
    payoutMethod?: string;
    commissionAmount?: number;
    description?: string;
  }) {
    const {
      platformUserId,
      traderUserId,
      traderId,
      orderId,
      subOrderId,
      paymentId,
      amount,
      direction,
      payoutMethod,
      commissionAmount,
      description: customDescription,
    } = params;

    if (direction === "PLATFORM_TO_TRADER") {
      // Platform pays trader (deposit payout)
      return this.logTraderPayout({
        platformUserId,
        traderUserId,
        traderId,
        orderId,
        subOrderId,
        paymentId,
        amount,
        payoutMethod: payoutMethod || "MANUAL",
      });
    } else {
      // Trader pays platform (commission)
      return this.logTraderToPlatformPayment({
        platformUserId,
        traderUserId,
        traderId,
        orderId,
        subOrderId,
        paymentId,
        amount,
        commissionAmount,
        description: customDescription,
      });
    }
  }

  /**
   * Get ledger entries for user
   */
  async getUserLedger(userId: string, limit = 50) {
    return this.prisma.ledgerEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        order: { select: { id: true, status: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  /**
   * Get ledger entries for order
   */
  async getOrderLedger(orderId: string) {
    return this.prisma.ledgerEntry.findMany({
      where: { orderId },
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  /**
   * Verify ledger entry integrity (checksum validation)
   */
  async verifyEntry(entryId: string): Promise<boolean> {
    const entry = await this.prisma.ledgerEntry.findUnique({
      where: { id: entryId },
    });

    if (!entry) {
      return false;
    }

    const calculatedChecksum = this.calculateChecksum({
      entryType: entry.entryType,
      userId: entry.userId,
      orderId: entry.orderId,
      amount: entry.amount,
      direction: entry.direction,
      balanceBefore: entry.balanceBefore,
      balanceAfter: entry.balanceAfter,
      timestamp: entry.createdAt,
    });

    return calculatedChecksum === entry.checksum;
  }

  /**
   * Audit ledger for user (verify all checksums)
   */
  async auditUserLedger(userId: string): Promise<{
    total: number;
    verified: number;
    tampered: number;
    entries: string[];
  }> {
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    });

    const tampered: string[] = [];

    for (const entry of entries) {
      const isValid = await this.verifyEntry(entry.id);
      if (!isValid) {
        tampered.push(entry.id);
      }
    }

    return {
      total: entries.length,
      verified: entries.length - tampered.length,
      tampered: tampered.length,
      entries: tampered,
    };
  }

  /**
   * Get platform financial summary
   */
  async getPlatformSummary(startDate?: Date, endDate?: Date) {
    const where: any = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const entries = await this.prisma.ledgerEntry.findMany({ where });

    const summary = {
      totalPaymentsReceived: 0,
      totalDeposits: 0,
      totalPayins: 0,
      totalCommissions: 0,
      totalRefunds: 0,
      totalPayouts: 0,
      netRevenue: 0,
    };

    for (const entry of entries) {
      switch (entry.entryType) {
        case "PAYMENT_RECEIVED":
          summary.totalPaymentsReceived += entry.amount;
          break;
        case "DEPOSIT_PAID":
          summary.totalDeposits += entry.amount;
          break;
        case "COMMISSION_RECEIVED":
          summary.totalCommissions += entry.amount;
          break;
        case "PAYIN":
          summary.totalPayins += entry.amount;
          break;
        // Legacy support for COMMISSION_DEDUCTED (should not be used in new code)
        case "COMMISSION_DEDUCTED":
          summary.totalCommissions += entry.amount;
          break;
        case "REFUND":
          summary.totalRefunds += entry.amount;
          break;
        case "TRADER_PAYOUT":
          summary.totalPayouts += entry.amount;
          break;
      }
    }

    // Platform net revenue = Total income - Total payouts - Refunds
    // Total income = Deposits + Payments + Payins + Commissions
    summary.netRevenue =
      summary.totalDeposits +
      summary.totalPaymentsReceived +
      summary.totalPayins +
      summary.totalCommissions -
      summary.totalPayouts -
      summary.totalRefunds;

    return summary;
  }

  /**
   * Log commission for a SubOrder (convenience method)
   */
  async logSubOrderCommission(params: {
    subOrderId: string;
    orderId: string;
    platformUserId?: string;
    adminMargin: number;
    commissionRate: number;
  }) {
    const { subOrderId, orderId, platformUserId, adminMargin, commissionRate } = params;

    if (adminMargin <= 0) {
      this.logger.warn(
        `Skipping commission logging for SubOrder ${subOrderId}: adminMargin is 0 or negative`
      );
      return null;
    }

    return this.logCommissionReceived({
      platformUserId,
      orderId,
      subOrderId,
      amount: adminMargin,
      commissionRate,
    });
  }

  /**
   * Log trader payout for a SubOrder (convenience method)
   */
  async logSubOrderPayout(params: {
    subOrderId: string;
    orderId: string;
    traderUserId: string;
    traderId?: string;
    platformUserId?: string;
    internalPrice: number;
  }) {
    const { subOrderId, orderId, traderUserId, traderId, platformUserId, internalPrice } = params;

    if (internalPrice <= 0) {
      this.logger.warn(
        `Skipping payout logging for SubOrder ${subOrderId}: internalPrice is 0 or negative`
      );
      return null;
    }

    return this.logTraderPayout({
      platformUserId,
      traderUserId,
      traderId,
      orderId,
      subOrderId,
      amount: internalPrice,
      payoutMethod: "CASH_RECEIVED",
    });
  }

  /**
   * Get platform revenue summary (enhanced version of getPlatformSummary)
   */
  async getPlatformRevenueSummary(startDate?: Date, endDate?: Date) {
    const where: any = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const entries = await this.prisma.ledgerEntry.findMany({ where });

    const summary = {
      // Revenue (money in)
      totalPaymentsReceived: 0,
      totalDeposits: 0,
      totalPayins: 0,
      
      // Platform earnings
      totalCommissions: 0,
      
      // Expenses (money out)
      totalRefunds: 0,
      totalPayouts: 0,
      
      // Calculations
      totalRevenue: 0, // Payments + Deposits + Payins
      totalExpenses: 0, // Refunds + Payouts
      netPlatformBalance: 0, // Revenue - Expenses
      netRevenue: 0, // Commissions - Refunds (pure profit)
      
      // Counts
      paymentCount: 0,
      depositCount: 0,
      payinCount: 0,
      commissionCount: 0,
      refundCount: 0,
      payoutCount: 0,
    };

    for (const entry of entries) {
      switch (entry.entryType) {
        case "PAYMENT_RECEIVED":
          summary.totalPaymentsReceived += entry.amount;
          summary.paymentCount++;
          break;
        case "DEPOSIT_PAID":
          summary.totalDeposits += entry.amount;
          summary.depositCount++;
          break;
        case "PAYIN":
          summary.totalPayins += entry.amount;
          summary.payinCount++;
          break;
        case "COMMISSION_RECEIVED":
          summary.totalCommissions += entry.amount;
          summary.commissionCount++;
          break;
        // Legacy support for COMMISSION_DEDUCTED (should not be used in new code)
        case "COMMISSION_RECEIVED":
          summary.totalCommissions += entry.amount;
          summary.commissionCount++;
          break;
        // Legacy support for COMMISSION_DEDUCTED (should not be used in new code)
        case "COMMISSION_DEDUCTED":
          summary.totalCommissions += entry.amount;
          summary.commissionCount++;
          break;
        case "REFUND":
          summary.totalRefunds += entry.amount;
          summary.refundCount++;
          break;
        case "TRADER_PAYOUT":
          summary.totalPayouts += entry.amount;
          summary.payoutCount++;
          break;
      }
    }

    // Total revenue = Payments + Deposits + Commissions (all income)
    summary.totalRevenue = summary.totalPaymentsReceived + summary.totalDeposits + summary.totalPayins + summary.totalCommissions;
    summary.totalExpenses = summary.totalRefunds + summary.totalPayouts;
    summary.netPlatformBalance = summary.totalRevenue - summary.totalExpenses;
    // Net revenue = Commissions (platform's actual revenue)
    summary.netRevenue = summary.totalCommissions;

    return summary;
  }

  /**
   * Get trader financial summary
   */
  async getTraderFinancialSummary(
    traderUserId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    const where: any = { userId: traderUserId };
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const entries = await this.prisma.ledgerEntry.findMany({ where });

    const summary = {
      traderUserId,
      totalPayouts: 0,
      totalDeposits: 0,
      totalPayins: 0,
      netBalance: 0,
      payoutCount: 0,
      depositCount: 0,
      payinCount: 0,
    };

    for (const entry of entries) {
      switch (entry.entryType) {
        case "TRADER_PAYOUT":
          summary.totalPayouts += entry.amount;
          summary.payoutCount++;
          break;
        case "DEPOSIT_PAID":
          // Deposits that trader owes (payable)
          summary.totalDeposits += entry.amount;
          summary.depositCount++;
          break;
        case "PAYIN":
          summary.totalPayins += entry.amount;
          summary.payinCount++;
          break;
      }
    }

    // Net balance: Payouts - Deposits - Payins (negative means trader owes platform)
    summary.netBalance = summary.totalPayouts - summary.totalDeposits - summary.totalPayins;

    return summary;
  }
}
