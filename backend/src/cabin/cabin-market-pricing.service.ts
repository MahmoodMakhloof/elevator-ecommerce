import { prioritiseFoundingFactories } from '../traders/founding-partners';
import {
  Injectable,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { POLICY_KEYS, getNumericSettings } from '../common/platform-settings.util';
import { cabinCommissionRatePercent } from '../pricing-engine/commission-policy';
import { round2, toDecimal, toNumber, Decimal } from '../common/money.util';

/**
 * Prices a cabin design against the whole market rather than against one
 * manufacturer, and decides the order in which manufacturers will be offered
 * the job.
 *
 * The customer price is built from the WORST cost among the chain members, so a
 * refusal anywhere inside the chain still leaves the platform a positive margin
 * and the customer's price never changes. The spread cap keeps that insurance
 * from making every quote uncompetitive.
 */

/** Statuses that mean a cabin order is still occupying manufacturing capacity. */
const OPEN_ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED'] as const;

export interface CabinDoorPlacement {
  wall: string;
  offsetMm: number;
  widthMm: number;
}

export interface CabinMarketDesignInput {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: CabinDoorPlacement[];
  /** Standard option ids the customer selected, across any number of groups. */
  optionIds: string[];
}

export interface CabinQuoteLine {
  optionId: string;
  groupId: string;
  groupCode: string;
  groupName: string;
  groupNameAr: string | null;
  optionName: string;
  optionNameAr: string | null;
  amount: number;
}

export interface CabinChainMember {
  manufacturerId: string;
  cost: number;
  score: number;
  attemptOrder: number;
}

export interface CabinMarketQuote {
  currency: string;
  /** Locked customer price: worst cost in the chain plus the standard cabin rate. */
  total: number;
  /** total − worstCost. What the platform keeps if the WORST member accepts. */
  platformMarkup: number;
  commissionRate: number;
  /** Base + volume + extra-door charges of the price-setting member. Net of markup. */
  baseAmount: number;
  /** Per-option charges of the price-setting member. Net of markup. */
  lines: CabinQuoteLine[];
  /** Slowest member of the chain, so the promise holds whoever accepts. */
  estimatedLeadTimeDays: number;
  chain: CabinChainMember[];
  hasFallback: boolean;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorCount: number;
}

/** The customer-facing projection. Carries no manufacturer information at all. */
export interface CabinPublicQuote {
  currency: string;
  total: number;
  /** Gross amounts — these sum to exactly `total`, so nothing looks hidden. */
  baseAmount: number;
  lines: Omit<CabinQuoteLine, 'groupId'>[];
  estimatedLeadTimeDays: number;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorCount: number;
}

interface Candidate {
  manufacturerId: string;
  cost: Decimal;
  baseAmount: Decimal;
  lines: CabinQuoteLine[];
  leadTimeDays: number;
  reliabilityScore: number;
  rating: number;
  openOrders: number;
  maxOpenOrders: number;
  currency: string;
  /** Founding factory partner: first among equally priced factories (never changes a price). */
  isFounding?: boolean;
}

@Injectable()
export class CabinMarketPricingService {
  constructor(private readonly prisma: PrismaService) {}

  async quote(input: CabinMarketDesignInput): Promise<CabinMarketQuote> {
    const doors = input.doorPlacements ?? [];
    if (doors.length < 1) {
      throw new BadRequestException('At least one door is required');
    }

    const selected = await this.resolveSelections(input.optionIds ?? []);
    const settings = await getNumericSettings(this.prisma, [
      POLICY_KEYS.CABIN_COMMISSION_RATE,
      POLICY_KEYS.CABIN_CHAIN_SIZE,
      POLICY_KEYS.CABIN_CHAIN_MAX_SPREAD_PERCENT,
      POLICY_KEYS.CABIN_WEIGHT_PRICE,
      POLICY_KEYS.CABIN_WEIGHT_RELIABILITY,
      POLICY_KEYS.CABIN_WEIGHT_LEADTIME,
      POLICY_KEYS.CABIN_WEIGHT_CAPACITY,
      POLICY_KEYS.CABIN_WEIGHT_RATING,
    ]);

    const geometry = this.geometry(input, doors.length);
    const { candidates, exclusions } = await this.buildCandidates(input, selected, geometry);

    if (!candidates.length) {
      throw new UnprocessableEntityException(this.explainEmptyMarket(exclusions));
    }

    const scored = this.score(candidates, settings);
    const chain = this.buildChain(scored, settings);

    // The price-setting member is the most expensive one in the chain: pricing off
    // it is what guarantees a refusal can never eat the margin.
    const priceSetter = chain.reduce((worst, c) => (c.cost.gt(worst.cost) ? c : worst), chain[0]);
    // Cabin commission: its own named source (commission-policy.ts), never the store bands.
    const commissionRate = cabinCommissionRatePercent(settings[POLICY_KEYS.CABIN_COMMISSION_RATE]);
    const total = round2(priceSetter.cost.mul(1 + commissionRate / 100));

    return {
      currency: priceSetter.currency,
      total: toNumber(total),
      platformMarkup: toNumber(round2(total.minus(priceSetter.cost))),
      commissionRate,
      baseAmount: toNumber(priceSetter.baseAmount),
      lines: priceSetter.lines,
      estimatedLeadTimeDays: Math.max(...chain.map((c) => c.leadTimeDays)),
      chain: chain.map((c, i) => ({
        manufacturerId: c.manufacturerId,
        cost: toNumber(c.cost),
        score: c.score,
        attemptOrder: i + 1,
      })),
      hasFallback: chain.length > 1,
      dimensions: { widthMm: input.widthMm, depthMm: input.depthMm, heightMm: input.heightMm },
      doorCount: doors.length,
    };
  }

  /**
   * Strip everything the customer must not see, and gross the line amounts up so
   * they sum to exactly the quoted total — a breakdown that does not add up reads
   * as a hidden fee.
   */
  toPublicQuote(quote: CabinMarketQuote): CabinPublicQuote {
    const factor = 1 + quote.commissionRate / 100;
    const lines = quote.lines.map(({ groupId: _groupId, ...line }) => ({
      ...line,
      amount: toNumber(round2(toDecimal(line.amount).mul(factor))),
    }));
    // Give the rounding remainder to the base so the parts always equal the whole.
    const lineSum = lines.reduce((t, l) => toDecimal(l.amount).plus(t), toDecimal(0));

    return {
      currency: quote.currency,
      total: quote.total,
      baseAmount: toNumber(round2(toDecimal(quote.total).minus(lineSum))),
      lines,
      estimatedLeadTimeDays: quote.estimatedLeadTimeDays,
      dimensions: quote.dimensions,
      doorCount: quote.doorCount,
    };
  }

  // ───────────────────────── design validation ─────────────────────────

  /** Resolve the selected option ids and prove the selection is a legal design. */
  private async resolveSelections(optionIds: string[]) {
    const ids = [...new Set(optionIds)];
    if (!ids.length) {
      throw new BadRequestException('Select the cabin options before requesting a price');
    }

    const options = await this.prisma.cabinOption.findMany({
      where: { id: { in: ids }, isActive: true },
      include: { group: true },
    });

    if (options.length !== ids.length) {
      const found = new Set(options.map((o) => o.id));
      const missing = ids.filter((id) => !found.has(id));
      throw new BadRequestException(`Unknown or unavailable option: ${missing.join(', ')}`);
    }

    // A SINGLE group must not receive two picks.
    const byGroup = new Map<string, typeof options>();
    for (const option of options) {
      const list = byGroup.get(option.groupId) ?? [];
      list.push(option);
      byGroup.set(option.groupId, list);
    }
    for (const [, picks] of byGroup) {
      if (picks.length > 1 && picks[0].group.selectionMode === 'SINGLE') {
        throw new BadRequestException(
          `Only one ${picks[0].group.name} may be selected`,
        );
      }
    }

    // Only groups the customer can actually choose from count as required. The
    // public catalog hides a group with no active options, so demanding a pick
    // from one would strand the customer on an error nothing in the UI can fix —
    // and an admin creating a group before adding its options is normal.
    const required = await this.prisma.cabinOptionGroup.findMany({
      where: { isActive: true, isRequired: true, options: { some: { isActive: true } } },
    });
    const missingGroup = required.find((g) => !byGroup.has(g.id));
    if (missingGroup) {
      throw new BadRequestException(`${missingGroup.name} is required`);
    }

    return options;
  }

  private geometry(input: CabinMarketDesignInput, doorCount: number) {
    const W = input.widthMm / 1000;
    const D = input.depthMm / 1000;
    const H = input.heightMm / 1000;
    const floorArea = W * D;
    return {
      volume: W * D * H,
      floorArea,
      ceilingArea: floorArea,
      wallArea: 2 * (W + D) * H,
      doorCount,
    };
  }

  private multiplier(basis: string, g: ReturnType<CabinMarketPricingService['geometry']>): number {
    switch (basis) {
      case 'PER_SQM_WALL':
        return g.wallArea;
      case 'PER_SQM_CEILING':
        return g.ceilingArea;
      case 'PER_SQM_FLOOR':
        return g.floorArea;
      case 'PER_DOOR':
        return g.doorCount;
      case 'PER_CBM':
        return g.volume;
      case 'FLAT':
      default:
        return 1;
    }
  }

  // ───────────────────────── candidates ─────────────────────────

  private async buildCandidates(
    input: CabinMarketDesignInput,
    selected: Awaited<ReturnType<CabinMarketPricingService['resolveSelections']>>,
    geometry: ReturnType<CabinMarketPricingService['geometry']>,
  ): Promise<{ candidates: Candidate[]; exclusions: string[] }> {
    const optionIds = selected.map((o) => o.id);

    const manufacturers = await this.prisma.traderProfile.findMany({
      where: { isCabinManufacturer: true, isActive: true, creditBlocked: false },
      select: {
        id: true,
        rating: true,
        reliabilityScore: true,
        isFoundingFactory: true,
        cabinPricingProfile: true,
        cabinOptionPrices: { where: { optionId: { in: optionIds } } },
      },
    });

    if (!manufacturers.length) {
      return { candidates: [], exclusions: ['no cabin manufacturers are available'] };
    }

    const openCounts = await this.prisma.cabinOrder.groupBy({
      by: ['manufacturerId'],
      where: {
        manufacturerId: { in: manufacturers.map((m) => m.id) },
        status: { in: OPEN_ORDER_STATUSES as unknown as any },
      },
      _count: { _all: true },
    });
    const openByManufacturer = new Map<string, number>(
      openCounts.map((row: any) => [row.manufacturerId, row._count?._all ?? 0]),
    );

    const candidates: Candidate[] = [];
    const exclusions: string[] = [];

    for (const m of manufacturers) {
      const profile = m.cabinPricingProfile;
      if (!profile || !profile.isActive) {
        exclusions.push('some manufacturers have not configured cabin pricing');
        continue;
      }

      const boundsError = this.boundsError(input, profile);
      if (boundsError) {
        exclusions.push(boundsError);
        continue;
      }

      const openOrders = openByManufacturer.get(m.id) ?? 0;
      if (profile.maxOpenOrders > 0 && openOrders >= profile.maxOpenOrders) {
        exclusions.push('every manufacturer who could build this is at full capacity');
        continue;
      }

      const priceByOption = new Map(
        m.cabinOptionPrices.filter((p) => p.isOffered).map((p) => [p.optionId, p]),
      );
      const unpriced = selected.find((o) => !priceByOption.has(o.id));
      if (unpriced) {
        exclusions.push(`no manufacturer offers "${unpriced.name}"`);
        continue;
      }

      const baseAmount = round2(
        toDecimal(profile.basePrice)
          .plus(toDecimal(profile.pricePerCubicMeter).mul(geometry.volume))
          .plus(toDecimal(profile.pricePerExtraDoor).mul(Math.max(0, geometry.doorCount - 1))),
      );

      let leadTimeDays = profile.leadTimeDays;
      const lines: CabinQuoteLine[] = [];
      for (const option of selected) {
        const priceRow = priceByOption.get(option.id)!;
        const amount = round2(
          toDecimal(priceRow.price).mul(this.multiplier(option.group.pricingBasis, geometry)),
        );
        leadTimeDays = Math.max(leadTimeDays, profile.leadTimeDays + priceRow.leadTimeDaysDelta);
        lines.push({
          optionId: option.id,
          groupId: option.groupId,
          groupCode: option.group.code,
          groupName: option.group.name,
          groupNameAr: option.group.nameAr,
          optionName: option.name,
          optionNameAr: option.nameAr,
          amount: toNumber(amount),
        });
      }

      const cost = lines.reduce((sum, l) => sum.plus(toDecimal(l.amount)), baseAmount);

      candidates.push({
        manufacturerId: m.id,
        isFounding: (m as any).isFoundingFactory === true,
        cost: round2(cost),
        baseAmount,
        lines,
        leadTimeDays,
        reliabilityScore: m.reliabilityScore,
        rating: m.rating,
        openOrders,
        maxOpenOrders: profile.maxOpenOrders,
        currency: profile.currency,
      });
    }

    return { candidates, exclusions };
  }

  private boundsError(input: CabinMarketDesignInput, profile: any): string | null {
    if (input.widthMm < profile.minWidthMm || input.widthMm > profile.maxWidthMm) {
      return `no manufacturer builds a cabin at this width (${input.widthMm}mm)`;
    }
    if (input.depthMm < profile.minDepthMm || input.depthMm > profile.maxDepthMm) {
      return `no manufacturer builds a cabin at this depth (${input.depthMm}mm)`;
    }
    if (input.heightMm < profile.minHeightMm || input.heightMm > profile.maxHeightMm) {
      return `no manufacturer builds a cabin at this height (${input.heightMm}mm)`;
    }
    return null;
  }

  /**
   * Tell the customer which choice to change. A bare "no manufacturers available"
   * leaves them staring at a dead end with no idea which knob to turn.
   */
  private explainEmptyMarket(exclusions: string[]): string {
    const reasons = [...new Set(exclusions)];
    if (!reasons.length) {
      return 'No manufacturer can build this design right now.';
    }
    return `No manufacturer can build this design right now: ${reasons.join('; ')}.`;
  }

  // ───────────────────────── scoring ─────────────────────────

  private score(candidates: Candidate[], settings: Record<string, number>) {
    const costs = candidates.map((c) => toNumber(c.cost));
    const leads = candidates.map((c) => c.leadTimeDays);

    const lowerIsBetter = (values: number[], value: number) => {
      const min = Math.min(...values);
      const max = Math.max(...values);
      return max === min ? 1 : (max - value) / (max - min);
    };

    return candidates.map((c) => {
      const capacity =
        c.maxOpenOrders > 0 ? Math.min(1, Math.max(0, 1 - c.openOrders / c.maxOpenOrders)) : 1;
      const score =
        settings[POLICY_KEYS.CABIN_WEIGHT_PRICE] * lowerIsBetter(costs, toNumber(c.cost)) +
        settings[POLICY_KEYS.CABIN_WEIGHT_RELIABILITY] * (c.reliabilityScore / 100) +
        settings[POLICY_KEYS.CABIN_WEIGHT_LEADTIME] * lowerIsBetter(leads, c.leadTimeDays) +
        settings[POLICY_KEYS.CABIN_WEIGHT_CAPACITY] * capacity +
        settings[POLICY_KEYS.CABIN_WEIGHT_RATING] * Math.min(1, Math.max(0, c.rating / 5));
      return { ...c, score };
    });
  }

  private buildChain(scored: (Candidate & { score: number })[], settings: Record<string, number>) {
    // Deterministic order: best score, then cheaper, then id — so the same design
    // always produces the same chain and the tests can pin it down.
    // Founding factory partners («شريك مؤسس») go first among factories quoting the same cost.
    const ranked = prioritiseFoundingFactories(
      [...scored].sort(
        (a, b) =>
          b.score - a.score ||
          a.cost.comparedTo(b.cost) ||
          a.manufacturerId.localeCompare(b.manufacturerId),
      ),
    );

    const spread = settings[POLICY_KEYS.CABIN_CHAIN_MAX_SPREAD_PERCENT];
    const ceiling = ranked[0].cost.mul(1 + spread / 100);
    const size = Math.max(1, Math.floor(settings[POLICY_KEYS.CABIN_CHAIN_SIZE]));

    return ranked.filter((c) => c.cost.lte(ceiling)).slice(0, size);
  }
}
