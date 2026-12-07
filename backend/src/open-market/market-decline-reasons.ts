import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DECLINE_REASONS } from './dto/seller-ops.dto';
import { MarketKpiQueryDto } from './open-market-admin.dto';
import { kpiWindow, num, pct } from './open-market-admin.util';

/**
 * Why traders said «غير متاح» to open-market requests (PartRequestDispatch
 * declineReason / declineNote), for the admin analytics card: counts per
 * reason in a date window (by declinedAt) and an optional country, plus the
 * latest free-text notes. Read only. GET /admin/market/decline-reasons.
 */

/** Declines from before the reason picker (or sent without one). */
export const DECLINE_REASON_NONE = 'NONE';

export interface DeclineReasonCount {
  reason: string;
  count: number;
  pct: number | null;
}

/** Every known reason (zero-filled, fixed order), then NONE, then anything unexpected. */
export function declineReasonBreakdown(rows: Array<{ reason: string | null; n: unknown }>): { total: number; byReason: DeclineReasonCount[] } {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = r.reason || DECLINE_REASON_NONE;
    counts.set(key, (counts.get(key) ?? 0) + num(r.n));
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const order = [...DECLINE_REASONS, DECLINE_REASON_NONE] as string[];
  const keys = [...order, ...[...counts.keys()].filter((k) => !order.includes(k)).sort()];
  return { total, byReason: keys.map((reason) => ({ reason, count: counts.get(reason) ?? 0, pct: pct(counts.get(reason) ?? 0, total) })) };
}

@Injectable()
export class MarketDeclineReasonsService {
  constructor(private readonly prisma: PrismaService) {}

  async breakdown(q: MarketKpiQueryDto, now = new Date()) {
    const { start, end, days } = kpiWindow(q.from, q.to, now);
    const cc = q.countryCode ?? null;
    const [grouped, notes] = await Promise.all([
      this.prisma.$queryRaw<Array<{ reason: string | null; n: unknown }>>`
        SELECT d.declineReason AS reason, COUNT(*) AS n
        FROM part_request_dispatches d
        JOIN part_requests r ON r.id = d.requestId
        WHERE d.declinedAt >= ${start} AND d.declinedAt < ${end} AND (${cc} IS NULL OR r.countryCode = ${cc})
        GROUP BY d.declineReason`,
      this.prisma.partRequestDispatch.findMany({
        where: {
          declinedAt: { gte: start, lt: end },
          declineNote: { not: null },
          ...(cc ? { request: { countryCode: cc } } : {}),
        },
        orderBy: { declinedAt: 'desc' },
        take: 20,
        select: {
          declinedAt: true,
          declineReason: true,
          declineNote: true,
          trader: { select: { id: true, companyName: true } },
          request: { select: { id: true, reference: true, title: true, countryCode: true } },
        },
      }),
    ]);
    return {
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10), days, countryCode: cc },
      ...declineReasonBreakdown(grouped),
      notes: notes.map((x) => ({
        at: x.declinedAt,
        reason: x.declineReason ?? DECLINE_REASON_NONE,
        note: x.declineNote,
        trader: x.trader ?? null,
        request: x.request ?? null,
      })),
    };
  }
}
