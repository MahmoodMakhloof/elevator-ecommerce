import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { sum, toDecimal, toNumber } from "../common/money.util";

@Injectable()
export class FinancialService {
  private readonly logger = new Logger(FinancialService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get trader balance (payable and receivable)
   * Payable: 0
   * Receivable (عليه): total platform dues from CommissionRecords of DELIVERED
   * COD suborders — margin = priceMargin + supplierCommission, net of reversals.
   */
  async getTraderBalance(traderId: string): Promise<{
    payable: number;
    receivable: number;
    netBalance: number;
  }> {
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "DELIVERED",
        order: {
          paymentMethod: "CASH_ON_DELIVERY", // Only COD orders
        },
      },
      select: { id: true, adminMargin: true },
    });

    const records = await this.prisma.commissionRecord.findMany({
      where: {
        traderId,
        status: { notIn: ["WAIVED", "REVERSED"] },
        subOrderId: { in: subOrders.map((so) => so.id) },
      },
      select: { subOrderId: true, margin: true, reversedAmount: true },
    });

    const recordBySubOrder = new Map(records.map((r) => [r.subOrderId, r]));

    let receivable = 0;
    for (const so of subOrders) {
      const record = recordBySubOrder.get(so.id);
      if (record) {
        receivable = toNumber(
          toDecimal(receivable).plus(
            toDecimal(record.margin).minus(record.reversedAmount ?? 0),
          ),
        );
      } else {
        // Fall back to the SubOrder margin for rows that have not been
        // accrued into a CommissionRecord yet.
        receivable = toNumber(toDecimal(receivable).plus(so.adminMargin ?? 0));
      }
    }

    // Payable is always 0
    const payable = 0;

    // Negative means trader owes platform
    const netBalance = toNumber(toDecimal(payable).minus(receivable));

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

    // Per-suborder dues come from the accrued CommissionRecord (priceMargin +
    // supplierCommission); fall back to the price spread when not accrued yet.
    const records = await this.prisma.commissionRecord.findMany({
      where: { traderId, subOrderId: { in: subOrders.map((so) => so.id) } },
      select: { subOrderId: true, margin: true, reversedAmount: true },
    });
    const duesBySubOrder = new Map<string, number>();
    records.forEach((r) => {
      if (r.subOrderId) {
        duesBySubOrder.set(
          r.subOrderId,
          toNumber(toDecimal(r.margin).minus(r.reversedAmount ?? 0)),
        );
      }
    });

    return subOrders.map((so) => {
      return {
        subOrderId: so.id,
        orderId: so.orderId,
        orderNumber: so.order.orderNumber,
        subOrderTotal: toNumber(so.total),
        adminMargin: duesBySubOrder.get(so.id) ?? toNumber(so.adminMargin ?? 0),
        status: so.status,
        deliveredAt: so.deliveredAt,
      };
    });
  }

  /**
   * Get detailed breakdown of trader balance including both SubOrders and ProjectOrders
   */
  async getTraderBalanceBreakdownUnified(traderId: string): Promise<{
    subOrders: Array<{
      id: string;
      type: "SUBORDER";
      orderId: string;
      orderNumber: string;
      total: number;
      commission: number;
      status: string;
      deliveredAt: Date | null;
    }>;
    projectOrders: Array<{
      id: string;
      type: "PROJECT_ORDER";
      orderNumber: string;
      total: number;
      commission: number;
      status: string;
      deliveredAt: Date | null;
    }>;
    summary: {
      totalSubOrders: number;
      totalProjectOrders: number;
      totalCommission: number;
      subOrdersCommission: number;
      projectOrdersCommission: number;
    };
  }> {
    // Get SubOrders with commission records
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId,
        status: "DELIVERED",
      },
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

    // Get ProjectOrders with commission records
    const projectOrders = await this.prisma.projectOrder.findMany({
      where: {
        traderId,
        status: "DELIVERED",
      },
      orderBy: {
        deliveredAt: "desc",
      },
    });

    // Get commission records for both types
    const commissionRecords = await this.prisma.commissionRecord.findMany({
      where: {
        traderId,
        OR: [
          { subOrderId: { in: subOrders.map((so) => so.id) } },
          { projectOrderId: { in: projectOrders.map((po) => po.id) } },
        ],
      },
    });

    // Create a map for quick lookup
    const commissionMap = new Map<string, number>();
    commissionRecords.forEach((cr) => {
      if (cr.subOrderId) {
        commissionMap.set(cr.subOrderId, toNumber(cr.margin));
      }
      if (cr.projectOrderId) {
        commissionMap.set(cr.projectOrderId, toNumber(cr.margin));
      }
    });

    // Map SubOrders
    const subOrdersData = subOrders.map((so) => ({
      id: so.id,
      type: "SUBORDER" as const,
      orderId: so.orderId,
      orderNumber: so.order.orderNumber,
      total: toNumber(so.total),
      commission: commissionMap.get(so.id) || toNumber(so.adminMargin ?? 0),
      status: so.status,
      deliveredAt: so.deliveredAt,
    }));

    // Map ProjectOrders
    const projectOrdersData = projectOrders.map((po) => ({
      id: po.id,
      type: "PROJECT_ORDER" as const,
      orderNumber: po.orderNumber,
      total: toNumber(po.total),
      commission: commissionMap.get(po.id) || toNumber(po.commissionAmount ?? 0),
      status: po.status,
      deliveredAt: po.deliveredAt,
    }));

    // Calculate summary
    const subOrdersCommission = subOrdersData.reduce((acc, so) => acc + so.commission, 0);
    const projectOrdersCommission = projectOrdersData.reduce((acc, po) => acc + po.commission, 0);

    return {
      subOrders: subOrdersData,
      projectOrders: projectOrdersData,
      summary: {
        totalSubOrders: subOrdersData.length,
        totalProjectOrders: projectOrdersData.length,
        totalCommission: subOrdersCommission + projectOrdersCommission,
        subOrdersCommission,
        projectOrdersCommission,
      },
    };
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

    const platformCommission = toNumber(toDecimal(commissionResult._sum.adminMargin ?? 0));
    const customerPayment = toNumber(order.total);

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
        subOrderTotal: toNumber(subOrder.total),
        adminMargin: toNumber(subOrder.adminMargin ?? 0),
        status: subOrder.status,
        deliveredAt: subOrder.deliveredAt,
      });
    }

    // Convert map to array and calculate totals per trader
    // Note: We need to check order payment method from the order itself, not from trader
    const traders = Array.from(traderMap.values()).map((trader) => {
      // Get order payment method - all subOrders for a trader belong to the same order in this context
      const orderPaymentMethod = order.paymentMethod;
      const receivable = toNumber(
        sum(
          trader.subOrders
            .filter((so) => so.status === "DELIVERED" && orderPaymentMethod === "CASH_ON_DELIVERY")
            .map((so) => so.adminMargin),
        ),
      );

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
   * Get all traders with their balances (including both SubOrders and ProjectOrders)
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
      projectOrdersCount: number;
      totalCommission: number;
    }>
  > {
    // Get all traders who have SubOrders or ProjectOrders
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        OR: [
          {
            subOrders: {
              some: {},
            },
          },
          {
            projectOrders: {
              some: {},
            },
          },
        ],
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
        // Get SubOrder count
        const subOrdersCount = trader.subOrders.length;

        // Get ProjectOrder count with commission records
        const projectOrdersCount = await this.prisma.projectOrder.count({
          where: {
            traderId: trader.id,
            status: "DELIVERED",
          },
        });

        // Calculate total commission from commission records (both SubOrders and ProjectOrders)
        const commissionResult = await this.prisma.commissionRecord.aggregate({
          where: {
            traderId: trader.id,
            status: {
              in: ["ACCRUED", "INVOICED"],
            },
          },
          _sum: {
            margin: true,
          },
        });

        const totalCommission = toNumber(toDecimal(commissionResult._sum.margin ?? 0));

        // For backward compatibility, keep the old balance calculation
        const balance = await this.getTraderBalance(trader.id);

        return {
          traderId: trader.id,
          trader: {
            id: trader.id,
            companyName: trader.companyName,
            user: trader.user,
          },
          payable: balance.payable,
          receivable: totalCommission, // Use commission records total
          netBalance: toNumber(toDecimal(balance.payable).minus(totalCommission)),
          subOrdersCount,
          projectOrdersCount,
          totalCommission,
        };
      })
    );

    // Sort by total commission (descending) - highest debt first
    return traderBalances.sort((a, b) => b.totalCommission - a.totalCommission);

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
      commissionAmount: toNumber(so.adminMargin ?? 0),
      deliveredAt: so.deliveredAt,
    }));

    const totalOwed = toNumber(sum(breakdown.map((item) => item.commissionAmount)));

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
    const totalCommission = toNumber(
      sum(subOrders.map((so) => toDecimal(so.adminMargin ?? 0))),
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
      trader.totalOwed = toNumber(toDecimal(trader.totalOwed).plus(so.adminMargin ?? 0));
    }

    // Add paid amounts
    for (const payment of commissionPayments) {
      const paymentAny = payment as any;
      if (!paymentAny.traderId) continue;

      const trader = traderMap.get(paymentAny.traderId);
      if (trader) {
        trader.totalPaid = toNumber(
          toDecimal(trader.totalPaid).plus(paymentAny.commissionAmount ?? payment.amount ?? 0),
        );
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
      periodData.commissionOwed = toNumber(
        toDecimal(periodData.commissionOwed).plus(so.adminMargin ?? 0),
      );
    }

    for (const payment of commissionPayments) {
      const paymentAny = payment as any;
      if (!paymentAny.completedAt) continue;
      const period = paymentAny.completedAt.toISOString().substring(0, 7); // YYYY-MM

      if (!periodMap.has(period)) {
        periodMap.set(period, { commissionOwed: 0, commissionPaid: 0 });
      }

      const periodData = periodMap.get(period)!;
      periodData.commissionPaid = toNumber(
        toDecimal(periodData.commissionPaid).plus(paymentAny.commissionAmount ?? payment.amount ?? 0),
      );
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

  /**
   * Deposit escrow overview for the admin financial dashboard.
   *  - heldTotal/heldCount: customer deposits currently held by the platform
   *    (CONFIRMED, not yet settled/refunded/forfeited).
   *  - lifetime totals per DepositTransaction.type, including the platform dues
   *    collected out of settled deposits.
   */
  async getDepositEscrowSummary(): Promise<{
    heldCount: number;
    heldTotal: number;
    receivedTotal: number;
    settledTotal: number;
    duesCollectedTotal: number;
    refundedTotal: number;
    forfeitedTotal: number;
  }> {
    const held = await this.prisma.cabinOrder.aggregate({
      where: { depositStatus: "CONFIRMED" },
      _count: { _all: true },
      _sum: { depositAmount: true },
    });

    const grouped = await this.prisma.depositTransaction.groupBy({
      by: ["type"],
      _sum: { amount: true, duesCollected: true },
    });

    const byType = new Map(grouped.map((g: any) => [g.type, g._sum]));
    const sumFor = (type: string) => toNumber(toDecimal(byType.get(type)?.amount ?? 0));

    return {
      heldCount: held._count?._all || 0,
      heldTotal: toNumber(toDecimal(held._sum?.depositAmount ?? 0)),
      receivedTotal: sumFor("RECEIVED"),
      settledTotal: sumFor("SETTLED"),
      duesCollectedTotal: toNumber(toDecimal(byType.get("SETTLED")?.duesCollected ?? 0)),
      refundedTotal: sumFor("REFUNDED"),
      forfeitedTotal: sumFor("FORFEITED"),
    };
  }
}

