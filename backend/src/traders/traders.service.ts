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

  async updateMyProfile(userId: string, data: {
    companyName?: string;
    description?: string;
    descriptionAr?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
    phone?: string;
    logo?: string;
  }) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    const updateData: any = {};
    if (data.companyName !== undefined) updateData.companyName = data.companyName;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.descriptionAr !== undefined) updateData.descriptionAr = data.descriptionAr;
    if (data.commercialRecord !== undefined) updateData.commercialRecord = data.commercialRecord;
    if (data.taxId !== undefined) updateData.taxId = data.taxId;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.governorate !== undefined) updateData.governorate = data.governorate;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.logo !== undefined) updateData.logo = data.logo;

    // Update trader profile
    const updatedTrader = await this.prisma.traderProfile.update({
      where: { userId },
      data: updateData,
      include: {
        user: true,
      },
    });

    // Update user phone if provided
    if (data.phone) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { phone: data.phone },
      });
    }

    return updatedTrader;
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
