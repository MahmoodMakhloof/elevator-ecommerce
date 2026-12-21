import { Controller, Get, Injectable, Logger, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { GoogleAuthError, GoogleTokenSource, readGoogleAuth, type GoogleAuth } from './google-auth';

/**
 * Google Analytics 4 in the admin SEO page (owner 2026-12-21): visits, users, where they came from,
 * the pages they landed on and their countries, read from the GA4 Data API. Nothing is stored:
 * each report is read on demand and kept in memory for 30 minutes. Off (a message, no errors) until
 * GA4_PROPERTY_ID and a Google sign-in (service account or the owner's OAuth, google-auth.ts) are set.
 */
export const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const CACHE_MS = 30 * 60_000;

export interface Ga4Config { propertyId: string; auth: GoogleAuth }

export function readGa4Config(env: NodeJS.ProcessEnv = process.env): Ga4Config | null {
  const raw = (env.GA4_PROPERTY_ID ?? '').trim().replace(/^properties\//, '');
  if (!/^\d{5,15}$/.test(raw)) return null;
  const auth = readGoogleAuth(env);
  return auth ? { propertyId: raw, auth } : null;
}

type ApiReport = { rows?: Array<{ dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> }> };
const n = (v: unknown) => Number(v) || 0;

/** GA4 runReport rows → [{ key, sessions, users }]. */
export function mapBreakdown(r: ApiReport | undefined): Array<{ key: string; sessions: number; users: number }> {
  return (r?.rows ?? []).map((row) => ({
    key: row.dimensionValues?.[0]?.value || '(not set)',
    sessions: Math.round(n(row.metricValues?.[0]?.value)),
    users: Math.round(n(row.metricValues?.[1]?.value)),
  }));
}

export class Ga4Client {
  private readonly tokens: GoogleTokenSource;

  constructor(private readonly cfg: Ga4Config, private readonly fetchImpl: typeof fetch = fetch) {
    this.tokens = new GoogleTokenSource(cfg.auth, GA4_SCOPE, fetchImpl);
  }

  async runReport(body: Record<string, unknown>): Promise<ApiReport> {
    const token = await this.tokens.accessToken();
    const res = await this.fetchImpl(`https://analyticsdata.googleapis.com/v1beta/properties/${this.cfg.propertyId}:runReport`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new GoogleAuthError(
        res.status === 403 ? 'Google Analytics refused access: the signed-in account is not a user of the GA4 property' : `Google Analytics request failed (HTTP ${res.status})`,
        res.status,
      );
    }
    return (await res.json()) as ApiReport;
  }
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private cache = new Map<number, { at: number; value: unknown }>();

  /** Test seam. */
  protected makeClient(cfg: Ga4Config): Ga4Client {
    return new Ga4Client(cfg);
  }

  async overview(days = 28) {
    const cfg = readGa4Config();
    if (!cfg) return { enabled: false as const, reason: 'NOT_CONFIGURED' as const };
    const hit = this.cache.get(days);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Awaited<ReturnType<AnalyticsService['read']>>;
    try {
      const value = await this.read(this.makeClient(cfg), days);
      this.cache.set(days, { at: Date.now(), value });
      return value;
    } catch (e) {
      const message = e instanceof GoogleAuthError ? e.message : 'Google Analytics request failed';
      this.logger.warn(`GA4 overview failed: ${message}`);
      return { enabled: true as const, ok: false as const, message };
    }
  }

  private async read(client: Ga4Client, days: number) {
    const dateRanges = [{ startDate: `${days}daysAgo`, endDate: 'yesterday' }];
    const breakdown = (dimension: string, limit: number) =>
      client.runReport({
        dateRanges,
        dimensions: [{ name: dimension }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit,
      });
    const [totals, channels, landing, countries, daily] = await Promise.all([
      client.runReport({
        dateRanges,
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'newUsers' }, { name: 'engagementRate' }, { name: 'screenPageViews' }],
      }),
      breakdown('sessionDefaultChannelGroup', 10),
      breakdown('landingPage', 15),
      breakdown('country', 8),
      client.runReport({
        dateRanges,
        dimensions: [{ name: 'date' }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
        orderBys: [{ dimension: { dimensionName: 'date' } }],
        limit: 400,
      }),
    ]);
    const t = totals.rows?.[0]?.metricValues ?? [];
    return {
      enabled: true as const,
      ok: true as const,
      days,
      totals: {
        sessions: Math.round(n(t[0]?.value)),
        users: Math.round(n(t[1]?.value)),
        newUsers: Math.round(n(t[2]?.value)),
        engagementRate: Math.round(n(t[3]?.value) * 1000) / 10,
        pageViews: Math.round(n(t[4]?.value)),
      },
      channels: mapBreakdown(channels),
      landingPages: mapBreakdown(landing),
      countries: mapBreakdown(countries),
      daily: mapBreakdown(daily).map((d) => ({ date: `${d.key.slice(0, 4)}-${d.key.slice(4, 6)}-${d.key.slice(6, 8)}`, sessions: d.sessions, users: d.users })),
    };
  }
}

export class AnalyticsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(90)
  days?: number;
}

@ApiTags('admin/seo')
@Controller('admin/seo/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Google Analytics 4: visits, users, channels, landing pages, countries' })
  overview(@Query() q: AnalyticsQueryDto) {
    return this.analytics.overview(q.days ?? 28);
  }
}
