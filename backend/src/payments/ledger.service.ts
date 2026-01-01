import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as crypto from "crypto";

@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(private prisma: PrismaService) {}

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
    userId: string;
    orderId: string;
    paymentId: string;
    amount: number;
    description?: string;
  }) {
    const { userId, orderId, paymentId, amount, description } = params;

    // Get current balance
    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore + amount;
    const timestamp = new Date();

    // Calculate checksum
    const checksum = this.calculateChecksum({
      entryType: "PAYMENT_RECEIVED",
      userId,
      orderId,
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
        userId,
        orderId,
        paymentId,
        amount,
        direction: "IN",
        balanceBefore,
        balanceAfter,
        checksum,
        description: description || `Payment received for order ${orderId}`,
        metadata: JSON.stringify({
          paymentId,
          timestamp: timestamp.toISOString(),
        }),
      },
    });

    this.logger.log(
      `Ledger entry created: PAYMENT_RECEIVED - ${amount} EGP for user ${userId}`
    );
    return entry;
  }

  /**
   * Create ledger entry for deposit paid
   */
  async logDepositPaid(params: {
    userId: string;
    orderId: string;
    depositId: string;
    amount: number;
  }) {
    const { userId, orderId, depositId, amount } = params;

    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore + amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "DEPOSIT_PAID",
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
        entryType: "DEPOSIT_PAID",
        userId,
        orderId,
        amount,
        direction: "IN",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Deposit paid for order ${orderId}`,
        metadata: JSON.stringify({
          depositId,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * Create ledger entry for commission deduction
   */
  async logCommissionDeducted(params: {
    userId: string;
    orderId: string;
    amount: number;
    commissionRate: number;
  }) {
    const { userId, orderId, amount, commissionRate } = params;

    const balanceBefore = await this.getUserBalance(userId);
    const balanceAfter = balanceBefore - amount;
    const timestamp = new Date();

    const checksum = this.calculateChecksum({
      entryType: "COMMISSION_DEDUCTED",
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
        entryType: "COMMISSION_DEDUCTED",
        userId,
        orderId,
        amount,
        direction: "OUT",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Platform commission (${commissionRate}%) for order ${orderId}`,
        metadata: JSON.stringify({
          commissionRate,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
  }

  /**
   * Create ledger entry for commission received (platform revenue)
   */
  async logCommissionReceived(params: {
    userId: string;
    orderId: string;
    subOrderId?: string;
    amount: number;
    commissionRate: number;
  }) {
    const { userId, orderId, subOrderId, amount, commissionRate } = params;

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
   */
  async logTraderPayout(params: {
    userId: string;
    orderId?: string;
    amount: number;
    payoutMethod: string;
  }) {
    const { userId, orderId, amount, payoutMethod } = params;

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

    return this.prisma.ledgerEntry.create({
      data: {
        entryType: "TRADER_PAYOUT",
        userId,
        orderId,
        amount,
        direction: "OUT",
        balanceBefore,
        balanceAfter,
        checksum,
        description: `Trader payout via ${payoutMethod}`,
        metadata: JSON.stringify({
          payoutMethod,
          timestamp: timestamp.toISOString(),
        }),
      },
    });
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

    summary.netRevenue = summary.totalCommissions - summary.totalRefunds;

    return summary;
  }

  /**
   * Log commission for a SubOrder (convenience method)
   */
  async logSubOrderCommission(params: {
    subOrderId: string;
    orderId: string;
    userId: string;
    adminMargin: number;
    commissionRate: number;
  }) {
    const { subOrderId, orderId, userId, adminMargin, commissionRate } = params;

    if (adminMargin <= 0) {
      this.logger.warn(
        `Skipping commission logging for SubOrder ${subOrderId}: adminMargin is 0 or negative`
      );
      return null;
    }

    return this.logCommissionDeducted({
      userId,
      orderId,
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
    internalPrice: number;
  }) {
    const { subOrderId, orderId, traderUserId, internalPrice } = params;

    if (internalPrice <= 0) {
      this.logger.warn(
        `Skipping payout logging for SubOrder ${subOrderId}: internalPrice is 0 or negative`
      );
      return null;
    }

    return this.logTraderPayout({
      userId: traderUserId,
      orderId,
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
      
      // Platform earnings
      totalCommissions: 0,
      
      // Expenses (money out)
      totalRefunds: 0,
      totalPayouts: 0,
      
      // Calculations
      totalRevenue: 0, // Payments + Deposits
      totalExpenses: 0, // Refunds + Payouts
      netPlatformBalance: 0, // Revenue - Expenses
      netRevenue: 0, // Commissions - Refunds (pure profit)
      
      // Counts
      paymentCount: 0,
      depositCount: 0,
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

    summary.totalRevenue = summary.totalPaymentsReceived + summary.totalDeposits;
    summary.totalExpenses = summary.totalRefunds + summary.totalPayouts;
    summary.netPlatformBalance = summary.totalRevenue - summary.totalExpenses;
    summary.netRevenue = summary.totalCommissions - summary.totalRefunds;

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
      netBalance: 0,
      payoutCount: 0,
      depositCount: 0,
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
      }
    }

    // Net balance: Payouts - Deposits (negative means trader owes platform)
    summary.netBalance = summary.totalPayouts - summary.totalDeposits;

    return summary;
  }
}
