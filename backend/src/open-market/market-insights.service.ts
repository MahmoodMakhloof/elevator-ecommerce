import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { t } from '../i18n/i18n';
import { DAY_MS } from './market-policy';
import { readMarketSettings } from './market-settings';
import { MarketSettings, MarketTier, effectiveTier, marketOfferGate, marketUsage, monthStart } from './market-phase';
import { PriceStats, marketHint, partKey, pricePointsOf, priceStats } from './market-match';
import { RequestLine } from './market-lines';
import { placementCategoryKeys } from './market-featured';
import { NOT_CANCELLED_DEAL } from './concierge-offers';

/** Price data behind the customer hint: last 180 days, per country, refreshed every 10 minutes. */
const HINT_WINDOW_MS = 180 * DAY_MS;
const HINT_CACHE_MS = 10 * 60_000;
const HINT_MAX_OFFERS = 3000;

/**
 * Read-side helpers the open market needs on every request: the trader's plan
 * (profit switch `market.phase`), subscriber ranking, the deal-confirmation
 * state and the «قريب من متوسط السوق» price hint. Lives in OpenMarketModule so
 * OpenMarketService can use it without importing the extras module.
 */
@Injectable()
export class MarketInsightsService {
  private readonly logger = new Logger(MarketInsightsService.name);
  private hints = new Map<string, { at: number; stats: Map<string, PriceStats> }>();

  constructor(private readonly prisma: PrismaService) {}

  settings(fresh = false): Promise<MarketSettings> {
    return readMarketSettings(this.prisma, fresh);
  }

  async tierOf(traderId: string, now = new Date()): Promise<MarketTier> {
    const plan = await this.prisma.marketTraderPlan.findUnique({ where: { traderId } });
    return effectiveTier({ tier: (plan?.tier as MarketTier) ?? 'FREE', subscribedUntil: plan?.subscribedUntil ?? null }, now);
  }

  /** New offers this calendar month (UTC): what the quota counts (edits are free). */
  usedThisMonth(traderId: string, now = new Date(), db: { partOffer: { count: (a: any) => Promise<number> } } = this.prisma): Promise<number> {
    // Offers an admin entered on the trader's behalf (concierge) are not the trader's quota.
    return db.partOffer.count({ where: { traderId, source: 'TRADER', createdAt: { gte: monthStart(now) } } });
  }

  /** GET /trader/market/plan: phase, tier, usage meter («استخدمت ٧ من ٢٠ عرض هذا الشهر»). */
  async usage(traderId: string, now = new Date()) {
    const [s, tier, used] = await Promise.all([this.settings(), this.tierOf(traderId, now), this.usedThisMonth(traderId, now)]);
    const plan = await this.prisma.marketTraderPlan.findUnique({ where: { traderId }, select: { subscribedUntil: true } });
    return { ...marketUsage({ phase: s.phase, tier, usedThisMonth: used, freeOffersPerMonth: s.freeOffersPerMonth, now }), subscribedUntil: plan?.subscribedUntil ?? null };
  }

  /** Throws 402 MARKET_QUOTA_EXCEEDED (with the upsell data) when a NEW offer is over the monthly quota. */
  /**
   * With `tx` (the transaction that creates the offer): the trader row is
   * locked FOR UPDATE first and the month is counted inside it, so concurrent
   * new offers of one trader serialise and can never exceed the quota (the
   * count and the insert are one atomic step). Without `tx`: a quick pre-check.
   */
  async assertCanSendNew(traderId: string, locale: string, now = new Date(), tx?: any): Promise<void> {
    const s = await this.settings();
    if (s.phase === 'OPEN') return;
    if (tx) await tx.$queryRaw`SELECT id FROM trader_profiles WHERE id = ${traderId} FOR UPDATE`;
    const [tier, used] = await Promise.all([this.tierOf(traderId, now), this.usedThisMonth(traderId, now, tx ?? this.prisma)]);
    const gate = marketOfferGate({ phase: s.phase, tier, usedThisMonth: used, freeOffersPerMonth: s.freeOffersPerMonth, now });
    if (gate.allowed === true) return;
    throw new HttpException(
      {
        statusCode: 402,
        code: 'MARKET_QUOTA_EXCEEDED',
        message: t(locale, 'market.quota.exceeded', { limit: gate.limit }),
        limit: gate.limit,
        resetsAt: gate.resetsAt,
        upsell: { path: '/dashboard/market/plan', app: '/trader/market-plan' },
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }

  /** Traders (of these ids) with an active subscription or exempt, for ranking. */
  async subscriberIds(traderIds: string[], now = new Date()): Promise<Set<string>> {
    if (!traderIds.length) return new Set();
    const rows = await this.prisma.marketTraderPlan.findMany({ where: { traderId: { in: traderIds } } });
    return new Set(rows.filter((r) => effectiveTier({ tier: r.tier as MarketTier, subscribedUntil: r.subscribedUntil }, now) === 'SUBSCRIBED').map((r) => r.traderId));
  }

  /**
   * «ظهور مميز»: of these traders, the ones featured right now in this category
   * (or its parent) of this country. Always empty while `market.featuredEnabled`
   * is off, so no badge and no ranking effect reach customers.
   */
  async featuredIds(traderIds: string[], categoryId: string | null | undefined, countryCode: string, now = new Date()): Promise<Set<string>> {
    if (!traderIds.length || !categoryId) return new Set();
    if (!(await this.settings()).featuredEnabled) return new Set();
    const cat = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { parentId: true } });
    const rows = await this.prisma.marketFeaturedPlacement.findMany({
      where: {
        traderId: { in: traderIds },
        categoryId: { in: placementCategoryKeys(categoryId, cat?.parentId) },
        countryCode,
        status: 'ACTIVE',
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
      select: { traderId: true },
    });
    return new Set(rows.map((r) => r.traderId));
  }

  /** Confirmed (BOUGHT) open-market deals per trader: «صفقات مؤكدة». */
  async confirmedDeals(traderIds: string[]): Promise<Map<string, number>> {
    if (!traderIds.length) return new Map();
    const rows = await this.prisma.marketDeal.groupBy({ by: ['traderId'], where: { traderId: { in: traderIds }, outcome: 'BOUGHT', ...NOT_CANCELLED_DEAL }, _count: { _all: true } });
    return new Map(rows.map((r) => [r.traderId as string, r._count._all]));
  }

  /** Per line number: the market hint for each offer's unit price is computed by the client from these stats. */
  async lineMarketStats(countryCode: string, lines: RequestLine[], now = new Date()): Promise<Record<number, { median: number; count: number; currency: string }>> {
    const stats = await this.countryStats(countryCode, now).catch((err) => {
      this.logger.warn(`Price stats failed: ${(err as Error).message}`);
      return new Map<string, PriceStats>();
    });
    const out: Record<number, { median: number; count: number; currency: string }> = {};
    for (const l of lines) {
      const s = stats.get(partKey(l.name));
      if (s && s.count >= 5) out[l.no] = { median: s.median, count: s.count, currency: s.currency };
    }
    return out;
  }

  /** `{ near, median, count }` for one unit price, or null (fewer than 5 data points, or not near the median). */
  hintFor(unitPrice: number, stats: { median: number; count: number } | undefined) {
    return marketHint(unitPrice, stats);
  }

  private async countryStats(countryCode: string, now: Date): Promise<Map<string, PriceStats>> {
    const hit = this.hints.get(countryCode);
    if (hit && now.getTime() - hit.at < HINT_CACHE_MS) return hit.stats;
    const offers = await this.prisma.partOffer.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - HINT_WINDOW_MS) }, hiddenAt: null, request: { countryCode } },
      orderBy: { createdAt: 'desc' },
      take: HINT_MAX_OFFERS,
      select: {
        id: true,
        traderId: true,
        currency: true,
        createdAt: true,
        options: true,
        lineItems: true,
        request: { select: { id: true, reference: true, title: true, quantity: true, lines: true, countryCode: true } },
      },
    });
    const map = new Map<string, PriceStats>();
    for (const s of priceStats(offers.flatMap((o) => pricePointsOf(o)))) if (!map.has(s.key)) map.set(s.key, s);
    this.hints.set(countryCode, { at: now.getTime(), stats: map });
    return map;
  }
}
