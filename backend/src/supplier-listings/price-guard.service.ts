import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

// Deviation thresholds (percent). Spec: strictly greater than the threshold triggers.
export const PRICE_REVIEW_DEVIATION_PCT = 50;
export const PRICE_WARN_DEVIATION_PCT = 25;
export const OWN_PRICE_REVIEW_CHANGE_PCT = 60;

export type PriceGuardVerdict = "OK" | "WARN" | "REVIEW";
export type PriceGuardBasis = "MARKET_MEDIAN" | "OWN_LAST" | "NONE";

export interface PriceGuardResult {
  verdict: PriceGuardVerdict;
  deviationPct: number | null;
  basis: PriceGuardBasis;
  referencePrice: number | null;
}

@Injectable()
export class PriceGuardService {
  constructor(private prisma: PrismaService) {}

  evaluate(
    price: number,
    marketPrices: number[],
    ownLastPrice?: number | null
  ): PriceGuardResult {
    const validMarket = marketPrices.filter((p) => p > 0);

    if (validMarket.length > 0) {
      const median = this.median(validMarket);
      const deviationPct = this.round2(((price - median) / median) * 100);
      return {
        verdict: this.verdictForDeviation(
          Math.abs(deviationPct),
          PRICE_REVIEW_DEVIATION_PCT,
          PRICE_WARN_DEVIATION_PCT
        ),
        deviationPct,
        basis: "MARKET_MEDIAN",
        referencePrice: median,
      };
    }

    if (ownLastPrice && ownLastPrice > 0) {
      const deviationPct = this.round2(
        ((price - ownLastPrice) / ownLastPrice) * 100
      );
      return {
        verdict:
          Math.abs(deviationPct) > OWN_PRICE_REVIEW_CHANGE_PCT
            ? "REVIEW"
            : "OK",
        deviationPct,
        basis: "OWN_LAST",
        referencePrice: ownLastPrice,
      };
    }

    return { verdict: "OK", deviationPct: null, basis: "NONE", referencePrice: null };
  }

  async evaluateForItem(
    itemId: string,
    supplierId: string,
    price: number,
    ownLastPrice?: number | null
  ): Promise<PriceGuardResult> {
    const others = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
        supplierId: { not: supplierId },
      },
      select: { supplierPrice: true },
    });

    return this.evaluate(
      price,
      others.map((l) => l.supplierPrice),
      ownLastPrice
    );
  }

  private verdictForDeviation(
    absDeviation: number,
    reviewPct: number,
    warnPct: number
  ): PriceGuardVerdict {
    if (absDeviation > reviewPct) return "REVIEW";
    if (absDeviation > warnPct) return "WARN";
    return "OK";
  }

  private median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
