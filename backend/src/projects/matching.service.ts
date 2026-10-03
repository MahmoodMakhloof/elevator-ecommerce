import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BillOfMaterialItem } from "@prisma/client";
import { ELIGIBLE_LISTING_WHERE, lineCandidates } from "./bom/availability";

@Injectable()
export class MatchingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Candidate catalogue items for one BOM line, in the line's candidate order
   * (pattern alternatives, or the customer's pinned item). Only items with an
   * eligible in-stock listing are returned. Score = 100 - rank, kept for the
   * existing { item, score } consumers.
   */
  async matchItemsToBomItem(bomItemId: string) {
    const bomItem = await this.prisma.billOfMaterialItem.findUnique({
      where: { id: bomItemId },
    });
    if (!bomItem) return [];

    const candidates = lineCandidates(bomItem as any);
    if (!candidates.length) return [];

    const items = await this.prisma.item.findMany({
      where: {
        id: { in: candidates },
        isActive: true,
        supplierListings: { some: { ...ELIGIBLE_LISTING_WHERE, stock: { gt: 0 } } },
      },
      include: {
        category: { include: { parent: true } },
        supplierListings: {
          where: { ...ELIGIBLE_LISTING_WHERE, stock: { gt: 0 } },
          include: { supplier: true },
        },
      },
    });

    const rank = new Map(candidates.map((id, i) => [id, i]));
    return items
      .map((item) => ({ item, score: 100 - (rank.get(item.id) ?? 99) }))
      .sort((a, b) => b.score - a.score);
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
