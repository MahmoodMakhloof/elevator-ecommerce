import { Logger } from "@nestjs/common";
import {
  POLICY_DEFAULTS,
  POLICY_KEYS,
  effectiveCreditLimit,
} from "../common/platform-settings.util";
import {
  GroupCandidate,
  SelectionLine,
  SelectionPolicy,
  SelectionResult,
  SupplierCandidate,
  rankSuppliersForGroup,
  selectSuppliers,
} from "./supplier-selection";

/**
 * The one supplier selector (docs/SUPPLIER_SELECTION.md): loads candidate
 * listings + the gating policy, then runs the pure rules in
 * supplier-selection.ts. Used by checkout (OrdersService.planSuppliersForOrder)
 * and every sub-order path (SubOrdersService). Plain class over a Prisma
 * client so callers can pass their transaction client; it never writes.
 */

/** Minimal Prisma surface the selector reads (a PrismaService or a transaction client). */
export type SelectorClient = {
  supplierListing: { findMany: (args: any) => Promise<any[]> };
  systemSetting: { findMany: (args: any) => Promise<Array<{ key: string; value: string }>> };
};

export interface SelectContext {
  /** Order destination zone (Section id); null = no coverage check. */
  destinationSectionId?: string | null;
  excludeSupplierIds?: string[];
}

export class SupplierSelector {
  private readonly logger = new Logger(SupplierSelector.name);

  constructor(private readonly prisma: SelectorClient) {}

  /** reliability_min_score, listing_stale_days, credit_limit_default_egp — defaults on any read failure. */
  async policy(client: SelectorClient = this.prisma): Promise<SelectionPolicy & { creditLimitDefault: number }> {
    const keys = [POLICY_KEYS.RELIABILITY_MIN_SCORE, POLICY_KEYS.LISTING_STALE_DAYS, POLICY_KEYS.CREDIT_LIMIT_DEFAULT];
    const values: Record<string, number> = {};
    let rows: Array<{ key: string; value: string }> = [];
    try {
      rows = (await client.systemSetting.findMany({ where: { key: { in: keys } } })) ?? [];
    } catch (error) {
      this.logger.warn(`Selection policy read failed, using defaults: ${(error as Error).message}`);
    }
    for (const key of keys) {
      const raw = rows.find((r) => r?.key === key)?.value;
      const parsed = raw !== undefined ? parseFloat(raw) : NaN;
      values[key] = Number.isFinite(parsed) ? parsed : POLICY_DEFAULTS[key] ?? 0;
    }
    return {
      reliabilityMin: values[POLICY_KEYS.RELIABILITY_MIN_SCORE],
      staleDays: values[POLICY_KEYS.LISTING_STALE_DAYS],
      creditLimitDefault: values[POLICY_KEYS.CREDIT_LIMIT_DEFAULT],
      now: Date.now(),
    };
  }

  /** ACTIVE listings of these items, with what the gates need about their suppliers. */
  async loadCandidates(
    itemIds: string[],
    ctx: SelectContext & { creditLimitDefault: number },
    client: SelectorClient = this.prisma,
  ): Promise<SupplierCandidate[]> {
    const ids = [...new Set(itemIds.filter(Boolean))];
    if (ids.length === 0) return [];
    const dest = ctx.destinationSectionId ?? null;
    const listings =
      (await client.supplierListing.findMany({
        where: { itemId: { in: ids }, status: "ACTIVE" },
        include: {
          supplier: {
            select: {
              id: true,
              companyName: true,
              isActive: true,
              isVerified: true,
              reliabilityScore: true,
              commissionBalance: true,
              creditLimit: true,
              ...(dest ? { sections: { where: { sectionId: dest }, select: { sectionId: true, isActive: true } } } : {}),
            },
          },
        },
      })) ?? [];
    return listings.map((l: any) => toCandidate(l, dest, ctx.creditLimitDefault));
  }

  /** Checkout and sub-order creation: one decision per line. */
  async select(lines: SelectionLine[], ctx: SelectContext = {}, client: SelectorClient = this.prisma): Promise<SelectionResult> {
    const policy = await this.policy(client);
    const candidates = await this.loadCandidates(lines.map((l) => l.itemId), { ...ctx, creditLimitDefault: policy.creditLimitDefault }, client);
    return selectSuppliers(lines, candidates, { ...policy, excludeSupplierIds: ctx.excludeSupplierIds });
  }

  /** Parked retry, timeout reassignment and the admin list: one supplier for all these lines. */
  async rankForGroup(lines: SelectionLine[], ctx: SelectContext = {}, client: SelectorClient = this.prisma): Promise<GroupCandidate[]> {
    const policy = await this.policy(client);
    const candidates = await this.loadCandidates(lines.map((l) => l.itemId), { ...ctx, creditLimitDefault: policy.creditLimitDefault }, client);
    return rankSuppliersForGroup(lines, candidates, { ...policy, excludeSupplierIds: ctx.excludeSupplierIds });
  }
}

const n = (v: unknown): number => {
  const x = Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * One listing row → candidate. Coverage keeps the long-standing rule: a
 * supplier is out of coverage only when it has explicitly switched the
 * destination zone off (a trader_sections row with isActive=false); no row
 * means it delivers everywhere.
 */
export function toCandidate(l: any, destinationSectionId: string | null, creditLimitDefault: number): SupplierCandidate {
  const s = l.supplier ?? {};
  const zone = destinationSectionId
    ? (s.sections ?? []).find((z: any) => z.sectionId === destinationSectionId)
    : undefined;
  const limit = effectiveCreditLimit(s.creditLimit == null ? null : n(s.creditLimit), creditLimitDefault);
  return {
    supplierId: l.supplierId,
    itemId: l.itemId,
    listingId: l.id,
    listingPrice: n(l.supplierPrice),
    stock: l.stock ?? 0,
    reservedStock: l.reservedStock ?? 0,
    isActive: s.isActive === true,
    isVerified: s.isVerified === true,
    reliabilityScore: s.reliabilityScore ?? null,
    overCreditLimit: n(s.commissionBalance) >= limit,
    coversDestination: !(zone && zone.isActive === false),
    supplierScore: l.supplierScore ?? 0,
    updatedAt: l.updatedAt ?? null,
    companyName: s.companyName ?? null,
  };
}
