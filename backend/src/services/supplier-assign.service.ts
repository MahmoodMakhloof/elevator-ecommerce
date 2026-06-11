import { Injectable, HttpException, HttpStatus } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class SupplierAssignService {
  constructor(private prisma: PrismaService) {}

  /**
   * Compute supplier score using weights and normalized metrics.
   * Returns array of listings with computed score (higher is better).
   */
  private computeScores(listings: any[], weights?: any) {
    // default weights
    const w = {
      weight_price: 0.35,
      weight_stock: 0.15,
      weight_speed: 0.15,
      weight_shipping: 0.15,
      weight_reliability: 0.1,
      weight_return: 0.1,
      ...(weights || {}),
    };

    const minSupplierPrice = Math.min(...listings.map((l) => l.supplierPrice));
    const maxSupplierPrice = Math.max(...listings.map((l) => l.supplierPrice));
    const maxStock = Math.max(...listings.map((l) => l.stock || 0));
    const maxLead = Math.max(...listings.map((l) => l.leadTimeDays || 1));
    const minShipping = Math.min(...listings.map((l) => l.shippingCost || 0));
    const maxShipping = Math.max(...listings.map((l) => l.shippingCost || 0));

    return listings.map((l) => {
      // normalized price: lower price -> higher score (0-100)
      const normalizedPrice =
        maxSupplierPrice === minSupplierPrice
          ? 100
          : (1 - (l.supplierPrice - minSupplierPrice) / (maxSupplierPrice - minSupplierPrice)) * 100;

      const stockScore = maxStock === 0 ? 0 : (l.stock / maxStock) * 100;

      // lead time: lower is better
      const leadTimeScore =
        maxLead === 0 ? 100 : (1 - l.leadTimeDays / maxLead) * 100;

      // shipping cost: lower is better
      const shippingScore =
        maxShipping === minShipping
          ? 100
          : (1 -
              ((l.shippingCost || 0) - minShipping) /
                (maxShipping - minShipping)) *
            100;

      const reliabilityScore = l.reliabilityScore ?? 80;
      const returnScore = 100 - (l.returnRate ?? 0);

      const score =
        w.weight_price * normalizedPrice +
        w.weight_stock * stockScore +
        w.weight_speed * leadTimeScore +
        w.weight_shipping * shippingScore +
        w.weight_reliability * reliabilityScore +
        w.weight_return * returnScore;

      return {
        ...l,
        computedScore: Math.round(score * 100) / 100,
      };
    });
  }

  /**
   * Assign the best supplier for an item and required quantity.
   * Creates OrderAssignment record with timeout for supplier to accept/reject.
   * Returns assigned supplier listing (supplierId, internalPrice, listingId, assignmentId).
   */
  async assignSupplier(
    itemId: string,
    quantity = 1,
    orderId?: string,
    opts?: { excludeSupplierIds?: string[]; attemptOrder?: number }
  ): Promise<{
    supplierId: string;
    internalSupplierPrice: number;
    listingId: string;
    supplierScore: number;
    assignmentId?: string;
  }> {
    // Never assign listings owned by deactivated or unverified traders
    // (mirrors PricingEngineService.getItemPrice and the order planner).
    const listings = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
        supplier: { isActive: true, isVerified: true },
      },
    });

    if (!listings || listings.length === 0) {
      throw new HttpException(
        "No available supplier",
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const exclude = opts?.excludeSupplierIds || [];
    const available = (listings as any[]).filter(
      (l) => !exclude.includes(l.supplierId)
    );

    const scored = this.computeScores(available as any[]);

    // Sort by computed score desc
    scored.sort((a, b) => b.computedScore - a.computedScore);

    for (const s of scored) {
      // Check stock and active status
      if ((s.stock || 0) >= quantity && s.status === "ACTIVE") {
        // Get timeout setting (default 30 minutes)
        const timeoutSetting = await this.prisma.systemSetting.findUnique({
          where: { key: "supplier_accept_timeout_minutes" },
        });
        const timeoutMinutes = timeoutSetting
          ? parseInt(timeoutSetting.value, 10)
          : 30;

        const timeoutAt = new Date();
        timeoutAt.setMinutes(timeoutAt.getMinutes() + timeoutMinutes);

        // Create OrderAssignment if orderId provided
        let assignmentId: string | undefined;
        if (orderId) {
          const assignment = await this.prisma.orderAssignment.create({
            data: {
              orderId,
              itemId,
              supplierId: s.supplierId,
              supplierScore: s.computedScore,
              attemptOrder: opts?.attemptOrder ?? 1,
              status: "PENDING",
              timeoutAt,
            },
          });
          assignmentId = assignment.id;
        }

        return {
          supplierId: s.supplierId,
          internalSupplierPrice: s.supplierPrice,
          listingId: s.id,
          supplierScore: s.computedScore,
          assignmentId,
        };
      }
    }

    // No suitable supplier found
    throw new HttpException(
      "No available supplier",
      HttpStatus.SERVICE_UNAVAILABLE
    );
  }

  /**
   * Recalculate supplierScore for all listings (can be called periodically)
   */
  async recalcAllSupplierScores() {
    const all = await this.prisma.supplierListing.findMany({ where: {} });
    if (!all || all.length === 0) return 0;

    const scored = this.computeScores(all as any[]);

    // Update each listing
    await Promise.all(
      scored.map((s) =>
        // Cast to any because Prisma client types may be out-of-date until prisma generate is run
        this.prisma.supplierListing.update({
          where: { id: s.id },
          data: { supplierScore: s.computedScore } as any,
        })
      )
    );

    return scored.length;
  }
}
