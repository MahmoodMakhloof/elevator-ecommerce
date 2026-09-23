import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FinancialService } from "../payments/financial.service";
import { UpdatePricingSettingsDto } from "./dto/update-pricing-settings.dto";
import {
  CommissionBand,
  COMMISSION_BANDS_KEY,
  DEFAULT_COMMISSION_BANDS,
  calculateBandedCommission,
  parseCommissionBands,
  validateCommissionBands,
} from "../pricing-engine/commission-bands";
import { round2, sum, toDecimal, toNumber } from "../common/money.util";
import {
  getNumericSettings,
  POLICY_DEFAULTS,
  POLICY_KEYS,
  validatePlatformBankDetailsValue,
} from "../common/platform-settings.util";

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private financialService: FinancialService
  ) {}

  async getStats() {
    const [
      users,
      traders,
      items,
      listings,
      orders,
      paidOrders,
      deliveredOrders,
      projectOrders,
      commissionRecords,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.traderProfile.count({ where: { isActive: true } }),
      this.prisma.item.count(),
      this.prisma.supplierListing.count({ where: { status: "ACTIVE" } }),
      this.prisma.order.count(),
      this.prisma.order.count({ where: { paymentStatus: "PAID" } }),
      this.prisma.order.count({ where: { status: "DELIVERED" } }),
      this.prisma.projectOrder.count(),
      this.prisma.commissionRecord.findMany({
        select: {
          margin: true,
          status: true,
        },
      }),
    ]);

    const totalCommission = toNumber(round2(sum(commissionRecords.map((c) => c.margin))));
    const paidCommission = toNumber(
      round2(sum(commissionRecords.filter((c) => c.status === "PAID").map((c) => c.margin))),
    );
    const pendingCommission = toNumber(
      round2(
        sum(
          commissionRecords
            .filter((c) => c.status === "ACCRUED" || c.status === "INVOICED")
            .map((c) => c.margin),
        ),
      ),
    );

    // Get total revenue from delivered orders (revenue = delivered orders)
    const revenueData = await this.prisma.order.aggregate({
      where: { status: "DELIVERED" },
      _sum: { total: true },
    });

    return {
      users,
      traders,
      items,
      listings,
      orders,
      paidOrders,
      deliveredOrders,
      projectOrders,
      totalRevenue: toNumber(revenueData._sum.total ?? 0),
      commission: {
        total: totalCommission,
        paid: paidCommission,
        pending: pendingCommission,
      },
    };
  }

  async getAnalytics() {
    // Time range: last 30 days
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const previousPeriodStart = new Date(since);
    previousPeriodStart.setDate(previousPeriodStart.getDate() - 30);

    // ============================================
    // 1. ORDERS ANALYTICS
    // ============================================
    const allOrders = await this.prisma.order.findMany({
      where: { createdAt: { gte: since } },
      include: {
        orderItems: { include: { item: { include: { category: true } } } },
        user: { select: { id: true, name: true, email: true } },
        trader: { select: { id: true, companyName: true } },
      },
    });

    const paidOrders = allOrders.filter((o) => o.paymentStatus === "PAID");
    const deliveredOrders = allOrders.filter((o) => o.status === "DELIVERED");
    
    // Previous period for growth (based on delivered orders for revenue)
    const previousOrders = await this.prisma.order.count({
      where: {
        createdAt: { gte: previousPeriodStart, lt: since },
        status: "DELIVERED",
      },
    });

    const previousRevenue = await this.prisma.order.aggregate({
      where: {
        createdAt: { gte: previousPeriodStart, lt: since },
        status: "DELIVERED",
      },
      _sum: { total: true },
    });

    // Daily trends (based on delivered orders for revenue)
    const salesByDay: Record<string, number> = {};
    const ordersByDay: Record<string, number> = {};
    deliveredOrders.forEach((o) => {
      const day = o.createdAt.toISOString().slice(0, 10);
      salesByDay[day] = toNumber(round2(sum([salesByDay[day] || 0, o.total || 0])));
      ordersByDay[day] = (ordersByDay[day] || 0) + 1;
    });

    // Orders by status
    const ordersByStatus = allOrders.reduce((acc, o) => {
      acc[o.status] = (acc[o.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // ============================================
    // 2. PROJECT ORDERS ANALYTICS
    // ============================================
    const projectOrders = await this.prisma.projectOrder.findMany({
      where: { createdAt: { gte: since } },
      include: {
        project: { select: { id: true, name: true, status: true } },
        trader: {
          select: {
            id: true,
            companyName: true,
            user: { select: { name: true, email: true } },
          },
        },
        items: {
          include: {
            item: {
              include: {
                category: true,
              },
            },
          },
        },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    const paidProjectOrders = projectOrders.filter((po) => po.paymentStatus === "PAID");
    const deliveredProjectOrders = projectOrders.filter((po) => po.status === "DELIVERED");

    const projectOrdersByStatus = projectOrders.reduce((acc, po) => {
      acc[po.status] = (acc[po.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Revenue from delivered project orders
    const projectOrdersRevenue = toNumber(
      round2(sum(deliveredProjectOrders.map((po) => po.total || 0))),
    );

    // Add project order revenue to daily trends
    deliveredProjectOrders.forEach((po) => {
      const day = po.createdAt.toISOString().slice(0, 10);
      salesByDay[day] = toNumber(round2(sum([salesByDay[day] || 0, po.total || 0])));
      ordersByDay[day] = (ordersByDay[day] || 0) + 1;
    });

    // ============================================
    // 3. COMMISSION ANALYTICS
    // ============================================
    const commissionRecords = await this.prisma.commissionRecord.findMany({
      where: { accruedAt: { gte: since } },
      include: {
        trader: {
          select: {
            id: true,
            companyName: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
    });

    const commissionByDay: Record<string, number> = {};
    commissionRecords.forEach((c) => {
      const day = c.accruedAt.toISOString().slice(0, 10);
      commissionByDay[day] = toNumber(round2(sum([commissionByDay[day] || 0, c.margin])));
    });

    const commissionByStatus = commissionRecords.reduce((acc, c) => {
      acc[c.status] = toNumber(round2(sum([acc[c.status] || 0, c.margin])));
      return acc;
    }, {} as Record<string, number>);

    const totalCommissionAccrued = toNumber(round2(sum(commissionRecords.map((c) => c.margin))));
    const totalCommissionPaid = toNumber(
      round2(sum(commissionRecords.filter((c) => c.status === "PAID").map((c) => c.margin))),
    );
    const totalCommissionPending = toNumber(
      round2(
        sum(
          commissionRecords
            .filter((c) => c.status === "ACCRUED" || c.status === "INVOICED")
            .map((c) => c.margin),
        ),
      ),
    );

    // ============================================
    // 4. TRADER ANALYTICS
    // ============================================
    const traderCommissions = commissionRecords.reduce((acc, c) => {
      if (!acc[c.traderId]) {
        acc[c.traderId] = {
          traderId: c.traderId,
          trader: c.trader,
          totalCommission: 0,
          totalRevenue: 0,
          totalSupplierPrice: 0,
          ordersCount: 0,
        };
      }
      acc[c.traderId].totalCommission = toNumber(
        round2(sum([acc[c.traderId].totalCommission, c.margin])),
      );
      acc[c.traderId].totalRevenue = toNumber(
        round2(sum([acc[c.traderId].totalRevenue, c.sellingPrice])),
      );
      acc[c.traderId].totalSupplierPrice = toNumber(
        round2(sum([acc[c.traderId].totalSupplierPrice, c.supplierPrice])),
      );
      acc[c.traderId].ordersCount += 1;
      return acc;
    }, {} as Record<string, any>);

    const topTraders = Object.values(traderCommissions)
      .sort((a: any, b: any) => b.totalRevenue - a.totalRevenue)
      .slice(0, 10);

    // All traders stats
    const allTraders = await this.prisma.traderProfile.count({ where: { isActive: true } });

    // ============================================
    // 5. PRODUCT/ITEM ANALYTICS (Including Project Orders)
    // ============================================
    // Get regular order items
    const itemStats = await this.prisma.orderItem.groupBy({
      by: ["itemId"],
      where: {
        itemId: { not: null },
        order: { status: "DELIVERED", createdAt: { gte: since } },
      },
      _sum: { subtotal: true, quantity: true },
    });

    // Get project order items
    const projectOrderItems = deliveredProjectOrders.flatMap((po) =>
      po.items.map((item) => ({
        itemId: item.itemId,
        revenue: toNumber(round2(toDecimal(item.unitPrice).mul(item.quantity))),
        quantity: item.quantity,
      }))
    );

    // Combine regular and project order items
    const combinedItemStats = new Map<string, { revenue: number; quantity: number }>();
    
    // Add regular order items
    itemStats.forEach((stat) => {
      if (stat.itemId) {
        combinedItemStats.set(stat.itemId, {
          revenue: toNumber(stat._sum?.subtotal ?? 0),
          quantity: stat._sum?.quantity || 0,
        });
      }
    });

    // Add project order items
    projectOrderItems.forEach((item) => {
      if (item.itemId) {
        const existing = combinedItemStats.get(item.itemId) || { revenue: 0, quantity: 0 };
        combinedItemStats.set(item.itemId, {
          revenue: existing.revenue + item.revenue,
          quantity: existing.quantity + item.quantity,
        });
      }
    });

    // Get top items
    const sortedItems = Array.from(combinedItemStats.entries())
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .slice(0, 10);

    const topItems = await Promise.all(
      sortedItems.map(async ([itemId, stats]) => {
        const item = await this.prisma.item.findUnique({
          where: { id: itemId },
          include: { category: true },
        });
        return {
          itemId,
          revenue: stats.revenue,
          quantity: stats.quantity,
          item,
        };
      })
    );

    // Category performance (including project orders)
    const categoryRevenue: Record<string, { revenue: number; quantity: number; name: string }> = {};
    
    // Add from regular orders
    for (const stat of itemStats) {
      if (!stat.itemId) continue;
      const item = await this.prisma.item.findUnique({
        where: { id: stat.itemId },
        include: { category: true },
      });
      if (item?.category) {
        const catId = item.category.id;
        if (!categoryRevenue[catId]) {
          categoryRevenue[catId] = {
            revenue: 0,
            quantity: 0,
            name: item.category.name,
          };
        }
        categoryRevenue[catId].revenue = toNumber(
          round2(sum([categoryRevenue[catId].revenue, stat._sum.subtotal || 0])),
        );
        categoryRevenue[catId].quantity += stat._sum.quantity || 0;
      }
    }

    // Add from project orders
    for (const po of deliveredProjectOrders) {
      for (const poItem of po.items) {
        if (poItem.item?.category) {
          const catId = poItem.item.category.id;
          if (!categoryRevenue[catId]) {
            categoryRevenue[catId] = {
              revenue: 0,
              quantity: 0,
              name: poItem.item.category.name,
            };
          }
          categoryRevenue[catId].revenue = toNumber(
            round2(
              sum([
                categoryRevenue[catId].revenue,
                toDecimal(poItem.unitPrice).mul(poItem.quantity),
              ]),
            ),
          );
          categoryRevenue[catId].quantity += poItem.quantity;
        }
      }
    }

    const topCategories = Object.entries(categoryRevenue)
      .map(([id, data]) => ({ categoryId: id, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    // ============================================
    // 6. CUSTOMER ANALYTICS (Including Project Orders)
    // ============================================
    const topCustomers = await this.prisma.order.groupBy({
      by: ["userId"],
      where: {
        createdAt: { gte: since },
        status: "DELIVERED",
      },
      _count: { id: true },
      _sum: { total: true },
    });

    // Get project order spending per customer
    const projectOrderSpending = deliveredProjectOrders.reduce((acc, po) => {
      if (!acc[po.userId]) {
        acc[po.userId] = { total: 0, count: 0 };
      }
      acc[po.userId].total = toNumber(round2(sum([acc[po.userId].total, po.total])));
      acc[po.userId].count += 1;
      return acc;
    }, {} as Record<string, { total: number; count: number }>);

    // Combine regular and project order spending
    const combinedCustomerSpending = new Map<string, { ordersCount: number; totalSpent: number }>();

    topCustomers.forEach((c) => {
      combinedCustomerSpending.set(c.userId, {
        ordersCount: c._count.id,
        totalSpent: toNumber(c._sum.total ?? 0),
      });
    });

    // Add project order spending
    Object.entries(projectOrderSpending).forEach(([userId, data]) => {
      const existing = combinedCustomerSpending.get(userId) || { ordersCount: 0, totalSpent: 0 };
      combinedCustomerSpending.set(userId, {
        ordersCount: existing.ordersCount + data.count,
        totalSpent: toNumber(round2(sum([existing.totalSpent, data.total]))),
      });
    });

    // Sort and get top 10
    const sortedCustomers = Array.from(combinedCustomerSpending.entries())
      .sort((a, b) => b[1].totalSpent - a[1].totalSpent)
      .slice(0, 10);

    const topCustomersWithDetails = await Promise.all(
      sortedCustomers.map(async ([userId, data]) => {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true, email: true, role: true },
        });
        return {
          userId,
          user,
          ordersCount: data.ordersCount,
          totalSpent: data.totalSpent,
        };
      })
    );

    // ============================================
    // 7. STOCK ANALYTICS
    // ============================================
    const lowStockItems = await this.prisma.item.findMany({
      where: {
        minStock: { gt: 0 },
      },
      include: {
        category: { select: { name: true } },
        supplierListings: {
          where: { status: "ACTIVE" },
          select: { stock: true, supplier: { select: { companyName: true } } },
        },
      },
      take: 20,
    });

    const stockStatus = lowStockItems.map((item) => {
      const totalStock = item.supplierListings.reduce((sum, l) => sum + (l.stock || 0), 0);
      const status =
        totalStock === 0 ? "OUT_OF_STOCK" : totalStock < item.minStock ? "LOW_STOCK" : "OK";
      return {
        itemId: item.id,
        name: item.name,
        category: item.category?.name || "Uncategorized",
        totalStock,
        minStock: item.minStock,
        status,
        suppliers: item.supplierListings.length,
      };
    });

    const stockSummary = {
      outOfStock: stockStatus.filter((s) => s.status === "OUT_OF_STOCK").length,
      lowStock: stockStatus.filter((s) => s.status === "LOW_STOCK").length,
      ok: stockStatus.filter((s) => s.status === "OK").length,
    };

    // ============================================
    // 8. REVIEWS ANALYTICS
    // ============================================
    const reviews = await this.prisma.review.findMany({
      where: { createdAt: { gte: since } },
      include: {
        user: { select: { name: true } },
        trader: { select: { companyName: true } },
      },
    });

    const reviewsByRating = reviews.reduce((acc, r) => {
      acc[r.rating] = (acc[r.rating] || 0) + 1;
      return acc;
    }, {} as Record<number, number>);

    const averageRating =
      reviews.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : 0;

    // ============================================
    // 9. SECTIONS ANALYTICS
    // ============================================
    const sections = await this.prisma.section.findMany({
      where: { isActive: true },
    });

    // Count traders per section
    const sectionStats = await Promise.all(
      sections.map(async (s) => {
        const tradersCount = await this.prisma.traderProfile.count({
          where: { pickupSectionId: s.id },
        });
        return {
          sectionId: s.id,
          name: s.name,
          nameAr: s.nameAr,
          tradersCount,
          isActive: s.isActive,
        };
      })
    );

    // ============================================
    // 10. FINANCIAL SUMMARY
    // ============================================
    // Revenue = Total from DELIVERED orders (both regular and project orders)
    const totalRevenue = toNumber(
      round2(sum([sum(deliveredOrders.map((o) => o.total || 0)), projectOrdersRevenue])),
    );

    const ordersGrowth =
      previousOrders > 0
        ? ((deliveredOrders.length - previousOrders) / previousOrders) * 100
        : 0;

    const previousRevenueTotal = toNumber(previousRevenue._sum.total ?? 0);
    const revenueGrowth =
      previousRevenueTotal > 0
        ? ((totalRevenue - previousRevenueTotal) / previousRevenueTotal) * 100
        : 0;

    // ============================================
    // RETURN RESPONSE
    // ============================================
    return {
      // Time period
      period: {
        start: since,
        end: new Date(),
        days: 30,
      },

      // Platform summary
      platformSummary: {
        totalOrders: allOrders.length,
        paidOrders: paidOrders.length,
        deliveredOrders: deliveredOrders.length,
        totalRevenue,
        totalCommissionAccrued,
        totalCommissionPaid,
        totalCommissionPending,
        averageOrderValue: deliveredOrders.length > 0 ? totalRevenue / deliveredOrders.length : 0,
        ordersGrowth,
        revenueGrowth,
      },

      // Daily trends
      trends: {
        salesByDay,
        ordersByDay,
        commissionByDay,
      },

      // Orders
      orders: {
        byStatus: ordersByStatus,
        total: allOrders.length,
        paid: paidOrders.length,
        delivered: deliveredOrders.length,
      },

      // Project Orders
      projectOrders: {
        total: projectOrders.length,
        paid: paidProjectOrders.length,
        delivered: deliveredProjectOrders.length,
        revenue: projectOrdersRevenue,
        byStatus: projectOrdersByStatus,
      },

      // Commission
      commission: {
        totalAccrued: totalCommissionAccrued,
        totalPaid: totalCommissionPaid,
        totalPending: totalCommissionPending,
        byStatus: commissionByStatus,
        recordsCount: commissionRecords.length,
      },

      // Traders
      traders: {
        total: allTraders,
        topPerformers: topTraders,
      },

      // Products
      products: {
        topItems: topItems.filter(Boolean),
        topCategories,
      },

      // Customers
      customers: {
        topSpenders: topCustomersWithDetails,
      },

      // Stock
      stock: {
        summary: stockSummary,
        lowStockItems: stockStatus.filter((s) => s.status !== "OK").slice(0, 10),
      },

      // Reviews
      reviews: {
        total: reviews.length,
        averageRating,
        byRating: reviewsByRating,
      },

      // Sections
      sections: {
        total: sections.length,
        stats: sectionStats,
      },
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
    const keys = [
      "commission_rate",
      "commission_max_cap_egp",
      "minimum_margin_rate",
      "platform_commission_rate",
      "project_commission_rate",
      "cabin_commission_rate",
      "credit_limit_default_egp",
      "cabin_deposit_percent",
      "return_window_days",
      "listing_stale_days",
      "reliability_min_score",
      "loyalty_enabled",
      "loyalty_window_days",
      "loyalty_silver_threshold_egp",
      "loyalty_gold_threshold_egp",
      "loyalty_silver_discount",
      "loyalty_gold_discount",
      "loyalty_margin_guard",
      "loyalty_monthly_cap_egp",
      POLICY_KEYS.ORDER_DEPOSIT_ENABLED,
      POLICY_KEYS.COD_CAP_BASE,
      POLICY_KEYS.COD_CAP_INCREMENT,
      POLICY_KEYS.COD_CAP_MAX,
      POLICY_KEYS.ORDER_DEPOSIT_PERCENT,
      COMMISSION_BANDS_KEY,
    ];
    const rows = await this.prisma.systemSetting.findMany({ where: { key: { in: keys } } });
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const num = (key: string, fallback: number) => {
      const row = byKey.get(key);
      if (!row) return fallback;
      const parsed = parseFloat(row.value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    const rateConfig = byKey.get("commission_rate");
    const capConfig = byKey.get("commission_max_cap_egp");
    const marginConfig = byKey.get("minimum_margin_rate");
    const platformCommissionConfig = byKey.get("platform_commission_rate");

    const commissionRate = num("commission_rate", 0.03);
    const commissionMaxCap = num("commission_max_cap_egp", 1000);
    const minimumMarginRate = num("minimum_margin_rate", 0.01);
    const platformCommissionRate = num("platform_commission_rate", 0.025);
    // Trust & economics policies
    const projectCommissionRate = num("project_commission_rate", 0.03);
    const cabinCommissionRate = num("cabin_commission_rate", 4); // percent points
    const creditLimitDefault = num("credit_limit_default_egp", 30000);
    const cabinDepositPercent = num("cabin_deposit_percent", 0.4);
    const returnWindowDays = num("return_window_days", 14);
    const listingStaleDays = num("listing_stale_days", 30);
    const reliabilityMinScore = num("reliability_min_score", 30);
    // Loyalty program
    const loyaltyEnabled = num("loyalty_enabled", 1) === 1;
    const loyaltyWindowDays = num("loyalty_window_days", 90);
    const loyaltySilverThreshold = num("loyalty_silver_threshold_egp", 50000);
    const loyaltyGoldThreshold = num("loyalty_gold_threshold_egp", 150000);
    const loyaltySilverDiscount = num("loyalty_silver_discount", 0.01);
    const loyaltyGoldDiscount = num("loyalty_gold_discount", 0.02);
    const loyaltyMarginGuard = num("loyalty_margin_guard", 0.5);
    const loyaltyMonthlyCap = num("loyalty_monthly_cap_egp", 5000);
    // Deposit on large cash orders — the same defaults checkout falls back to.
    const policy = (key: string) => num(key, POLICY_DEFAULTS[key]);
    const orderDepositEnabled = policy(POLICY_KEYS.ORDER_DEPOSIT_ENABLED) === 1;
    const codCapBase = policy(POLICY_KEYS.COD_CAP_BASE);
    const codCapIncrement = policy(POLICY_KEYS.COD_CAP_INCREMENT);
    const codCapMax = policy(POLICY_KEYS.COD_CAP_MAX);
    const orderDepositPercent = policy(POLICY_KEYS.ORDER_DEPOSIT_PERCENT);

    // Degressive commission bands (primary scheme for spare-part pricing).
    // Row missing → pricing engine lazily creates defaults, so report defaults as active.
    // Row present but invalid JSON → legacy flat rate + cap is what actually runs.
    const bandsRow = byKey.get(COMMISSION_BANDS_KEY);
    const parsedBands = parseCommissionBands(bandsRow?.value);
    const commissionBands: CommissionBand[] = parsedBands ?? (bandsRow ? [] : DEFAULT_COMMISSION_BANDS);
    const commissionBandsActive = parsedBands !== null || !bandsRow;

    // Commission for a supplier price under the ACTIVE scheme — mirrors PricingEngineService
    const commissionFor = (supplierPrice: number) =>
      commissionBandsActive
        ? calculateBandedCommission(supplierPrice, commissionBands)
        : Math.min(supplierPrice * commissionRate, commissionMaxCap);

    // Example scenarios with minimum margin guarantee
    const examples = [5000, 20000, 50000, 100000, 300000].map((supplierPrice) => {
      const commission = commissionFor(supplierPrice);
      const minimumRequired = supplierPrice * (1 + minimumMarginRate);
      return {
        supplierPrice,
        commission: Math.round(commission),
        effectiveRatePercent: supplierPrice > 0 ? Math.round((commission / supplierPrice) * 10000) / 100 : 0,
        minimumRequired,
        finalPrice: Math.round(Math.max(supplierPrice + commission, minimumRequired)),
      };
    });

    return {
      // Degressive bands (primary spare-parts commission scheme)
      commissionBands,
      commissionBandsActive,
      // Legacy flat scheme (fallback when bands are blanked/invalid)
      commissionRate,
      commissionRatePercent: commissionRate * 100,
      commissionMaxCap,
      minimumMarginRate,
      minimumMarginRatePercent: minimumMarginRate * 100,
      platformCommissionRate,
      platformCommissionRatePercent: platformCommissionRate * 100,
      // Tiered commission (projects/cabins — uncapped percentages)
      projectCommissionRate,
      projectCommissionRatePercent: projectCommissionRate * 100,
      cabinCommissionRatePercent: cabinCommissionRate,
      // Credit control + policies
      creditLimitDefault,
      cabinDepositPercent,
      cabinDepositPercentDisplay: cabinDepositPercent * 100,
      returnWindowDays,
      listingStaleDays,
      reliabilityMinScore,
      // Loyalty program
      loyaltyEnabled,
      loyaltyWindowDays,
      loyaltySilverThreshold,
      loyaltyGoldThreshold,
      loyaltySilverDiscountPercent: loyaltySilverDiscount * 100,
      loyaltyGoldDiscountPercent: loyaltyGoldDiscount * 100,
      loyaltyMarginGuardPercent: loyaltyMarginGuard * 100,
      loyaltyMonthlyCap,
      // Deposit on large cash orders
      orderDepositEnabled,
      codCapBase,
      codCapIncrement,
      codCapMax,
      orderDepositPercent,
      currency: "EGP",
      examples,
      updatedAt: rateConfig?.updatedAt || capConfig?.updatedAt || marginConfig?.updatedAt || platformCommissionConfig?.updatedAt,
    };
  }

  /**
   * Update commission pricing settings
   */
  async updatePricingSettings(
    dto: UpdatePricingSettingsDto,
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

    // Trust & economics policy settings — upserted (keys may not exist yet)
    const upsertSetting = (key: string, value: number, category: string, label: string, description: string) =>
      this.prisma.systemSetting.upsert({
        where: { key },
        update: { value: value.toString(), updatedBy: adminUserId, updatedAt: new Date() },
        create: { key, value: value.toString(), category, label, description, updatedBy: adminUserId },
      });

    if (dto.projectCommissionRate !== undefined) {
      if (dto.projectCommissionRate < 0 || dto.projectCommissionRate > 1) {
        throw new BadRequestException("Project commission rate must be between 0 and 1 (fraction)");
      }
      updates.push(upsertSetting(
        "project_commission_rate", dto.projectCommissionRate, "pricing",
        "Project (RFQ) Commission Rate",
        "Uncapped fractional markup applied to project offers (e.g. 0.03 = 3%)"
      ));
    }

    if (dto.cabinCommissionRate !== undefined) {
      if (dto.cabinCommissionRate < 0 || dto.cabinCommissionRate > 100) {
        throw new BadRequestException("Cabin commission rate must be between 0 and 100 (percent points)");
      }
      updates.push(upsertSetting(
        "cabin_commission_rate", dto.cabinCommissionRate, "pricing",
        "Cabin Commission Rate (%)",
        "Uncapped percentage markup applied to Design-Your-Cabin orders (e.g. 4 = 4%)"
      ));
    }

    if (dto.creditLimitDefault !== undefined) {
      if (dto.creditLimitDefault < 0) {
        throw new BadRequestException("Credit limit default must be >= 0 (0 disables credit control)");
      }
      updates.push(upsertSetting(
        "credit_limit_default_egp", dto.creditLimitDefault, "credit",
        "Default Trader Credit Limit (EGP)",
        "Max outstanding commission balance before a trader stops receiving new assignments. 0 disables."
      ));
    }

    if (dto.cabinDepositPercent !== undefined) {
      if (dto.cabinDepositPercent < 0 || dto.cabinDepositPercent > 1) {
        throw new BadRequestException("Cabin deposit percent must be between 0 and 1 (fraction)");
      }
      updates.push(upsertSetting(
        "cabin_deposit_percent", dto.cabinDepositPercent, "payment",
        "Cabin Order Deposit (fraction)",
        "Mandatory deposit fraction collected before cabin manufacturing starts (e.g. 0.4 = 40%). 0 disables."
      ));
    }

    if (dto.returnWindowDays !== undefined) {
      if (dto.returnWindowDays < 1 || dto.returnWindowDays > 60) {
        throw new BadRequestException("Return window must be between 1 and 60 days");
      }
      updates.push(upsertSetting(
        "return_window_days", dto.returnWindowDays, "returns",
        "Return Window (days)",
        "Days after delivery during which customers can request a return (Egyptian consumer law baseline: 14)"
      ));
    }

    if (dto.listingStaleDays !== undefined) {
      if (dto.listingStaleDays < 0) {
        throw new BadRequestException("Listing stale days must be >= 0 (0 disables staleness penalty)");
      }
      updates.push(upsertSetting(
        "listing_stale_days", dto.listingStaleDays, "assignment",
        "Listing Staleness Threshold (days)",
        "Listings not updated within this many days get a 50% score penalty in assignment ranking. 0 disables."
      ));
    }

    if (dto.reliabilityMinScore !== undefined) {
      if (dto.reliabilityMinScore < 0 || dto.reliabilityMinScore > 100) {
        throw new BadRequestException("Reliability minimum score must be between 0 and 100");
      }
      updates.push(upsertSetting(
        "reliability_min_score", dto.reliabilityMinScore, "assignment",
        "Minimum Reliability Score",
        "Traders below this score (0-100) are excluded from automatic assignment"
      ));
    }

    if (dto.loyaltyEnabled !== undefined) {
      updates.push(upsertSetting(
        "loyalty_enabled", dto.loyaltyEnabled ? 1 : 0, "loyalty",
        "Loyalty Program Enabled",
        "1 enables tiered customer discounts, 0 disables the whole program"
      ));
    }

    if (dto.loyaltyWindowDays !== undefined) {
      if (dto.loyaltyWindowDays < 7 || dto.loyaltyWindowDays > 365) {
        throw new BadRequestException("Loyalty window must be between 7 and 365 days");
      }
      updates.push(upsertSetting(
        "loyalty_window_days", dto.loyaltyWindowDays, "loyalty",
        "Loyalty Window (days)",
        "Rolling window of DELIVERED order value used to compute the customer tier"
      ));
    }

    if (dto.loyaltySilverThreshold !== undefined) {
      if (dto.loyaltySilverThreshold < 0) {
        throw new BadRequestException("Silver threshold must be >= 0");
      }
      updates.push(upsertSetting(
        "loyalty_silver_threshold_egp", dto.loyaltySilverThreshold, "loyalty",
        "Silver Tier Threshold (EGP)",
        "Delivered order value in the window required for the SILVER tier"
      ));
    }

    if (dto.loyaltyGoldThreshold !== undefined) {
      if (dto.loyaltyGoldThreshold < 0) {
        throw new BadRequestException("Gold threshold must be >= 0");
      }
      updates.push(upsertSetting(
        "loyalty_gold_threshold_egp", dto.loyaltyGoldThreshold, "loyalty",
        "Gold Tier Threshold (EGP)",
        "Delivered order value in the window required for the GOLD tier"
      ));
    }

    if (dto.loyaltySilverDiscount !== undefined) {
      if (dto.loyaltySilverDiscount < 0 || dto.loyaltySilverDiscount > 0.2) {
        throw new BadRequestException("Silver discount must be a fraction between 0 and 0.2 (20%)");
      }
      updates.push(upsertSetting(
        "loyalty_silver_discount", dto.loyaltySilverDiscount, "loyalty",
        "Silver Discount (fraction)",
        "Checkout discount for SILVER customers, e.g. 0.01 = 1%"
      ));
    }

    if (dto.loyaltyGoldDiscount !== undefined) {
      if (dto.loyaltyGoldDiscount < 0 || dto.loyaltyGoldDiscount > 0.2) {
        throw new BadRequestException("Gold discount must be a fraction between 0 and 0.2 (20%)");
      }
      updates.push(upsertSetting(
        "loyalty_gold_discount", dto.loyaltyGoldDiscount, "loyalty",
        "Gold Discount (fraction)",
        "Checkout discount for GOLD customers, e.g. 0.02 = 2%"
      ));
    }

    if (dto.loyaltyMarginGuard !== undefined) {
      if (dto.loyaltyMarginGuard < 0 || dto.loyaltyMarginGuard > 1) {
        throw new BadRequestException("Margin guard must be a fraction between 0 and 1");
      }
      updates.push(upsertSetting(
        "loyalty_margin_guard", dto.loyaltyMarginGuard, "loyalty",
        "Loyalty Margin Guard (fraction)",
        "Hard cap: a discount can never exceed this fraction of the order's platform margin (loss-proof guarantee)"
      ));
    }

    if (dto.loyaltyMonthlyCap !== undefined) {
      if (dto.loyaltyMonthlyCap < 0) {
        throw new BadRequestException("Monthly cap must be >= 0 (0 disables the cap)");
      }
      updates.push(upsertSetting(
        "loyalty_monthly_cap_egp", dto.loyaltyMonthlyCap, "loyalty",
        "Loyalty Monthly Cap (EGP)",
        "Max total loyalty discount a single customer can receive per calendar month. 0 = no cap."
      ));
    }

    if (
      dto.orderDepositEnabled !== undefined ||
      dto.codCapBase !== undefined ||
      dto.codCapIncrement !== undefined ||
      dto.codCapMax !== undefined ||
      dto.orderDepositPercent !== undefined
    ) {
      // Validate against the rules that will be in force after this save.
      const current = await getNumericSettings(this.prisma, [POLICY_KEYS.COD_CAP_BASE, POLICY_KEYS.COD_CAP_MAX]);
      const base = dto.codCapBase ?? current[POLICY_KEYS.COD_CAP_BASE];
      const max = dto.codCapMax ?? current[POLICY_KEYS.COD_CAP_MAX];
      if (max > 0 && max < base) {
        throw new BadRequestException("الحد الأقصى لسقف الكاش لازم يكون أكبر من أو يساوي السقف الأساسي.");
      }
    }

    if (dto.orderDepositEnabled !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.ORDER_DEPOSIT_ENABLED, dto.orderDepositEnabled ? 1 : 0, "payment",
        "Order Deposit Enabled",
        "1 = cash orders above the customer's COD cap wait for a deposit; 0 = never ask for one"
      ));
    }
    if (dto.codCapBase !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.COD_CAP_BASE, dto.codCapBase, "payment",
        "COD Cap — Base (EGP)",
        "Largest cash order a customer with no delivered orders can place without a deposit"
      ));
    }
    if (dto.codCapIncrement !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.COD_CAP_INCREMENT, dto.codCapIncrement, "payment",
        "COD Cap — Increase per Delivered Order (EGP)",
        "How much the cap grows with each order the customer actually received"
      ));
    }
    if (dto.codCapMax !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.COD_CAP_MAX, dto.codCapMax, "payment",
        "COD Cap — Ceiling (EGP)",
        "The cap never grows past this. 0 = no ceiling"
      ));
    }
    if (dto.orderDepositPercent !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.ORDER_DEPOSIT_PERCENT, dto.orderDepositPercent, "payment",
        "Order Deposit (fraction)",
        "Share of the order total paid upfront when an order is above the cap (e.g. 0.25 = 25%)"
      ));
    }

    if (dto.commissionBands !== undefined) {
      const bandsError = validateCommissionBands(dto.commissionBands);
      if (bandsError) {
        throw new BadRequestException(`Invalid commission bands: ${bandsError}`);
      }
      updates.push(
        this.prisma.systemSetting.upsert({
          where: { key: COMMISSION_BANDS_KEY },
          update: {
            value: JSON.stringify(dto.commissionBands),
            updatedBy: adminUserId,
            updatedAt: new Date(),
          },
          create: {
            key: COMMISSION_BANDS_KEY,
            value: JSON.stringify(dto.commissionBands),
            category: "pricing",
            label: "Degressive Commission Bands",
            description:
              "Marginal commission brackets applied to each item's supplier price. JSON array ordered by upTo ascending; last band upTo=null.",
            updatedBy: adminUserId,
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
    // The platform's own bank account is the one setting a typo makes
    // unusable rather than merely wrong: every "transfer to us" screen renders
    // it verbatim. Validate and normalise it before it reaches the database.
    const normalized = settings.map((setting) =>
      setting.key === POLICY_KEYS.PLATFORM_BANK_DETAILS
        ? { ...setting, value: this.normalizeBankDetailsSetting(setting.value) }
        : setting
    );

    const updates = normalized.map((setting) =>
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

  private normalizeBankDetailsSetting(value: string): string {
    try {
      return validatePlatformBankDetailsValue(value);
    } catch (error: any) {
      throw new BadRequestException(error?.message ?? "بيانات حساب المنصة غير صالحة");
    }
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
    if (key === POLICY_KEYS.PLATFORM_BANK_DETAILS) {
      return "payments";
    }
    return "general";
  }
}
