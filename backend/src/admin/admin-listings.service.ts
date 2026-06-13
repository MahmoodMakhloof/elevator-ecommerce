import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

export type ListingReviewAction = "APPROVE" | "REJECT";

@Injectable()
export class AdminListingsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
  ) {}

  async findPendingReview() {
    return this.prisma.supplierListing.findMany({
      where: { status: "PENDING_REVIEW" },
      include: {
        item: { include: { category: true } },
        supplier: { select: { id: true, companyName: true } },
        priceHistory: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  async review(adminUserId: string, listingId: string, action: ListingReviewAction) {
    if (action !== "APPROVE" && action !== "REJECT") {
      throw new BadRequestException("Action must be APPROVE or REJECT");
    }

    const listing = await this.prisma.supplierListing.findUnique({
      where: { id: listingId },
      include: { item: true },
    });

    if (!listing) {
      throw new NotFoundException("Listing not found");
    }

    if (listing.status !== "PENDING_REVIEW") {
      throw new BadRequestException("Listing is not pending review");
    }

    const newStatus = action === "APPROVE" ? "ACTIVE" : "INACTIVE";

    const updated = await this.prisma.supplierListing.update({
      where: { id: listingId },
      data: { status: newStatus },
      include: { item: { include: { category: true } } },
    });

    // Audit row: price unchanged, records who resolved the review and how
    await this.prisma.listingPriceHistory.create({
      data: {
        listingId,
        itemId: listing.itemId,
        supplierId: listing.supplierId,
        changedById: adminUserId,
        source: "ADMIN_REVIEW",
        oldPrice: listing.supplierPrice,
        newPrice: listing.supplierPrice,
        deviationPct: null,
        verdict: "OK",
      },
    });

    await this.notifications.create({
      traderId: listing.supplierId,
      type: "LISTING_PRICE_FLAGGED",
      title:
        action === "APPROVE"
          ? "Your flagged listing was approved"
          : "Your flagged listing was rejected",
      message:
        action === "APPROVE"
          ? `Your price for "${listing.item?.name ?? listing.itemId}" was reviewed and the listing is active again.`
          : `Your price for "${listing.item?.name ?? listing.itemId}" was reviewed and rejected. The listing is now inactive — update the price to relist.`,
      link: "/dashboard/listings",
      metadata: { listingId, action },
    });

    return updated;
  }

  async priceHistory(listingId: string) {
    return this.prisma.listingPriceHistory.findMany({
      where: { listingId },
      orderBy: { createdAt: "desc" },
    });
  }
}
