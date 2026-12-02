import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Decimal, toDecimal } from "../common/money.util";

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

    const prices = listings.map((l) => toDecimal(l.supplierPrice));
    const minSupplierPrice = Decimal.min(...prices);
    const maxSupplierPrice = Decimal.max(...prices);
    const maxStock = Math.max(...listings.map((l) => l.stock || 0));
    const maxLead = Math.max(...listings.map((l) => l.leadTimeDays || 1));
    const shippingCosts = listings.map((l) => toDecimal(l.shippingCost || 0));
    const minShipping = Decimal.min(...shippingCosts);
    const maxShipping = Decimal.max(...shippingCosts);

    const priceRange = maxSupplierPrice.minus(minSupplierPrice);
    const shippingRange = maxShipping.minus(minShipping);

    return listings.map((l) => {
      const price = toDecimal(l.supplierPrice);
      const shippingCost = toDecimal(l.shippingCost || 0);

      // normalized price: lower price -> higher score (0-100)
      const normalizedPrice = priceRange.isZero()
        ? 100
        : price
            .minus(minSupplierPrice)
            .div(priceRange)
            .negated()
            .plus(1)
            .times(100)
            .toNumber();

      const stockScore = maxStock === 0 ? 0 : (l.stock / maxStock) * 100;

      // lead time: lower is better
      const leadTimeScore =
        maxLead === 0 ? 100 : (1 - l.leadTimeDays / maxLead) * 100;

      // shipping cost: lower is better
      const shippingScore = shippingRange.isZero()
        ? 100
        : shippingCost
            .minus(minShipping)
            .div(shippingRange)
            .negated()
            .plus(1)
            .times(100)
            .toNumber();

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
