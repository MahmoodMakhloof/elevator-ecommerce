import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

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
    const subOrdersWithDeposit = await this.prisma.subOrder.findMany({
      where: {
        traderId,
        hasDepositAllocated: true,
      },
      include: {
        order: {
          select: {
            depositPaid: true,
            depositAmount: true,
          },
        },
      },
    });

    const payable = subOrdersWithDeposit.reduce((sum, so) => {
      if (so.order.depositPaid && so.order.depositAmount) {
        return sum + so.order.depositAmount;
      }
      return sum;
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
      status: string;
      cashReceivedAt: Date | null;
    }>
  > {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "CASH_RECEIVED",
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            depositPaid: true,
            depositAmount: true,
          },
        },
      },
      orderBy: {
        cashReceivedAt: "desc",
      },
    });

    return subOrders.map((so) => ({
      subOrderId: so.id,
      orderId: so.orderId,
      orderNumber: so.order.orderNumber,
      subOrderTotal: so.total,
      adminMargin: so.adminMargin || 0,
      depositAmount: so.hasDepositAllocated && so.order.depositPaid && so.order.depositAmount ? so.order.depositAmount : 0,
      status: so.status,
      cashReceivedAt: so.cashReceivedAt,
    }));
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
      receivable: number;
      subOrders: Array<{
        subOrderId: string;
        subOrderTotal: number;
        adminMargin: number;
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

      // Calculate payable: deposit allocated to this trader's SubOrders
      const payable = trader.subOrders
        .filter((so) => so.hasDepositAllocated)
        .reduce((sum) => {
          if (order.depositPaid && order.depositAmount) {
            return sum + order.depositAmount;
          }
          return sum;
        }, 0);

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
}

