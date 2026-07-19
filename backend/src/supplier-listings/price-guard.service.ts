import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { DecimalLike, round2, toDecimal } from "../common/money.util";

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
    price: DecimalLike,
    marketPrices: DecimalLike[],
    ownLastPrice?: DecimalLike | null
  ): PriceGuardResult {
    const priceDec = toDecimal(price);
    const validMarket = marketPrices
      .map((p) => toDecimal(p))
      .filter((p) => p.gt(0));

    if (validMarket.length > 0) {
      const median = this.median(validMarket);
      const deviationPct = this.round2(
        priceDec.minus(median).div(median).times(100).toNumber()
      );
      return {
        verdict: this.verdictForDeviation(
          Math.abs(deviationPct),
          PRICE_REVIEW_DEVIATION_PCT,
          PRICE_WARN_DEVIATION_PCT
        ),
        deviationPct,
        basis: "MARKET_MEDIAN",
        referencePrice: median.toNumber(),
      };
    }

    const ownLastDec = ownLastPrice ? toDecimal(ownLastPrice) : null;
    if (ownLastDec && ownLastDec.gt(0)) {
      const deviationPct = this.round2(
        priceDec.minus(ownLastDec).div(ownLastDec).times(100).toNumber()
      );
      return {
        verdict:
          Math.abs(deviationPct) > OWN_PRICE_REVIEW_CHANGE_PCT
            ? "REVIEW"
            : "OK",
        deviationPct,
        basis: "OWN_LAST",
        referencePrice: ownLastDec.toNumber(),
      };
    }

    return { verdict: "OK", deviationPct: null, basis: "NONE", referencePrice: null };
  }

  async evaluateForItem(
    itemId: string,
    supplierId: string,
    price: DecimalLike,
    ownLastPrice?: DecimalLike | null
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

  private median(values: ReturnType<typeof toDecimal>[]): ReturnType<typeof toDecimal> {
    const sorted = [...values].sort((a, b) => a.minus(b).toNumber());
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? sorted[mid - 1].plus(sorted[mid]).div(2)
      : sorted[mid];
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
