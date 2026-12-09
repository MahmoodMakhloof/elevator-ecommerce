import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import {
  DispatchFact,
  MonthOffset,
  PeerScore,
  TraderMonthSummary,
  TraderRank,
  monthWindow,
  rankAmong,
  summarizeTraderMonth,
} from './trader-report';

export const TRADER_REPORT_KEYS = [
  'growth.traderReportEnabled',
  'growth.traderReportDay',
  'growth.traderReportHour',
  'growth.traderReportMinReceived',
  'growth.traderReportMissedLimit',
] as const;

export interface TraderMonthReport extends TraderMonthSummary {
  /** YYYY-MM in the trader's country time zone. */
  month: string;
  period: 'current' | 'previous';
  from: string;
  to: string;
  timezone: string;
  /** Rank among traders of the same primary category and country; null with no peers. */
  rank: TraderRank | null;
  /** The category used for the rank (the trader's first chosen category). */
  rankCategory: { id: string; name: string; nameAr: string | null } | null;
  /** Requests posted from this trader's own shop QR sticker in the period (growth item 5). */
  shopRequests: number;
  /** The trader turned off the monthly summary message. */
  monthlyReportOptOut: boolean;
}

type CountRow = { traderId: string; received: unknown; replied: unknown };

/**
 * Builds the trader performance report (growth item 6) from the dispatch,
 * offer and reveal rows. Definitions live in trader-report.ts. Used by
 * GET /trader/market/stats?period=…, the admin trader report and the monthly
 * summary job.
 */
@Injectable()
export class TraderReportService {
  constructor(private readonly prisma: PrismaService) {}

  async settings() {
    return readRegistryNumbers(this.prisma, TRADER_REPORT_KEYS);
  }

  async report(traderId: string, offset: MonthOffset, now = new Date()): Promise<TraderMonthReport | null> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        countryCode: true,
        monthlyReportOptOut: true,
        countryRef: { select: { timezone: true } },
        interestCategories: {
          orderBy: [{ createdAt: 'asc' }, { categoryId: 'asc' }],
          take: 1,
          select: { category: { select: { id: true, name: true, nameAr: true } } },
        },
      },
    });
    if (!trader) return null;
    const timezone = trader.countryRef?.timezone || 'UTC';
    const window = monthWindow(timezone, now, offset);
    const settings = await this.settings();

    const rows = await this.prisma.partRequestDispatch.findMany({
      where: { traderId, createdAt: { gte: window.start, lt: window.end } },
      select: {
        createdAt: true,
        seenAt: true,
        declinedAt: true,
        request: {
          select: {
            id: true,
            reference: true,
            title: true,
            status: true,
            expiresAt: true,
            hiddenAt: true,
            offers: {
              where: { traderId },
              take: 1,
              select: { createdAt: true, reveals: { take: 1, select: { id: true } } },
            },
          },
        },
      },
    });
    const facts: DispatchFact[] = rows.map((r) => {
      const offer = r.request.offers[0];
      return {
        requestId: r.request.id,
        reference: r.request.reference,
        title: r.request.title,
        dispatchedAt: r.createdAt,
        seenAt: r.seenAt,
        declinedAt: r.declinedAt,
        offerAt: offer?.createdAt ?? null,
        revealed: !!offer && offer.reveals.length > 0,
        requestStatus: String(r.request.status),
        requestExpiresAt: r.request.expiresAt,
        requestHidden: !!r.request.hiddenAt,
      };
    });
    const summary = summarizeTraderMonth(facts, now, settings['growth.traderReportMissedLimit']);

    const category = trader.interestCategories[0]?.category ?? null;
    let rank: TraderRank | null = null;
    if (category) {
      const peers = await this.peerScores(category.id, trader.countryCode, window.start, window.end);
      rank = rankAmong(peers, { traderId, received: summary.received, replied: summary.replied });
    }

    const shopRequests = await this.prisma.partRequestAttribution.count({
      where: { shopTraderId: traderId, createdAt: { gte: window.start, lt: window.end } },
    });

    return {
      ...summary,
      month: window.key,
      period: offset === 0 ? 'current' : 'previous',
      from: window.start.toISOString(),
      to: window.end.toISOString(),
      timezone,
      rank,
      rankCategory: category,
      shopRequests,
      monthlyReportOptOut: trader.monthlyReportOptOut,
    };
  }

  /** Requests received and replied to, per active trader of the category and country, in [start, end). */
  async peerScores(categoryId: string, countryCode: string, start: Date, end: Date): Promise<PeerScore[]> {
    const rows = await this.prisma.$queryRaw<CountRow[]>`
      SELECT d.traderId AS traderId,
             COUNT(*) AS received,
             SUM(CASE WHEN o.id IS NULL THEN 0 ELSE 1 END) AS replied
        FROM part_request_dispatches d
        JOIN trader_categories tc ON tc.traderId = d.traderId AND tc.categoryId = ${categoryId}
        JOIN trader_profiles t ON t.id = d.traderId AND t.isActive = 1 AND t.countryCode = ${countryCode}
        LEFT JOIN part_offers o ON o.requestId = d.requestId AND o.traderId = d.traderId
       WHERE d.createdAt >= ${start} AND d.createdAt < ${end}
       GROUP BY d.traderId`;
    return rows.map((r) => ({ traderId: r.traderId, received: Number(r.received ?? 0), replied: Number(r.replied ?? 0) }));
  }

  async setOptOut(traderId: string, optOut: boolean) {
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { monthlyReportOptOut: optOut } });
    return { monthlyReportOptOut: optOut };
  }
}
