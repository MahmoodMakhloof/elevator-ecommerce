import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { ProjectStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { MatchingService } from "./matching.service";
import { assertManagedAwardingAvailable } from "./managed-awarding";
import { ELIGIBLE_LISTING_WHERE, lineCandidates } from "./bom/availability";
import { toDecimal, toNumber, round2 } from "../common/money.util";
import {
  SUPPLIER_PUBLIC_SELECT,
  anonymizeOfferForClient,
} from "./project-privacy";

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService
  ) {}

  /**
   * Regenerating offers replaces the project's working set, but a
   * SupplierOffer a ProjectQuote still references can never be deleted
   * (project_quotes.offerId is ON DELETE RESTRICT — it's the priced trail
   * for a Montra quotation, live or historical). So: mark every existing
   * offer for this project isCurrent: false, then delete only the ones
   * nothing references. Referenced rows survive (quote history, by-id
   * lookups in accept-offer / ProjectQuotesService.publish) but drop out of
   * every "current" listing (getOffers, used by both the admin route and
   * this method's own return value).
   */
  private async clearCurrentOffers(projectId: string) {
    await this.prisma.$transaction([
      this.prisma.supplierOffer.updateMany({
        where: { projectId },
        data: { isCurrent: false },
      }),
      this.prisma.supplierOffer.deleteMany({
        where: { projectId, quotes: { none: {} } },
      }),
    ]);
  }

  async generateOffers(projectId: string, userId: string, userRole?: string) {
    // Retired 2026-11-30 (managed-awarding.ts): 410 for new use; getOffers stays readable.
    assertManagedAwardingAvailable();
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        bomItems: {
          include: {
            item: true, // Include the actual item
          }
        },
        projectOrders: {
          select: { id: true },
          // A fully-cancelled award reverts the project to PENDING_QUOTES;
          // only live orders block offer regeneration.
          where: { status: { not: "CANCELLED" } },
          take: 1,
        },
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
    if (project.status === ProjectStatus.ORDERED || project.projectOrders.length > 0) {
      throw new BadRequestException(
        "مش ممكن إعادة إنشاء العروض بعد ما المشروع اترسّى على مورد."
      );
    }

    // Check if BOM is confirmed
    if (!project.bomConfirmedAt) {
      throw new BadRequestException(
        "أكّد قائمة المواد الأول قبل إنشاء العروض."
      );
    }

    const bomItems = project.bomItems;
    if (!bomItems.length) {
      throw new BadRequestException("لازم يكون في مادة واحدة على الأقل في قائمة المواد.");
    }

    // Check if all BOM items have itemId (new system requirement)
    const itemsWithoutItemId = bomItems.filter(item => !item.itemId);
    if (itemsWithoutItemId.length > 0) {
      // Arabic: this message is shown to the customer as-is by the projects page.
      throw new BadRequestException(
        `في ${itemsWithoutItemId.length} بند في قائمة المواد لسه من غير صنف محدد. اختار صنف من الكتالوج لكل بند قبل إنشاء العروض.`
      );
    }

    // Tiered commission: projects use their own rate, falling back to the
    // generic platform rate if not configured. The rate is clamped to
    // [0, 25%] so a bad/malicious setting value cannot silently inflate every
    // quoted price.
    const [projectRateSetting, platformRateSetting] = await Promise.all([
      this.prisma.systemSetting.findUnique({ where: { key: "project_commission_rate" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "platform_commission_rate" } }),
    ]);
    const rawCommissionRate = projectRateSetting
      ? parseFloat(projectRateSetting.value)
      : platformRateSetting
        ? parseFloat(platformRateSetting.value)
        : 0.03; // Default 3% for project orders
    const platformCommissionRate = Number.isFinite(rawCommissionRate)
      ? Math.min(0.25, Math.max(0, rawCommissionRate))
      : 0.03;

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

    // Each line may be fulfilled by any of its ordered candidates
    // (pattern alternatives). Per supplier, the earliest candidate that
    // supplier stocks in full wins; ties on the same candidate go to the
    // cheaper listing. Customer-pinned lines have exactly one candidate.
    // Only ACTIVE listings owned by active + verified suppliers participate.
    const candidatesByLine = new Map(bomItems.map((b) => [b.id, lineCandidates(b as any)]));
    const allCandidateIds = [...new Set([...candidatesByLine.values()].flat())];
    const allListings = allCandidateIds.length
      ? await this.prisma.supplierListing.findMany({
          where: { ...ELIGIBLE_LISTING_WHERE, itemId: { in: allCandidateIds }, item: { isActive: true } },
          include: { supplier: true },
        })
      : [];

    const rankOf = new Map<string, number>(); // `${bomItemId}:${supplierId}` -> candidate rank

    for (const bomItem of bomItems) {
      const candidates = candidatesByLine.get(bomItem.id) ?? [];
      if (!candidates.length) continue;

      const supplierListings = allListings.filter(
        (l) => candidates.includes(l.itemId) && l.stock >= bomItem.quantity,
      );

      for (const listing of supplierListings) {
        const supplierId = listing.supplierId;
        const rank = candidates.indexOf(listing.itemId);
        const existing = supplierMap.get(supplierId) || { items: [] };
        const existingIndex = existing.items.findIndex((i) => i.bomItemId === bomItem.id);

        // Marked-up price with platform commission (hidden from trader)
        const supplierUnitPrice = toDecimal(listing.supplierPrice);
        const markedUpUnitPrice = round2(supplierUnitPrice.mul(1 + platformCommissionRate));

        const candidateItem = {
          bomItemId: bomItem.id,
          itemId: listing.itemId,
          quantity: bomItem.quantity,
          unitPrice: toNumber(markedUpUnitPrice),
          supplierUnitPrice: toNumber(supplierUnitPrice),
          totalPrice: toNumber(round2(markedUpUnitPrice.mul(bomItem.quantity))),
          supplierTotalPrice: toNumber(round2(supplierUnitPrice.mul(bomItem.quantity))),
          leadTimeDays: listing.leadTimeDays,
          stock: listing.stock,
        };

        const key = `${bomItem.id}:${supplierId}`;
        if (existingIndex === -1) {
          existing.items.push(candidateItem);
          rankOf.set(key, rank);
        } else {
          const prevRank = rankOf.get(key)!;
          const better =
            rank < prevRank ||
            (rank === prevRank &&
              toDecimal(existing.items[existingIndex].supplierUnitPrice).gt(listing.supplierPrice));
          if (better) {
            existing.items[existingIndex] = candidateItem;
            rankOf.set(key, rank);
          }
        }

        supplierMap.set(supplierId, existing);
      }
    }

    const offersData: {
      supplierId: string | null; // null for composite offers
      type: "SINGLE" | "COMPOSITE";
      supplierCount: number;
      totalPrice: number; // Marked-up price shown to client
      supplierTotalPrice: number; // Original supplier price (internal)
      coverageRatio: number;
      availabilityScore: number;
      deliveryEstimateDays: number;
      items: {
        bomItemId: string;
        itemId: string;
        supplierId: string; // Supplier fulfilling this line
        leadTimeDays: number;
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
            type: "SINGLE",
            supplierCount: 1,
            totalPrice, // Marked-up price shown to client
            supplierTotalPrice, // Original supplier price (internal)
            coverageRatio,
            availabilityScore,
            deliveryEstimateDays: maxLeadTime,
            items: items.map(item => ({
              bomItemId: item.bomItemId,
              itemId: item.itemId,
              supplierId,
              leadTimeDays: item.leadTimeDays,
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

    // No single supplier covers the whole BOM. Instead of losing the sale,
    // try a COMPOSITE offer: split the BOM across the fewest suppliers whose
    // union covers every item (greedy set cover, same approach as marketplace
    // checkout's planSuppliersForOrder).
    const unfulfillableItems: {
      bomItemId: string;
      itemName: string | null;
      quantity: number;
    }[] = [];

    if (offersData.length === 0) {
      // Index candidate lines per BOM item from the already-built supplier map
      const candidatesByBomItem = new Map<
        string,
        { supplierId: string; line: (typeof offersData)[number]["items"][number] }[]
      >();
      for (const [supplierId, { items }] of supplierMap.entries()) {
        for (const line of items) {
          const list = candidatesByBomItem.get(line.bomItemId) || [];
          list.push({
            supplierId,
            line: {
              bomItemId: line.bomItemId,
              itemId: line.itemId,
              supplierId,
              leadTimeDays: line.leadTimeDays,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              supplierUnitPrice: line.supplierUnitPrice,
              totalPrice: line.totalPrice,
              supplierTotalPrice: line.supplierTotalPrice,
            },
          });
          candidatesByBomItem.set(line.bomItemId, list);
        }
      }

      for (const bomItem of bomItems) {
        if (!candidatesByBomItem.has(bomItem.id)) {
          unfulfillableItems.push({
            bomItemId: bomItem.id,
            // Customers get the generic BOM role, not the brand/model —
            // pre-award item identities are masked (project-privacy.ts).
            itemName:
              userRole === "ADMIN"
                ? (bomItem.item?.name ?? null)
                : (bomItem.productRole ?? bomItem.item?.name ?? null),
            quantity: bomItem.quantity,
          });
        }
      }

      // A composite offer is only possible when the union covers everything
      if (unfulfillableItems.length === 0) {
        const remaining = new Set(bomItems.map((b) => b.id));
        const assignment = new Map<
          string,
          (typeof offersData)[number]["items"][number]
        >();

        while (remaining.size > 0) {
          // Pick the supplier covering the most remaining BOM items,
          // tie-break by lower supplier cost for those items
          let bestSupplierId: string | null = null;
          let bestCover: string[] = [];
          let bestCost = Infinity;

          for (const [supplierId, { items }] of supplierMap.entries()) {
            const cover = items.filter((i) => remaining.has(i.bomItemId));
            if (cover.length === 0) continue;
            const cost = cover.reduce((sum, i) => sum + i.supplierTotalPrice, 0);
            if (
              cover.length > bestCover.length ||
              (cover.length === bestCover.length && cost < bestCost)
            ) {
              bestSupplierId = supplierId;
              bestCover = cover.map((i) => i.bomItemId);
              bestCost = cost;
            }
          }

          if (!bestSupplierId) break; // Defensive: should not happen when union covers all

          for (const bomItemId of bestCover) {
            const candidate = candidatesByBomItem
              .get(bomItemId)!
              .find((c) => c.supplierId === bestSupplierId)!;
            assignment.set(bomItemId, candidate.line);
            remaining.delete(bomItemId);
          }
        }

        if (remaining.size === 0) {
          const lines = Array.from(assignment.values());
          const supplierIds = new Set(lines.map((l) => l.supplierId));
          offersData.push({
            supplierId: null,
            type: "COMPOSITE",
            supplierCount: supplierIds.size,
            totalPrice: lines.reduce((sum, l) => sum + l.totalPrice, 0),
            supplierTotalPrice: lines.reduce(
              (sum, l) => sum + l.supplierTotalPrice,
              0
            ),
            coverageRatio: 1.0,
            availabilityScore: 100,
            deliveryEstimateDays: lines.reduce(
              (max, l) => Math.max(max, l.leadTimeDays),
              0
            ),
            items: lines,
          });
        }
      }
    }

    // Nothing covers the BOM, not even combined: clear stale offers and
    // report which items no supplier can fulfil so the client/admin can act.
    if (offersData.length === 0) {
      await this.clearCurrentOffers(projectId);
      // Offers are Montra's internal working material (2026-09-21): this no
      // longer drives project.status. The project stays wherever confirmBom
      // / the quote lifecycle put it (normally PENDING_QUOTES) so it remains
      // visible in admin's queue for manual handling instead of silently
      // reverting to DRAFT.
      return { offers: [], unfulfillableItems };
    }

    // Rank offers: lower price first, then lower delivery time
    offersData.sort((a, b) => {
      if (a.totalPrice !== b.totalPrice) {
        return a.totalPrice - b.totalPrice;
      }
      return a.deliveryEstimateDays - b.deliveryEstimateDays;
    });

    // Clear old offers for this project (keeps any still referenced by a
    // ProjectQuote, marked isCurrent: false — see clearCurrentOffers).
    await this.clearCurrentOffers(projectId);

    const createdOffers = [];

    for (let index = 0; index < offersData.length; index++) {
      const offer = offersData[index];
      const created = await this.prisma.supplierOffer.create({
        data: {
          projectId,
          supplierId: offer.supplierId,
          type: offer.type,
          supplierCount: offer.supplierCount,
          totalPrice: offer.totalPrice,
          supplierTotalPrice: offer.supplierTotalPrice,
          currency: "EGP",
          availabilityScore: offer.availabilityScore,
          coverageRatio: offer.coverageRatio,
          deliveryEstimateDays: offer.deliveryEstimateDays,
          rank: index + 1,
          isCurrent: true,
        },
      });

      const offerItemsData = offer.items.map((item) => ({
        offerId: created.id,
        bomItemId: item.bomItemId,
        itemId: item.itemId,
        supplierId: item.supplierId,
        leadTimeDays: item.leadTimeDays,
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

    // Offers are Montra's internal working material (2026-09-21): generating
    // them no longer advances project.status. QUOTED is now reserved for
    // "admin published a customer-facing quotation" (project-quotes.service);
    // the project stays in PENDING_QUOTES here, waiting in admin's queue.

    // Return offers with details
    const offers = await this.prisma.supplierOffer.findMany({
      where: { projectId, isCurrent: true },
      orderBy: { rank: "asc" },
      include: {
        supplier: { select: SUPPLIER_PUBLIC_SELECT },
        items: {
          include: {
            item: true,
            bomItem: true,
            supplier: {
              select: SUPPLIER_PUBLIC_SELECT,
            },
          },
        },
      },
    });

    // Generation always happens pre-award (guarded above), so customers get
    // the anonymized view: totals + delivery, no supplier identity, no
    // per-line prices, no internal supplier costs (= platform margin).
    return {
      offers:
        userRole === "ADMIN" ? offers : offers.map(anonymizeOfferForClient),
      unfulfillableItems,
    };
  }

  async getOffers(projectId: string, userId: string, userRole?: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, installerId: true },
    });
    // Ensure project belongs to the caller (admins may act on any project).
    if (!project || (project.installerId !== userId && userRole !== "ADMIN")) {
      throw new NotFoundException("Project not found");
    }

    const offers = await this.prisma.supplierOffer.findMany({
      where: { projectId, isCurrent: true },
      orderBy: { rank: "asc" },
      include: {
        supplier: { select: SUPPLIER_PUBLIC_SELECT },
        items: {
          include: {
            item: true,
            bomItem: true,
            supplier: {
              select: SUPPLIER_PUBLIC_SELECT,
            },
          },
        },
      },
    });

    if (userRole === "ADMIN") {
      // Admin offer selection needs a display-only suggested margin so they
      // can compare offers at a glance before publishing a Montra quote.
      // This is not a second commission layer — every accrual still goes
      // through computePlatformDues() at award time (single-margin model,
      // 2026-09-15).
      return offers.map((offer) => {
        const cost = toNumber(offer.supplierTotalPrice ?? 0);
        const price = toNumber(offer.totalPrice ?? 0);
        return {
          ...offer,
          suggestedMarginPercent: cost > 0 ? ((price - cost) / cost) * 100 : 0,
        };
      });
    }

    // There is no customer view of this method any more: both call sites are
    // ADMIN-gated (ProjectsController's `:id/offers` and
    // AdminProjectQuotesController's `admin/projects/:id/offers`), and the
    // customer's view of a project's pricing is the single published
    // ProjectQuote, never the internal offers. The branch that used to live
    // here returned `stripInternalOfferCosts(offer)`, which keeps
    // `offer.supplier` — so re-opening the route to a customer would leak
    // supplier identity by default. Fail loudly instead of leaking quietly.
    throw new ForbiddenException(
      "Supplier offers are internal to Montra and are not served to non-admin callers",
    );
  }
}
