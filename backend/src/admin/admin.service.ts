import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FinancialService } from "../payments/financial.service";

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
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

  /**
   * DEPRECATED: WebhookEvent model removed - no online payments
   */
  async getWebhookEvents(params: {
    provider?: string;
    orderId?: string;
    limit?: number;
  }) {
    // WebhookEvent model has been removed - no online payments
    return {
      events: [],
      message: "WebhookEvent model has been deprecated. No online payments supported.",
    };
  }

  /**
   * DEPRECATED: LedgerEntry model removed
   * Use TraderLedger for commission tracking instead
   */
  async getLedgerEntries(params: {
    userId?: string;
    orderId?: string;
    entryType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    // LedgerEntry model has been removed
    // Commission tracking is now done via TraderLedger
    return {
      entries: [],
      summary: {
        totalCredits: 0,
        totalDebits: 0,
        netBalance: 0,
        totalEntries: 0,
      },
      pagination: {
        total: 0,
        limit: params.limit || 50,
        offset: params.offset || 0,
      },
      message: "LedgerEntry model has been deprecated. Use TraderLedger for commission tracking.",
    };
  }

  /**
   * DEPRECATED: LedgerEntry model removed
   */
  async getUserLedgerBalance(userId: string) {
    // LedgerEntry model has been removed
    return {
      userId,
      currentBalance: 0,
      lastEntryDate: null,
      user: null,
      message: "LedgerEntry model has been deprecated. Use TraderLedger for commission tracking.",
    };
  }

  /**
   * Get comprehensive financial analytics (simplified - no ledger entries)
   */
  async getLedgerAnalytics(startDate?: string, endDate?: Date) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate || undefined;

    // Get all traders with balances
    const tradersBalances = await this.financialService.getAllTradersBalances();

    // Get platform revenue from commission records
    const commissionSummary = await this.prisma.commissionRecord.aggregate({
      where: {
        ...(start || end
          ? {
              createdAt: {
                ...(start ? { gte: start } : {}),
                ...(end ? { lte: end } : {}),
              },
            }
          : {}),
      },
      _sum: {
        margin: true,
        supplierPrice: true,
        sellingPrice: true,
      },
      _count: true,
    });

    return {
      platformRevenue: {
        totalCommission: commissionSummary._sum.margin || 0,
        totalSupplierPrice: commissionSummary._sum.supplierPrice || 0,
        totalSellingPrice: commissionSummary._sum.sellingPrice || 0,
        transactionCount: commissionSummary._count || 0,
      },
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
    const [rateConfig, capConfig, marginConfig, platformCommissionConfig] = await Promise.all([
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_rate" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_max_cap_egp" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "minimum_margin_rate" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "platform_commission_rate" },
      }),
    ]);

    const commissionRate = rateConfig ? parseFloat(rateConfig.value) : 0.03;
    const commissionMaxCap = capConfig ? parseFloat(capConfig.value) : 1000;
    const minimumMarginRate = marginConfig ? parseFloat(marginConfig.value) : 0.01;
    const platformCommissionRate = platformCommissionConfig ? parseFloat(platformCommissionConfig.value) : 0.025;

    // Calculate example scenarios with minimum margin guarantee
    const examples = [
      {
        supplierPrice: 5000,
        commission: Math.min(5000 * commissionRate, commissionMaxCap),
        minimumRequired: 5000 * (1 + minimumMarginRate),
        finalPrice: Math.max(
          5000 + Math.min(5000 * commissionRate, commissionMaxCap),
          5000 * (1 + minimumMarginRate)
        ),
      },
      {
        supplierPrice: 20000,
        commission: Math.min(20000 * commissionRate, commissionMaxCap),
        minimumRequired: 20000 * (1 + minimumMarginRate),
        finalPrice: Math.max(
          20000 + Math.min(20000 * commissionRate, commissionMaxCap),
          20000 * (1 + minimumMarginRate)
        ),
      },
      {
        supplierPrice: 50000,
        commission: Math.min(50000 * commissionRate, commissionMaxCap),
        minimumRequired: 50000 * (1 + minimumMarginRate),
        finalPrice: Math.max(
          50000 + Math.min(50000 * commissionRate, commissionMaxCap),
          50000 * (1 + minimumMarginRate)
        ),
      },
      {
        supplierPrice: 100000,
        commission: Math.min(100000 * commissionRate, commissionMaxCap),
        minimumRequired: 100000 * (1 + minimumMarginRate),
        finalPrice: Math.max(
          100000 + Math.min(100000 * commissionRate, commissionMaxCap),
          100000 * (1 + minimumMarginRate)
        ),
      },
    ];

    return {
      commissionRate,
      commissionRatePercent: commissionRate * 100,
      commissionMaxCap,
      minimumMarginRate,
      minimumMarginRatePercent: minimumMarginRate * 100,
      platformCommissionRate,
      platformCommissionRatePercent: platformCommissionRate * 100,
      currency: "EGP",
      examples,
      updatedAt: rateConfig?.updatedAt || capConfig?.updatedAt || marginConfig?.updatedAt || platformCommissionConfig?.updatedAt,
    };
  }

  /**
   * Update commission pricing settings
   */
  async updatePricingSettings(
    dto: { commissionRate?: number; commissionMaxCap?: number; minimumMarginRate?: number; platformCommissionRate?: number },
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

    if (dto.minimumMarginRate !== undefined) {
      if (dto.minimumMarginRate < 0 || dto.minimumMarginRate > 1) {
        throw new BadRequestException(
          "Minimum margin rate must be between 0 and 1 (0% to 100%)"
        );
      }
    }

    if (dto.platformCommissionRate !== undefined) {
      if (dto.platformCommissionRate < 0 || dto.platformCommissionRate > 1) {
        throw new BadRequestException(
          "Platform commission rate must be between 0 and 1 (0% to 100%)"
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

    if (dto.minimumMarginRate !== undefined) {
      updates.push(
        this.prisma.systemSetting.update({
          where: { key: "minimum_margin_rate" },
          data: {
            value: dto.minimumMarginRate.toString(),
            updatedBy: adminUserId,
            updatedAt: new Date(),
          },
        })
      );
    }

    if (dto.platformCommissionRate !== undefined) {
      updates.push(
        this.prisma.systemSetting.update({
          where: { key: "platform_commission_rate" },
          data: {
            value: dto.platformCommissionRate.toString(),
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
    if (key.startsWith("assignment_") || key.startsWith("availability_")) {
      return "assignment";
    }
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
