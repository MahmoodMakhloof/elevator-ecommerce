import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  async getStats() {
    const [users, traders, products, orders] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.traderProfile.count({ where: { isActive: true } }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.order.count(),
    ]);

    return {
      users,
      traders,
      products,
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

    // Top products by revenue
    const items = await this.prisma.orderItem.groupBy({
      by: ["productId"],
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 10,
    });

    const topProducts = await Promise.all(
      items.map(async (it) => {
        const product = await this.prisma.product.findUnique({
          where: { id: it.productId },
        });
        return {
          productId: it.productId,
          revenue: it._sum?.subtotal || 0,
          product,
        };
      })
    );

    return { salesByDay, topProducts };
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
}
