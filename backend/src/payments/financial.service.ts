import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { getSubOrderDepositShare } from "../common/utils/deposit-allocation";

@Injectable()
export class FinancialService {
  private readonly logger = new Logger(FinancialService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get trader balance (payable and receivable)
   * Payable (ليه): Sum of deposits from SubOrders with hasDepositAllocated=true and order.depositPaid=true
   * Receivable (عليه): Sum of adminMargin from all CASH_RECEIVED SubOrders
   */
  async getTraderBalance(traderId: string): Promise<{
    payable: number;
    receivable: number;
    netBalance: number;
  }> {
    // Get sum of adminMargin from completed SubOrders
    const receivableResult = await this.prisma.subOrder.aggregate({
      where: {
        traderId,
        status: "CASH_RECEIVED",
      },
      _sum: {
        adminMargin: true,
      },
    });

    const receivable = receivableResult._sum.adminMargin || 0;

    // Calculate payable: deposits allocated to this trader's SubOrders where deposit was paid
    const subOrdersWithDeposit = (await this.prisma.subOrder.findMany({
      where: {
        traderId,
      },
      include: {
        order: {
          select: {
            total: true,
            depositPaid: true,
            depositAmount: true,
            subOrders: {
              select: {
                id: true,
                total: true,
                // @ts-ignore depositShare column added; regenerate Prisma client to remove ignore
                depositShare: true,
                createdAt: true,
              },
            },
          },
        },
      },
    })) as any[];

    const payable = subOrdersWithDeposit.reduce((sum, so) => {
      if (!so.order.depositPaid || !so.order.depositAmount) return sum;
      const storedShare = so.depositShare || 0;
      const depositShare =
        storedShare > 0
          ? storedShare
          : getSubOrderDepositShare(
              so.id,
              so.order.subOrders.map((sub) => ({
                id: sub.id,
                total: sub.total,
                createdAt: sub.createdAt,
              })),
              so.order.total || 0,
              so.order.depositAmount || 0
            );
      return sum + depositShare;
    }, 0);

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
      depositAmount: number;
      depositShare?: number;
      status: string;
      cashReceivedAt: Date | null;
    }>
  > {
    const subOrders = (await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "CASH_RECEIVED",
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            total: true,
            depositPaid: true,
            depositAmount: true,
            subOrders: {
              select: {
                id: true,
                total: true,
                // @ts-ignore depositShare column added; regenerate Prisma client to remove ignore
                depositShare: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: {
        cashReceivedAt: "desc",
      },
    })) as any[];

    return subOrders.map((so) => {
      const computedShare =
        so.order.depositPaid && so.order.depositAmount
          ? getSubOrderDepositShare(
              so.id,
              so.order.subOrders.map((sub) => ({
                id: sub.id,
                total: sub.total,
                createdAt: sub.createdAt,
              })),
              so.order.total || 0,
              so.order.depositAmount || 0
            )
          : 0;
      const depositShare = so.depositShare && so.depositShare > 0 ? so.depositShare : computedShare;

      return {
        subOrderId: so.id,
        orderId: so.orderId,
        orderNumber: so.order.orderNumber,
        subOrderTotal: so.total,
        adminMargin: so.adminMargin || 0,
        depositAmount: depositShare,
        depositShare,
        status: so.status,
        cashReceivedAt: so.cashReceivedAt,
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
    depositReceived: number;
    platformCommission: number;
    traders: Array<{
      traderId: string;
      traderName: string;
      payable: number;
      depositShare?: number;
      receivable: number;
      subOrders: Array<{
        subOrderId: string;
        subOrderTotal: number;
        adminMargin: number;
        depositShare?: number;
        status: string;
        cashReceivedAt: Date | null;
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
        deposit: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Calculate platform commission (sum of adminMargin from all SubOrders)
    const commissionResult = await this.prisma.subOrder.aggregate({
      where: {
        orderId,
        status: "CASH_RECEIVED",
      },
      _sum: {
        adminMargin: true,
      },
    });

    const platformCommission = commissionResult._sum.adminMargin || 0;
    const customerPayment = order.total;
    const depositReceived = order.depositPaid && order.depositAmount ? order.depositAmount : 0;

    // Precompute deposit allocations per SubOrder if deposit exists and is paid
    const orderSubOrders = order.subOrders as any[];
    const depositAllocations =
      order.depositPaid && order.depositAmount
        ? orderSubOrders.length > 0
          ? orderSubOrders.reduce<Record<string, number>>((acc, so) => {
              const computedShare = getSubOrderDepositShare(
                so.id,
                orderSubOrders.map((sub) => ({
                  id: sub.id,
                  total: sub.total,
                  createdAt: sub.createdAt,
                })),
                order.total || 0,
                order.depositAmount || 0
              );
              acc[so.id] =
                so.depositShare && so.depositShare > 0 ? so.depositShare : computedShare;
              return acc;
            }, {})
          : {}
        : {};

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
          depositShare: number;
          status: string;
          cashReceivedAt: Date | null;
          hasDepositAllocated: boolean;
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
        depositShare: depositAllocations[subOrder.id] || 0,
        status: subOrder.status,
        cashReceivedAt: subOrder.cashReceivedAt,
        hasDepositAllocated: subOrder.hasDepositAllocated,
      });
    }

    // Convert map to array and calculate totals per trader
    const traders = Array.from(traderMap.values()).map((trader) => {
      const receivable = trader.subOrders
        .filter((so) => so.status === "CASH_RECEIVED")
        .reduce((sum, so) => sum + so.adminMargin, 0);

      // Calculate payable: sum of deposit shares allocated to this trader's SubOrders
      const payable = trader.subOrders.reduce((sum, so) => sum + (so.depositShare || 0), 0);

      return {
        ...trader,
        payable,
        depositShare: payable,
        receivable,
      };
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerPayment,
      depositReceived,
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
            status: "CASH_RECEIVED",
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
    }) as any; // Type assertion needed until Prisma types are fully regenerated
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
   * Get payout statistics
   */
  async getPayoutStatistics(): Promise<{
    totalPayouts: number;
    totalAmount: number;
    pendingPayouts: number;
    pendingAmount: number;
    completedPayouts: number;
    completedAmount: number;
  }> {
    const allPayouts = await this.prisma.payment.findMany({
      where: {
        isTraderPayout: true,
      },
    });

    const totalPayouts = allPayouts.length;
    const totalAmount = allPayouts.reduce((sum, p) => sum + p.amount, 0);

    const pendingPayouts = allPayouts.filter(
      (p) => p.status === "PENDING" || p.status === "PENDING_CONFIRMATION"
    );
    const pendingAmount = pendingPayouts.reduce((sum, p) => sum + p.amount, 0);

    const completedPayouts = allPayouts.filter(
      (p) => p.status === "COMPLETED" || p.status === "PAID"
    );
    const completedAmount = completedPayouts.reduce((sum, p) => sum + p.amount, 0);

    return {
      totalPayouts,
      totalAmount,
      pendingPayouts: pendingPayouts.length,
      pendingAmount,
      completedPayouts: completedPayouts.length,
      completedAmount,
    };
  }

  /**
   * Get trader commission owed (total commission from CASH_RECEIVED SubOrders)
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
      cashReceivedAt: Date | null;
    }>;
  }> {
    const where: any = {
      traderId,
      status: "CASH_RECEIVED",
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
        cashReceivedAt: "desc",
      },
    });

    const breakdown = subOrders.map((so) => ({
      subOrderId: so.id,
      orderId: so.orderId,
      orderNumber: so.order.orderNumber,
      commissionAmount: so.adminMargin || 0,
      cashReceivedAt: so.cashReceivedAt,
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
      cashReceivedAt: Date | null;
    }>
  > {
    const result = await this.getTraderCommissionOwed(traderId, subOrderIds);
    return result.breakdown;
  }

  /**
   * Get trader payment history (both directions)
   */
  async getTraderPaymentHistory(traderId: string): Promise<{
    payouts: any[];
    commissionPayments: any[];
    all: any[];
  }> {
    const allPayments = await this.prisma.payment.findMany({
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
    }) as any[]; // Type assertion needed until Prisma types are fully regenerated

    const payouts = allPayments.filter(
      (p) => !(p as any).payoutDirection || (p as any).payoutDirection === "PLATFORM_TO_TRADER"
    );
    const commissionPayments = allPayments.filter(
      (p) => (p as any).payoutDirection === "TRADER_TO_PLATFORM"
    );

    return {
      payouts,
      commissionPayments,
      all: allPayments,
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
      status: "CASH_RECEIVED",
    };

    if (traderId) {
      subOrderWhere.traderId = traderId;
    }

    if (startDate || endDate) {
      subOrderWhere.cashReceivedAt = {};
      if (startDate) subOrderWhere.cashReceivedAt.gte = startDate;
      if (endDate) subOrderWhere.cashReceivedAt.lte = endDate;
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

    const commissionPayments = await this.prisma.payment.findMany({
      where: paymentWhere,
    }) as any[]; // Type assertion needed until Prisma types are fully regenerated

    const totalPaid = commissionPayments.reduce((sum, p) => sum + ((p as any).commissionAmount || p.amount), 0);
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

