import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeCountry } from './event-catalogue';
import {
  FUNNELS,
  FunnelStepDef,
  activeUsersBySurface,
  dailyActiveSeries,
  metricsWindow,
  northStarSeries,
  weekStartOf,
  withConversion,
} from './analytics-metrics';

export interface MetricsQuery {
  from?: string;
  to?: string;
  countryCode?: string;
}

/**
 * «المؤشرات» — GET /admin/metrics. North-star from the deal answers
 * (market_deals BOUGHT + service_deals HIRED: source of truth, unaffected by
 * event retention), funnels and active users from analytics_events.
 */
@Injectable()
export class AnalyticsDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(q: MetricsQuery, now = new Date()) {
    const w = metricsWindow(q.from, q.to, now);
    const cc = normalizeCountry(q.countryCode);
    const [northStar, funnels, active] = await Promise.all([
      this.northStar(w.start, w.end, cc, now),
      this.funnels(w.start, w.end, cc),
      this.activeUsers(w.start, w.end, cc),
    ]);
    return { window: { from: w.from, to: w.to, countryCode: cc }, northStar, funnels, activeUsers: active };
  }

  async northStar(start: Date, end: Date, cc: string | null, now = new Date()) {
    // Whole weeks: start the deal query on the Saturday of the first week.
    const weekStart = new Date(`${weekStartOf(start)}T00:00:00Z`);
    const ccMarket = cc ? Prisma.sql`AND countryCode = ${cc}` : Prisma.empty;
    const [market, services] = await Promise.all([
      this.prisma.$queryRaw<Array<{ day: Date | string; market: string; n: bigint }>>`
        SELECT DATE(answeredAt) AS day, market, COUNT(*) AS n
        FROM market_deals
        WHERE outcome = 'BOUGHT' AND answeredAt >= ${weekStart} AND answeredAt < ${end} ${ccMarket}
        GROUP BY DATE(answeredAt), market`,
      this.prisma.$queryRaw<Array<{ day: Date | string; n: bigint }>>`
        SELECT DATE(answeredAt) AS day, COUNT(*) AS n
        FROM service_deals
        WHERE answer = 'HIRED' AND answeredAt >= ${weekStart} AND answeredAt < ${end} ${ccMarket}
        GROUP BY DATE(answeredAt)`,
    ]);
    return northStarSeries([...market, ...services.map((r) => ({ ...r, market: 'SERVICES' }))], weekStart, end, now);
  }

  private async stepCount(step: FunnelStepDef, start: Date, end: Date, cc: string | null): Promise<number> {
    const conds: Prisma.Sql[] = [Prisma.sql`name = ${step.event}`, Prisma.sql`occurredAt >= ${start}`, Prisma.sql`occurredAt < ${end}`];
    if (cc) conds.push(Prisma.sql`countryCode = ${cc}`);
    for (const [k, v] of Object.entries(step.where ?? {})) {
      const values = Array.isArray(v) ? v : [v];
      conds.push(Prisma.sql`JSON_UNQUOTE(JSON_EXTRACT(props, ${`$.${k}`})) IN (${Prisma.join(values)})`);
    }
    const count = step.distinctBy
      ? Prisma.sql`COUNT(DISTINCT JSON_UNQUOTE(JSON_EXTRACT(props, ${`$.${step.distinctBy}`})))`
      : Prisma.sql`COUNT(*)`;
    const rows = await this.prisma.$queryRaw<Array<{ n: bigint | number }>>`
      SELECT ${count} AS n FROM analytics_events WHERE ${Prisma.join(conds, ' AND ')}`;
    return Number(rows[0]?.n ?? 0);
  }

  async funnels(start: Date, end: Date, cc: string | null) {
    return Promise.all(
      FUNNELS.map(async (f) => {
        const counts = await Promise.all(f.steps.map((s) => this.stepCount(s, start, end, cc)));
        return { market: f.market, label: f.label, steps: withConversion(f.steps.map((s, i) => ({ key: s.key, label: s.label, count: counts[i] }))) };
      }),
    );
  }

  async activeUsers(start: Date, end: Date, cc: string | null) {
    const ccSql = cc ? Prisma.sql`AND countryCode = ${cc}` : Prisma.empty;
    const [totals, daily] = await Promise.all([
      this.prisma.$queryRaw<Array<{ surface: string; users: bigint; signedIn: bigint; events: bigint }>>`
        SELECT surface, COUNT(DISTINCT COALESCE(userId, anonymousId)) AS users, COUNT(DISTINCT userId) AS signedIn, COUNT(*) AS events
        FROM analytics_events
        WHERE surface <> 'SERVER' AND occurredAt >= ${start} AND occurredAt < ${end} ${ccSql}
        GROUP BY surface`,
      this.prisma.$queryRaw<Array<{ day: Date | string; surface: string; users: bigint }>>`
        SELECT DATE(occurredAt) AS day, surface, COUNT(DISTINCT COALESCE(userId, anonymousId)) AS users
        FROM analytics_events
        WHERE surface <> 'SERVER' AND occurredAt >= ${start} AND occurredAt < ${end} ${ccSql}
        GROUP BY DATE(occurredAt), surface`,
    ]);
    return { bySurface: activeUsersBySurface(totals), daily: dailyActiveSeries(daily, start, end) };
  }
}
