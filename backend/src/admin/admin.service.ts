import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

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

    const orders = await this.prisma.order.findMany({
      where: { createdAt: { gte: since }, paymentStatus: "PAID" },
      include: { orderItems: true },
    });

    const salesByDay: Record<string, number> = {};
    orders.forEach((o) => {
      const day = o.createdAt.toISOString().slice(0, 10);
      salesByDay[day] = (salesByDay[day] || 0) + (o.total || 0);
    });

    // Top items by revenue
    const items = await this.prisma.orderItem.groupBy({
      by: ["itemId"],
      where: {
        itemId: { not: null },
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

    return { salesByDay, topItems };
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
   */
  async updateSystemSettings(
    settings: Array<{ key: string; value: string }>,
    adminUserId: string
  ) {
    const updates = settings.map((setting) =>
      this.prisma.systemSetting.update({
        where: { key: setting.key },
        data: {
          value: setting.value,
          updatedBy: adminUserId,
          updatedAt: new Date(),
        },
      })
    );

    await Promise.all(updates);

    return this.getSystemSettings();
  }
}
