import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BOMCategory, Item } from "@prisma/client";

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
        category: true,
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

    // Category match
    if (item.categoryId) {
      score += 40;
    }

    // Origin preference
    if (req.originPreference && specs.origin === req.originPreference) {
      score += 20;
    }

    // Stock availability - check if any supplier has enough stock
    const totalStock = item.supplierListings.reduce(
      (sum, listing) => sum + listing.stock,
      0
    );
    if (totalStock >= bomItem.quantity) {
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
}
