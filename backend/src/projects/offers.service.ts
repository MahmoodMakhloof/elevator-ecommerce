import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { ProjectStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { MatchingService } from "./matching.service";

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService
  ) {}

  async generateOffers(projectId: string, userId: string, userRole?: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        bomItems: {
          include: {
            item: true, // Include the actual item
          }
        }
      },
    });
    // Ensure project belongs to the caller (admins may act on any project).
    // Non-owners get the same 404 as a missing project to avoid leaking existence.
    if (!project || (project.installerId !== userId && userRole !== "ADMIN")) {
      throw new NotFoundException("Project not found");
    }

    // Offers must never be regenerated once the project is awarded:
    // regeneration deletes the historical offers, including the accepted
    // offer's pricing trail.
    if (project.status === ProjectStatus.ORDERED || project.projectOrderId) {
      throw new BadRequestException(
        "Offers cannot be regenerated after the project has been awarded"
      );
    }

    // Check if BOM is confirmed
    if (!project.bomConfirmedAt) {
      throw new BadRequestException(
        "BOM must be confirmed before generating offers. Please confirm the BOM first."
      );
    }

    const bomItems = project.bomItems;
    if (!bomItems.length) {
      throw new BadRequestException("Project must have at least one BOM item");
    }

    // Check if all BOM items have itemId (new system requirement)
    const itemsWithoutItemId = bomItems.filter(item => !item.itemId);
    if (itemsWithoutItemId.length > 0) {
      throw new BadRequestException(
        `${itemsWithoutItemId.length} BOM item(s) don't have an item selected. Please select items for all BOM entries.`
      );
    }

    // Tiered commission: projects use their own rate (uncapped percentage),
    // falling back to the generic platform rate if not configured.
    const [projectRateSetting, platformRateSetting] = await Promise.all([
      this.prisma.systemSetting.findUnique({ where: { key: "project_commission_rate" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "platform_commission_rate" } }),
    ]);
    const platformCommissionRate = projectRateSetting
      ? parseFloat(projectRateSetting.value)
      : platformRateSetting
        ? parseFloat(platformRateSetting.value)
        : 0.03; // Default 3% for project orders

    // Group suppliers by their ability to fulfill ALL BOM items
    const supplierMap = new Map<
      string,
      {
        items: {
          bomItemId: string;
          itemId: string;
          quantity: number;
          unitPrice: number;
          supplierUnitPrice: number;
          totalPrice: number;
          supplierTotalPrice: number;
          leadTimeDays: number;
          stock: number;
        }[];
      }
    >();

    // For each BOM item, find suppliers who have it in stock
    for (const bomItem of bomItems) {
      if (!bomItem.itemId) continue; // Skip if no item selected

      // Get all supplier listings for this item.
      // Only ACTIVE listings owned by active + verified suppliers may
      // participate in RFQ offers (same eligibility rule as public pricing
      // and order assignment).
      const supplierListings = await this.prisma.supplierListing.findMany({
        where: {
          itemId: bomItem.itemId,
          stock: { gte: bomItem.quantity }, // Must have enough stock
          status: "ACTIVE",
          supplier: {
            isActive: true,
            isVerified: true,
          },
        },
        include: {
          supplier: true,
        },
      });

      // Add each supplier listing to the map
      for (const listing of supplierListings) {
        const supplierId = listing.supplierId;
        const existing = supplierMap.get(supplierId) || { items: [] };

        // Check if we already have this BOM item from this supplier
        const existingIndex = existing.items.findIndex(
          (i) => i.bomItemId === bomItem.id
        );

        // Calculate marked-up price with platform commission (hidden from trader)
        const supplierUnitPrice = listing.supplierPrice;
        const markedUpUnitPrice = supplierUnitPrice * (1 + platformCommissionRate);
        
        const candidateItem = {
          bomItemId: bomItem.id,
          itemId: bomItem.itemId,
          quantity: bomItem.quantity,
          unitPrice: markedUpUnitPrice, // Show marked-up price to client
          supplierUnitPrice: supplierUnitPrice, // Store original supplier price
          totalPrice: markedUpUnitPrice * bomItem.quantity,
          supplierTotalPrice: supplierUnitPrice * bomItem.quantity,
          leadTimeDays: listing.leadTimeDays,
          stock: listing.stock,
        };

        if (existingIndex === -1) {
          // Add new item
          existing.items.push(candidateItem);
        } else if (existing.items[existingIndex].supplierUnitPrice > listing.supplierPrice) {
          // Replace with cheaper option (compare supplier prices, not marked-up prices)
          existing.items[existingIndex] = candidateItem;
        }

        supplierMap.set(supplierId, existing);
      }
    }

    const offersData: {
      supplierId: string;
      totalPrice: number; // Marked-up price shown to client
      supplierTotalPrice: number; // Original supplier price (internal)
      coverageRatio: number;
      availabilityScore: number;
      deliveryEstimateDays: number;
      items: {
        bomItemId: string;
        itemId: string;
        quantity: number;
        unitPrice: number; // Marked-up price
        supplierUnitPrice: number; // Original supplier price
        totalPrice: number; // Marked-up total
        supplierTotalPrice: number; // Original supplier total
      }[];
    }[] = [];

    // Filter suppliers to only those who have ALL BOM items with sufficient stock
    for (const [supplierId, { items }] of supplierMap.entries()) {
      // Check if this supplier has all BOM items
      if (items.length === bomItems.length) {
        // Verify all BOM items are present
        const hasAllItems = bomItems.every((bomItem) =>
          items.some((item) => item.bomItemId === bomItem.id)
        );
        
        if (hasAllItems) {
          const totalPrice = items.reduce((sum, i) => sum + i.totalPrice, 0);
          const supplierTotalPrice = items.reduce((sum, i) => sum + i.supplierTotalPrice, 0);
          const maxLeadTime = items.reduce(
            (max, i) => Math.max(max, i.leadTimeDays),
            0
          );
          const coverageRatio = 1.0; // 100% coverage since they have all items
          const availabilityScore = 100; // 100% since all items available

          offersData.push({
            supplierId,
            totalPrice, // Marked-up price shown to client
            supplierTotalPrice, // Original supplier price (internal)
            coverageRatio,
            availabilityScore,
            deliveryEstimateDays: maxLeadTime,
            items: items.map(item => ({
              bomItemId: item.bomItemId,
              itemId: item.itemId,
              quantity: item.quantity,
              unitPrice: item.unitPrice, // Marked-up price
              supplierUnitPrice: item.supplierUnitPrice, // Original supplier price
              totalPrice: item.totalPrice, // Marked-up total
              supplierTotalPrice: item.supplierTotalPrice, // Original supplier total
            })),
          });
        }
      }
    }

    // If no suppliers have all items, return empty array
    if (offersData.length === 0) {
      // Clear old offers
      await this.prisma.supplierOffer.deleteMany({
        where: { projectId },
      });
      return [];
    }

    // Rank offers: lower price first, then lower delivery time
    offersData.sort((a, b) => {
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
          supplierTotalPrice: offer.supplierTotalPrice,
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
        matchedScore: 100, // Perfect match since it's the exact item
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        supplierUnitPrice: item.supplierUnitPrice,
        supplierTotalPrice: item.supplierTotalPrice,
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

  async getOffers(projectId: string, userId: string, userRole?: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    // Ensure project belongs to the caller (admins may act on any project).
    if (!project || (project.installerId !== userId && userRole !== "ADMIN")) {
      throw new NotFoundException("Project not found");
    }

    const offers = await this.prisma.supplierOffer.findMany({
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

    // Strip internal supplier cost from the client-facing payload — exposing it
    // would reveal the platform's per-item margin to the installer.
    return offers.map((offer) => ({
      ...offer,
      items: offer.items.map(({ supplierUnitPrice, supplierTotalPrice, ...rest }) => rest),
    }));
  }
}
