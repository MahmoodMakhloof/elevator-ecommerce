import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { TraderDealReport } from "../open-market/market-deals";
import { traderDealReportsFor, traderReportOf } from "../open-market/trader-deal-reports";

/**
 * «الصفقات المؤكدة» across the four off-platform markets, in one list for the
 * admin (GET /admin/deals). Montra is not a party to any of these deals; each
 * row is what one side reported (or, for tenders, the award itself):
 *
 *   MARKET   open market: the customer answered «اشتريت» (MarketDeal OPEN, BOUGHT)
 *   USED     used market: the buyer answered «اشتريت» (MarketDeal USED, BOUGHT)
 *   SERVICES services: the customer answered «اتفقت» (ServiceDeal HIRED)
 *   TENDERS  a tender was awarded (Tender AWARDED; amount = the winning bid)
 *
 * Amounts stay in their own currency (no conversion): totals are per currency.
 */

export const DEAL_MARKETS = ["MARKET", "USED", "SERVICES", "TENDERS"] as const;
export type DealMarket = (typeof DEAL_MARKETS)[number];

export interface ConfirmedDeal {
  market: DealMarket;
  id: string;
  at: Date;
  countryCode: string | null;
  amount: number | null;
  currency: string | null;
  /** Who sold / was hired / won (trader, seller, provider, tender reference). */
  counterparty: string | null;
  /** Admin page that shows the underlying request, listing, job or tender. */
  href: string | null;
  /** MARKET rows only: the trader's own «هل تمت الصفقة؟» answer beside the customer's, or null. */
  traderReport?: TraderDealReport | null;
}

export interface DealsQuery {
  market?: DealMarket;
  countryCode?: string;
  from?: Date;
  to?: Date;
  page?: number;
  limit?: number;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number((v as any)?.toString?.() ?? v);
  return Number.isFinite(n) ? n : null;
};

/** Newest first, then a stable tie-break so pages never repeat a row. */
export function mergeDeals(lists: ConfirmedDeal[][]): ConfirmedDeal[] {
  return lists
    .flat()
    .sort((a, b) => b.at.getTime() - a.at.getTime() || (a.market + a.id).localeCompare(b.market + b.id));
}

/** Sum per market and currency (rows without an amount count, but add nothing). */
export function dealTotals(rows: Array<{ market: DealMarket; amount: number | null; currency: string | null }>) {
  const out: Record<string, { count: number; withAmount: number; amounts: Record<string, number> }> = {};
  for (const m of DEAL_MARKETS) out[m] = { count: 0, withAmount: 0, amounts: {} };
  for (const r of rows) {
    const t = out[r.market];
    t.count++;
    if (r.amount != null && r.currency) {
      t.withAmount++;
      t.amounts[r.currency] = Math.round(((t.amounts[r.currency] ?? 0) + r.amount) * 1000) / 1000;
    }
  }
  return out;
}

@Injectable()
export class AdminDealsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: DealsQuery) {
    const page = Math.max(1, Math.floor(q.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(q.limit ?? 30)));
    // Every source is read up to the end of the requested page, merged, then sliced.
    const take = page * limit;
    const range = q.from || q.to ? { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) } : undefined;
    const country = q.countryCode ? { countryCode: q.countryCode } : {};
    const wants = (m: DealMarket) => !q.market || q.market === m;

    const marketWhere = (market: "OPEN" | "USED") => ({
      market,
      outcome: "BOUGHT" as const,
      ...country,
      ...(range ? { answeredAt: range } : {}),
    });
    const serviceWhere = { answer: "HIRED" as const, ...country, ...(range ? { answeredAt: range } : {}) };
    const tenderWhere = { status: "AWARDED" as const, awardedAt: range ?? { not: null }, ...country };

    const [open, used, services, tenders] = await Promise.all([
      wants("MARKET") ? this.marketRows("OPEN", marketWhere("OPEN"), take) : [],
      wants("USED") ? this.marketRows("USED", marketWhere("USED"), take) : [],
      wants("SERVICES") ? this.serviceRows(serviceWhere, take) : [],
      wants("TENDERS") ? this.tenderRows(tenderWhere, take) : [],
    ]);
    const merged = mergeDeals([open, used, services, tenders]);

    // Totals over the whole filter (not just this page): amounts only, small selects.
    const [openAll, usedAll, servicesAll, tendersAll] = await Promise.all([
      wants("MARKET") ? this.prisma.marketDeal.findMany({ where: marketWhere("OPEN"), select: { amount: true, currency: true } }) : [],
      wants("USED") ? this.prisma.marketDeal.findMany({ where: marketWhere("USED"), select: { amount: true, currency: true } }) : [],
      wants("SERVICES") ? this.prisma.serviceDeal.findMany({ where: serviceWhere, select: { price: true, currency: true } }) : [],
      wants("TENDERS") ? this.tenderAmounts(tenderWhere) : [],
    ]);
    const totals = dealTotals([
      ...openAll.map((r) => ({ market: "MARKET" as const, amount: num(r.amount), currency: r.currency })),
      ...usedAll.map((r) => ({ market: "USED" as const, amount: num(r.amount), currency: r.currency })),
      ...servicesAll.map((r) => ({ market: "SERVICES" as const, amount: num(r.price), currency: r.currency })),
      ...tendersAll,
    ]);
    const total = DEAL_MARKETS.reduce((s, m) => s + totals[m].count, 0);
    return { items: merged.slice((page - 1) * limit, page * limit), total, page, limit, totals };
  }

  private async marketRows(market: "OPEN" | "USED", where: any, take: number): Promise<ConfirmedDeal[]> {
    const rows = await this.prisma.marketDeal.findMany({
      where,
      orderBy: { answeredAt: "desc" },
      take,
      select: {
        id: true, answeredAt: true, countryCode: true, amount: true, currency: true,
        requestId: true, traderId: true, listingId: true, sellerUserId: true,
      },
    });
    const traderIds = [...new Set(rows.map((r) => r.traderId).filter((x): x is string => !!x))];
    const sellerIds = [...new Set(rows.map((r) => r.sellerUserId).filter((x): x is string => !!x))];
    const [traders, traderReports]: [Array<{ id: string; companyName: string }>, Map<string, TraderDealReport>] = await Promise.all([
      traderIds.length ? this.prisma.traderProfile.findMany({ where: { id: { in: traderIds } }, select: { id: true, companyName: true } }) : [],
      // One query for the page: the named trader's own answer (MARKET rows).
      market === "OPEN" ? traderDealReportsFor(this.prisma, rows) : new Map<string, TraderDealReport>(),
    ]);
    const sellers: Array<{ id: string; name: string | null }> = sellerIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: sellerIds } }, select: { id: true, name: true } })
      : [];
    const traderName = new Map<string, string>(traders.map((t) => [t.id, t.companyName] as [string, string]));
    const sellerName = new Map<string, string | null>(sellers.map((u) => [u.id, u.name] as [string, string | null]));
    return rows.map((r) => ({
      market: (market === "OPEN" ? "MARKET" : "USED") as DealMarket,
      id: r.id,
      at: r.answeredAt,
      countryCode: r.countryCode,
      amount: num(r.amount),
      currency: r.currency,
      counterparty:
        market === "OPEN"
          ? (r.traderId ? traderName.get(r.traderId) ?? null : null)
          : (r.sellerUserId ? sellerName.get(r.sellerUserId) ?? null : null),
      href:
        market === "OPEN"
          ? (r.requestId ? `/dashboard/part-requests/${r.requestId}` : null)
          : (r.listingId ? `/dashboard/used-market/${r.listingId}` : null),
      ...(market === "OPEN" ? { traderReport: traderReportOf(traderReports, r) } : {}),
    }));
  }

  private async serviceRows(where: any, take: number): Promise<ConfirmedDeal[]> {
    const rows = await this.prisma.serviceDeal.findMany({
      where,
      orderBy: { answeredAt: "desc" },
      take,
      select: {
        id: true, answeredAt: true, createdAt: true, countryCode: true, price: true, currency: true, jobId: true,
        provider: { select: { id: true, displayName: true } },
      },
    });
    return rows.map((r) => ({
      market: "SERVICES" as const,
      id: r.id,
      at: r.answeredAt ?? r.createdAt,
      countryCode: r.countryCode ?? null,
      amount: num(r.price),
      currency: r.currency ?? null,
      counterparty: r.provider?.displayName ?? null,
      href: r.jobId ? `/dashboard/providers/jobs/${r.jobId}` : r.provider ? `/dashboard/providers/${r.provider.id}` : null,
    }));
  }

  private async tenderRows(where: any, take: number): Promise<ConfirmedDeal[]> {
    const rows = await this.prisma.tender.findMany({
      where,
      orderBy: { awardedAt: "desc" },
      take,
      select: { id: true, reference: true, title: true, awardedAt: true, updatedAt: true, countryCode: true, currency: true, awardedBidId: true },
    });
    const bids = await this.winningBids(rows.map((r) => r.awardedBidId));
    return rows.map((r) => ({
      market: "TENDERS" as const,
      id: r.id,
      at: r.awardedAt ?? r.updatedAt,
      countryCode: r.countryCode,
      amount: r.awardedBidId ? bids.get(r.awardedBidId) ?? null : null,
      currency: r.currency,
      counterparty: `${r.reference} — ${r.title}`,
      href: `/dashboard/tenders/${r.id}`,
    }));
  }

  private async tenderAmounts(where: any) {
    const rows = await this.prisma.tender.findMany({ where, select: { currency: true, awardedBidId: true } });
    const bids = await this.winningBids(rows.map((r) => r.awardedBidId));
    return rows.map((r) => ({
      market: "TENDERS" as const,
      amount: r.awardedBidId ? bids.get(r.awardedBidId) ?? null : null,
      currency: r.currency,
    }));
  }

  private async winningBids(ids: Array<string | null>): Promise<Map<string, number | null>> {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length) return new Map();
    const bids = await this.prisma.tenderBid.findMany({ where: { id: { in: wanted } }, select: { id: true, totalAmount: true } });
    return new Map(bids.map((b) => [b.id, num(b.totalAmount)]));
  }
}
