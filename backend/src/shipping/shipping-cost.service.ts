import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SectionsService } from '../sections/sections.service';
import { CalculateShippingCostDto, ShippingItemDto } from './dto/calculate-shipping-cost.dto';

@Injectable()
export class ShippingCostService {
  constructor(
    private prisma: PrismaService,
    private sectionsService: SectionsService
  ) {}

  /**
   * Get shipping cost configuration from system settings
   */
  private async getShippingConfig(): Promise<{
    baseCost: number;
    perKmRate: number;
    perVolumeRate: number;
    perWeightRate: number;
    maxCost: number;
  }> {
    const settings = await this.prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            'shipping_base_cost',
            'shipping_per_km_rate',
            'shipping_per_volume_rate',
            'shipping_per_weight_rate',
            'shipping_max_cost',
          ],
        },
      },
    });

    const getSetting = (key: string, defaultValue: number) => {
      const setting = settings.find((s) => s.key === key);
      return setting ? parseFloat(setting.value) : defaultValue;
    };

    return {
      baseCost: getSetting('shipping_base_cost', 20),
      perKmRate: getSetting('shipping_per_km_rate', 0.5),
      perVolumeRate: getSetting('shipping_per_volume_rate', 0.01),
      perWeightRate: getSetting('shipping_per_weight_rate', 5),
      maxCost: getSetting('shipping_max_cost', 500),
    };
  }

  /**
   * Calculate total volume in cubic cm from items
   */
  private calculateTotalVolume(items: Array<{ itemId: string; quantity: number }>, itemData: Map<string, { length?: number; width?: number; height?: number }>): number {
    let totalVolume = 0;

    for (const item of items) {
      const itemInfo = itemData.get(item.itemId);
      if (!itemInfo) continue;

      const { length, width, height } = itemInfo;
      if (length && width && height) {
        const itemVolume = length * width * height; // cubic cm
        totalVolume += itemVolume * item.quantity;
      }
    }

    return totalVolume;
  }

  /**
   * Calculate total weight in kg from items
   */
  private calculateTotalWeight(items: Array<{ itemId: string; quantity: number }>, itemData: Map<string, { weight?: number }>): number {
    let totalWeight = 0;

    for (const item of items) {
      const itemInfo = itemData.get(item.itemId);
      if (!itemInfo || !itemInfo.weight) continue;

      totalWeight += itemInfo.weight * item.quantity;
    }

    return totalWeight;
  }

  /**
   * Calculate shipping cost for a suborder or order
   */
  async calculateShippingCost(dto: CalculateShippingCostDto): Promise<{
    cost: number;
    breakdown: {
      baseCost: number;
      distanceCost: number;
      volumeCost: number;
      weightCost: number;
      distanceKm: number;
      totalVolume: number;
      totalWeight: number;
    };
  }> {
    // Get items data (dimensions and weight)
    const itemIds = dto.items.map((item) => item.itemId);
    const items = await this.prisma.item.findMany({
      where: { id: { in: itemIds } },
      select: {
        id: true,
        length: true,
        width: true,
        height: true,
        weight: true,
      },
    });

    if (items.length !== itemIds.length) {
      throw new NotFoundException('One or more items not found');
    }

    const itemDataMap = new Map(
      items.map((item) => [
        item.id,
        {
          length: item.length,
          width: item.width,
          height: item.height,
          weight: item.weight,
        },
      ])
    );

    // Calculate volume and weight
    const totalVolume = this.calculateTotalVolume(dto.items, itemDataMap);
    const totalWeight = this.calculateTotalWeight(dto.items, itemDataMap);

    // Get distance (if source section is provided)
    let distanceKm = 0;
    if (dto.sourceSectionId && dto.sourceSectionId !== dto.destinationSectionId) {
      distanceKm = await this.sectionsService.getDistance(
        dto.sourceSectionId,
        dto.destinationSectionId
      );
    }

    // Get shipping configuration
    const config = await this.getShippingConfig();

    // Calculate cost components
    const baseCost = config.baseCost;
    const distanceCost = distanceKm * config.perKmRate;
    const volumeCost = (totalVolume / 1000) * config.perVolumeRate; // Convert cm³ to liters for calculation
    const weightCost = totalWeight * config.perWeightRate;

    // Total cost
    let totalCost = baseCost + distanceCost + volumeCost + weightCost;

    // Apply max cost cap
    totalCost = Math.min(totalCost, config.maxCost);

    return {
      cost: Math.round(totalCost * 100) / 100, // Round to 2 decimal places
      breakdown: {
        baseCost: Math.round(baseCost * 100) / 100,
        distanceCost: Math.round(distanceCost * 100) / 100,
        volumeCost: Math.round(volumeCost * 100) / 100,
        weightCost: Math.round(weightCost * 100) / 100,
        distanceKm: Math.round(distanceKm * 100) / 100,
        totalVolume: Math.round(totalVolume * 100) / 100,
        totalWeight: Math.round(totalWeight * 100) / 100,
      },
    };
  }

  /**
   * Calculate shipping cost for a suborder based on its items and sections
   */
  async calculateSubOrderShippingCost(
    subOrderId: string,
    sourceSectionId?: string,
    destinationSectionId?: string
  ): Promise<number> {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: true,
              },
            },
          },
        },
        order: {
          select: {
            destinationSectionId: true,
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException(`SubOrder with ID ${subOrderId} not found`);
    }

    // Use provided sections or fall back to order's destination section
    const finalDestinationSectionId = destinationSectionId || subOrder.order.destinationSectionId;
    const finalSourceSectionId = sourceSectionId || subOrder.sourceSectionId;

    if (!finalDestinationSectionId) {
      return 0; // No destination section, no shipping cost
    }

    // Prepare items for calculation
    const items: ShippingItemDto[] = subOrder.subOrderItems.map((subOrderItem) => ({
      itemId: subOrderItem.orderItem.itemId!,
      quantity: subOrderItem.orderItem.quantity,
    }));

    const result = await this.calculateShippingCost({
      items,
      destinationSectionId: finalDestinationSectionId,
      sourceSectionId: finalSourceSectionId,
    });

    return result.cost;
  }

  /**
   * Calculate total shipping cost for an order (sum of all suborders)
   */
  async calculateOrderShippingCost(orderId: string): Promise<{
    totalCost: number;
    subOrderCosts: Array<{ subOrderId: string; cost: number }>;
  }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        subOrders: {
          include: {
            trader: {
              include: {
                sections: {
                  include: {
                    section: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    const subOrderCosts = [];

    for (const subOrder of order.subOrders) {
      // Determine source section (trader's first section, or null if no trader assigned)
      const sourceSectionId = subOrder.trader?.sections?.[0]?.sectionId || subOrder.sourceSectionId || undefined;

      const cost = await this.calculateSubOrderShippingCost(
        subOrder.id,
        sourceSectionId,
        order.destinationSectionId || undefined
      );

      subOrderCosts.push({
        subOrderId: subOrder.id,
        cost,
      });
    }

    const totalCost = subOrderCosts.reduce((sum, item) => sum + item.cost, 0);

    return {
      totalCost: Math.round(totalCost * 100) / 100,
      subOrderCosts,
    };
  }
}
