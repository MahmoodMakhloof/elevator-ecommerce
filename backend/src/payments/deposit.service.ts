import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Cron, CronExpression } from "@nestjs/schedule";

@Injectable()
export class DepositService {
  private readonly logger = new Logger(DepositService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get deposit configuration from system settings
   */
  private async getDepositConfig(): Promise<{
    enabled: boolean;
    expiryHours: number;
    largeOrderThreshold: number;
    largeOrderPercentage: number;
    mediumOrderThresholdMin: number;
    mediumOrderThresholdMax: number;
    mediumOrderPercentage: number;
    trustedUserMonths: number;
  }> {
    const [
      enabled,
      expiryHours,
      largeOrderThreshold,
      largeOrderPercentage,
      mediumOrderThresholdMin,
      mediumOrderThresholdMax,
      mediumOrderPercentage,
      trustedUserMonths,
    ] = await Promise.all([
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_enabled" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_expiry_hours" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_large_order_threshold" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_large_order_percentage" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_medium_order_threshold_min" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_medium_order_threshold_max" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "deposit_medium_order_percentage" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "trusted_user_months" } }),
    ]);

    return {
      enabled: enabled ? enabled.value.toLowerCase() === "true" : false,
      expiryHours: expiryHours ? parseInt(expiryHours.value, 10) : 48,
      largeOrderThreshold: largeOrderThreshold ? parseFloat(largeOrderThreshold.value) : 100000,
      largeOrderPercentage: largeOrderPercentage ? parseFloat(largeOrderPercentage.value) : 20,
      mediumOrderThresholdMin: mediumOrderThresholdMin ? parseFloat(mediumOrderThresholdMin.value) : 20000,
      mediumOrderThresholdMax: mediumOrderThresholdMax ? parseFloat(mediumOrderThresholdMax.value) : 100000,
      mediumOrderPercentage: mediumOrderPercentage ? parseFloat(mediumOrderPercentage.value) : 15,
      trustedUserMonths: trustedUserMonths ? parseInt(trustedUserMonths.value, 10) : 6,
    };
  }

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

    // Get deposit configuration from system settings
    const config = await this.getDepositConfig();

    // Check if deposit system is enabled
    if (!config.enabled) {
      return {
        required: false,
        percentage: 0,
        amount: 0,
        reason: "Deposit system disabled - no deposit required",
      };
    }

    // Get user trust level
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, createdAt: true },
    });

    if (!user) {
      throw new BadRequestException("User not found");
    }

    // Calculate trusted user threshold (in milliseconds)
    const trustedUserThreshold = config.trustedUserMonths * 30 * 24 * 60 * 60 * 1000; // Approximate months to milliseconds
    const isNewUser =
      new Date().getTime() - new Date(user.createdAt).getTime() < trustedUserThreshold;

    // Large orders always require deposit
    if (orderTotal > config.largeOrderThreshold) {
      const percentage = config.largeOrderPercentage;
      return {
        required: true,
        percentage,
        amount: Math.round(orderTotal * (percentage / 100)), // Round to integer (whole number)
        reason: `Large order (> ${config.largeOrderThreshold.toLocaleString()} EGP) requires ${percentage}% deposit`,
      };
    }

    // Medium orders require deposit for new/untrusted users
    if (orderTotal >= config.mediumOrderThresholdMin && orderTotal <= config.mediumOrderThresholdMax) {
      if (isNewUser) {
        const percentage = config.mediumOrderPercentage;
        return {
          required: true,
          percentage,
          amount: Math.round(orderTotal * (percentage / 100)), // Round to integer (whole number)
          reason: `New user ordering medium-value order (${config.mediumOrderThresholdMin.toLocaleString()}-${config.mediumOrderThresholdMax.toLocaleString()} EGP)`,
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
      reason: `Small order (< ${config.mediumOrderThresholdMin.toLocaleString()} EGP) - no deposit required`,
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
    const { orderId, userId, orderTotal, expiryHours } = params;

    // Get expiry hours from settings if not provided
    const config = await this.getDepositConfig();
    const finalExpiryHours = expiryHours ?? config.expiryHours;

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
    expiresAt.setHours(expiresAt.getHours() + finalExpiryHours);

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
