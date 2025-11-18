import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class TradersService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.traderProfile.findMany({
      where: { isActive: true },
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
            products: true,
          },
        },
      },
    });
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
        products: {
          where: { isActive: true },
          include: {
            images: {
              take: 1,
            },
            category: true,
          },
          take: 20,
        },
        _count: {
          select: {
            products: true,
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
        products: {
          where: { isActive: true },
          include: {
            images: {
              take: 1,
            },
            category: true,
          },
        },
        _count: {
          select: {
            products: true,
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
        user: true,
        _count: {
          select: {
            products: true,
          },
        },
      },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    return trader;
  }

  async getTraderAnalytics(traderId: string) {
    const salesByDay = await this.prisma.order.groupBy({
      by: ["createdAt"],
      where: { traderId, paymentStatus: "PAID" },
      _sum: { total: true },
    });

    const topProducts = await this.prisma.orderItem.groupBy({
      by: ["productId"],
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
      topProducts,
      completedOrders,
    };
  }
}
