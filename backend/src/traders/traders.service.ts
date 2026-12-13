import { SAFE_USER_SELECT } from "../common/safe-user.select";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrderStatus, Prisma } from "@prisma/client";
import { OPENING_HOURS_MESSAGE_KEYS, OpeningHoursError, normalizeOpeningHours } from "./opening-hours";
import { t } from "../i18n/i18n";
import { memberProfileView, ownerProfileView } from "./profile-view";
import { GeoService } from "../geo/geo.service";
import { UpdateTraderDto } from "./dto/update-trader.dto";
import {
  recheckCreditLimit,
  resolveEffectiveCreditLimit,
} from "../commissions/credit-limit.util";
import { Decimal, round2, sum, toDecimal, toNumber } from "../common/money.util";
import { track } from "../analytics/track";
import { FoundingPartnersService } from "./founding-partners.service";

@Injectable()
export class TradersService {
  private readonly logger = new Logger(TradersService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private notificationsService?: NotificationsService,
    @Optional() private geo?: GeoService,
    @Optional() private founding?: FoundingPartnersService
  ) {}

  /**
   * The trader's geo region (docs/GEOGRAPHY.md): the one picked (checked to be
   * in the trader's country), else the one the governorate text names.
   */
  private async regionFor(countryCode: string | null | undefined, governorate?: string, regionId?: string | null) {
    if (!this.geo) return undefined;
    const cc = (countryCode || "EG").toUpperCase();
    if (regionId) return (await this.geo.assertRegion(cc, regionId))?.id ?? null;
    if (governorate === undefined) return undefined;
    return this.geo.resolveRegionId(cc, governorate);
  }

  /** Notification side effects must never fail the profile update itself. */
  private async notifySafely(data: Parameters<NotificationsService["create"]>[0]) {
    if (!this.notificationsService) return;
    try {
      await this.notificationsService.create(data);
    } catch (error) {
      this.logger.error(`Failed to send trader notification: ${(error as Error).message}`);
    }
  }

  async findAll(sortBy?: string, limit?: number) {
    const traders = await this.prisma.traderProfile.findMany({
      where: { isActive: true, isVerified: true },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            supplierListings: true,
          },
        },
      },
    });

    // Sort by rating if requested
    if (sortBy === 'rating') {
      traders.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }

    // Apply limit if specified
    if (limit) {
      return traders.slice(0, limit);
    }

    return traders;
  }

  async findOne(id: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        supplierListings: {
          where: { status: "ACTIVE" },
          include: {
            item: {
              include: {
                category: true,
              },
            },
          },
          take: 20,
        },
        _count: {
          select: {
            supplierListings: true,
            reviews: true,
          },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    return trader;
  }

  async findBySlug(slug: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { companySlug: slug },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        supplierListings: {
          where: { status: "ACTIVE" },
          include: {
            item: {
              include: {
                category: true,
              },
            },
          },
        },
        _count: {
          select: {
            supplierListings: true,
            reviews: true,
          },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    return trader;
  }

  async getMyProfile(userId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
      include: {
        user: { select: SAFE_USER_SELECT },
        _count: {
          select: {
            supplierListings: true,
          },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    return trader;
  }

  /**
   * GET /traders/me: the profile plus the credit limit that actually applies
   * (the trader's own, else the platform default; null = unlimited). The legacy
   * commission-rate fields and the WhatsApp link code are dropped for everyone
   * (suppliers never see platform rates; the code has its own endpoint). A team
   * member acting for the business gets the member-safe projection
   * (profile-view.ts): nothing private to the owner.
   */
  async getMyProfileView(userId: string, actingMember?: { role?: string | null } | null) {
    const trader = await this.getMyProfile(userId);
    const effective = await resolveEffectiveCreditLimit(this.prisma, trader.creditLimit);
    if (actingMember) return memberProfileView(trader as any, effective, actingMember.role);
    return ownerProfileView(trader as any, effective);
  }

  async updateMyProfile(
    userId: string,
    data: UpdateTraderDto
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const updateData: any = {};
    if (data.companyName !== undefined)
      updateData.companyName = data.companyName;
    if (data.description !== undefined)
      updateData.description = data.description;
    if (data.descriptionAr !== undefined)
      updateData.descriptionAr = data.descriptionAr;
    if (data.commercialRecord !== undefined)
      updateData.commercialRecord = data.commercialRecord;
    if (data.taxId !== undefined) updateData.taxId = data.taxId;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.governorate !== undefined)
      updateData.governorate = data.governorate;
    {
      const regionId = await this.regionFor((trader as any).countryCode, data.governorate, (data as any).regionId);
      if (regionId !== undefined) updateData.regionId = regionId;
    }
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.logo !== undefined) updateData.logo = data.logo;
    if (data.openingHours !== undefined) {
      try {
        const hours = normalizeOpeningHours(data.openingHours);
        updateData.openingHours = hours === null ? Prisma.DbNull : hours;
      } catch (err) {
        if (err instanceof OpeningHoursError) {
          const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
          const key = OPENING_HOURS_MESSAGE_KEYS[err.code as keyof typeof OPENING_HOURS_MESSAGE_KEYS] ?? OPENING_HOURS_MESSAGE_KEYS.OPENING_HOURS_BAD_SHAPE;
          throw new BadRequestException({ statusCode: 400, code: err.code, message: t(user?.locale, key) });
        }
        throw err;
      }
    }
    if (data.pickupSectionId !== undefined) {
      // Verify section exists if provided
      if (data.pickupSectionId) {
        const section = await this.prisma.section.findUnique({
          where: { id: data.pickupSectionId },
        });
        if (!section) {
          throw new NotFoundException(`Section with ID ${data.pickupSectionId} not found`);
        }
      }
      updateData.pickupSectionId = data.pickupSectionId || null;
    }

    // Update trader profile
    const updatedTrader = await this.prisma.traderProfile.update({
      where: { userId },
      data: updateData,
      include: {
        user: { select: SAFE_USER_SELECT },
      },
    });

    // Update user phone if provided
    if (data.phone) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { phone: data.phone },
      });
    }

    // A verified supplier changing their legal identity must be re-checked by
    // an admin (verification is not revoked automatically).
    if (trader.isVerified) {
      const legalFields = ["companyName", "commercialRecord", "taxId"] as const;
      const changed = legalFields.filter(
        (f) => updateData[f] !== undefined && (updateData[f] ?? null) !== (trader[f] ?? null)
      );
      if (changed.length > 0) {
        await this.notifySafely({
          type: "SYSTEM_ALERT",
          title: "مورد موثّق غيّر بياناته القانونية",
          message: `${updatedTrader.companyName} غيّر: ${changed.join("، ")}. برجاء إعادة مراجعة التوثيق.`,
          link: `/dashboard/traders/${trader.id}`,
          metadata: {
            traderId: trader.id,
            changedFields: changed,
            previous: Object.fromEntries(changed.map((f) => [f, trader[f] ?? null])),
            current: Object.fromEntries(changed.map((f) => [f, updateData[f] ?? null])),
          },
        });
      }
    }

    return updatedTrader;
  }

  async getTraderAnalytics(traderId: string) {
    const salesByDay = await this.prisma.order.groupBy({
      by: ["createdAt"],
      where: { traderId, paymentStatus: "PAID" },
      _sum: { total: true },
    });

    const topItems = await this.prisma.orderItem.groupBy({
      by: ["itemId"],
      where: { order: { traderId, paymentStatus: "PAID" } },
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 5,
    });

    const completedOrders = await this.prisma.order.count({
      where: { traderId, paymentStatus: "PAID" },
    });

    return {
      salesByDay,
      topItems,
      completedOrders,
    };
  }

  async getMyAnalytics(userId: string, days: number = 30) {
    // Get trader profile
    const trader = await this.getMyProfile(userId);
    
    // Calculate date ranges
    const since = new Date();
    since.setDate(since.getDate() - days);
    const previousPeriodStart = new Date(since);
    previousPeriodStart.setDate(previousPeriodStart.getDate() - days);

    // ============================================
    // 1. GET SUBORDERS (Catalog Orders)
    // ============================================
    const subOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId: trader.id,
        createdAt: { gte: since },
      },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: {
                  include: {
                    category: true,
                  },
                },
              },
            },
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            userId: true,
            user: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Previous period suborders for growth calculation
    const previousSubOrders = await this.prisma.subOrder.findMany({
      where: {
        traderId: trader.id,
        createdAt: { gte: previousPeriodStart, lt: since },
        status: OrderStatus.DELIVERED,
      },
    });

    // ============================================
    // 3. GET COMMISSION RECORDS
    // ============================================
    const commissionRecords = await this.prisma.commissionRecord.findMany({
      where: {
        traderId: trader.id,
        accruedAt: { gte: since },
      },
    });

    // ============================================
    // 4. GET REVIEWS
    // ============================================
    const reviews = await this.prisma.review.findMany({
      where: { traderId: trader.id },
      include: {
        user: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const allReviews = await this.prisma.review.findMany({
      where: { traderId: trader.id },
      select: { rating: true },
    });

    // ============================================
    // 5. GET SUPPLIER LISTINGS
    // ============================================
    const listings = await this.prisma.supplierListing.findMany({
      where: { supplierId: trader.id },
      include: {
        item: {
          select: { id: true, name: true, minStock: true },
        },
      },
    });

    // ============================================
    // 6. CALCULATE FINANCIAL SUMMARY
    // ============================================
    const deliveredSubOrders = subOrders.filter((so) => so.status === OrderStatus.DELIVERED);

    // Suppliers see their own sales — what they are owed (supplier prices) —
    // never the customer price, the platform margin or its commission.
    const subOrderSupplierAmount = (so: { internalPrice?: any }) => toDecimal(so.internalPrice ?? 0);
    const orderSupplierAmount = subOrderSupplierAmount;

    const subOrdersRevenue = toNumber(round2(sum(deliveredSubOrders.map(subOrderSupplierAmount))));
    const supplierSales = subOrdersRevenue;

    // Previous period revenue
    const previousSubOrdersRevenue = toNumber(
      round2(sum(previousSubOrders.map(subOrderSupplierAmount))),
    );
    const previousRevenue = previousSubOrdersRevenue;

    const revenueGrowth = previousRevenue > 0
      ? ((supplierSales - previousRevenue) / previousRevenue) * 100
      : 0;

    const totalOrders = deliveredSubOrders.length;
    const averageOrderValue = totalOrders > 0 ? supplierSales / totalOrders : 0;

    // Dues owed to the platform, net of refund reversals
    const openDues = (c: { margin: any; reversedAmount?: any }) =>
      Decimal.max(toDecimal(c.margin).minus(c.reversedAmount ?? 0), 0);
    const commissionOwed = {
      accrued: toNumber(
        round2(sum(commissionRecords.filter((c) => c.status === 'ACCRUED').map(openDues))),
      ),
      invoiced: toNumber(
        round2(sum(commissionRecords.filter((c) => c.status === 'INVOICED').map(openDues))),
      ),
      paid: toNumber(
        round2(sum(commissionRecords.filter((c) => c.status === 'PAID').map(openDues))),
      ),
      total: toNumber(
        round2(
          sum(
            commissionRecords
              .filter((c) => c.status !== 'WAIVED' && c.status !== 'REVERSED')
              .map(openDues),
          ),
        ),
      ),
    };

    // Current position from the single source of truth. Positive commissionBalance
    // = the supplier owes the platform. (Summing monthly closing balances counted
    // every month's carried-over balance again.)
    const netBalance = toNumber(round2(toDecimal(trader.commissionBalance ?? 0)));

    // ============================================
    // 7. CALCULATE SALES PERFORMANCE
    // ============================================
    const allOrders = subOrders;
    const allDeliveredOrders = deliveredSubOrders;

    const previousTotalOrders = previousSubOrders.length;
    const ordersGrowth = previousTotalOrders > 0
      ? ((allDeliveredOrders.length - previousTotalOrders) / previousTotalOrders) * 100
      : 0;

    const fulfillmentRate = allOrders.length > 0
      ? (allDeliveredOrders.length / allOrders.length) * 100
      : 0;

    // Orders by status
    const ordersByStatus: Record<string, number> = {};
    allOrders.forEach((order) => {
      ordersByStatus[order.status] = (ordersByStatus[order.status] || 0) + 1;
    });

    // Daily trends
    const dailyRevenue: Record<string, { revenue: number; orders: number }> = {};
    allDeliveredOrders.forEach((order) => {
      const date = order.createdAt.toISOString().slice(0, 10);
      if (!dailyRevenue[date]) {
        dailyRevenue[date] = { revenue: 0, orders: 0 };
      }
      dailyRevenue[date].revenue = toNumber(
        round2(sum([dailyRevenue[date].revenue, orderSupplierAmount(order)])),
      );
      dailyRevenue[date].orders += 1;
    });

    const trends = {
      dailyRevenue: Object.entries(dailyRevenue)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, data]) => ({
          date,
          revenue: data.revenue,
          orders: data.orders,
        })),
    };

    // ============================================
    // 8. CALCULATE PRODUCT PERFORMANCE
    // ============================================
    const itemStats: Record<string, {
      name: string;
      category: string;
      revenue: number;
      quantity: number;
      orders: number;
    }> = {};

    const categoryStats: Record<string, {
      name: string;
      revenue: number;
      quantity: number;
    }> = {};

    // Process SubOrder items
    subOrders
      .filter((so) => so.status === OrderStatus.DELIVERED)
      .forEach((subOrder: any) => {
        if (!subOrder.subOrderItems) return;
        subOrder.subOrderItems.forEach((subOrderItem: any) => {
          const orderItem = subOrderItem.orderItem;
          if (orderItem?.item) {
            const itemId = orderItem.itemId;
            const categoryId = orderItem.item.category?.id;
            const categoryName = orderItem.item.category?.name || 'Uncategorized';

            // Item stats
            if (!itemStats[itemId]) {
              itemStats[itemId] = {
                name: orderItem.item.name,
                category: categoryName,
                revenue: 0,
                quantity: 0,
                orders: 0,
              };
            }
            itemStats[itemId].revenue = toNumber(
              round2(
                sum([
                  itemStats[itemId].revenue,
                  toDecimal(orderItem.internalSupplierPrice ?? 0).mul(orderItem.quantity),
                ]),
              ),
            );
            itemStats[itemId].quantity += orderItem.quantity;
            itemStats[itemId].orders += 1;

            // Category stats
            if (categoryId) {
              if (!categoryStats[categoryId]) {
                categoryStats[categoryId] = {
                  name: categoryName,
                  revenue: 0,
                  quantity: 0,
                };
              }
              categoryStats[categoryId].revenue = toNumber(
                round2(
                  sum([
                    categoryStats[categoryId].revenue,
                    toDecimal(orderItem.internalSupplierPrice ?? 0).mul(orderItem.quantity),
                  ]),
                ),
              );
              categoryStats[categoryId].quantity += orderItem.quantity;
            }
          }
        });
      });

    const topItems = Object.entries(itemStats)
      .map(([itemId, data]) => ({
        itemId,
        ...data,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const topCategories = Object.entries(categoryStats)
      .map(([categoryId, data]) => ({
        categoryId,
        ...data,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    // Low stock items
    const lowStockItems = listings
      .filter((l) => l.item && l.item.minStock > 0 && (l.stock || 0) < l.item.minStock)
      .map((l) => ({
        itemId: l.item.id,
        name: l.item.name,
        currentStock: l.stock || 0,
        minStock: l.item.minStock,
      }))
      .slice(0, 10);

    // ============================================
    // 10. CUSTOMER INSIGHTS
    // ============================================
    const customerOrders: Record<string, {
      userId: string;
      name: string;
      ordersCount: number;
      totalSpent: number;
    }> = {};

    // Process SubOrders
    subOrders
      .filter((so) => so.status === OrderStatus.DELIVERED)
      .forEach((subOrder: any) => {
        const user = subOrder.order?.user;
        if (user) {
          const userId = user.id;
          if (!customerOrders[userId]) {
            customerOrders[userId] = {
              userId,
              name: user.name || 'Unknown',
              ordersCount: 0,
              totalSpent: 0,
            };
          }
          customerOrders[userId].ordersCount += 1;
          customerOrders[userId].totalSpent = toNumber(
            round2(sum([customerOrders[userId].totalSpent, subOrderSupplierAmount(subOrder)])),
          );
        }
      });

    const topCustomers = Object.values(customerOrders)
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 10);

    const totalCustomers = Object.keys(customerOrders).length;
    const repeatCustomers = Object.values(customerOrders).filter((c) => c.ordersCount > 1).length;
    const repeatRate = totalCustomers > 0 ? (repeatCustomers / totalCustomers) * 100 : 0;

    // ============================================
    // 11. REVIEWS & RATINGS
    // ============================================
    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    allReviews.forEach((review) => {
      ratingDistribution[review.rating] = (ratingDistribution[review.rating] || 0) + 1;
    });

    const averageRating = allReviews.length > 0
      ? allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length
      : 0;

    // ============================================
    // 12. RECENT ACTIVITY
    // ============================================
    const recentOrders = [
      ...subOrders
        .filter((so) => so.status === OrderStatus.DELIVERED)
        .slice(0, 5)
        .map((so: any) => ({
          id: so.id,
          type: 'SUBORDER' as const,
          orderNumber: so.order?.orderNumber || so.orderId.slice(0, 8),
          supplierAmount: toNumber(round2(subOrderSupplierAmount(so))),
          status: so.status,
          createdAt: so.createdAt,
        })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10);

    // ============================================
    // RETURN COMPREHENSIVE ANALYTICS
    // ============================================
    return {
      period: {
        start: since,
        end: new Date(),
        days,
      },
      financialSummary: {
        supplierSales,
        // Deprecated alias of supplierSales (kept one release for the portal).
        totalRevenue: supplierSales,
        revenueGrowth,
        averageOrderValue,
        commissionOwed,
        balance: {
          payable: netBalance < 0 ? Math.abs(netBalance) : 0,
          receivable: netBalance > 0 ? netBalance : 0,
          netBalance,
        },
      },
      salesPerformance: {
        totalOrders: allOrders.length,
        deliveredOrders: allDeliveredOrders.length,
        fulfillmentRate,
        ordersGrowth,
        byStatus: ordersByStatus,
        trends,
      },
      productPerformance: {
        topItems,
        topCategories,
        lowStockItems,
      },
      customers: {
        totalCustomers,
        repeatCustomers,
        repeatRate,
        topCustomers,
      },
      reviews: {
        total: allReviews.length,
        averageRating,
        byRating: ratingDistribution,
        recent: reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          user: r.user,
        })),
      },
      recentOrders,
      // Legacy fields for backward compatibility
      totalListings: listings.length,
      activeListings: listings.filter((l) => l.status === 'ACTIVE').length,
      completedOrders: allDeliveredOrders.length,
      topItems: topItems.slice(0, 5).map((item) => ({
        itemId: item.itemId,
        item: { name: item.name },
        quantity: item.quantity,
        revenue: item.revenue,
      })),
    };
  }

  // Admin-only methods
  async findAllAdmin() {
    const rows = await this.findAllAdminRows();
    // Reply channel (concierge item 2): how this trader answers requests, link vs app.
    const [linkRows, offerRows, declineRows] = await Promise.all([
      this.prisma.traderLinkUse.groupBy({ by: ['traderId'], where: { action: { in: ['OFFER', 'DECLINE'] } }, _count: { _all: true } }),
      this.prisma.partOffer.groupBy({ by: ['traderId'], _count: { _all: true } }),
      this.prisma.partRequestDispatch.groupBy({ by: ['traderId'], where: { declinedAt: { not: null } }, _count: { _all: true } }),
    ]);
    const count = (list: Array<{ traderId: string; _count: { _all: number } }>) => new Map(list.map((r) => [r.traderId, r._count._all]));
    const link = count(linkRows);
    const offers = count(offerRows);
    const declines = count(declineRows);
    return rows.map((r) => {
      const viaLink = link.get(r.id) ?? 0;
      const total = (offers.get(r.id) ?? 0) + (declines.get(r.id) ?? 0);
      const replyChannel: "LINK" | "APP" | "MIXED" | null =
        total === 0 && viaLink === 0 ? (r.lightAt && !r.lightClaimedAt ? "LINK" : null) : viaLink === 0 ? "APP" : viaLink >= total ? "LINK" : "MIXED";
      return { ...r, isLight: !!r.lightAt && !r.lightClaimedAt, repliesViaLink: viaLink, replyChannel };
    });
  }

  private async findAllAdminRows() {
    return this.prisma.traderProfile.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
          },
        },
        _count: {
          select: {
            supplierListings: true,
            reviews: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async updateByAdmin(
    id: string,
    data: {
      companyName?: string;
      description?: string;
      descriptionAr?: string;
      commercialRecord?: string;
      taxId?: string;
      address?: string;
      city?: string;
      governorate?: string;
      regionId?: string | null;
      phone?: string;
      logo?: string;
      isActive?: boolean;
      isVerified?: boolean;
      customCommissionRate?: number | null;
      creditLimit?: number | null;
      reliabilityScore?: number;
      brandAuthorizations?: any;
    }
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    const updateData: any = {};
    if (data.companyName !== undefined)
      updateData.companyName = data.companyName;
    if (data.description !== undefined)
      updateData.description = data.description;
    if (data.descriptionAr !== undefined)
      updateData.descriptionAr = data.descriptionAr;
    if (data.commercialRecord !== undefined)
      updateData.commercialRecord = data.commercialRecord;
    if (data.taxId !== undefined) updateData.taxId = data.taxId;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.governorate !== undefined)
      updateData.governorate = data.governorate;
    {
      const regionId = await this.regionFor((trader as any).countryCode, data.governorate, (data as any).regionId);
      if (regionId !== undefined) updateData.regionId = regionId;
    }
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.logo !== undefined) updateData.logo = data.logo;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;
    if (data.isVerified !== undefined) updateData.isVerified = data.isVerified;
    if (data.customCommissionRate !== undefined)
      updateData.customCommissionRate = data.customCommissionRate;
    if (data.creditLimit !== undefined) updateData.creditLimit = data.creditLimit;
    if (data.reliabilityScore !== undefined)
      updateData.reliabilityScore = Math.max(0, Math.min(100, data.reliabilityScore));
    if (data.brandAuthorizations !== undefined)
      updateData.brandAuthorizations = data.brandAuthorizations;

    const updatedTrader = await this.prisma.traderProfile.update({
      where: { id },
      data: updateData,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    // Deactivating a supplier/factory must end their live sessions, not just
    // hide the profile: bumping tokenVersion revokes every token already
    // issued (JwtStrategy also refuses inactive profiles on each request).
    const isDeactivation = data.isActive === false && trader.isActive !== false;

    // Update user phone if provided
    if (data.phone || isDeactivation) {
      await this.prisma.user.update({
        where: { id: trader.userId },
        data: {
          ...(data.phone ? { phone: data.phone } : {}),
          ...(isDeactivation ? { tokenVersion: { increment: 1 } } : {}),
        },
      });
    }

    // A new limit can block or unblock the trader at their current balance.
    if (data.creditLimit !== undefined) {
      await recheckCreditLimit(this.prisma, id);
      const { creditBlocked } = await this.prisma.traderProfile.findUniqueOrThrow({
        where: { id },
        select: { creditBlocked: true },
      });
      (updatedTrader as any).creditBlocked = creditBlocked;
    }

    // Approval (verification) is the moment the founding-partners programme may grant a seat
    // automatically; never fails the approval (no-op while the programme is off).
    if (!(trader.isVerified && trader.isActive) && updatedTrader.isVerified && updatedTrader.isActive) {
      await this.founding?.autoAssignOnApproval(id);
    }
    // Tell the supplier when the admin changes their standing.
    if (data.isVerified === true && !trader.isVerified) track("provider.verified", { userId: trader.userId, props: { kind: "TRADER" } });
    if (data.isVerified !== undefined && data.isVerified !== trader.isVerified) {
      await this.notifySafely({
        traderId: id,
        type: "SYSTEM_ALERT",
        title: data.isVerified ? "تم توثيق حسابك" : "أُلغي توثيق حسابك",
        message: data.isVerified
          ? "وثّق فريق المنصة حساب شركتك."
          : "ألغى فريق المنصة توثيق حساب شركتك. تواصل مع الدعم لمعرفة التفاصيل.",
        link: "/dashboard/settings",
        metadata: { traderId: id, isVerified: data.isVerified },
      });
    }
    if (data.isActive !== undefined && data.isActive !== trader.isActive) {
      await this.notifySafely({
        traderId: id,
        type: "SYSTEM_ALERT",
        title: data.isActive ? "تم تفعيل حسابك" : "أُوقف حسابك",
        message: data.isActive
          ? "فعّل فريق المنصة حساب شركتك."
          : "أوقف فريق المنصة حساب شركتك مؤقتًا. تواصل مع الدعم لمعرفة التفاصيل.",
        link: "/dashboard/settings",
        metadata: { traderId: id, isActive: data.isActive },
      });
    }

    return updatedTrader;
  }

  async deleteTrader(id: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id },
      include: {
        supplierListings: true,
        _count: {
          select: {
            supplierListings: true,
          },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    // Delete all associated data in a transaction
    await this.prisma.$transaction(async (tx) => {
      // Delete all supplier listings first
      if (trader.supplierListings.length > 0) {
        await tx.supplierListing.deleteMany({
          where: { supplierId: id },
        });
      }

      // Delete all reviews
      await tx.review.deleteMany({
        where: { traderId: id },
      });

      // Delete trader profile
      await tx.traderProfile.delete({ where: { id } });

      // Delete associated user
      await tx.user.delete({ where: { id: trader.userId } });
    });

    return {
      message: "Trader deleted successfully",
      deletedListings: trader.supplierListings.length,
    };
  }
}
