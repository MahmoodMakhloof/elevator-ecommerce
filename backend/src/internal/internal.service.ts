import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { round2, toDecimal } from "../common/money.util";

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
            // Company name is enough for the selection view — do not expose
            // supplier account emails.
            supplier: {
              select: { id: true, companyName: true },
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
        supplierPrice: listing.supplierPrice,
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
    // Aggregate in the database — loading every historical order (plus items)
    // into memory does not scale.
    const marginAggregate = await this.prisma.order.aggregate({
      where: {
        adminMargin: { not: null },
        traderId: { not: null },
      },
      _sum: { adminMargin: true },
      _count: { id: true },
    });

    const orderCount = marginAggregate._count.id;
    const totalMargin = round2(toDecimal(marginAggregate._sum.adminMargin ?? 0));

    const averageMargin = orderCount > 0
      ? round2(totalMargin.div(orderCount))
      : toDecimal(0);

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
        totalOrders: orderCount,
        totalMargin: totalMargin.toNumber(),
        averageMargin: averageMargin.toNumber(),
      },
      bySupplier: marginBySupplier.map((group) => ({
        supplierId: group.traderId,
        totalMargin: toDecimal(group._sum.adminMargin ?? 0).toNumber(),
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
          select: { id: true, companyName: true },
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
