import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { CronLockService } from '../common/cron-lock.service';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { readGscConfig, SearchConsoleClient, type GscConfig } from './search-console.client';
import {
  findQueryGaps, mergePageReport, normalizePath, syncDays,
  type GscRow, type PageConversion, type PageStat, type QueryPageStat,
} from './search-console';

const KEYS = ['seo.gscEnabled', 'seo.minImpressions', 'seo.poorPosition', 'seo.lowCtrPct'] as const;
const DAY_MS = 86_400_000;
const num = (v: unknown): number => (v === null || v === undefined ? 0 : typeof v === 'bigint' ? Number(v) : Number(v) || 0);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
/** Rows per INSERT … ON DUPLICATE KEY UPDATE. */
const CHUNK = 400;
/** Most (query, page) pairs read for the gap report. */
const GAP_ROW_CAP = 20_000;

export type SearchConsoleStatus = Awaited<ReturnType<SearchConsoleService['status']>>;

/**
 * Daily Google Search Console pull + the two SEO reports. The feature is simply off (a message, no errors,
 * no cron noise) while the service-account key / site URL are missing or `seo.gscEnabled` is 0.
 */
@Injectable()
export class SearchConsoleService {
  private readonly logger = new Logger(SearchConsoleService.name);

  constructor(private readonly prisma: PrismaService, private readonly cronLock: CronLockService) {}

  /** Test seam: the client is built from env unless a test hands one in. */
  protected makeClient(cfg: GscConfig): SearchConsoleClient {
    return new SearchConsoleClient(cfg);
  }

  /** Why the feature is not running, or null when it is. */
  async disabledReason(): Promise<'NOT_CONFIGURED' | 'SWITCHED_OFF' | null> {
    if (!readGscConfig()) return 'NOT_CONFIGURED';
    const s = await readRegistryNumbers(this.prisma as any, ['seo.gscEnabled'] as const);
    return s['seo.gscEnabled'] === 0 ? 'SWITCHED_OFF' : null;
  }

  async status() {
    const reason = await this.disabledReason();
    const [last, failed, agg] = await Promise.all([
      this.prisma.searchConsoleSync.findFirst({ where: { status: 'OK' }, orderBy: { day: 'desc' }, select: { day: true, syncedAt: true, rows: true } }),
      this.prisma.searchConsoleSync.findFirst({ where: { status: 'FAILED' }, orderBy: { syncedAt: 'desc' }, select: { day: true, syncedAt: true, message: true } }),
      this.prisma.searchConsoleRow.aggregate({ _min: { date: true }, _max: { date: true }, _count: { _all: true } }),
    ]);
    // A failure only matters while it is newer than the last good day.
    const lastFailure = failed && (!last || failed.syncedAt > last.syncedAt) ? { day: isoDay(failed.day), message: failed.message } : null;
    return {
      enabled: reason === null,
      reason,
      siteUrl: readGscConfig()?.siteUrl ?? null,
      /** How it signs in: the service account key, or the owner's Google account (OAuth). */
      signIn: (() => { const c = readGscConfig(); return c ? (c.account ? 'SERVICE_ACCOUNT' : 'OAUTH') : null; })() as 'SERVICE_ACCOUNT' | 'OAUTH' | null,
      lastSyncedDay: last ? isoDay(last.day) : null,
      lastSyncedAt: last ? last.syncedAt.toISOString() : null,
      lastFailure,
      storedRows: agg._count._all,
      firstDay: agg._min.date ? isoDay(agg._min.date) : null,
      lastDay: agg._max.date ? isoDay(agg._max.date) : null,
    };
  }

  /** Every day at 04:20 Cairo time (data for two days ago is final by then). */
  @Cron('20 4 * * *', { name: 'search-console-daily', timeZone: 'Africa/Cairo' })
  async dailyPull() {
    if (await this.disabledReason()) return null; // feature off: nothing to do, nothing to log
    return this.cronLock.withLock('search-console-daily', 20 * 60_000, () => this.sync(4));
  }

  /** Pull the last `days` final days (default 4, so late corrections are re-read); a manual backfill can ask for up to 90. */
  async sync(days = 4, now = new Date()) {
    const reason = await this.disabledReason();
    const cfg = readGscConfig();
    if (reason || !cfg) return { ok: false as const, reason: reason ?? 'NOT_CONFIGURED', days: [] as Array<{ day: string; rows: number }> };
    const client = this.makeClient(cfg);
    const done: Array<{ day: string; rows: number }> = [];
    for (const day of syncDays(now, Math.min(90, Math.max(1, Math.floor(days))))) {
      try {
        const rows = await client.fetchDay(day);
        await this.store(day, rows);
        await this.logDay(day, 'OK', rows.length, null);
        done.push({ day, rows: rows.length });
      } catch (err) {
        const message = ((err as Error)?.message ?? 'error').slice(0, 280);
        this.logger.warn(`Search Console pull for ${day} failed: ${message}`);
        await this.logDay(day, 'FAILED', 0, message);
        // Same cause for every day (auth, access): stop instead of hammering Google.
        return { ok: false as const, reason: 'FAILED' as const, message, days: done };
      }
    }
    return { ok: true as const, reason: null, days: done };
  }

  private async logDay(day: string, status: 'OK' | 'FAILED', rows: number, message: string | null) {
    const date = new Date(`${day}T00:00:00Z`);
    await this.prisma.searchConsoleSync.upsert({
      where: { day: date },
      create: { day: date, status, rows, message },
      update: { status, rows, message, syncedAt: new Date() },
    });
  }

  private async store(day: string, rows: GscRow[]) {
    const date = new Date(`${day}T00:00:00Z`);
    for (let i = 0; i < rows.length; i += CHUNK) {
      const part = rows.slice(i, i + CHUNK);
      const values = part.map((r) => Prisma.sql`(UUID(), ${date}, ${r.page}, ${r.query}, ${r.clicks}, ${r.impressions}, ${r.position}, NOW(3), NOW(3))`);
      await this.prisma.$executeRaw`
        INSERT INTO search_console_rows (id, date, page, query, clicks, impressions, avgPosition, createdAt, updatedAt)
        VALUES ${Prisma.join(values)}
        ON DUPLICATE KEY UPDATE clicks = VALUES(clicks), impressions = VALUES(impressions), avgPosition = VALUES(avgPosition), updatedAt = NOW(3)`;
    }
  }

  private window(from?: string, to?: string, now = new Date()) {
    const end = to && /^\d{4}-\d{2}-\d{2}/.test(to) ? new Date(`${to.slice(0, 10)}T00:00:00Z`) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    let start = from && /^\d{4}-\d{2}-\d{2}/.test(from) ? new Date(`${from.slice(0, 10)}T00:00:00Z`) : new Date(end.getTime() - 27 * DAY_MS);
    if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime()) || start > end) start = new Date(end.getTime() - 27 * DAY_MS);
    if (end.getTime() - start.getTime() > 365 * DAY_MS) start = new Date(end.getTime() - 365 * DAY_MS);
    return { start, end, endExclusive: new Date(end.getTime() + DAY_MS) };
  }

  /** «الصفحات اللي بتجيب عملاء»: Search Console numbers per page next to the requests / sign-ups / deals attributed to it. */
  async pagesReport(q: { from?: string; to?: string }, now = new Date()) {
    const status = await this.status();
    const { start, end, endExclusive } = this.window(q.from, q.to, now);
    const base = { window: { from: isoDay(start), to: isoDay(end) }, status };

    const [statRows, reqRows, signupRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ page: string; clicks: unknown; impressions: unknown; pos: unknown }>>`
        SELECT page, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
               SUM(avgPosition * impressions) / NULLIF(SUM(impressions), 0) AS pos
        FROM search_console_rows WHERE date >= ${start} AND date <= ${end}
        GROUP BY page ORDER BY SUM(clicks) DESC LIMIT 1000`,
      // Customers attributed to an organic-search landing page; deals = a confirmed purchase on the request.
      this.prisma.$queryRaw<Array<{ path: string; requests: unknown; deals: unknown }>>`
        SELECT a.landingPath AS path, COUNT(*) AS requests, COUNT(d.id) AS deals
        FROM part_request_attributions a
        JOIN part_requests r ON r.id = a.requestId
        LEFT JOIN market_deals d ON d.requestId = r.id AND d.market = 'OPEN' AND d.outcome = 'BOUGHT'
        WHERE a.channel = 'SEO' AND a.landingPath IS NOT NULL AND r.hiddenAt IS NULL AND r.status <> 'CANCELLED'
          AND r.createdAt >= ${start} AND r.createdAt < ${endExclusive}
        GROUP BY a.landingPath LIMIT 2000`,
      this.prisma.$queryRaw<Array<{ path: string; signups: unknown }>>`
        SELECT ua.landingPath AS path, COUNT(*) AS signups
        FROM user_attributions ua
        WHERE ua.channel = 'SEO' AND ua.landingPath IS NOT NULL AND ua.createdAt >= ${start} AND ua.createdAt < ${endExclusive}
        GROUP BY ua.landingPath LIMIT 2000`,
    ]);

    const stats: PageStat[] = statRows.map((r) => ({ page: r.page, clicks: num(r.clicks), impressions: num(r.impressions), position: r.pos === null ? null : num(r.pos) }));
    const conv: PageConversion[] = [
      ...reqRows.map((r) => ({ page: r.path, requests: num(r.requests), signups: 0, deals: num(r.deals) })),
      ...signupRows.map((r) => ({ page: r.path, requests: 0, signups: num(r.signups), deals: 0 })),
    ];
    return { ...base, pages: mergePageReport(stats, conv) };
  }

  /** «كلمات عندنا فيها ظهور ومالهاش صفحة كويسة». */
  async gapsReport(q: { from?: string; to?: string }, now = new Date()) {
    const status = await this.status();
    const { start, end } = this.window(q.from, q.to, now);
    const s = await readRegistryNumbers(this.prisma as any, KEYS);
    const opts = { minImpressions: s['seo.minImpressions'], poorPosition: s['seo.poorPosition'], lowCtrPct: s['seo.lowCtrPct'] };
    const rows = await this.prisma.$queryRaw<Array<{ query: string; page: string; clicks: unknown; impressions: unknown; pos: unknown }>>`
      SELECT query, page, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
             SUM(avgPosition * impressions) / NULLIF(SUM(impressions), 0) AS pos
      FROM search_console_rows WHERE date >= ${start} AND date <= ${end}
      GROUP BY query, page ORDER BY SUM(impressions) DESC LIMIT ${GAP_ROW_CAP}`;
    const pairs: QueryPageStat[] = rows.map((r) => ({ query: r.query, page: normalizePath(r.page) ?? r.page, clicks: num(r.clicks), impressions: num(r.impressions), position: num(r.pos) }));
    return { window: { from: isoDay(start), to: isoDay(end) }, status, thresholds: opts, truncated: rows.length >= GAP_ROW_CAP, gaps: findQueryGaps(pairs, opts) };
  }
}
