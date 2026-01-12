import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class FinancialService {
  private readonly logger = new Logger(FinancialService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get trader balance (payable and receivable)
   * Payable: 0
   * Receivable (عليه): Sum of adminMargin from all DELIVERED SubOrders (COD orders)
   */
  async getTraderBalance(traderId: string): Promise<{
    payable: number;
    receivable: number;
    netBalance: number;
  }> {
    // Get sum of adminMargin from DELIVERED SubOrders (payment auto-logged on DELIVERED for COD)
    const receivableResult = await this.prisma.subOrder.aggregate({
      where: {
        traderId,
        status: "DELIVERED",
        order: {
          paymentMethod: "CASH_ON_DELIVERY", // Only COD orders
        },
      },
      _sum: {
        adminMargin: true,
      },
    });

    const receivable = receivableResult._sum.adminMargin || 0;

    // Payable is always 0
    const payable = 0;

    const netBalance = payable - receivable; // Negative means trader owes platform

    return {
      payable,
      receivable,
      netBalance,
    };
  }

  /**
   * Get detailed breakdown of trader balance by SubOrder
   */
  async getTraderBalanceBreakdown(traderId: string): Promise<
    Array<{
      subOrderId: string;
      orderId: string;
      orderNumber: string;
      subOrderTotal: number;
      adminMargin: number;
      status: string;
      deliveredAt: Date | null;
    }>
  > {
    const subOrders = (await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "DELIVERED",
        order: {
          paymentMethod: "CASH_ON_DELIVERY", // Only COD orders
        },
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            total: true,
            subOrders: {
              select: {
                id: true,
                total: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: {
        deliveredAt: "desc",
      },
    })) as any[];

    return subOrders.map((so) => {
      return {
        subOrderId: so.id,
        orderId: so.orderId,
        orderNumber: so.order.orderNumber,
        subOrderTotal: so.total,
        adminMargin: so.adminMargin || 0,
        status: so.status,
        deliveredAt: so.deliveredAt,
      };
    });
  }

  /**
   * Get financial details for an order
   */
  async getOrderFinancialDetails(orderId: string): Promise<{
    orderId: string;
    orderNumber: string;
    customerPayment: number;
    platformCommission: number;
    traders: Array<{
      traderId: string;
      traderName: string;
      payable: number;
      receivable: number;
      subOrders: Array<{
        subOrderId: string;
        subOrderTotal: number;
        adminMargin: number;
        status: string;
        deliveredAt: Date | null;
      }>;
    }>;
  }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        subOrders: {
          include: {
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

    // Calculate platform commission (sum of adminMargin from all DELIVERED SubOrders for COD orders)
    const commissionResult = await this.prisma.subOrder.aggregate({
      where: {
        orderId,
        status: "DELIVERED",
        order: {
          paymentMethod: "CASH_ON_DELIVERY",
        },
      },
      _sum: {
        adminMargin: true,
      },
    });

    const platformCommission = commissionResult._sum.adminMargin || 0;
    const customerPayment = order.total;

    // Group SubOrders by trader
    const traderMap = new Map<
      string,
      {
        traderId: string;
        traderName: string;
        subOrders: Array<{
          subOrderId: string;
          subOrderTotal: number;
          adminMargin: number;
          status: string;
          deliveredAt: Date | null;
        }>;
      }
    >();

    for (const subOrder of order.subOrders) {
      if (!subOrder.traderId) continue;

      const traderId = subOrder.traderId;
      const traderName =
        subOrder.trader?.user?.name || subOrder.trader?.companyName || "Unknown Trader";

      if (!traderMap.has(traderId)) {
        traderMap.set(traderId, {
          traderId,
          traderName,
          subOrders: [],
        });
      }

      const traderData = traderMap.get(traderId)!;
      traderData.subOrders.push({
        subOrderId: subOrder.id,
        subOrderTotal: subOrder.total,
        adminMargin: subOrder.adminMargin || 0,
        status: subOrder.status,
        deliveredAt: subOrder.deliveredAt,
      });
    }

    // Convert map to array and calculate totals per trader
    // Note: We need to check order payment method from the order itself, not from trader
    const traders = Array.from(traderMap.values()).map((trader) => {
      // Get order payment method - all subOrders for a trader belong to the same order in this context
      const orderPaymentMethod = order.paymentMethod;
      const receivable = trader.subOrders
        .filter((so) => so.status === "DELIVERED" && orderPaymentMethod === "CASH_ON_DELIVERY")
        .reduce((sum, so) => sum + so.adminMargin, 0);

      // Payable is always 0
      const payable = 0;

      return {
        ...trader,
        payable,
        receivable,
      };
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerPayment,
      platformCommission,
      traders,
    };
  }

  /**
   * Get all traders with their balances
   */
  async getAllTradersBalances(): Promise<
    Array<{
      traderId: string;
      trader: {
        id: string;
        companyName: string | null;
        user: {
          name: string;
          email: string;
        } | null;
      };
      payable: number;
      receivable: number;
      netBalance: number;
      subOrdersCount: number;
    }>
  > {
    // Get all traders who have SubOrders
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        subOrders: {
          some: {},
        },
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
        subOrders: {
          where: {
            status: "DELIVERED",
            order: {
              paymentMethod: "CASH_ON_DELIVERY",
            },
          },
        },
      },
    });

    const traderBalances = await Promise.all(
      traders.map(async (trader) => {
        const balance = await this.getTraderBalance(trader.id);
        const subOrdersCount = trader.subOrders.length;

        return {
          traderId: trader.id,
          trader: {
            id: trader.id,
            companyName: trader.companyName,
            user: trader.user,
          },
          payable: balance.payable,
          receivable: balance.receivable,
          netBalance: balance.netBalance,
          subOrdersCount,
        };
      })
    );

    // Sort by receivable (descending) - highest debt first
    return traderBalances.sort((a, b) => b.receivable - a.receivable);
  }

  /**
   * Get trader payout history
   * DEPRECATED: Payment model removed from system
   */
  async getTraderPayoutHistory(traderId: string): Promise<any[]> {
    return [];
  }

  /**
   * Get pending payouts (for admins)
   * DEPRECATED: Payment model removed from system
   */
  async getPendingPayouts(): Promise<any[]> {
    return [];
  }

  /**
   * Get payout statistics
   * DEPRECATED: Payment model removed from system
   */
  async getPayoutStatistics(): Promise<{
    totalPayouts: number;
    totalAmount: number;
    pendingPayouts: number;
    pendingAmount: number;
    completedPayouts: number;
    completedAmount: number;
  }> {
    return {
      totalPayouts: 0,
      totalAmount: 0,
      pendingPayouts: 0,
      pendingAmount: 0,
      completedPayouts: 0,
      completedAmount: 0,
    };
  }

  /**
   * Get trader commission owed (total commission from DELIVERED SubOrders for COD orders)
   */
  async getTraderCommissionOwed(
    traderId: string,
    subOrderIds?: string[]
  ): Promise<{
    totalOwed: number;
    breakdown: Array<{
      subOrderId: string;
      orderId: string;
      orderNumber: string;
      commissionAmount: number;
      deliveredAt: Date | null;
    }>;
  }> {
    const where: any = {
      traderId,
      status: "DELIVERED",
      order: {
        paymentMethod: "CASH_ON_DELIVERY",
      },
    };

    if (subOrderIds && subOrderIds.length > 0) {
      where.id = { in: subOrderIds };
    }

    const subOrders = await this.prisma.subOrder.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
          },
        },
      },
      orderBy: {
        deliveredAt: "desc",
      },
    });

    const breakdown = subOrders.map((so) => ({
      subOrderId: so.id,
      orderId: so.orderId,
      orderNumber: so.order.orderNumber,
      commissionAmount: so.adminMargin || 0,
      deliveredAt: so.deliveredAt,
    }));

    const totalOwed = breakdown.reduce((sum, item) => sum + item.commissionAmount, 0);

    return {
      totalOwed,
      breakdown,
    };
  }

  /**
   * Get trader commission breakdown (alias for getTraderCommissionOwed)
   */
  async getTraderCommissionBreakdown(
    traderId: string,
    subOrderIds?: string[]
  ): Promise<
    Array<{
      subOrderId: string;
      orderId: string;
      orderNumber: string;
      commissionAmount: number;
      deliveredAt: Date | null;
    }>
  > {
    const result = await this.getTraderCommissionOwed(traderId, subOrderIds);
    return result.breakdown;
  }

  /**
   * Get trader payment history (both directions)
   * DEPRECATED: Payment model removed from system
   */
  async getTraderPaymentHistory(traderId: string): Promise<{
    payouts: any[];
    commissionPayments: any[];
    all: any[];
  }> {
    return {
      payouts: [],
      commissionPayments: [],
      all: [],
    };
  }

  /**
   * Get platform commission summary
   */
  async getPlatformCommissionSummary(params?: {
    startDate?: Date;
    endDate?: Date;
    traderId?: string;
  }): Promise<{
    totalCommission: number;
    totalPaid: number;
    totalOwed: number;
    byTrader: Array<{
      traderId: string;
      traderName: string;
      totalOwed: number;
      totalPaid: number;
      netOwed: number;
    }>;
    byPeriod: Array<{
      period: string;
      commissionOwed: number;
      commissionPaid: number;
    }>;
  }> {
    const { startDate, endDate, traderId } = params || {};

    // Get all SubOrders with commission
    const subOrderWhere: any = {
      status: "DELIVERED",
      order: {
        paymentMethod: "CASH_ON_DELIVERY",
      },
    };

    if (traderId) {
      subOrderWhere.traderId = traderId;
    }

    if (startDate || endDate) {
      subOrderWhere.deliveredAt = {};
      if (startDate) subOrderWhere.deliveredAt.gte = startDate;
      if (endDate) subOrderWhere.deliveredAt.lte = endDate;
    }

    const subOrders = await this.prisma.subOrder.findMany({
      where: subOrderWhere,
      include: {
        trader: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        order: {
          select: {
            orderNumber: true,
          },
        },
      },
    });

    // Calculate total commission owed
    const totalCommission = subOrders.reduce(
      (sum, so) => sum + (so.adminMargin || 0),
      0
    );

    // Get commission payments
    const paymentWhere: any = {
      isTraderPayout: true,
      payoutDirection: "TRADER_TO_PLATFORM",
      status: { in: ["COMPLETED", "PAID"] },
    };

    if (traderId) {
      paymentWhere.traderId = traderId;
    }

    if (startDate || endDate) {
      paymentWhere.completedAt = {};
      if (startDate) paymentWhere.completedAt.gte = startDate;
      if (endDate) paymentWhere.completedAt.lte = endDate;
    }

    // Payment model removed - use ledger entries instead
    const commissionPayments: any[] = [];

    const totalPaid = 0; // Will be calculated from ledger entries
    const totalOwed = totalCommission - totalPaid;

    // Group by trader
    const traderMap = new Map<
      string,
      {
        traderId: string;
        traderName: string;
        totalOwed: number;
        totalPaid: number;
      }
    >();

    for (const so of subOrders) {
      if (!so.traderId) continue;

      const id = so.traderId;
      const name =
        so.trader?.user?.name || so.trader?.companyName || "Unknown Trader";

      if (!traderMap.has(id)) {
        traderMap.set(id, {
          traderId: id,
          traderName: name,
          totalOwed: 0,
          totalPaid: 0,
        });
      }

      const trader = traderMap.get(id)!;
      trader.totalOwed += so.adminMargin || 0;
    }

    // Add paid amounts
    for (const payment of commissionPayments) {
      const paymentAny = payment as any;
      if (!paymentAny.traderId) continue;

      const trader = traderMap.get(paymentAny.traderId);
      if (trader) {
        trader.totalPaid += paymentAny.commissionAmount || payment.amount;
      }
    }

    const byTrader = Array.from(traderMap.values()).map((trader) => ({
      ...trader,
      netOwed: trader.totalOwed - trader.totalPaid,
    }));

    // Group by period (monthly)
    const periodMap = new Map<string, { commissionOwed: number; commissionPaid: number }>();

    for (const so of subOrders) {
      if (!so.cashReceivedAt) continue;
      const period = so.cashReceivedAt.toISOString().substring(0, 7); // YYYY-MM

      if (!periodMap.has(period)) {
        periodMap.set(period, { commissionOwed: 0, commissionPaid: 0 });
      }

      const periodData = periodMap.get(period)!;
      periodData.commissionOwed += so.adminMargin || 0;
    }

    for (const payment of commissionPayments) {
      const paymentAny = payment as any;
      if (!paymentAny.completedAt) continue;
      const period = paymentAny.completedAt.toISOString().substring(0, 7); // YYYY-MM

      if (!periodMap.has(period)) {
        periodMap.set(period, { commissionOwed: 0, commissionPaid: 0 });
      }

      const periodData = periodMap.get(period)!;
      periodData.commissionPaid += paymentAny.commissionAmount || payment.amount;
    }

    const byPeriod = Array.from(periodMap.entries())
      .map(([period, data]) => ({
        period,
        ...data,
      }))
      .sort((a, b) => b.period.localeCompare(a.period));

    return {
      totalCommission,
      totalPaid,
      totalOwed,
      byTrader,
      byPeriod,
    };
  }
}

