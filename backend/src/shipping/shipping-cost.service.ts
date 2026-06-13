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
   * Convert degrees to radians
   */
  private degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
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
   * Resolve the requested items to their total volume (cm³) and weight (kg),
   * scaled by quantity. Throws if any item id cannot be resolved.
   */
  private async resolveItemTotals(
    items: Array<{ itemId: string; quantity: number }>
  ): Promise<{ totalVolume: number; totalWeight: number }> {
    const itemIds = items.map((item) => item.itemId);
    const dbItems = await this.prisma.item.findMany({
      where: { id: { in: itemIds } },
      select: { id: true, length: true, width: true, height: true, weight: true },
    });

    if (dbItems.length !== itemIds.length) {
      throw new NotFoundException('One or more items not found');
    }

    const itemDataMap = new Map(
      dbItems.map((item) => [
        item.id,
        { length: item.length, width: item.width, height: item.height, weight: item.weight },
      ])
    );

    return {
      totalVolume: this.calculateTotalVolume(items, itemDataMap) || 0,
      totalWeight: this.calculateTotalWeight(items, itemDataMap) || 0,
    };
  }

  /**
   * Single source of truth for the cost formula:
   * base + distance + volume + weight, floored at base and capped at maxCost.
   */
  private composeCost(
    distanceKm: number,
    totalVolume: number,
    totalWeight: number,
    config: { baseCost: number; perKmRate: number; perVolumeRate: number; perWeightRate: number; maxCost: number }
  ): number {
    const baseCost = config.baseCost || 0;
    const distanceCost = (distanceKm || 0) * (config.perKmRate || 0);
    const volumeCost = ((totalVolume || 0) / 1000) * (config.perVolumeRate || 0);
    const weightCost = (totalWeight || 0) * (config.perWeightRate || 0);

    let totalCost = baseCost + distanceCost + volumeCost + weightCost;
    if (totalCost < baseCost) totalCost = baseCost;
    totalCost = Math.min(totalCost, config.maxCost || 500);

    const finalCost = isNaN(totalCost) || totalCost < 0 ? baseCost : totalCost;
    return Math.round(finalCost * 100) / 100;
  }

  /**
   * Haversine great-circle distance (km) between two lat/lon points.
   */
  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.degreesToRadians(lat2 - lat1);
    const dLon = this.degreesToRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.degreesToRadians(lat1)) *
        Math.cos(this.degreesToRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Distances (km) from every OTHER active section (potential supplier origin)
   * to the destination. Empty when the destination has no coordinates or is the
   * only active section.
   */
  private async activeSectionDistances(destinationSectionId: string): Promise<number[]> {
    const destination = await this.prisma.section.findUnique({
      where: { id: destinationSectionId },
      select: { latitude: true, longitude: true },
    });
    if (!destination?.latitude || !destination?.longitude) return [];

    const sections = await this.prisma.section.findMany({
      where: {
        isActive: true,
        id: { not: destinationSectionId },
        latitude: { not: null },
        longitude: { not: null },
      },
      select: { latitude: true, longitude: true },
    });

    return sections
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((s) => this.haversineKm(s.latitude!, s.longitude!, destination.latitude!, destination.longitude!));
  }

  /**
   * Checkout-time estimate as a BAND: the real shipping cost depends on which
   * supplier (origin) is assigned, so we show the customer "from X to Y" — the
   * cost at the nearest active section (min) and the farthest (max). Falls back
   * to a single value (min === max) when there are no other active sections.
   */
  async calculateShippingCostRange(dto: CalculateShippingCostDto): Promise<{
    min: number;
    max: number;
    average: number;
  }> {
    const { totalVolume, totalWeight } = await this.resolveItemTotals(dto.items);
    const config = await this.getShippingConfig();

    let distances: number[] = [];
    if (dto.destinationSectionId) {
      try {
        distances = await this.activeSectionDistances(dto.destinationSectionId);
      } catch (error) {
        distances = [];
      }
    }

    if (distances.length === 0) {
      const flat = this.composeCost(0, totalVolume, totalWeight, config);
      return { min: flat, max: flat, average: flat };
    }

    const minDistance = Math.min(...distances);
    const maxDistance = Math.max(...distances);
    const avgDistance = distances.reduce((sum, d) => sum + d, 0) / distances.length;

    return {
      min: this.composeCost(minDistance, totalVolume, totalWeight, config),
      max: this.composeCost(maxDistance, totalVolume, totalWeight, config),
      average: this.composeCost(avgDistance, totalVolume, totalWeight, config),
    };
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

    // Calculate volume and weight (ensure they're always numbers, never null/undefined)
    const totalVolume = this.calculateTotalVolume(dto.items, itemDataMap) || 0;
    const totalWeight = this.calculateTotalWeight(dto.items, itemDataMap) || 0;

    // Get distance (if source section is provided, otherwise estimate based on destination)
    let distanceKm = 0;
    if (dto.sourceSectionId && dto.sourceSectionId !== dto.destinationSectionId) {
      try {
        distanceKm = await this.sectionsService.getDistance(
          dto.sourceSectionId,
          dto.destinationSectionId
        ) || 0;
      } catch (error) {
        // If distance calculation fails, use 0
        distanceKm = 0;
      }
    } else if (dto.destinationSectionId) {
      // If no source section (e.g., in checkout before trader assignment),
      // estimate distance using average distance from all active sections to destination
      // This provides a reasonable shipping cost estimate
      try {
        const destinationSection = await this.prisma.section.findUnique({
          where: { id: dto.destinationSectionId },
          select: { latitude: true, longitude: true },
        });

        if (destinationSection?.latitude && destinationSection?.longitude) {
          // Get all active sections (excluding destination)
          const allSections = await this.prisma.section.findMany({
            where: {
              isActive: true,
              id: { not: dto.destinationSectionId },
              latitude: { not: null },
              longitude: { not: null },
            },
            select: { latitude: true, longitude: true },
          });

          if (allSections.length > 0) {
            // Calculate average distance from all sections to destination
            let totalDistance = 0;
            let count = 0;

            // Use Haversine formula to calculate distance
            const calculateHaversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
              const R = 6371; // Earth's radius in km
              const dLat = this.degreesToRadians(lat2 - lat1);
              const dLon = this.degreesToRadians(lon2 - lon1);
              const a =
                Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(this.degreesToRadians(lat1)) *
                  Math.cos(this.degreesToRadians(lat2)) *
                  Math.sin(dLon / 2) *
                  Math.sin(dLon / 2);
              const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
              return R * c;
            };

            for (const section of allSections) {
              if (section.latitude && section.longitude) {
                const dist = calculateHaversineDistance(
                  section.latitude,
                  section.longitude,
                  destinationSection.latitude!,
                  destinationSection.longitude!
                );
                totalDistance += dist;
                count++;
              }
            }

            if (count > 0) {
              distanceKm = totalDistance / count;
            }
          }
        }
      } catch (error) {
        // If estimation fails, use a default average distance (e.g., 150 km for Egypt)
        // This is roughly the average distance between governorates in Egypt
        distanceKm = 150;
      }
    }

    // Get shipping configuration
    const config = await this.getShippingConfig();

    // Calculate cost components (ensure they're numbers)
    const baseCost = config.baseCost || 0;
    const distanceKmValue = distanceKm || 0;
    const totalVolumeValue = totalVolume || 0;
    const totalWeightValue = totalWeight || 0;
    
    const distanceCost = distanceKmValue * (config.perKmRate || 0);
    const volumeCost = (totalVolumeValue / 1000) * (config.perVolumeRate || 0); // Convert cm³ to liters for calculation
    const weightCost = totalWeightValue * (config.perWeightRate || 0);

    // Total cost (ensure at least baseCost)
    let totalCost = baseCost + distanceCost + volumeCost + weightCost;
    
    // Ensure cost is never less than baseCost
    if (totalCost < baseCost) {
      totalCost = baseCost;
    }

    // Apply max cost cap
    totalCost = Math.min(totalCost, config.maxCost || 500);

    // Ensure we always return a valid number (never null or NaN)
    const finalCost = isNaN(totalCost) || totalCost < 0 ? baseCost : totalCost;

    return {
      cost: Math.round(finalCost * 100) / 100, // Round to 2 decimal places
      breakdown: {
        baseCost: Math.round(baseCost * 100) / 100,
        distanceCost: Math.round(distanceCost * 100) / 100,
        volumeCost: Math.round(volumeCost * 100) / 100,
        weightCost: Math.round(weightCost * 100) / 100,
        distanceKm: Math.round(distanceKm * 100) / 100,
        totalVolume: totalVolume > 0 ? Math.round(totalVolume * 100) / 100 : 0,
        totalWeight: totalWeight > 0 ? Math.round(totalWeight * 100) / 100 : 0,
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
