import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../payments/ledger.service";
import { FinancialService } from "../payments/financial.service";

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService,
    private financialService: FinancialService
  ) {}

  async getStats() {
    const [users, traders, items, listings, orders] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.traderProfile.count({ where: { isActive: true } }),
      this.prisma.item.count(),
      this.prisma.supplierListing.count({ where: { status: "ACTIVE" } }),
      this.prisma.order.count(),
    ]);

    return {
      users,
      traders,
      items,
      listings,
      orders,
    };
  }

  async getAnalytics() {
    // Sales by day (last 30 days)
    const since = new Date();
    since.setDate(since.getDate() - 30);

    // Get all orders (not just PAID) to show platform activity
    const allOrders = await this.prisma.order.findMany({
      where: { createdAt: { gte: since } },
      include: {
        orderItems: { include: { item: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    // Separate paid orders for revenue calculations
    const paidOrders = allOrders.filter((o) => o.paymentStatus === "PAID");

    const salesByDay: Record<string, number> = {};
    paidOrders.forEach((o) => {
      const day = o.createdAt.toISOString().slice(0, 10);
      salesByDay[day] = (salesByDay[day] || 0) + (o.total || 0);
    });

    // Top items by revenue (from paid orders)
    const items = await this.prisma.orderItem.groupBy({
      by: ["itemId"],
      where: {
        itemId: { not: null },
        order: { paymentStatus: "PAID" },
      },
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 10,
    });

    const topItems = await Promise.all(
      items
        .map(async (it) => {
          if (!it.itemId) return null;
          const item = await this.prisma.item.findUnique({
            where: { id: it.itemId },
            include: { category: true },
          });
          return {
            itemId: it.itemId,
            revenue: it._sum?.subtotal || 0,
            item,
          };
        })
        .filter(Boolean)
    );

    // Trader performance metrics (all orders with traderId)
    const traderStats = await this.prisma.order.groupBy({
      by: ["traderId"],
      where: {
        traderId: { not: null },
        createdAt: { gte: since },
      },
      _count: { id: true },
      _sum: { total: true },
    });

    const topTraders = await Promise.all(
      traderStats
        .filter((t) => t.traderId)
        .sort((a, b) => (b._sum.total || 0) - (a._sum.total || 0))
        .slice(0, 10)
        .map(async (stat) => {
          const trader = await this.prisma.traderProfile.findUnique({
            where: { id: stat.traderId! },
            select: {
              id: true,
              companyName: true,
              user: { select: { name: true, email: true } },
            },
          });

          // Calculate platform commission (3% with 1000 EGP cap per order)
          const revenue = stat._sum.total || 0;
          const commissionRate = 0.03;
          const commissionMaxCap = 1000;

          // Get orders for this trader to calculate actual commission
          const traderOrders = await this.prisma.order.findMany({
            where: {
              traderId: stat.traderId!,
              createdAt: { gte: since },
            },
            select: { total: true },
          });

          // Calculate commission per order with cap, then sum
          const commission = traderOrders.reduce((sum, order) => {
            const orderCommission = Math.min(
              (order.total || 0) * commissionRate,
              commissionMaxCap
            );
            return sum + orderCommission;
          }, 0);

          return {
            traderId: stat.traderId,
            trader,
            ordersCount: stat._count.id,
            revenue: revenue,
            commission: commission,
          };
        })
    );

    // Platform commission summary
    const totalOrders = allOrders.length;
    const totalRevenue = paidOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const totalCommission = topTraders.reduce(
      (sum, t) => sum + (t.commission || 0),
      0
    );

    // Orders by status
    const ordersByStatus = await this.prisma.order.groupBy({
      by: ["status"],
      where: { createdAt: { gte: since } },
      _count: { id: true },
    });

    const statusBreakdown = ordersByStatus.reduce(
      (acc, item) => {
        acc[item.status] = item._count.id;
        return acc;
      },
      {} as Record<string, number>
    );

    // Payment methods breakdown
    const paymentMethods = await this.prisma.order.groupBy({
      by: ["paymentMethod"],
      where: {
        createdAt: { gte: since },
        paymentStatus: "PAID",
      },
      _count: { id: true },
      _sum: { total: true },
    });

    const paymentBreakdown = paymentMethods.map((pm) => ({
      method: pm.paymentMethod,
      count: pm._count.id,
      revenue: pm._sum.total || 0,
    }));

    // Customer analytics
    const topCustomers = await this.prisma.order.groupBy({
      by: ["userId"],
      where: {
        createdAt: { gte: since },
        paymentStatus: "PAID",
      },
      _count: { id: true },
      _sum: { total: true },
      orderBy: { _sum: { total: "desc" } },
      take: 10,
    });

    const topCustomersWithDetails = await Promise.all(
      topCustomers.map(async (c) => {
        const user = await this.prisma.user.findUnique({
          where: { id: c.userId },
          select: { id: true, name: true, email: true, role: true },
        });
        return {
          userId: c.userId,
          user,
          ordersCount: c._count.id,
          totalSpent: c._sum.total || 0,
        };
      })
    );

    return {
      salesByDay,
      topItems,
      topTraders,
      platformSummary: {
        totalOrders,
        paidOrders: paidOrders.length,
        totalRevenue,
        totalCommission,
        averageOrderValue:
          paidOrders.length > 0 ? totalRevenue / paidOrders.length : 0,
      },
      ordersByStatus: statusBreakdown,
      paymentMethods: paymentBreakdown,
      topCustomers: topCustomersWithDetails,
    };
  }

  async getWebhookEvents(params: {
    provider?: string;
    orderId?: string;
    limit?: number;
  }) {
    const prismaAny = this.prisma as any;

    // Check if webhookEvent model exists in prisma client
    if (
      !prismaAny.webhookEvent ||
      typeof prismaAny.webhookEvent.findMany !== "function"
    ) {
      return {
        error:
          "WebhookEvent model not available in Prisma client. Run: npx prisma generate",
        events: [],
      };
    }

    const where: any = {};
    if (params.provider) {
      where.provider = params.provider;
    }
    if (params.orderId) {
      where.orderId = params.orderId;
    }

    const events = await prismaAny.webhookEvent.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      take: params.limit || 50,
    });

    return { events };
  }

  async getLedgerEntries(params: {
    userId?: string;
    orderId?: string;
    entryType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = {};

    if (params.userId) {
      where.userId = params.userId;
    }
    if (params.orderId) {
      where.orderId = params.orderId;
    }
    if (params.entryType) {
      where.entryType = params.entryType;
    }
    if (params.startDate || params.endDate) {
      where.createdAt = {};
      if (params.startDate) {
        where.createdAt.gte = new Date(params.startDate);
      }
      if (params.endDate) {
        where.createdAt.lte = new Date(params.endDate);
      }
    }

    const [entries, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          order: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
            },
          },
          payment: {
            select: {
              id: true,
              status: true,
              amount: true,
            },
          },
          financialTransfer: {
            select: {
              id: true,
              direction: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: params.limit || 50,
        skip: params.offset || 0,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);

    // Calculate summary
    const allEntriesForSummary = await this.prisma.ledgerEntry.findMany({
      where,
      select: {
        amount: true,
        direction: true,
      },
    });

    const summary = {
      totalCredits: allEntriesForSummary
        .filter((e) => e.direction === "IN")
        .reduce((sum, e) => sum + e.amount, 0),
      totalDebits: allEntriesForSummary
        .filter((e) => e.direction === "OUT")
        .reduce((sum, e) => sum + e.amount, 0),
      netBalance: 0,
      totalEntries: total,
    };

    summary.netBalance = summary.totalCredits - summary.totalDebits;

    return {
      entries,
      summary,
      pagination: {
        total,
        limit: params.limit || 50,
        offset: params.offset || 0,
      },
    };
  }

  async getUserLedgerBalance(userId: string) {
    const lastEntry = await this.prisma.ledgerEntry.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return {
      userId,
      currentBalance: lastEntry?.balanceAfter || 0,
      lastEntryDate: lastEntry?.createdAt || null,
      user: lastEntry?.user || null,
    };
  }

  /**
   * Get comprehensive ledger analytics
   */
  async getLedgerAnalytics(startDate?: string, endDate?: Date) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate || undefined;

    // Get platform revenue summary
    const platformRevenue = await this.ledgerService.getPlatformRevenueSummary(
      start,
      end
    );

    // Get all traders with balances
    const tradersBalances = await this.financialService.getAllTradersBalances();

    // Calculate customer balances (aggregate from ledger)
    const customerEntries = await this.prisma.ledgerEntry.findMany({
      where: {
        ...(start || end
          ? {
              createdAt: {
                ...(start ? { gte: start } : {}),
                ...(end ? { lte: end } : {}),
              },
            }
          : {}),
        entryType: {
          in: ["PAYMENT_RECEIVED", "DEPOSIT_PAID", "REFUND"],
        },
      },
      select: {
        userId: true,
        entryType: true,
        amount: true,
        direction: true,
      },
    });

    // Aggregate customer balances
    const customerBalancesMap = new Map<string, number>();
    customerEntries.forEach((entry) => {
      if (!entry.userId) return;
      const current = customerBalancesMap.get(entry.userId) || 0;
      if (entry.direction === "IN") {
        customerBalancesMap.set(entry.userId, current + entry.amount);
      } else {
        customerBalancesMap.set(entry.userId, current - entry.amount);
      }
    });

    const customerBalances = Array.from(customerBalancesMap.entries()).map(
      ([userId, balance]) => ({
        userId,
        balance,
      })
    );

    // Get top customers by balance
    const topCustomers = customerBalances
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 10);

    // Get user details for top customers
    const customerDetails = await Promise.all(
      topCustomers.map(async (customer) => {
        const user = await this.prisma.user.findUnique({
          where: { id: customer.userId },
          select: { id: true, name: true, email: true },
        });
        return {
          ...customer,
          user,
        };
      })
    );

    return {
      platformRevenue,
      traders: {
        total: tradersBalances.length,
        totalPayable: tradersBalances.reduce((sum, t) => sum + t.payable, 0),
        totalReceivable: tradersBalances.reduce(
          (sum, t) => sum + t.receivable,
          0
        ),
        netBalance: tradersBalances.reduce((sum, t) => sum + t.netBalance, 0),
        traders: tradersBalances.slice(0, 20), // Top 20 traders
      },
      customers: {
        total: customerBalances.length,
        totalBalance: customerBalances.reduce((sum, c) => sum + c.balance, 0),
        topCustomers: customerDetails,
      },
      period: {
        startDate: start || null,
        endDate: end || null,
      },
    };
  }

  /**
   * Get commission pricing settings
   */
  async getPricingSettings() {
    const [rateConfig, capConfig] = await Promise.all([
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_rate" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_max_cap_egp" },
      }),
    ]);

    const commissionRate = rateConfig ? parseFloat(rateConfig.value) : 0.03;
    const commissionMaxCap = capConfig ? parseFloat(capConfig.value) : 1000;

    // Calculate example scenarios
    const examples = [
      {
        supplierPrice: 5000,
        commission: Math.min(5000 * commissionRate, commissionMaxCap),
        finalPrice: 5000 + Math.min(5000 * commissionRate, commissionMaxCap),
      },
      {
        supplierPrice: 20000,
        commission: Math.min(20000 * commissionRate, commissionMaxCap),
        finalPrice: 20000 + Math.min(20000 * commissionRate, commissionMaxCap),
      },
      {
        supplierPrice: 50000,
        commission: Math.min(50000 * commissionRate, commissionMaxCap),
        finalPrice: 50000 + Math.min(50000 * commissionRate, commissionMaxCap),
      },
      {
        supplierPrice: 100000,
        commission: Math.min(100000 * commissionRate, commissionMaxCap),
        finalPrice:
          100000 + Math.min(100000 * commissionRate, commissionMaxCap),
      },
    ];

    return {
      commissionRate,
      commissionRatePercent: commissionRate * 100,
      commissionMaxCap,
      currency: "EGP",
      examples,
      updatedAt: rateConfig?.updatedAt || capConfig?.updatedAt,
    };
  }

  /**
   * Update commission pricing settings
   */
  async updatePricingSettings(
    dto: { commissionRate?: number; commissionMaxCap?: number },
    adminUserId: string
  ) {
    // Validate inputs
    if (dto.commissionRate !== undefined) {
      if (dto.commissionRate < 0 || dto.commissionRate > 1) {
        throw new BadRequestException(
          "Commission rate must be between 0 and 1 (0% to 100%)"
        );
      }
    }

    if (dto.commissionMaxCap !== undefined) {
      if (dto.commissionMaxCap < 0) {
        throw new BadRequestException(
          "Commission max cap must be greater than 0"
        );
      }
    }

    const updates = [];

    if (dto.commissionRate !== undefined) {
      updates.push(
        this.prisma.systemSetting.update({
          where: { key: "commission_rate" },
          data: {
            value: dto.commissionRate.toString(),
            updatedBy: adminUserId,
            updatedAt: new Date(),
          },
        })
      );
    }

    if (dto.commissionMaxCap !== undefined) {
      updates.push(
        this.prisma.systemSetting.update({
          where: { key: "commission_max_cap_egp" },
          data: {
            value: dto.commissionMaxCap.toString(),
            updatedBy: adminUserId,
            updatedAt: new Date(),
          },
        })
      );
    }

    await Promise.all(updates);

    return this.getPricingSettings();
  }

  /**
   * Get all system settings grouped by category
   */
  async getSystemSettings() {
    const allSettings = await this.prisma.systemSetting.findMany({
      orderBy: [{ category: "asc" }, { key: "asc" }],
    });

    // Group by category
    const grouped: Record<string, any[]> = {};
    allSettings.forEach((setting) => {
      if (!grouped[setting.category]) {
        grouped[setting.category] = [];
      }
      grouped[setting.category].push({
        key: setting.key,
        value: setting.value,
        label: setting.label,
        description: setting.description,
        updatedAt: setting.updatedAt,
      });
    });

    return grouped;
  }

  /**
   * Update multiple system settings at once
   * Creates settings if they don't exist (upsert)
   */
  async updateSystemSettings(
    settings: Array<{ key: string; value: string }>,
    adminUserId: string
  ) {
    const updates = settings.map((setting) =>
      this.prisma.systemSetting.upsert({
        where: { key: setting.key },
        update: {
          value: setting.value,
          updatedBy: adminUserId,
          updatedAt: new Date(),
        },
        create: {
          key: setting.key,
          value: setting.value,
          updatedBy: adminUserId,
          category: this.getCategoryForKey(setting.key),
        },
      })
    );

    await Promise.all(updates);

    return this.getSystemSettings();
  }

  /**
   * Determine category for a setting key
   */
  private getCategoryForKey(key: string): string {
    if (key.includes("assignment") || key.includes("order_assignment")) {
      return "orders";
    }
    if (key.includes("commission") || key.includes("pricing")) {
      return "pricing";
    }
    if (key.includes("supplier") || key.includes("timeout")) {
      return "orders";
    }
    return "general";
  }
}
