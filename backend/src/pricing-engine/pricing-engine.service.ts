import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { COMMISSION_BANDS_KEY, DEFAULT_COMMISSION_BANDS } from "./commission-bands";
import {
  COMMISSION_SETTING_KEYS,
  CommissionScheme,
  commissionForSupplierPrice,
  resolveCommissionScheme,
  resolveMinimumMarginRate,
} from "./commission-policy";
import { Decimal, DecimalLike, round2, toDecimal } from "../common/money.util";
import {
  DEFAULT_PRO_DISCOUNT_SETTINGS,
  PRO_DISCOUNT_KEYS,
  ProDiscountSettings,
  ProPricingContext,
  ProType,
  buildProPricingContext,
  overlayProPrice,
  parseProDiscountSettings,
  verifiedProType,
} from "./pro-discount";

export interface PricingContext {
  itemId: string;
  clientId?: string;
  supplierListings: Array<{
    supplierId: string;
    supplierPrice: DecimalLike;
    stock: number;
    reservedStock?: number;
    leadTimeDays: number;
  }>;
}

export interface PricingResult {
  finalPrice: number;
  selectedSupplierId?: string;
  internalSupplierPrice?: number;
  adminMargin?: number;
  commission?: number; // Added: platform commission
  commissionRate?: number; // Added: applied commission rate
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
  };
  /**
   * Set only when a verified pro got a discount (getItemPrice opts.proType;
   * see pro-discount.ts): the price everyone else pays. finalPrice is then
   * the pro price, always < regularPrice. Suppliers are unaffected: the
   * difference comes out of Montra's commission.
   */
  regularPrice?: number;
  /** The verified pro type the discount was computed for. */
  proType?: ProType;
  /** % of Montra's commission waived (admin setting for proType). */
  proDiscountPct?: number;
  /** Per-unit discount (regularPrice − finalPrice). */
  proDiscount?: number;
  /** Montra's per-unit margin vs the selected supplier at the regular price. */
  proCommissionBefore?: number;
  /**
   * Highest supplier price checkout may plan for this line so Montra keeps
   * its minimum margin at the discounted price.
   */
  proSupplierCeiling?: number;
}

@Injectable()
export class PricingEngineService {
  constructor(private prisma: PrismaService) {}

  /**
   * Commission settings change rarely (an admin edits them by hand) but were
   * read four rows at a time on EVERY getItemPrice call — and that is called
   * once per item across a catalogue page, so a 60-item page issued ~240
   * settings queries alone. A short in-process cache collapses that to one
   * pass per window while still picking an admin's edit up promptly.
   *
   * Deliberately per-process and not Redis: it is a tiny, idempotent read, and
   * a stale window of seconds is harmless — the authoritative price is
   * recomputed inside the order transaction at checkout regardless.
   */
  private static readonly SETTINGS_CACHE_TTL_MS = 30_000;

  /**
   * How far above the selected supplier's price a listing may sit and still
   * count as a real competitor when building the price floor.
   *
   * Set at 10x deliberately: an existing test pins a 1,000 vs 5,000 spread as
   * a legitimate competitor that the floor must still clear, and that is a
   * business rule, not an accident. This guard is therefore aimed only at
   * values that cannot be real pricing — a misplaced digit or a unit mix-up
   * (100 keyed as 10,000) — and leaves ordinary quality/origin spread alone.
   */
  private static readonly OUTLIER_MULTIPLE = 10;
  private settingsCache: {
    scheme: CommissionScheme;
    minimumMarginRate: number;
    pro: ProDiscountSettings;
  } | null = null;
  private settingsCacheExpiresAt = 0;

  /**
   * Get commission configuration from system settings
   */
  private async getCommissionConfig(): Promise<{
    scheme: CommissionScheme;
    minimumMarginRate: number;
    pro: ProDiscountSettings;
  }> {
    if (this.settingsCache && Date.now() < this.settingsCacheExpiresAt) {
      return this.settingsCache;
    }

    const [rateConfig, capConfig, marginConfig, bandsConfig] = await Promise.all([
      this.prisma.systemSetting.findUnique({
        where: { key: COMMISSION_SETTING_KEYS.FLAT_RATE },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: COMMISSION_SETTING_KEYS.FLAT_CAP_EGP },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: COMMISSION_SETTING_KEYS.MINIMUM_MARGIN_RATE },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: COMMISSION_BANDS_KEY },
      }),
    ]);

    // Degressive bands are the primary scheme. If the setting row doesn't exist
    // yet, create it with the recommended defaults (5% → 3% → 1.5% marginal).
    // An admin can later edit the bands or blank the value to fall back to the
    // legacy flat rate + fixed cap.
    // The scheme itself is decided by the one resolver (commission-policy.ts):
    // missing row → default bands, valid → bands, invalid → flat rate + cap.
    if (!bandsConfig) {
      try {
        await this.prisma.systemSetting.create({
          data: {
            key: COMMISSION_BANDS_KEY,
            value: JSON.stringify(DEFAULT_COMMISSION_BANDS),
            category: "pricing",
            label: "Degressive Commission Bands",
            description:
              "Marginal commission brackets applied to each item's supplier price. JSON array ordered by upTo ascending; last band upTo=null. Empty/invalid value falls back to flat commission_rate + commission_max_cap_egp.",
          },
        });
        console.log("[PRICING] Created commission_bands setting with default degressive bands");
      } catch (error) {
        console.warn("[PRICING] Failed to create commission_bands setting, pricing with the default bands:", error);
      }
    }

    // If minimum_margin_rate doesn't exist, create it with default value
    if (!marginConfig) {
      try {
        await this.prisma.systemSetting.create({
          data: {
            key: "minimum_margin_rate",
            value: "0.01",
            category: "pricing",
            label: "Minimum Margin Rate (%)",
            description: "Minimum margin rate to ensure selling price is always greater than supplier price (e.g., 0.01 for 1%)",
          },
        });
        console.log("[PRICING] Created minimum_margin_rate setting with default value 0.01 (1%)");
      } catch (error) {
        console.warn("[PRICING] Failed to create minimum_margin_rate setting, using default:", error);
      }
    }

    const config = {
      scheme: resolveCommissionScheme({
        bands: bandsConfig?.value,
        bandsRowExists: !!bandsConfig,
        flatRate: rateConfig?.value,
        flatCap: capConfig?.value,
      }),
      minimumMarginRate: resolveMinimumMarginRate(marginConfig?.value),
      pro: await this.loadProDiscountSettings(),
    };
    this.settingsCache = config;
    this.settingsCacheExpiresAt =
      Date.now() + PricingEngineService.SETTINGS_CACHE_TTL_MS;
    return config;
  }

  /**
   * Verified pro discount settings (admin settings tab "pro"). A failed read
   * means no discount — never a wrong one.
   */
  /** Also read by checkout to cap pro + loyalty together. */
  getProDiscountSettings(): Promise<ProDiscountSettings> {
    return this.loadProDiscountSettings();
  }

  private async loadProDiscountSettings(): Promise<ProDiscountSettings> {
    try {
      const rows = await this.prisma.systemSetting.findMany({
        where: { key: { in: Object.values(PRO_DISCOUNT_KEYS) } },
      });
      const values: Record<string, string> = {};
      for (const row of rows ?? []) values[row.key] = row.value;
      return parseProDiscountSettings(values);
    } catch (error) {
      console.warn(
        "[PRICING] Failed to read pro discount settings, discount off:",
        (error as Error)?.message ?? error
      );
      return DEFAULT_PRO_DISCOUNT_SETTINGS;
    }
  }

  /**
   * Calculate final display price for an item
   * This is the main pricing algorithm
   */
  async calculatePrice(context: PricingContext): Promise<PricingResult> {
    if (!context.supplierListings || context.supplierListings.length === 0) {
      throw new Error("No supplier listings available for this item");
    }

    // Candidates are listings that can fulfil a new order now: physical stock
    // not already reserved by pending orders. A listing whose stock is all
    // reserved used to stay in: as the cheapest it became the "selected"
    // supplier, set the commission base and the lead time, and pulled the
    // customer price down to the floor of a supplier it could not sell for.
    // Its price is history, not a quote; the fallback below covers an item
    // with no fulfillable listing at all.
    const availableListings = context.supplierListings.filter(
      (listing) => listing.stock - (listing.reservedStock || 0) > 0
    );

    if (availableListings.length === 0) {
      // Nothing fulfillable (no stock, or all of it reserved): a display
      // price only — the average of supplier prices — with zero stock, so
      // checkout refuses it. Unchanged policy for out-of-stock items.
      const prices = context.supplierListings.map((l) => toDecimal(l.supplierPrice));
      const avgSupplierPrice = prices
        .reduce((sum, p) => sum.plus(p), new Decimal(0))
        .div(prices.length);

      return {
        finalPrice: round2(avgSupplierPrice).toNumber(),
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      };
    }

    // Select best supplier based on multiple factors
    const bestSupplier = this.selectBestSupplier(availableListings, context);
    const bestPrice = toDecimal(bestSupplier.supplierPrice);

    // Highest CREDIBLE supplier price. The floor below deliberately clears the
    // dearest supplier so a refusal by the cheapest stays invisible to the
    // customer — but that also meant one mistyped listing (10,000 where 100
    // was meant) repriced the product for the whole marketplace. The
    // price-deviation guard pauses such a listing when it is edited, but the
    // FIRST listing on an item has no reference to deviate from, so nothing
    // catches it.
    //
    // Anything above OUTLIER_MULTIPLE × the selected price is not a competitor,
    // it is a data-entry error, and it is excluded from the floor only — the
    // listing itself is untouched and still sells at its own price.
    const outlierCeiling = bestPrice.times(
      PricingEngineService.OUTLIER_MULTIPLE
    );
    const credibleListings = availableListings.filter((l) =>
      toDecimal(l.supplierPrice).lte(outlierCeiling)
    );
    const excludedCount = availableListings.length - credibleListings.length;
    if (excludedCount > 0) {
      console.warn(
        `[PRICING] Item ${context.itemId}: ${excludedCount} listing(s) above ` +
          `${PricingEngineService.OUTLIER_MULTIPLE}x the selected price ` +
          `(${bestPrice}) excluded from the price floor — likely mis-keyed.`
      );
    }
    const maxSupplierPrice = Decimal.max(
      ...credibleListings.map((l) => toDecimal(l.supplierPrice))
    );

    // Get commission configuration
    const commissionConfig = await this.getCommissionConfig();

    // Commission from the one resolver (commission-policy.ts): degressive
    // marginal bands, or the legacy min(S × rate, cap) while the bands row is
    // invalid. The flat branch stays in Decimal so S × rate never picks up
    // float noise before the whole-pound ceil below.
    const scheme = commissionConfig.scheme;
    const commission =
      scheme.kind === "BANDED"
        ? toDecimal(commissionForSupplierPrice(bestPrice.toNumber(), scheme))
        : Decimal.min(bestPrice.times(scheme.rate), new Decimal(scheme.maxCap));

    // Initial price = supplier base price + commission
    const initialPrice = bestPrice.plus(commission);

    // Calculate minimum required price to ensure profit (based on selected supplier)
    const minimumRequiredPrice = bestPrice.times(
      new Decimal(1).plus(commissionConfig.minimumMarginRate)
    );

    // Calculate minimum price based on maximum supplier price (using minimumMarginRate from settings)
    // This ensures the final price is always at least (minimumMarginRate)% above the most expensive supplier
    const minimumPriceAboveMax = maxSupplierPrice.times(
      new Decimal(1).plus(commissionConfig.minimumMarginRate)
    );

    // Final price = max(initialPrice, minimumRequiredPrice, minimumPriceAboveMax) to guarantee profit
    // This ensures: 1) profit margin on selected supplier, 2) price is always above the most expensive supplier
    const unroundedPrice = Decimal.max(
      initialPrice,
      minimumRequiredPrice,
      minimumPriceAboveMax
    );

    // Customer prices are shown without piastres, so store them as whole pounds
    // too — otherwise a stored 343.99 displays as 344 while invoices sum 343.99.
    // Round UP, never to nearest: the adjustment may only ever add margin, which
    // keeps every guarantee above intact.
    const finalPrice = unroundedPrice.ceil();

    // Admin margin is the difference between final price and supplier price
    const adminMargin = finalPrice.minus(bestPrice);

    // Log pricing calculation for debugging
    if (unroundedPrice.gt(initialPrice)) {
      const appliedRule = unroundedPrice.equals(minimumPriceAboveMax)
        ? "max supplier price rule (0.1% above)"
        : finalPrice.equals(minimumRequiredPrice)
        ? "minimum margin rate"
        : "both rules";

      console.log(
        `[PRICING] Price adjustment applied for item ${context.itemId}: ` +
        `Selected Supplier: ${bestPrice}, Max Supplier: ${maxSupplierPrice}, ` +
        `Initial: ${initialPrice}, Final: ${finalPrice}, Rule: ${appliedRule}`
      );
    }

    // Safety check: warn if final price is still less than max supplier price (should never happen)
    if (finalPrice.lt(maxSupplierPrice)) {
      console.error(
        `[PRICING] ERROR: Final price (${finalPrice}) is less than max supplier price (${maxSupplierPrice}) for item ${context.itemId}. ` +
        `Initial: ${initialPrice}, Minimum Required: ${minimumRequiredPrice}, Minimum Above Max: ${minimumPriceAboveMax}`
      );
    }

    // Additional check: warn if final price is less than selected supplier price
    if (finalPrice.lt(bestPrice)) {
      console.error(
        `[PRICING] ERROR: Final price (${finalPrice}) is less than selected supplier price (${bestPrice}) for item ${context.itemId}.`
      );
    }

    // Calculate stock availability. Available = physical stock minus reservations
    // already held by pending orders.
    const totalStock = availableListings.reduce(
      (sum, l) => sum + Math.max(0, l.stock - (l.reservedStock || 0)),
      0
    );
    const lowestLeadTime = Math.min(
      ...availableListings.map((l) => l.leadTimeDays)
    );

    return {
      finalPrice: round2(finalPrice).toNumber(),
      selectedSupplierId: bestSupplier.supplierId,
      internalSupplierPrice: bestPrice.toNumber(),
      adminMargin: round2(adminMargin).toNumber(),
      commission: round2(commission).toNumber(),
      // Effective rate actually applied (with bands this varies by price)
      commissionRate:
        bestPrice.gt(0)
          ? commission.div(bestPrice).toNumber()
          : scheme.kind === "FLAT_CAPPED"
          ? scheme.rate
          : scheme.bands[0]?.rate ?? 0,
      stockAvailability: {
        totalStock,
        lowestLeadTime,
      },
    };
  }

  /**
   * Select best supplier based on:
   * - Lowest supplier_price
   * - Highest stock
   * - Best lead_time
   * - Optional preferred_score
   */
  private selectBestSupplier(
    listings: Array<{
      supplierId: string;
      supplierPrice: DecimalLike;
      stock: number;
      leadTimeDays: number;
    }>,
    context: PricingContext
  ) {
    // Score each supplier
    const maxPrice = Decimal.max(
      ...listings.map((l) => toDecimal(l.supplierPrice))
    );
    const maxStock = Math.max(...listings.map((l) => l.stock));
    const maxLead = Math.max(...listings.map((l) => l.leadTimeDays));

    const scored = listings.map((listing) => {
      const price = toDecimal(listing.supplierPrice);

      // Normalize scores (higher is better)
      const priceScore = maxPrice.isZero()
        ? 100
        : new Decimal(100)
            .minus(price.div(maxPrice).times(100))
            .toNumber();
      const stockScore =
        maxStock === 0 ? 0 : (listing.stock / maxStock) * 100;
      const leadTimeScore =
        maxLead === 0 ? 100 : (1 - listing.leadTimeDays / maxLead) * 100;

      // Weighted combination
      const totalScore =
        priceScore * 0.5 + // 50% weight on price
        stockScore * 0.3 + // 30% weight on stock
        leadTimeScore * 0.2; // 20% weight on lead time

      return {
        ...listing,
        score: totalScore,
      };
    });

    // Sort by score (descending) and return best
    scored.sort((a, b) => b.score - a.score);
    return scored[0];
  }

  /**
   * Get pricing for an item (public API)
   * This method fetches all supplier listings and calculates the final price
   */
  /** Short cache of a user's verified pro type (one read per user per minute, not per item). */
  private static readonly PRO_CACHE_TTL_MS = 60_000;
  private proCache = new Map<string, { proType: ProType | null; until: number }>();

  /** The customer's verified pro type (User.proVerifiedAt + proType), or null. */
  async getProType(userId?: string | null): Promise<ProType | null> {
    if (!userId) return null;
    const hit = this.proCache.get(userId);
    if (hit && hit.until > Date.now()) return hit.proType;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { proVerifiedAt: true, proType: true },
    });
    const proType = verifiedProType(user);
    if (this.proCache.size > 5000) this.proCache.clear();
    this.proCache.set(userId, { proType, until: Date.now() + PricingEngineService.PRO_CACHE_TTL_MS });
    return proType;
  }

  /**
   * Price for a customer: like getItemPrice, but a verified pro gets Montra's
   * commission discount (pro-discount.ts). Use for customer-facing prices that
   * checkout must honour (item detail, cart check). Checkout itself reads the
   * user row uncached and calls getItemPrice with the proType.
   */
  async getCustomerItemPrice(itemId: string, clientId?: string | null): Promise<PricingResult> {
    const proType = await this.getProType(clientId);
    return this.getItemPrice(itemId, clientId ?? undefined, { proType });
  }

  async getItemPrice(
    itemId: string,
    clientId?: string,
    opts: { proType?: ProType | null } = {}
  ): Promise<PricingResult> {
    // Fetch all active supplier listings for this item
    const allListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
      },
      include: {
        supplier: {
          select: { isActive: true, isVerified: true },
        },
      },
    });

    if (allListings.length === 0) {
      throw new BadRequestException("No active supplier listings found for this item");
    }

    // Listings owned by deactivated or unverified traders must never drive
    // the public price or count as purchasable stock.
    const listings = allListings.filter(
      (l) => l.supplier.isActive && l.supplier.isVerified
    );

    if (listings.length === 0) {
      // The item is listed, but only by suppliers the platform has disabled
      // or not yet verified — publicly it is unavailable and unpriced.
      return {
        finalPrice: 0,
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      };
    }

    // No demand score. It was computed here from an order.count per item —
    // so a signed-in shopper paid one extra COUNT per product on every
    // catalogue page — and calculatePrice never read it. Same for timeOfDay.
    // If demand-based pricing is ever wanted, it needs a design, not a field
    // that silently costs a query and changes nothing.
    const context: PricingContext = {
      itemId,
      clientId,
      supplierListings: listings.map((l) => ({
        supplierId: l.supplierId,
        supplierPrice: l.supplierPrice,
        stock: l.stock,
        reservedStock: l.reservedStock,
        leadTimeDays: l.leadTimeDays,
      })),
    };

    const regular = await this.calculatePrice(context);
    if (!opts.proType) return regular;
    return this.applyProDiscount(regular, opts.proType);
  }

  /**
   * A verified pro's price: part of Montra's commission waived (pro-discount.ts).
   * Suppliers and the selected supplier are untouched; only finalPrice and
   * adminMargin go down. Unpriceable results (no stock) stay as they are.
   */
  async applyProDiscount(regular: PricingResult, proType: ProType): Promise<PricingResult> {
    if (regular.internalSupplierPrice === undefined || regular.commission === undefined) return regular;
    const config = await this.getCommissionConfig();
    return this.applyProOverlay(
      regular,
      buildProPricingContext(proType, config.pro, config.minimumMarginRate),
    );
  }

  /**
   * The customer's pro pricing context, resolved once for a whole list
   * (cached pro type + cached settings: no per-item query). Null for guests,
   * unverified accounts, a disabled discount or a 0% type. A failed lookup is
   * null too: never a wrong discount, just the regular price.
   */
  async getProPricingContext(userId?: string | null): Promise<ProPricingContext | null> {
    if (!userId) return null;
    try {
      const proType = await this.getProType(userId);
      if (!proType) return null;
      const config = await this.getCommissionConfig();
      return buildProPricingContext(proType, config.pro, config.minimumMarginRate);
    } catch (error) {
      console.warn("[PRICING] Pro context lookup failed, regular prices:", (error as Error)?.message ?? error);
      return null;
    }
  }

  /**
   * Overlay the pro price on an already-computed regular result (sync, no
   * query). Same math and fields as getItemPrice(…, { proType }), so a list
   * shows exactly what the item page, the cart check and checkout charge.
   */
  applyProOverlay(regular: PricingResult, ctx: ProPricingContext | null | undefined): PricingResult {
    const pro = overlayProPrice(regular, ctx);
    if (!pro || !ctx) return regular;
    return {
      ...regular,
      finalPrice: pro.price,
      adminMargin: pro.commissionAfter,
      regularPrice: pro.regularPrice,
      proType: ctx.proType,
      proDiscountPct: pro.waiverPct,
      proDiscount: pro.discount,
      proCommissionBefore: pro.commissionBefore,
      proSupplierCeiling: pro.supplierCeiling,
    };
  }
}
