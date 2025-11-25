import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";

@Injectable()
export class InternalService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService
  ) {}

  /**
   * Get supplier selection details for an item (internal/admin only)
   * Shows all supplier listings and selection logic
   */
  async getSupplierSelection(itemId: string) {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      include: {
        category: true,
        supplierListings: {
          include: {
            supplier: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!item) {
      throw new NotFoundException("Item not found");
    }

    // Get pricing result to see which supplier was selected
    const pricingResult = await this.pricingEngine.getItemPrice(itemId);

    return {
      item: {
        id: item.id,
        name: item.name,
        category: item.category.name,
      },
      supplierListings: item.supplierListings.map((listing) => ({
        supplierId: listing.supplierId,
        supplierName: listing.supplier.companyName,
        minPrice: listing.minPrice,
        maxPrice: listing.maxPrice,
        stock: listing.stock,
        leadTimeDays: listing.leadTimeDays,
        status: listing.status,
        isSelected: listing.supplierId === pricingResult.selectedSupplierId,
      })),
      selectedSupplier: pricingResult.selectedSupplierId
        ? item.supplierListings.find(
            (l) => l.supplierId === pricingResult.selectedSupplierId
          )
        : null,
      pricing: {
        finalPrice: pricingResult.finalPrice,
        internalSupplierPrice: pricingResult.internalSupplierPrice,
        adminMargin: pricingResult.adminMargin,
      },
    };
  }

  /**
   * Get margin analytics (internal/admin only)
   */
  async getMargins() {
    const orders = await this.prisma.order.findMany({
      where: {
        adminMargin: { not: null },
        traderId: { not: null },
      },
      include: {
        orderItems: true,
      },
    });

    const totalMargin = orders.reduce(
      (sum, order) => sum + (order.adminMargin || 0),
      0
    );

    const averageMargin = orders.length > 0 ? totalMargin / orders.length : 0;

    const marginBySupplier = await this.prisma.order.groupBy({
      by: ["traderId"],
      where: {
        adminMargin: { not: null },
        traderId: { not: null },
      },
      _sum: {
        adminMargin: true,
      },
      _count: {
        id: true,
      },
    });

    return {
      summary: {
        totalOrders: orders.length,
        totalMargin,
        averageMargin,
      },
      bySupplier: marginBySupplier.map((group) => ({
        supplierId: group.traderId,
        totalMargin: group._sum.adminMargin,
        orderCount: group._count.id,
      })),
    };
  }

  /**
   * Get margin details for a specific order (internal/admin only)
   */
  async getOrderMargins(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        orderItems: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        total: order.total,
        client: {
          id: order.user.id,
          name: order.user.name,
          email: order.user.email,
        },
        supplier: order.trader
          ? {
              id: order.trader.id,
              companyName: order.trader.companyName,
              email: order.trader.user.email,
            }
          : null,
        internalSupplierPrice: order.internalSupplierPrice,
        adminMargin: order.adminMargin,
        createdAt: order.createdAt,
      },
      items: order.orderItems.map((item) => ({
        id: item.id,
        itemName: item.item?.name || "Unknown",
        quantity: item.quantity,
        price: item.price,
        subtotal: item.subtotal,
        internalSupplierPrice: item.internalSupplierPrice,
        adminMargin: item.adminMargin,
      })),
    };
  }
}
