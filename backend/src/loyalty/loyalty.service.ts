import { ConflictException, Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { Decimal, DecimalLike, max, min, round2, toDecimal } from "../common/money.util";

/**
 * Customer loyalty program — "buy more, save more".
 *
 * Tiers are computed from DELIVERED order value over a rolling window
 * (default 90 days), so they can't be gamed by placing-and-cancelling.
 * The discount is funded exclusively from the platform margin of the order
 * being placed, with a hard guard:
 *
 *   discount = min(tierPercent × itemsTotal,
 *                  marginGuard × orderMargin,      // default: half the margin
 *                  remaining monthly discount cap)
 *
 * so the platform can never lose money on a discounted order — worst case it
 * keeps (1 - marginGuard) of its margin. Suppliers are never charged for the
 * discount: order item prices (and therefore sub-order margins/commissions)
 * are reduced proportionally at checkout.
 */

export const LOYALTY_KEYS = {
  ENABLED: "loyalty_enabled", // 1 = on, 0 = off
  WINDOW_DAYS: "loyalty_window_days",
  SILVER_THRESHOLD: "loyalty_silver_threshold_egp",
  GOLD_THRESHOLD: "loyalty_gold_threshold_egp",
  SILVER_DISCOUNT: "loyalty_silver_discount", // fraction, e.g. 0.01
  GOLD_DISCOUNT: "loyalty_gold_discount", // fraction, e.g. 0.02
  MARGIN_GUARD: "loyalty_margin_guard", // max fraction of order margin spendable on discount
  MONTHLY_CAP: "loyalty_monthly_cap_egp", // per-customer EGP cap per calendar month, 0 = no cap
} as const;

export const LOYALTY_DEFAULTS: Record<string, number> = {
  [LOYALTY_KEYS.ENABLED]: 1,
  [LOYALTY_KEYS.WINDOW_DAYS]: 90,
  [LOYALTY_KEYS.SILVER_THRESHOLD]: 50000,
  [LOYALTY_KEYS.GOLD_THRESHOLD]: 150000,
  [LOYALTY_KEYS.SILVER_DISCOUNT]: 0.01,
  [LOYALTY_KEYS.GOLD_DISCOUNT]: 0.02,
  [LOYALTY_KEYS.MARGIN_GUARD]: 0.5,
  [LOYALTY_KEYS.MONTHLY_CAP]: 5000,
};

export type LoyaltyTier = "BRONZE" | "SILVER" | "GOLD";

export interface LoyaltyConfig {
  enabled: boolean;
  windowDays: number;
  silverThreshold: number;
  goldThreshold: number;
  silverDiscount: number;
  goldDiscount: number;
  marginGuard: number;
  monthlyCap: number;
}

export interface LoyaltyProfile {
  enabled: boolean;
  tier: LoyaltyTier;
  discountPercent: number; // percent points for display (1, 2)
  deliveredValueInWindow: number;
  windowDays: number;
  /** Next tier the customer can reach, with how much more delivered GMV it needs. null at GOLD. */
  nextTier: LoyaltyTier | null;
  nextTierThreshold: number | null;
  amountToNextTier: number | null;
  /** Progress (0-1) from current tier floor toward the next threshold, for progress bars. */
  progressToNextTier: number | null;
  monthlyCap: number;
  monthlyDiscountUsed: number;
  monthlyCapRemaining: number; // Infinity-safe: equals monthlyCap when cap disabled
  tiers: Array<{ tier: LoyaltyTier; threshold: number; discountPercent: number }>;
}

@Injectable()
export class LoyaltyService {
  private readonly logger = new Logger(LoyaltyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getConfig(): Promise<LoyaltyConfig> {
    // Read raw rows (not getNumericSettings) so "explicitly 0" — e.g. an admin
    // disabling the monthly cap — is distinguishable from "key missing".
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: Object.values(LOYALTY_KEYS) } },
      select: { key: true, value: true },
    });
    const present = new Map(rows.map((r) => [r.key, parseFloat(r.value)]));
    const get = (key: string) => {
      const raw = present.get(key);
      return raw !== undefined && Number.isFinite(raw) ? raw : LOYALTY_DEFAULTS[key];
    };

    return {
      enabled: get(LOYALTY_KEYS.ENABLED) === 1,
      windowDays: get(LOYALTY_KEYS.WINDOW_DAYS),
      silverThreshold: get(LOYALTY_KEYS.SILVER_THRESHOLD),
      goldThreshold: get(LOYALTY_KEYS.GOLD_THRESHOLD),
      silverDiscount: get(LOYALTY_KEYS.SILVER_DISCOUNT),
      goldDiscount: get(LOYALTY_KEYS.GOLD_DISCOUNT),
      marginGuard: get(LOYALTY_KEYS.MARGIN_GUARD),
      monthlyCap: get(LOYALTY_KEYS.MONTHLY_CAP),
    };
  }

  /** Delivered order value for a customer within the rolling window. */
  private async deliveredValueInWindow(userId: string, windowDays: number): Promise<number> {
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    const agg = await this.prisma.order.aggregate({
      where: { userId, status: "DELIVERED", createdAt: { gte: since } },
      _sum: { total: true },
    });
    return toDecimal(agg._sum.total ?? 0).toNumber();
  }

  /** Loyalty discount already granted this calendar month (cancelled orders don't count). */
  private async monthlyDiscountUsed(
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma
  ): Promise<number> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const agg = await client.order.aggregate({
      where: {
        userId,
        createdAt: { gte: monthStart },
        status: { not: "CANCELLED" },
        loyaltyDiscount: { gt: 0 },
      },
      _sum: { loyaltyDiscount: true },
    });
    return toDecimal(agg._sum.loyaltyDiscount ?? 0).toNumber();
  }

  private tierFor(deliveredValue: number, config: LoyaltyConfig): LoyaltyTier {
    if (deliveredValue >= config.goldThreshold) return "GOLD";
    if (deliveredValue >= config.silverThreshold) return "SILVER";
    return "BRONZE";
  }

  private discountFractionFor(tier: LoyaltyTier, config: LoyaltyConfig): number {
    if (tier === "GOLD") return config.goldDiscount;
    if (tier === "SILVER") return config.silverDiscount;
    return 0;
  }

  /** Full profile for the client UI (badge, progress bar, marketing copy). */
  async getProfile(userId: string): Promise<LoyaltyProfile> {
    const config = await this.getConfig();
    const [delivered, monthlyUsed] = await Promise.all([
      this.deliveredValueInWindow(userId, config.windowDays),
      this.monthlyDiscountUsed(userId),
    ]);

    const tier = config.enabled ? this.tierFor(delivered, config) : "BRONZE";
    const discountFraction = config.enabled ? this.discountFractionFor(tier, config) : 0;

    let nextTier: LoyaltyTier | null = null;
    let nextThreshold: number | null = null;
    let floor = 0;
    if (tier === "BRONZE") {
      nextTier = "SILVER";
      nextThreshold = config.silverThreshold;
      floor = 0;
    } else if (tier === "SILVER") {
      nextTier = "GOLD";
      nextThreshold = config.goldThreshold;
      floor = config.silverThreshold;
    }

    const monthlyCapRemaining =
      config.monthlyCap > 0 ? Math.max(0, config.monthlyCap - monthlyUsed) : config.monthlyCap;

    return {
      enabled: config.enabled,
      tier,
      discountPercent: discountFraction * 100,
      deliveredValueInWindow: Math.round(delivered),
      windowDays: config.windowDays,
      nextTier,
      nextTierThreshold: nextThreshold,
      amountToNextTier: nextThreshold !== null ? Math.max(0, Math.round(nextThreshold - delivered)) : null,
      progressToNextTier:
        nextThreshold !== null && nextThreshold > floor
          ? Math.min(1, Math.max(0, (delivered - floor) / (nextThreshold - floor)))
          : null,
      monthlyCap: config.monthlyCap,
      monthlyDiscountUsed: Math.round(monthlyUsed),
      monthlyCapRemaining: Math.round(monthlyCapRemaining),
      tiers: [
        { tier: "BRONZE", threshold: 0, discountPercent: 0 },
        { tier: "SILVER", threshold: config.silverThreshold, discountPercent: config.silverDiscount * 100 },
        { tier: "GOLD", threshold: config.goldThreshold, discountPercent: config.goldDiscount * 100 },
      ],
    };
  }

  /**
   * Authoritative discount for an order being placed right now.
   * Loss-proof by construction: never exceeds marginGuard × orderMargin.
   */
  async computeOrderDiscount(
    userId: string,
    itemsTotal: DecimalLike,
    orderMargin: DecimalLike
  ): Promise<{ tier: LoyaltyTier; discount: number }> {
    const total = toDecimal(itemsTotal);
    const margin = toDecimal(orderMargin);
    const config = await this.getConfig();
    if (!config.enabled || total.lte(0) || margin.lte(0)) {
      return { tier: "BRONZE", discount: 0 };
    }

    const delivered = await this.deliveredValueInWindow(userId, config.windowDays);
    const tier = this.tierFor(delivered, config);
    const fraction = this.discountFractionFor(tier, config);
    if (fraction <= 0) return { tier, discount: 0 };

    const byTier = total.times(fraction);
    const byMarginGuard = margin.times(config.marginGuard);
    let discount = min(byTier, byMarginGuard);

    if (config.monthlyCap > 0) {
      const used = await this.monthlyDiscountUsed(userId);
      discount = min(discount, max(0, config.monthlyCap - used));
    }

    discount = max(0, discount.floor()); // whole EGP, round down in platform's favor
    if (discount.gt(0)) {
      this.logger.log(
        `Loyalty discount for user ${userId}: tier=${tier}, items=${total}, margin=${margin}, discount=${discount}`
      );
    }
    return { tier, discount: round2(discount).toNumber() };
  }

  /**
   * Re-check the monthly cap inside the order-placement transaction.
   *
   * computeOrderDiscount runs before the transaction, so two checkouts placed
   * at the same moment each read the same "used this month" figure and could
   * together spend past the cap. Call this inside the transaction that creates
   * the order, BEFORE the order row is written: it locks the customer's user
   * row (FOR UPDATE), so concurrent checkouts by the same customer serialize
   * here, and the second one re-reads a total that already includes the first
   * order once it commits. Throws 409 when the discount no longer fits — the
   * item prices were already built around it, so it cannot be shrunk here.
   */
  async assertMonthlyCapInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    discount: DecimalLike
  ): Promise<void> {
    const amount = toDecimal(discount);
    if (amount.lte(0)) return;
    const config = await this.getConfig();
    if (!config.enabled || config.monthlyCap <= 0) return;

    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    // A locking read, not order.aggregate: under REPEATABLE READ the checkout's
    // snapshot was already taken by its earlier plain reads (the stock
    // re-check), so a plain aggregate would still miss an order that a
    // concurrent checkout committed while we waited for the user-row lock.
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const rows = await tx.$queryRaw<Array<{ used: unknown }>>`
      SELECT COALESCE(SUM(loyaltyDiscount), 0) AS used FROM orders
      WHERE userId = ${userId} AND createdAt >= ${monthStart}
        AND status <> 'CANCELLED' AND loyaltyDiscount > 0
      FOR SHARE`;
    const used = toDecimal(String(rows?.[0]?.used ?? 0)).toNumber();
    if (amount.gt(max(0, config.monthlyCap - used))) {
      throw new ConflictException(
        "خصم الولاء الشهري المتاح لحسابك اتغيّر أثناء إتمام الطلب. راجع طلبك وحاول تاني، وهيتحسب الخصم من جديد."
      );
    }
  }
}
