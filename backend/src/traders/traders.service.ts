import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { OrderStatus } from "@prisma/client";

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
            supplierListings: true,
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
        user: true,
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

  async updateMyProfile(
    userId: string,
    data: {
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
    }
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
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.logo !== undefined) updateData.logo = data.logo;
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

  async getMyAnalytics(userId: string) {
    // Get trader profile
    const trader = await this.getMyProfile(userId);

    // Get all supplier listings for this trader
    const listings = await this.prisma.supplierListing.findMany({
      where: { supplierId: trader.id },
      select: { id: true, itemId: true, status: true },
    });

    const listingIds = listings.map((l) => l.id);
    const activeListings = listings.filter((l) => l.status === "ACTIVE");

    // Get orders containing items from this trader's listings
    // We need to find OrderItems where the item was sourced from this trader's listing
    const orders = await this.prisma.order.findMany({
      where: {
        orderItems: {
          some: {
            itemId: { in: listings.map((l) => l.itemId) },
          },
        },
      },
      include: {
        orderItems: {
          where: {
            itemId: { in: listings.map((l) => l.itemId) },
          },
          include: {
            item: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Calculate revenue from delivered orders
    const deliveredOrders = orders.filter(
      (o) => o.status === OrderStatus.DELIVERED
    );

    const totalRevenue = deliveredOrders.reduce((sum, order) => {
      const traderItemsTotal = order.orderItems.reduce((itemSum, item) => {
        return itemSum + (item.subtotal || item.price * item.quantity);
      }, 0);
      return sum + traderItemsTotal;
    }, 0);

    // Calculate top items
    const itemSales: Record<
      string,
      { name: string; quantity: number; revenue: number }
    > = {};

    deliveredOrders.forEach((order) => {
      order.orderItems.forEach((item) => {
        if (item.item) {
          const itemId = item.item.id;
          if (!itemSales[itemId]) {
            itemSales[itemId] = {
              name: item.item.name,
              quantity: 0,
              revenue: 0,
            };
          }
          itemSales[itemId].quantity += item.quantity;
          itemSales[itemId].revenue +=
            item.subtotal || item.price * item.quantity;
        }
      });
    });

    const topItems = Object.entries(itemSales)
      .map(([itemId, data]) => ({
        itemId,
        item: { name: data.name },
        quantity: data.quantity,
        revenue: data.revenue,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Recent orders
    const recentOrders = deliveredOrders.slice(0, 10).map((o) => ({
      id: o.id,
      total: o.orderItems.reduce(
        (sum, item) => sum + (item.subtotal || item.price * item.quantity),
        0
      ),
      createdAt: o.createdAt,
    }));

    return {
      totalRevenue,
      totalOrders: orders.length,
      completedOrders: deliveredOrders.length,
      totalListings: listings.length,
      activeListings: activeListings.length,
      recentOrders,
      topItems,
    };
  }

  // Admin-only methods
  async findAllAdmin() {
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
      phone?: string;
      logo?: string;
      isActive?: boolean;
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
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.logo !== undefined) updateData.logo = data.logo;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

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

    // Update user phone if provided
    if (data.phone) {
      await this.prisma.user.update({
        where: { id: trader.userId },
        data: { phone: data.phone },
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
