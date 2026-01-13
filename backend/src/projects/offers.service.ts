import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MatchingService } from "./matching.service";

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService
  ) {}

  async generateOffers(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { bomItems: true },
    });
    if (!project) {
      throw new NotFoundException("Project not found");
    }

    const bomItems = project.bomItems;
    if (!bomItems.length) {
      return [];
    }

    // Group best matches by supplier
    const supplierMap = new Map<
      string,
      {
        items: {
          bomItemId: string;
          itemId: string | null;
          matchedScore: number;
          quantity: number;
          unitPrice: number;
          totalPrice: number;
          leadTimeDays: number;
        }[];
      }
    >();

    for (const bomItem of bomItems) {
      const candidates = await this.matchingService.matchItemsToBomItem(
        bomItem.id
      );
      if (!candidates.length) continue;

      // Take top candidate per supplier for this BOM item
      for (const { item, score } of candidates) {
        // Get the best supplier listing for this item
        const bestListing = item.supplierListings
          .filter((l) => l.stock >= bomItem.quantity)
          .sort((a, b) => a.supplierPrice - b.supplierPrice)[0];

        if (!bestListing) continue;

        const supplierId = bestListing.supplierId;
        const existing = supplierMap.get(supplierId) || { items: [] };

        // Ensure only one item per BOM per supplier (keep best score)
        const existingIndex = existing.items.findIndex(
          (i) => i.bomItemId === bomItem.id
        );
        const candidateItem = {
          bomItemId: bomItem.id,
          itemId: item.id,
          matchedScore: score,
          quantity: bomItem.quantity,
          unitPrice: bestListing.supplierPrice,
          totalPrice: bestListing.supplierPrice * bomItem.quantity,
          leadTimeDays: bestListing.leadTimeDays,
        };

        if (existingIndex === -1) {
          existing.items.push(candidateItem);
        } else if (existing.items[existingIndex].matchedScore < score) {
          existing.items[existingIndex] = candidateItem;
        }

        supplierMap.set(supplierId, existing);
      }
    }

    const offersData: {
      supplierId: string;
      totalPrice: number;
      coverageRatio: number;
      availabilityScore: number;
      deliveryEstimateDays: number;
      items: {
        bomItemId: string;
        itemId: string | null;
        matchedScore: number;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }[];
    }[] = [];

    for (const [supplierId, { items }] of supplierMap.entries()) {
      const totalMatched = items.length;
      const totalBom = bomItems.length;
      const coverageRatio = totalBom > 0 ? totalMatched / totalBom : 0;
      const totalPrice = items.reduce((sum, i) => sum + i.totalPrice, 0);
      const maxLeadTime = items.reduce(
        (max, i) => Math.max(max, i.leadTimeDays),
        0
      );
      const availabilityScore = coverageRatio * 100;

      offersData.push({
        supplierId,
        totalPrice,
        coverageRatio,
        availabilityScore,
        deliveryEstimateDays: maxLeadTime,
        items,
      });
    }

    // Rank offers: higher coverage, then lower price, then lower delivery time
    offersData.sort((a, b) => {
      if (b.coverageRatio !== a.coverageRatio) {
        return b.coverageRatio - a.coverageRatio;
      }
      if (a.totalPrice !== b.totalPrice) {
        return a.totalPrice - b.totalPrice;
      }
      return a.deliveryEstimateDays - b.deliveryEstimateDays;
    });

    // Clear old offers for this project
    await this.prisma.supplierOffer.deleteMany({
      where: { projectId },
    });

    const createdOffers = [];

    for (let index = 0; index < offersData.length; index++) {
      const offer = offersData[index];
      const created = await this.prisma.supplierOffer.create({
        data: {
          projectId,
          supplierId: offer.supplierId,
          totalPrice: offer.totalPrice,
          currency: "EGP",
          availabilityScore: offer.availabilityScore,
          coverageRatio: offer.coverageRatio,
          deliveryEstimateDays: offer.deliveryEstimateDays,
          rank: index + 1,
        },
      });

      const offerItemsData = offer.items.map((item) => ({
        offerId: created.id,
        bomItemId: item.bomItemId,
        itemId: item.itemId,
        matchedScore: item.matchedScore,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
      }));

      await this.prisma.supplierOfferItem.createMany({
        data: offerItemsData,
      });

      createdOffers.push(created);
    }

    // Return offers with details
    return this.prisma.supplierOffer.findMany({
      where: { projectId },
      orderBy: { rank: "asc" },
      include: {
        supplier: true,
        items: {
          include: {
            item: true,
            bomItem: true,
          },
        },
      },
    });
  }

  async getOffers(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    if (!project) {
      throw new NotFoundException("Project not found");
    }

    return this.prisma.supplierOffer.findMany({
      where: { projectId },
      orderBy: { rank: "asc" },
      include: {
        supplier: true,
        items: {
          include: {
            item: true,
            bomItem: true,
          },
        },
      },
    });
  }
}
