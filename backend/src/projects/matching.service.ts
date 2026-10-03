import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BOMCategory, Item, BillOfMaterialItem } from "@prisma/client";

/**
 * Maps each BOM category to the catalog category slugs it may be fulfilled
 * from (seeded slugs; children of these categories also match via parent).
 */
const BOM_CATEGORY_SLUGS: Record<BOMCategory, string[]> = {
  DOOR: ["doors"],
  MACHINE: ["motors"],
  CONTROLLER: ["control-panels"],
  RAIL: ["rails"],
  CABLE: ["cables"],
  ACCESSORY: ["accessories", "safety-equipment"],
  SAFETY: ["safety-equipment"],
  ELECTRICAL: ["electrical-components"],
  CABIN_FIXTURES: ["cabin-fixtures"],
};

@Injectable()
export class MatchingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Match items to a single BOM item and return sorted candidates with score.
   */
  async matchItemsToBomItem(bomItemId: string) {
    const bomItem = await this.prisma.billOfMaterialItem.findUnique({
      where: { id: bomItemId },
    });
    if (!bomItem) return [];

    const items = await this.prisma.item.findMany({
      where: {
        supplierListings: {
          some: {
            status: "ACTIVE",
            stock: { gt: 0 },
          },
        },
      },
      include: {
        category: { include: { parent: true } },
        supplierListings: {
          where: {
            status: "ACTIVE",
            stock: { gt: 0 },
          },
          include: {
            supplier: true,
          },
        },
      },
    });

    const candidates = items.map((item) => {
      const score = this.calculateScore(bomItem, item);
      return { item, score };
    });

    return candidates
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
  }

  private calculateScore(
    bomItem: {
      category: BOMCategory;
      quantity: number;
      requiredAttributes: any;
    },
    item: Item & { supplierListings: any[] }
  ): number {
    let score = 0;
    const specs: any = item.specifications || {};
    const req: any = bomItem.requiredAttributes || {};

    // Category match — the item's category (or its parent, for
    // sub-categories like geared-motors) must map to the BOM category.
    const category: any = (item as any).category;
    const matchingSlugs = BOM_CATEGORY_SLUGS[bomItem.category] ?? [];
    if (
      category &&
      (matchingSlugs.includes(category.slug) ||
        (category.parent && matchingSlugs.includes(category.parent.slug)))
    ) {
      score += 40;
    }

    // Origin preference
    if (req.originPreference && specs.origin === req.originPreference) {
      score += 20;
    }

    // Stock availability — a single order line goes to one supplier, so a
    // single listing must cover the quantity; stock summed across suppliers
    // is not fulfillable.
    if (item.supplierListings.some((l) => l.stock >= bomItem.quantity)) {
      score += 20;
    }

    // Lead time - use minimum lead time among suppliers
    const minLeadTime = Math.min(
      ...item.supplierListings.map((l) => l.leadTimeDays)
    );
    if (minLeadTime <= 14) {
      score += 10;
    }

    // Other attributes (capacity, speed, type, features)
    if (
      req.capacityKg &&
      specs.capacityKg &&
      specs.capacityKg >= req.capacityKg
    ) {
      score += 10;
    }
    if (req.speedMps && specs.speedMps && specs.speedMps >= req.speedMps) {
      score += 10;
    }
    if (req.controlType && specs.controlType === req.controlType) {
      score += 10;
    }

    return score;
  }

  /**
   * Check if a trader has all required BOM items with sufficient stock
   */
  async checkTraderHasAllItems(
    traderId: string,
    bomItems: BillOfMaterialItem[]
  ): Promise<boolean> {
    if (!bomItems || bomItems.length === 0) {
      return false;
    }

    for (const bomItem of bomItems) {
      // Check if this trader has a listing for an item that matches this BOM item
      // For now, we check if the BOM item has a pre-selected itemId
      // or we need to find matching items
      let hasItem = false;

      if (bomItem.itemId) {
        // Check if trader has listing for this specific item with sufficient stock
        const listing = await this.prisma.supplierListing.findFirst({
          where: {
            itemId: bomItem.itemId,
            supplierId: traderId,
            status: "ACTIVE",
            stock: { gte: bomItem.quantity },
          },
        });
        hasItem = !!listing;
      } else {
        // Find items that match the BOM item requirements
        const matchingItems = await this.matchItemsToBomItem(bomItem.id);
        const traderHasMatchingItem = matchingItems.some((candidate) => {
          const listing = candidate.item.supplierListings.find(
            (l) => l.supplierId === traderId && l.stock >= bomItem.quantity
          );
          return !!listing;
        });
        hasItem = traderHasMatchingItem;
      }

      if (!hasItem) {
        return false;
      }
    }

    return true;
  }

  /**
   * Check which traders have a specific BOM item available
   */
  async checkItemAvailabilityAcrossTraders(
    bomItem: BillOfMaterialItem
  ): Promise<string[]> {
    const availableTraderIds: string[] = [];

    if (bomItem.itemId) {
      // Check traders with listings for this specific item
      const listings = await this.prisma.supplierListing.findMany({
        where: {
          itemId: bomItem.itemId,
          status: "ACTIVE",
          stock: { gte: bomItem.quantity },
        },
        select: {
          supplierId: true,
        },
      });
      availableTraderIds.push(...listings.map((l) => l.supplierId));
    } else {
      // Find matching items and check which traders have them
      const candidates = await this.matchItemsToBomItem(bomItem.id);
      const traderSet = new Set<string>();

      for (const candidate of candidates) {
        for (const listing of candidate.item.supplierListings) {
          if (listing.stock >= bomItem.quantity && listing.status === "ACTIVE") {
            traderSet.add(listing.supplierId);
          }
        }
      }

      availableTraderIds.push(...Array.from(traderSet));
    }

    return availableTraderIds;
  }
}
