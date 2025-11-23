import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BOMCategory, Product } from '@prisma/client';

@Injectable()
export class MatchingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Match products to a single BOM item and return sorted candidates with score.
   */
  async matchProductsToBomItem(bomItemId: string) {
    const bomItem = await this.prisma.billOfMaterialItem.findUnique({
      where: { id: bomItemId },
    });
    if (!bomItem) return [];

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        stock: { gt: 0 },
        category: {
          // rely on category name/slug to group logical categories if needed
        },
      },
      include: {
        trader: true,
      },
    });

    const candidates = products.map((product) => {
      const score = this.calculateScore(bomItem, product);
      return { product, score };
    });

    return candidates
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
  }

  private calculateScore(
    bomItem: { category: BOMCategory; quantity: number; requiredAttributes: any },
    product: Product,
  ): number {
    let score = 0;
    const attrs: any = product.attributes || {};
    const req: any = bomItem.requiredAttributes || {};

    // Category match — assume we map BOMCategory to product.category string
    if (attrs.category === bomItem.category || product.categoryId) {
      score += 40;
    }

    // Origin preference
    if (req.originPreference && attrs.origin === req.originPreference) {
      score += 20;
    }

    // Stock availability
    if (product.stock >= bomItem.quantity) {
      score += 20;
    }

    // Lead time
    if (product.leadTimeDays <= 14) {
      score += 10;
    }

    // Other attributes (capacity, speed, type, features)
    if (req.capacityKg && attrs.capacityKg && attrs.capacityKg >= req.capacityKg) {
      score += 10;
    }
    if (req.speedMps && attrs.speedMps && attrs.speedMps >= req.speedMps) {
      score += 10;
    }
    if (req.controlType && attrs.controlType === req.controlType) {
      score += 10;
    }

    return score;
  }
}


