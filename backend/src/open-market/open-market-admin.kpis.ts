import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MarketKpiQueryDto } from './open-market-admin.dto';
import { STALE_AFTER_MS, dayKey, daysOf, kpiWindow, medianOf, medianSlice, num, pct } from './open-market-admin.util';

/**
 * Open-market KPIs for the admin dashboard. Everything is aggregated in MySQL
 * (COUNT/SUM/GROUP BY with indexed date ranges); only the median reads two rows.
 */
@Injectable()
export class OpenMarketKpisService {
  constructor(private readonly prisma: PrismaService) {}

  async kpis(q: MarketKpiQueryDto, now = new Date()) {
    const { start, end, days } = kpiWindow(q.from, q.to, now);
    const cc = q.countryCode ?? null;
    const inCountry = cc ? Prisma.sql`AND r.countryCode = ${cc}` : Prisma.empty;
    const inRange = Prisma.sql`r.createdAt >= ${start} AND r.createdAt < ${end}`;

    const [perDay, byCategory, totals, median, ratings, response, top, stale] = await Promise.all([
      this.prisma.$queryRaw<Array<{ day: unknown; countryCode: string; n: unknown }>>`
        SELECT DATE(r.createdAt) AS day, r.countryCode AS countryCode, COUNT(*) AS n
        FROM part_requests r
        WHERE ${inRange} ${inCountry}
        GROUP BY DATE(r.createdAt), r.countryCode
        ORDER BY day`,
      this.prisma.$queryRaw<Array<{ categoryId: string | null; name: string | null; nameAr: string | null; n: unknown; withOffer: unknown }>>`
        SELECT r.categoryId AS categoryId, c.name AS name, c.nameAr AS nameAr, COUNT(*) AS n,
               SUM(EXISTS (SELECT 1 FROM part_offers o WHERE o.requestId = r.id)) AS withOffer
        FROM part_requests r
        LEFT JOIN categories c ON c.id = r.categoryId
        WHERE ${inRange} ${inCountry}
        GROUP BY r.categoryId, c.name, c.nameAr
        ORDER BY n DESC
        LIMIT 30`,
      this.prisma.$queryRaw<Array<{ total: unknown; withOffer: unknown; withReveal: unknown; hidden: unknown }>>`
        SELECT COUNT(*) AS total,
               SUM(EXISTS (SELECT 1 FROM part_offers o WHERE o.requestId = r.id)) AS withOffer,
               SUM(EXISTS (SELECT 1 FROM part_offer_contact_reveals v
                           JOIN part_offers o2 ON o2.id = v.offerId
                           WHERE o2.requestId = r.id)) AS withReveal,
               SUM(r.hiddenAt IS NOT NULL) AS hidden
        FROM part_requests r
        WHERE ${inRange} ${inCountry}`,
      this.medianFirstOfferSeconds(inRange, inCountry),
      this.prisma.$queryRaw<Array<{ n: unknown; avg: unknown; hidden: unknown }>>`
        SELECT COUNT(*) AS n, AVG(rv.rating) AS avg, SUM(rv.isPublic = false) AS hidden
        FROM reviews rv
        JOIN part_offers o ON o.id = rv.partOfferId
        JOIN part_requests r ON r.id = o.requestId
        WHERE rv.partOfferId IS NOT NULL AND rv.createdAt >= ${start} AND rv.createdAt < ${end} ${inCountry}`,
      this.prisma.$queryRaw<Array<{ n: unknown; seen: unknown; answered: unknown; declined: unknown }>>`
        SELECT COUNT(*) AS n,
               SUM(d.seenAt IS NOT NULL) AS seen,
               SUM(EXISTS (SELECT 1 FROM part_offers o WHERE o.requestId = d.requestId AND o.traderId = d.traderId)) AS answered,
               SUM(d.declinedAt IS NOT NULL) AS declined
        FROM part_request_dispatches d
        JOIN part_requests r ON r.id = d.requestId
        WHERE d.createdAt >= ${start} AND d.createdAt < ${end} ${inCountry}`,
      this.topTraders(start, end, inCountry),
      this.staleRequests(cc, now),
    ]);

    const t = totals[0] ?? { total: 0, withOffer: 0, withReveal: 0, hidden: 0 };
    const total = num(t.total);
    const withOffer = num(t.withOffer);
    const withReveal = num(t.withReveal);
    const r = ratings[0] ?? { n: 0, avg: null, hidden: 0 };
    const d = response[0] ?? { n: 0, seen: 0, answered: 0, declined: 0 };

    // Per-day series, zero-filled, one value per country.
    const series = new Map<string, Record<string, number>>();
    for (const day of daysOf(start, days)) series.set(day, {});
    const countries = new Set<string>();
    for (const row of perDay) {
      const key = dayKey(row.day);
      const bucket = series.get(key) ?? {};
      bucket[row.countryCode] = num(row.n);
      series.set(key, bucket);
      countries.add(row.countryCode);
    }

    return {
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10), days, countryCode: cc },
      requests: {
        total,
        withOffer,
        withOfferPct: pct(withOffer, total),
        withReveal,
        /** Requests whose customer contacted a trader, out of those that got an offer. */
        revealRatePct: pct(withReveal, withOffer),
        hidden: num(t.hidden),
        medianFirstOfferMinutes: median === null ? null : Math.round((median / 60) * 10) / 10,
      },
      perDay: {
        countries: [...countries].sort(),
        days: [...series.entries()].map(([day, byCountry]) => ({
          day,
          total: Object.values(byCountry).reduce((a, b) => a + b, 0),
          byCountry,
        })),
      },
      byCategory: byCategory.map((c) => ({
        categoryId: c.categoryId,
        name: c.nameAr || c.name || null,
        requests: num(c.n),
        withOfferPct: pct(num(c.withOffer), num(c.n)),
      })),
      ratings: {
        count: num(r.n),
        average: r.avg === null || r.avg === undefined ? null : Math.round(num(r.avg) * 100) / 100,
        hidden: num(r.hidden),
      },
      traderResponse: {
        dispatches: num(d.n),
        seenPct: pct(num(d.seen), num(d.n)),
        /** Dispatches answered with an offer. */
        responseRatePct: pct(num(d.answered), num(d.n)),
        declinedPct: pct(num(d.declined), num(d.n)),
      },
      topTraders: top,
      stale,
    };
  }

  /** Median seconds from posting to the first offer, over requests that got one. */
  private async medianFirstOfferSeconds(inRange: Prisma.Sql, inCountry: Prisma.Sql): Promise<number | null> {
    const counted = await this.prisma.$queryRaw<Array<{ n: unknown }>>`
      SELECT COUNT(*) AS n FROM part_requests r
      WHERE ${inRange} ${inCountry} AND EXISTS (SELECT 1 FROM part_offers o WHERE o.requestId = r.id)`;
    const slice = medianSlice(num(counted[0]?.n));
    if (!slice) return null;
    const rows = await this.prisma.$queryRaw<Array<{ secs: unknown }>>`
      SELECT TIMESTAMPDIFF(SECOND, r.createdAt, (SELECT MIN(o.createdAt) FROM part_offers o WHERE o.requestId = r.id)) AS secs
      FROM part_requests r
      WHERE ${inRange} ${inCountry} AND EXISTS (SELECT 1 FROM part_offers o WHERE o.requestId = r.id)
      ORDER BY secs
      LIMIT ${slice.limit} OFFSET ${slice.offset}`;
    return medianOf(rows.map((x) => num(x.secs)));
  }

  /** Traders with the most contacts (then offers) in the window. */
  private async topTraders(start: Date, end: Date, inCountry: Prisma.Sql) {
    const rows = await this.prisma.$queryRaw<Array<{ traderId: string; offers: unknown; reveals: unknown }>>`
      SELECT o.traderId AS traderId, COUNT(*) AS offers,
             SUM(EXISTS (SELECT 1 FROM part_offer_contact_reveals v WHERE v.offerId = o.id)) AS reveals
      FROM part_offers o
      JOIN part_requests r ON r.id = o.requestId
      WHERE o.createdAt >= ${start} AND o.createdAt < ${end} ${inCountry}
      GROUP BY o.traderId
      ORDER BY reveals DESC, offers DESC
      LIMIT 10`;
    if (!rows.length) return [];
    const ids = rows.map((x) => x.traderId);
    const [traders, dispatches] = await Promise.all([
      this.prisma.traderProfile.findMany({
        where: { id: { in: ids } },
        select: { id: true, companyName: true, countryCode: true, rating: true, isVerified: true, marketMutedAt: true },
      }),
      this.prisma.partRequestDispatch.groupBy({
        by: ['traderId'],
        where: { traderId: { in: ids }, createdAt: { gte: start, lt: end } },
        _count: { _all: true },
      }),
    ]);
    const byId = new Map(traders.map((x) => [x.id, x]));
    const sent = new Map(dispatches.map((x) => [x.traderId, x._count._all]));
    return rows.map((x) => {
      const offers = num(x.offers);
      const received = sent.get(x.traderId) ?? 0;
      return {
        trader: byId.get(x.traderId) ?? { id: x.traderId, companyName: null },
        offers,
        reveals: num(x.reveals),
        received,
        responseRatePct: pct(offers, received),
      };
    });
  }

  /** Open, visible requests with no offer after two hours, oldest first. */
  private async staleRequests(countryCode: string | null, now: Date) {
    const where: Prisma.PartRequestWhereInput = {
      status: 'OPEN',
      offersCount: 0,
      hiddenAt: null,
      expiresAt: { gt: now },
      createdAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) },
      ...(countryCode ? { countryCode } : {}),
    };
    const [count, items] = await Promise.all([
      this.prisma.partRequest.count({ where }),
      this.prisma.partRequest.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: {
          id: true,
          reference: true,
          title: true,
          countryCode: true,
          createdAt: true,
          redispatchedAt: true,
          category: { select: { name: true, nameAr: true } },
          _count: { select: { dispatches: true } },
        },
      }),
    ]);
    return { count, items };
  }
}
