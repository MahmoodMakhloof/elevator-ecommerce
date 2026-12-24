import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { getSettingDefinition } from '../settings/settings-registry';
import {
  CLIENT_SURFACES,
  EventRejection,
  MAX_BATCH,
  ServerEventName,
  cleanEvent,
  isRejection,
  normalizeAnonymousId,
  normalizeCountry,
} from './event-catalogue';
import { ServerEventInput, setAnalyticsSink } from './track';
import { isBot } from './bots';

export const ANALYTICS_SETTING_KEYS = {
  enabled: 'analytics.enabled',
  retentionDays: 'analytics.retentionDays',
} as const;

export interface AnalyticsSettings {
  enabled: boolean;
  retentionDays: number;
}

export function parseAnalyticsSettings(values: Record<string, string | undefined>): AnalyticsSettings {
  const days = Number(values[ANALYTICS_SETTING_KEYS.retentionDays]);
  return {
    enabled: (values[ANALYTICS_SETTING_KEYS.enabled] ?? '1') !== '0',
    retentionDays: Number.isFinite(days) && days >= 30 ? Math.min(Math.floor(days), 1825) : 395,
  };
}

type Row = Prisma.AnalyticsEventCreateManyInput;

const FLUSH_MS = 2_000;
const FLUSH_AT = 100;
/** Server events kept in memory at most (oldest dropped when the DB is down). */
const MAX_BUFFER = 5_000;
const SETTINGS_TTL_MS = 60_000;
const PRUNE_TICK_MS = 6 * 3600_000;
const PRUNE_CHUNK = 10_000;

export interface IngestBody {
  surface: string;
  anonymousId?: string | null;
  countryCode?: string | null;
  events: Array<{ name?: unknown; occurredAt?: unknown; props?: unknown }>;
}

/**
 * Usage analytics (docs/ANALYTICS.md): client batch ingestion, the buffered
 * sink behind `track()` for server events, and the retention sweep.
 */
@Injectable()
export class AnalyticsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsService.name);
  private buffer: Row[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> | null = null;
  private cached: { at: number; value: AnalyticsSettings } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
  ) {}

  onModuleInit() {
    setAnalyticsSink((name, input) => this.enqueueServer(name, input));
    this.timer = setInterval(() => void this.flush(), FLUSH_MS);
    this.timer.unref?.();
  }

  async onModuleDestroy() {
    setAnalyticsSink(null);
    if (this.timer) clearInterval(this.timer);
    await this.flush();
  }

  async settings(fresh = false): Promise<AnalyticsSettings> {
    if (!fresh && this.cached && Date.now() - this.cached.at < SETTINGS_TTL_MS) return this.cached.value;
    const keys = Object.values(ANALYTICS_SETTING_KEYS);
    let values: Record<string, string> = {};
    try {
      const rows = await this.prisma.systemSetting.findMany({ where: { key: { in: keys } } });
      const stored = new Map(rows.map((r) => [r.key, r.value ?? '']));
      values = Object.fromEntries(keys.map((k) => [k, stored.get(k) || getSettingDefinition(k)?.defaultValue || '']));
    } catch {
      // Settings unreadable: keep defaults (collect, 395 days).
    }
    const value = parseAnalyticsSettings(values);
    this.cached = { at: Date.now(), value };
    return value;
  }

  /** Server sink: validate against the catalogue and buffer. Never throws. */
  enqueueServer(name: ServerEventName, input: ServerEventInput, now = new Date()): boolean {
    const e = cleanEvent({ name, props: input.props }, 'server', now);
    if (isRejection(e)) {
      this.logger.warn(`server event ${String(name)} rejected: ${e.rejected}`);
      return false;
    }
    if (e.dropped.length) this.logger.warn(`server event ${name}: dropped props ${e.dropped.join(',')}`);
    this.push({
      name: e.name,
      occurredAt: e.occurredAt,
      userId: input.userId ?? null,
      anonymousId: null,
      surface: 'SERVER',
      countryCode: normalizeCountry(input.countryCode),
      props: (e.props ?? undefined) as Prisma.InputJsonValue | undefined,
    });
    return true;
  }

  private push(row: Row) {
    this.buffer.push(row);
    if (this.buffer.length > MAX_BUFFER) this.buffer.splice(0, this.buffer.length - MAX_BUFFER);
    if (this.buffer.length >= FLUSH_AT) void this.flush();
  }

  /** Writes the buffered server events in one createMany; failures are logged, never thrown. */
  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    if (!this.buffer.length) return;
    const batch = this.buffer.splice(0, this.buffer.length);
    this.flushing = (async () => {
      try {
        const s = await this.settings();
        if (!s.enabled) return;
        await this.prisma.analyticsEvent.createMany({ data: batch });
      } catch (err) {
        this.logger.warn(`analytics flush failed (${batch.length} events dropped): ${(err as Error).message}`);
      } finally {
        this.flushing = null;
      }
    })();
    return this.flushing;
  }

  /**
   * POST /analytics/events. `userId` comes from the session only (never the
   * body). Client surfaces may send only client events (catalogue `sources`),
   * so the deal / funnel events behind the north-star cannot be forged.
   */
  async ingest(body: IngestBody, userId: string | null, now = new Date(), userAgent?: string | null) {
    if (!(CLIENT_SURFACES as readonly string[]).includes(body?.surface)) throw new BadRequestException('Unknown surface');
    if (isBot(userAgent)) return { accepted: 0, rejected: 0, bot: true };
    const events = Array.isArray(body.events) ? body.events : [];
    if (events.length > MAX_BATCH) throw new BadRequestException(`At most ${MAX_BATCH} events per batch`);
    const s = await this.settings();
    if (!s.enabled) return { accepted: 0, rejected: 0, disabled: true };

    const anonymousId = normalizeAnonymousId(body.anonymousId);
    const countryCode = normalizeCountry(body.countryCode);
    const rows: Row[] = [];
    const reasons: Partial<Record<EventRejection, number>> = {};
    for (const raw of events) {
      const e = cleanEvent(raw ?? {}, 'client', now);
      if (isRejection(e)) {
        reasons[e.rejected] = (reasons[e.rejected] ?? 0) + 1;
        continue;
      }
      rows.push({
        name: e.name,
        occurredAt: e.occurredAt,
        userId,
        anonymousId,
        surface: body.surface as Row['surface'],
        countryCode,
        props: (e.props ?? undefined) as Prisma.InputJsonValue | undefined,
      });
    }
    if (rows.length) await this.prisma.analyticsEvent.createMany({ data: rows });
    return { accepted: rows.length, rejected: events.length - rows.length, reasons };
  }

  /** Retention: deletes events older than `analytics.retentionDays`, in chunks. */
  @Interval('analytics-prune', PRUNE_TICK_MS)
  async pruneTick() {
    await this.cronLock.withLock('analytics-prune', 30 * 60_000, () => this.prune());
  }

  async prune(now = new Date()): Promise<number> {
    const { retentionDays } = await this.settings(true);
    const cutoff = new Date(now.getTime() - retentionDays * 24 * 3600_000);
    let total = 0;
    try {
      for (let i = 0; i < 100; i++) {
        const n = Number(await this.prisma.$executeRaw`DELETE FROM analytics_events WHERE occurredAt < ${cutoff} LIMIT ${PRUNE_CHUNK}`);
        total += n;
        if (n < PRUNE_CHUNK) break;
      }
    } catch (err) {
      this.logger.error(`analytics prune failed: ${(err as Error).message}`);
    }
    if (total) this.logger.log(`analytics prune: ${total} events older than ${retentionDays} days removed`);
    return total;
  }
}
