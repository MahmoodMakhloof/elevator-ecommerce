import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SectionsService } from '../sections/sections.service';
import { CalculateShippingCostDto, ShippingItemDto } from './dto/calculate-shipping-cost.dto';
import { Decimal, round2, toDecimal } from '../common/money.util';
import { SHIPPING_CLASS_DEFAULTS } from './shipping-class-defaults';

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
    baseCost: Decimal;
    perKmRate: Decimal;
    perVolumeRate: Decimal;
    perWeightRate: Decimal;
    maxCost: Decimal;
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
      return toDecimal(setting ? parseFloat(setting.value) : defaultValue);
    };

    return {
      baseCost: getSetting('shipping_base_cost', 20),
      perKmRate: getSetting('shipping_per_km_rate', 0.5),
      perVolumeRate: getSetting('shipping_per_volume_rate', 0.01),
      perWeightRate: getSetting('shipping_per_weight_rate', 5),
      maxCost: getSetting('shipping_max_cost', 500),
    };
  }

  async calculateClassShippingCost(dto: CalculateShippingCostDto, selectedClass?: string) {
    const legacy = await this.calculateShippingCost(dto);
    const weight = legacy.breakdown.totalWeight;
    const volume = legacy.breakdown.totalVolume;
    const shippingClass = selectedClass || (weight > 1000 || volume > 4000000 ? 'VERY_LARGE' : weight > 250 || volume > 1000000 ? 'LARGE' : weight > 25 || volume > 100000 ? 'MEDIUM' : 'SMALL');
    const defaults: Record<string, [number, number]> = SHIPPING_CLASS_DEFAULTS;
    if (!defaults[shippingClass]) throw new BadRequestException('Invalid shipping class');
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: 'shipping_class_rates' } });
    let configured: any = {};
    if (setting?.value) {
      try { configured = JSON.parse(setting.value); if (!configured || typeof configured !== 'object' || Array.isArray(configured)) throw new Error('Invalid object'); } catch { throw new BadRequestException('Invalid shipping rates configuration'); }
    }
    const range = configured.governorates?.[dto.destinationSectionId]?.[shippingClass] || configured.defaults?.[shippingClass] || defaults[shippingClass];
    if (!Array.isArray(range) || range.length !== 2 || !range.every((amount) => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) || range[1] < range[0]) throw new BadRequestException('Invalid shipping class range');
    const [minCost, maxCost] = range;
    const fraction = Math.min(1, Math.max(0, legacy.breakdown.distanceKm / 1000));
    return { ...legacy, cost: Math.round(minCost + (maxCost - minCost) * fraction), minCost, maxCost, shippingClass };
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

    if (items.length !== new Set(itemIds).size) {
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
    } else if (!dto.sourceSectionId && dto.destinationSectionId) {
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

    // Calculate cost components
    const baseCost = config.baseCost;
    const distanceKmValue = distanceKm || 0;
    const totalVolumeValue = totalVolume || 0;
    const totalWeightValue = totalWeight || 0;

    const distanceCost = toDecimal(distanceKmValue).times(config.perKmRate);
    const volumeCost = toDecimal(totalVolumeValue / 1000).times(config.perVolumeRate); // Convert cm³ to liters for calculation
    const weightCost = toDecimal(totalWeightValue).times(config.perWeightRate);

    // Total cost (ensure at least baseCost)
    let totalCost = baseCost.plus(distanceCost).plus(volumeCost).plus(weightCost);

    // Ensure cost is never less than baseCost
    if (totalCost.lt(baseCost)) {
      totalCost = baseCost;
    }

    // Apply max cost cap
    totalCost = Decimal.min(totalCost, config.maxCost);

    // Ensure we always return a valid value (never null or NaN)
    const finalCost = totalCost.isNaN() || totalCost.lt(0) ? baseCost : totalCost;

    return {
      cost: round2(finalCost).toNumber(), // Round to 2 decimal places
      breakdown: {
        baseCost: round2(baseCost).toNumber(),
        distanceCost: round2(distanceCost).toNumber(),
        volumeCost: round2(volumeCost).toNumber(),
        weightCost: round2(weightCost).toNumber(),
        distanceKm: Math.round(distanceKm * 100) / 100,
        totalVolume: totalVolume > 0 ? Math.round(totalVolume * 100) / 100 : 0,
        totalWeight: totalWeight > 0 ? Math.round(totalWeight * 100) / 100 : 0,
      },
    };
  }

  /**
   * Who may read an order's / sub-order's shipping cost: ADMIN, the customer
   * who owns the order, or the supplier assigned to it (for an order: to any
   * of its sub-orders). Everyone else — including an unlisted role — gets the
   * same 404 as a missing id, so the endpoint does not confirm existence.
   */
  async assertShippingAccess(
    target: { orderId?: string; subOrderId?: string },
    user: { id: string; role: string } | undefined,
  ): Promise<void> {
    const notFound = () =>
      new NotFoundException(
        target.subOrderId
          ? `SubOrder with ID ${target.subOrderId} not found`
          : `Order with ID ${target.orderId} not found`,
      );
    if (!user?.id) throw notFound();
    if (user.role === 'ADMIN') return;

    const owner = target.subOrderId
      ? await this.prisma.subOrder.findUnique({
          where: { id: target.subOrderId },
          select: { traderId: true, order: { select: { userId: true } } },
        })
      : await this.prisma.order.findUnique({
          where: { id: target.orderId },
          select: { userId: true, subOrders: { select: { traderId: true } } },
        });
    if (!owner) throw notFound();

    if (user.role === 'CUSTOMER') {
      const ownerId = 'order' in owner ? owner.order?.userId : (owner as any).userId;
      if (ownerId === user.id) return;
      throw notFound();
    }
    if (user.role === 'TRADER') {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      const assigned = 'traderId' in owner
        ? [owner.traderId]
        : ((owner as any).subOrders ?? []).map((so: any) => so.traderId);
      if (trader && assigned.includes(trader.id)) return;
    }
    throw notFound();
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

    if (subOrder.status === 'CANCELLED' || subOrder.status === 'REJECTED') return 0;
    // Once the trader chooses a class, keep the invoiced charge stable.
    if (subOrder.shippingClass && subOrder.shippingCost != null) return Number(subOrder.shippingCost);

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

    const result = await this.calculateClassShippingCost({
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
      if (subOrder.status === 'CANCELLED' || subOrder.status === 'REJECTED') continue;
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

    const totalCost = subOrderCosts.reduce(
      (sum, item) => sum + item.cost,
      0
    );

    return {
      totalCost: round2(totalCost).toNumber(),
      subOrderCosts,
    };
  }
}
