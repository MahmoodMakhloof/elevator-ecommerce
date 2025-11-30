import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Cron, CronExpression } from "@nestjs/schedule";

@Injectable()
export class DepositService {
  private readonly logger = new Logger(DepositService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calculate if deposit is required for order
   */
  async calculateDepositRequirement(params: {
    orderTotal: number;
    userId: string;
  }): Promise<{
    required: boolean;
    percentage: number;
    amount: number;
    reason: string;
  }> {
    const { orderTotal, userId } = params;

    // Get user trust level
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, createdAt: true },
    });

    if (!user) {
      throw new BadRequestException("User not found");
    }

    // Rules:
    // 1. Orders > 100,000 EGP always require deposit (20%)
    // 2. Orders 20,000 - 100,000 EGP require deposit for new users (15%)
    // 3. Orders < 20,000 EGP no deposit required
    // 4. Trusted users (> 6 months + successful orders) can bypass small/medium deposits

    const isNewUser =
      new Date().getTime() - new Date(user.createdAt).getTime() <
      180 * 24 * 60 * 60 * 1000; // 6 months

    // Large orders always require deposit
    if (orderTotal > 100000) {
      return {
        required: true,
        percentage: 20,
        amount: Math.round(orderTotal * 0.2 * 100) / 100,
        reason: "Large order (> 100,000 EGP) requires 20% deposit",
      };
    }

    // Medium orders require deposit for new/untrusted users
    if (orderTotal >= 20000 && orderTotal <= 100000) {
      if (isNewUser) {
        return {
          required: true,
          percentage: 15,
          amount: Math.round(orderTotal * 0.15 * 100) / 100,
          reason: "New user ordering medium-value order (20k-100k EGP)",
        };
      }

      return {
        required: false,
        percentage: 0,
        amount: 0,
        reason: "Trusted user - deposit waived",
      };
    }

    // Small orders - no deposit
    return {
      required: false,
      percentage: 0,
      amount: 0,
      reason: "Small order (< 20,000 EGP) - no deposit required",
    };
  }

  /**
   * Create deposit record for order
   */
  async createDeposit(params: {
    orderId: string;
    userId: string;
    orderTotal: number;
    expiryHours?: number;
  }) {
    const { orderId, userId, orderTotal, expiryHours = 48 } = params;

    // Calculate deposit requirement
    const depositReq = await this.calculateDepositRequirement({
      orderTotal,
      userId,
    });

    if (!depositReq.required) {
      // Create waived deposit record
      return this.prisma.deposit.create({
        data: {
          orderId,
          userId,
          required: false,
          percentage: 0,
          amount: 0,
          orderTotal,
          status: "WAIVED",
          bypassReason: depositReq.reason,
          notes: "Deposit not required for this order",
        },
      });
    }

    // Calculate expiry time
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + expiryHours);

    // Create deposit
    const deposit = await this.prisma.deposit.create({
      data: {
        orderId,
        userId,
        required: true,
        percentage: depositReq.percentage,
        amount: depositReq.amount,
        orderTotal,
        status: "PENDING",
        expiresAt,
        notes: depositReq.reason,
      },
    });

    this.logger.log(
      `Deposit created: ${deposit.id} for order ${orderId} - ${depositReq.amount} EGP`
    );

    return deposit;
  }

  /**
   * Mark deposit as paid (called after payment success)
   */
  async markDepositPaid(
    depositId: string,
    paymentId: string,
    paymobOrderId?: string
  ) {
    return this.prisma.deposit.update({
      where: { id: depositId },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentId,
        paymobOrderId,
      },
    });
  }

  /**
   * Get deposit by order ID
   */
  async getDepositByOrder(orderId: string) {
    return this.prisma.deposit.findUnique({
      where: { orderId },
      include: {
        order: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  /**
   * Admin override - waive deposit
   */
  async waiveDeposit(depositId: string, adminUserId: string, reason: string) {
    return this.prisma.deposit.update({
      where: { id: depositId },
      data: {
        status: "WAIVED",
        bypassReason: reason,
        bypassedBy: adminUserId,
        notes: `Deposit waived by admin: ${reason}`,
      },
    });
  }

  /**
   * Cron job: Auto-cancel orders with expired unpaid deposits
   * Runs every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async handleExpiredDeposits() {
    try {
      const expiredDeposits = await this.prisma.deposit.findMany({
        where: {
          status: "PENDING",
          expiresAt: { lte: new Date() },
        },
        include: { order: true },
      });

      if (expiredDeposits.length === 0) {
        return;
      }

      this.logger.log(`Found ${expiredDeposits.length} expired deposits`);

      for (const deposit of expiredDeposits) {
        await this.prisma.$transaction(async (tx) => {
          // Update deposit status
          await tx.deposit.update({
            where: { id: deposit.id },
            data: {
              status: "EXPIRED",
              cancelledAt: new Date(),
            },
          });

          // Cancel order if deposit was required and not paid
          if (deposit.required && deposit.order.status === "PENDING") {
            await tx.order.update({
              where: { id: deposit.orderId },
              data: {
                status: "CANCELLED",
                notes: `Order auto-cancelled: Deposit not paid within ${Math.round((new Date().getTime() - new Date(deposit.createdAt).getTime()) / (1000 * 60 * 60))} hours`,
              },
            });

            this.logger.warn(
              `Order ${deposit.orderId} auto-cancelled due to expired deposit`
            );
          }
        });
      }

      this.logger.log(`Processed ${expiredDeposits.length} expired deposits`);
    } catch (error) {
      this.logger.error("Error processing expired deposits:", error);
    }
  }
}
