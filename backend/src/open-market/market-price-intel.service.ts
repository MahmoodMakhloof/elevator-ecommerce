import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { kpiWindow } from './open-market-admin.util';
import { PricePoint, filterPoints, pricePointsOf, priceStats, toCsv } from './market-match';

/** Offers read per query (newest first): bounds the work of a wide date range. */
const MAX_OFFERS = 20_000;

export interface PriceQuery {
  from?: string;
  to?: string;
  countryCode?: string;
  /** Free-text part name. */
  q?: string;
  /** A catalog item: its Arabic and English names are the query. */
  itemId?: string;
}

/**
 * Price intelligence (admin): unit prices traders quoted in the open market,
 * grouped by part name (normalized: market-match.partKey) and currency —
 * count, min / median / max — for a date range and a country, with the data
 * points behind a group (drill-down) and CSV export.
 */
@Injectable()
export class MarketPriceIntelService {
  constructor(private readonly prisma: PrismaService) {}

  private async points(q: PriceQuery, now: Date): Promise<{ points: PricePoint[]; window: { from: string; to: string }; query: string | null; truncated: boolean }> {
    const { start, end } = kpiWindow(q.from, q.to, now);
    let query = q.q?.trim() || null;
    if (q.itemId) {
      const item = await this.prisma.item.findUnique({ where: { id: q.itemId }, select: { name: true, nameAr: true } });
      if (!item) throw new NotFoundException('Item not found');
      query = item.nameAr || item.name;
    }
    const where: Prisma.PartOfferWhereInput = {
      createdAt: { gte: start, lt: end },
      ...(q.countryCode ? { request: { countryCode: q.countryCode } } : {}),
    };
    const offers = await this.prisma.partOffer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: MAX_OFFERS,
      select: {
        id: true,
        traderId: true,
        currency: true,
        createdAt: true,
        options: true,
        lineItems: true,
        trader: { select: { companyName: true } },
        request: { select: { id: true, reference: true, title: true, quantity: true, lines: true, countryCode: true } },
      },
    });
    let points = offers.flatMap((o) => pricePointsOf({ ...o, traderName: o.trader.companyName }));
    if (query) points = filterPoints(points, query);
    return {
      points,
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10) },
      query,
      truncated: offers.length >= MAX_OFFERS,
    };
  }

  /** GET /admin/market/prices — groups (most data first) and, with `key`, the points of that group. */
  async stats(q: PriceQuery & { key?: string; limit?: number }, now = new Date()) {
    const { points, window, query, truncated } = await this.points(q, now);
    const groups = priceStats(points);
    const limit = Math.min(500, q.limit ?? 100);
    const drill = q.key ? points.filter((p) => p.key === q.key).sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 500) : null;
    return {
      window: { ...window, countryCode: q.countryCode ?? null },
      query,
      truncated,
      totalPoints: points.length,
      groups: groups.slice(0, limit),
      points: drill,
    };
  }

  /** CSV: the groups, or the points of one group (`key`). */
  async csv(q: PriceQuery & { key?: string }, now = new Date()): Promise<string> {
    const { points } = await this.points(q, now);
    if (q.key) {
      const rows = points.filter((p) => p.key === q.key);
      return toCsv(
        ['date', 'country', 'request', 'part', 'unit_price', 'currency', 'trader'],
        rows.map((p) => [p.at.toISOString().slice(0, 10), p.countryCode, p.reference, p.name, p.unitPrice, p.currency, p.traderName]),
      );
    }
    return toCsv(
      ['part', 'currency', 'data_points', 'offers', 'min', 'median', 'max'],
      priceStats(points).map((g) => [g.name, g.currency, g.count, g.offers, g.min, g.median, g.max]),
    );
  }
}
