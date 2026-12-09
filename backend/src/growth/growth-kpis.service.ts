import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { kpiWindow } from '../open-market/open-market-admin.util';
import { CreateSpendDto, GrowthKpiQueryDto } from './dto/growth-kpis.dto';
import { summarizeFunnel, summarizeReplyChannels, type FunnelFact, type ReplyVia } from './growth-funnel';
import {
  costPerRequest, GROWTH_ROW_CAP, pct, safeInt, SOURCE_CHANNELS, summarizeRequests, summarizeReturns, totalsByChannel,
  type RequestFact, type ReturnFact, type SourceGroup, type SpendEntry,
} from './growth-kpis';

const KEYS = ['growth.targetOffers', 'growth.targetMinutes', 'growth.firstOfferMinutes', 'growth.slowestTopN', 'growth.slowestMinAnswered'] as const;
/** «عادوا خلال» windows of the returning-requesters KPI. */
export const RETURN_WINDOWS_DAYS = [30, 60];
const num = (v: unknown): number => (v === null || v === undefined ? 0 : typeof v === 'bigint' ? Number(v) : Number(v) || 0);
const asDate = (v: unknown): Date | null => (v instanceof Date ? v : v ? new Date(String(v)) : null);

/** The request's channel: its attribution row, else what the source says (same rule as the sources table). */
const CHANNEL_SQL = Prisma.sql`COALESCE((SELECT a0.channel FROM part_request_attributions a0 WHERE a0.requestId = r.id), CASE r.source WHEN 'WHATSAPP' THEN 'WHATSAPP' WHEN 'PHONE' THEN 'PHONE' ELSE 'DIRECT' END)`;

export type GrowthReport = Awaited<ReturnType<GrowthKpisService['report']>>;

/**
 * Growth dashboard numbers. Request facts are read as one bounded row per request
 * (two indexed sub-selects, no N+1) and reduced by the pure functions in growth-kpis.ts;
 * the rest is GROUP BY in MySQL. Hidden and cancelled requests are left out: a spam
 * request or one the customer withdrew must not count against reply speed.
 */
@Injectable()
export class GrowthKpisService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: GrowthKpiQueryDto, now = new Date()) {
    const { start, end, days } = kpiWindow(q.from, q.to, now);
    const settings = await readRegistryNumbers(this.prisma as any, KEYS);
    const target = {
      offers: safeInt(settings['growth.targetOffers'], 1, 20, 2),
      minutes: safeInt(settings['growth.targetMinutes'], 5, 1440, 120),
    };
    const firstOfferMinutes = safeInt(settings['growth.firstOfferMinutes'], 5, 1440, 60);
    const topN = safeInt(settings['growth.slowestTopN'], 1, 50, 10);
    const minAnswered = safeInt(settings['growth.slowestMinAnswered'], 1, 100, 3);

    const categoryIds = q.categoryId ? await this.categoryTree(q.categoryId) : null;
    const f = this.filters(q, categoryIds);
    const live = Prisma.sql`r.hiddenAt IS NULL AND r.status <> 'CANCELLED'`;
    const inRange = Prisma.sql`r.createdAt >= ${start} AND r.createdAt < ${end}`;
    const nth = Prisma.raw(String(target.offers - 1));
    const contactsApply = !q.countryCode && !q.regionId && !q.categoryId && (!q.channel || q.channel === 'WHATSAPP');

    const [factRows, returnRows, sourceRows, signupRows, dispatchRows, spendRows, funnelRows, replyRows, contactCount] = await Promise.all([
      this.prisma.$queryRaw<Array<{ createdAt: Date; firstOfferAt: unknown; nthOfferAt: unknown }>>`
        SELECT r.createdAt AS createdAt,
               (SELECT MIN(o.createdAt) FROM part_offers o WHERE o.requestId = r.id AND o.hiddenAt IS NULL) AS firstOfferAt,
               (SELECT o2.createdAt FROM part_offers o2 WHERE o2.requestId = r.id AND o2.hiddenAt IS NULL
                 ORDER BY o2.createdAt LIMIT 1 OFFSET ${nth}) AS nthOfferAt
        FROM part_requests r
        WHERE ${live} AND ${inRange} ${f}
        ORDER BY r.createdAt
        LIMIT ${GROWTH_ROW_CAP + 1}`,
      this.prisma.$queryRaw<Array<{ firstAt: Date; nextAt: unknown }>>`
        SELECT DISTINCT f0.userId AS userId, f0.firstAt AS firstAt,
               (SELECT MIN(r2.createdAt) FROM part_requests r2
                 WHERE r2.userId = f0.userId AND r2.createdAt > f0.firstAt AND r2.hiddenAt IS NULL) AS nextAt
        FROM (SELECT r0.userId AS userId, MIN(r0.createdAt) AS firstAt
                FROM part_requests r0 WHERE r0.hiddenAt IS NULL
                GROUP BY r0.userId
                HAVING MIN(r0.createdAt) >= ${start} AND MIN(r0.createdAt) < ${end}) f0
        JOIN part_requests r ON r.userId = f0.userId AND r.createdAt = f0.firstAt AND r.hiddenAt IS NULL
        WHERE 1 = 1 ${f}
        LIMIT ${GROWTH_ROW_CAP + 1}`,
      this.prisma.$queryRaw<Array<{ countryCode: string; channel: string; campaign: string | null; n: unknown }>>`
        SELECT r.countryCode AS countryCode,
               COALESCE(a.channel, CASE WHEN r.source = 'WHATSAPP' THEN 'WHATSAPP' WHEN r.source = 'PHONE' THEN 'PHONE' ELSE 'DIRECT' END) AS channel,
               a.utmCampaign AS campaign, COUNT(*) AS n
        FROM part_requests r
        LEFT JOIN part_request_attributions a ON a.requestId = r.id
        WHERE ${live} AND ${inRange} ${f}
        GROUP BY r.countryCode, COALESCE(a.channel, CASE WHEN r.source = 'WHATSAPP' THEN 'WHATSAPP' WHEN r.source = 'PHONE' THEN 'PHONE' ELSE 'DIRECT' END), a.utmCampaign`,
      this.prisma.$queryRaw<Array<{ channel: string; n: unknown }>>`
        SELECT COALESCE(ua.channel, 'DIRECT') AS channel, COUNT(*) AS n
        FROM users u
        LEFT JOIN user_attributions ua ON ua.userId = u.id
        WHERE u.role = 'CUSTOMER' AND (u.isShadow = 0 OR u.claimedAt IS NOT NULL) AND u.createdAt >= ${start} AND u.createdAt < ${end}
          ${q.countryCode ? Prisma.sql`AND u.countryCode = ${q.countryCode}` : Prisma.empty}
        GROUP BY COALESCE(ua.channel, 'DIRECT')`,
      this.prisma.$queryRaw<Array<{ traderId: string; received: unknown; answered: unknown; avgSecs: unknown }>>`
        SELECT d.traderId AS traderId, COUNT(*) AS received, COUNT(o.id) AS answered,
               AVG(CASE WHEN o.id IS NOT NULL THEN TIMESTAMPDIFF(SECOND, d.createdAt, o.createdAt) END) AS avgSecs
        FROM part_request_dispatches d
        JOIN part_requests r ON r.id = d.requestId
        LEFT JOIN part_offers o ON o.requestId = d.requestId AND o.traderId = d.traderId AND o.hiddenAt IS NULL
        WHERE ${live} AND d.createdAt >= ${start} AND d.createdAt < ${end} ${f}
        GROUP BY d.traderId
        LIMIT 5000`,
      this.prisma.growthCampaignSpend.findMany({
        where: {
          periodStart: { lt: end },
          periodEnd: { gte: start },
          ...(q.countryCode ? { countryCode: q.countryCode } : {}),
        },
        orderBy: [{ periodStart: 'asc' }],
      }),
      this.prisma.$queryRaw<Array<{ channel: string; regionId: string | null; createdAt: Date; firstValidAt: unknown; dealId: string | null; amount: unknown; currency: string | null; margin: unknown; dealSource: string | null }>>`
        SELECT ${CHANNEL_SQL} AS channel, r.regionId AS regionId, r.createdAt AS createdAt,
               (SELECT MIN(o.createdAt) FROM part_offers o WHERE o.requestId = r.id AND o.hiddenAt IS NULL AND o.status <> 'WITHDRAWN') AS firstValidAt,
               d.id AS dealId, COALESCE(d.sellAmount, d.amount) AS amount, d.currency AS currency, d.marginAmount AS margin, d.source AS dealSource
        FROM part_requests r
        LEFT JOIN market_deals d ON d.requestId = r.id AND d.market = 'OPEN' AND d.outcome = 'BOUGHT'
                                  AND (d.fulfilmentStatus IS NULL OR d.fulfilmentStatus <> 'CANCELLED')
        WHERE ${live} AND ${inRange} ${f}
        ORDER BY r.createdAt
        LIMIT ${GROWTH_ROW_CAP + 1}`,
      this.prisma.$queryRaw<Array<{ via: string; replies: unknown; traders: unknown; avgSecs: unknown }>>`
        SELECT CASE WHEN EXISTS (SELECT 1 FROM trader_link_uses u JOIN part_request_dispatches d2 ON d2.id = u.dispatchId
                                  WHERE u.action = 'OFFER' AND d2.requestId = o.requestId AND d2.traderId = o.traderId)
                    THEN 'LINK' ELSE 'APP' END AS via,
               COUNT(*) AS replies, COUNT(DISTINCT o.traderId) AS traders,
               AVG(TIMESTAMPDIFF(SECOND, d.createdAt, o.createdAt)) AS avgSecs
        FROM part_offers o
        JOIN part_requests r ON r.id = o.requestId
        LEFT JOIN part_request_dispatches d ON d.requestId = o.requestId AND d.traderId = o.traderId
        WHERE o.source = 'TRADER' AND o.hiddenAt IS NULL AND ${live} AND ${inRange} ${f}
        GROUP BY via`,
      // WhatsApp chats have no country/region/category, so «contacts» exists only without those filters.
      contactsApply
        ? this.prisma.whatsAppConversation.count({ where: { traderId: null, createdAt: { gte: start, lt: end } } })
        : Promise.resolve(null),
    ]);

    const truncated = factRows.length > GROWTH_ROW_CAP || returnRows.length > GROWTH_ROW_CAP;
    const facts: RequestFact[] = factRows.slice(0, GROWTH_ROW_CAP).map((r) => ({
      createdAt: r.createdAt,
      firstOfferAt: asDate(r.firstOfferAt),
      nthOfferAt: asDate(r.nthOfferAt),
    }));
    const returns: ReturnFact[] = returnRows.slice(0, GROWTH_ROW_CAP).map((r) => ({ firstAt: r.firstAt, nextAt: asDate(r.nextAt) }));
    const groups: SourceGroup[] = sourceRows.map((g) => ({ countryCode: g.countryCode, channel: g.channel, campaign: g.campaign, requests: num(g.n) }));

    const requests = summarizeRequests(facts, { now, target, start, end });
    const returning = summarizeReturns(returns, now, RETURN_WINDOWS_DAYS);

    // Cost per request needs a spend that is not narrowed by region/category, so it is off under those filters.
    const costAvailable = !q.regionId && !q.categoryId;
    const spend: SpendEntry[] = spendRows.map((s) => ({
      channel: s.channel, campaign: s.campaign, countryCode: s.countryCode, currency: s.currency,
      amount: Number(s.amount), periodStart: s.periodStart, periodEnd: s.periodEnd,
    }));
    const cost = costAvailable ? costPerRequest(spend, groups, start, end) : [];

    const traders = await this.traderSection(dispatchRows, topN, minAnswered);

    const funnelFacts: FunnelFact[] = funnelRows.slice(0, GROWTH_ROW_CAP).map((r) => ({
      channel: r.channel,
      regionId: r.regionId,
      createdAt: r.createdAt,
      firstValidAt: asDate(r.firstValidAt),
      bought: !!r.dealId,
      dealAmount: r.amount === null || r.amount === undefined ? null : num(r.amount),
      dealCurrency: r.currency,
      dealMargin: r.margin === null || r.margin === undefined ? null : num(r.margin),
      dealSource: r.dealSource,
    }));
    const funnel = summarizeFunnel(funnelFacts, { now, firstOfferMinutes, channelOrder: SOURCE_CHANNELS });
    if (contactsApply && contactCount !== null) {
      const wa = funnel.byChannel.find((c) => c.key === 'WHATSAPP');
      if (wa) wa.contacts = contactCount;
      funnel.total.contacts = contactCount;
    }
    const regionIds = funnel.byRegion.map((r) => r.key).filter(Boolean);
    const regionNames = regionIds.length
      ? await this.prisma.region.findMany({ where: { id: { in: regionIds } }, select: { id: true, nameAr: true, nameEn: true } })
      : [];
    const nameOf = new Map(regionNames.map((r) => [r.id, r]));
    const concierge = {
      funnel: {
        ...funnel,
        contactsAvailable: contactsApply,
        byRegion: funnel.byRegion.map((r) => ({ ...r, nameAr: nameOf.get(r.key)?.nameAr ?? null, nameEn: nameOf.get(r.key)?.nameEn ?? null })),
      },
      replies: summarizeReplyChannels(replyRows.map((r): ReplyVia => ({ via: r.via === 'LINK' ? 'LINK' : 'APP', replies: num(r.replies), traders: num(r.traders), avgSecs: r.avgSecs === null ? null : num(r.avgSecs) }))),
    };

    return {
      generatedAt: now.toISOString(),
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10), days },
      filters: { countryCode: q.countryCode ?? null, regionId: q.regionId ?? null, categoryId: q.categoryId ?? null, channel: q.channel ?? null },
      truncated: truncated || funnelRows.length > GROWTH_ROW_CAP,
      rowCap: GROWTH_ROW_CAP,
      requests,
      returning,
      sources: {
        totals: totalsByChannel(groups, signupRows.map((s) => ({ channel: s.channel, n: num(s.n) }))),
        /** Sign-ups are filtered by country only (an account has no region or category). */
        signupsFilteredBy: ['countryCode'],
        costAvailable,
        cost,
      },
      traders,
      concierge,
    };
  }

  private filters(q: GrowthKpiQueryDto, categoryIds: string[] | null): Prisma.Sql {
    const parts: Prisma.Sql[] = [];
    if (q.countryCode) parts.push(Prisma.sql`AND r.countryCode = ${q.countryCode}`);
    if (q.regionId) parts.push(Prisma.sql`AND r.regionId = ${q.regionId}`);
    if (categoryIds) parts.push(Prisma.sql`AND r.categoryId IN (${Prisma.join(categoryIds)})`);
    if (q.channel) parts.push(Prisma.sql`AND ${CHANNEL_SQL} = ${q.channel}`);
    return parts.length ? Prisma.join(parts, ' ') : Prisma.empty;
  }

  /** The category and everything under it (a few levels, one query per level). */
  async categoryTree(categoryId: string): Promise<string[]> {
    const ids = new Set<string>([categoryId]);
    let frontier = [categoryId];
    for (let depth = 0; depth < 4 && frontier.length; depth++) {
      const children = await this.prisma.category.findMany({ where: { parentId: { in: frontier } }, select: { id: true } });
      frontier = children.map((c) => c.id).filter((id) => !ids.has(id));
      frontier.forEach((id) => ids.add(id));
    }
    return [...ids];
  }

  private async traderSection(
    rows: Array<{ traderId: string; received: unknown; answered: unknown; avgSecs: unknown }>,
    topN: number,
    minAnswered: number,
  ) {
    const all = rows.map((r) => ({ traderId: r.traderId, received: num(r.received), answered: num(r.answered), avgSecs: r.avgSecs === null ? null : num(r.avgSecs) }));
    const received = all.reduce((n, t) => n + t.received, 0);
    const answered = all.reduce((n, t) => n + t.answered, 0);
    const slowest = all
      .filter((t) => t.answered >= minAnswered && t.avgSecs !== null)
      .sort((a, b) => (b.avgSecs ?? 0) - (a.avgSecs ?? 0))
      .slice(0, topN);
    const names = slowest.length
      ? await this.prisma.traderProfile.findMany({
          where: { id: { in: slowest.map((t) => t.traderId) } },
          select: { id: true, companyName: true, countryCode: true, isVerified: true },
        })
      : [];
    const byId = new Map(names.map((n) => [n.id, n]));
    return {
      dispatched: all.length,
      /** Traders who answered at least one request in the period. */
      active: all.filter((t) => t.answered > 0).length,
      dispatches: received,
      responseRatePct: pct(answered, received),
      minAnswered,
      slowest: slowest.map((t) => ({
        trader: byId.get(t.traderId) ?? { id: t.traderId, companyName: null },
        received: t.received,
        answered: t.answered,
        responseRatePct: pct(t.answered, t.received),
        avgReplyMinutes: Math.round(((t.avgSecs ?? 0) / 60) * 10) / 10,
      })),
    };
  }

  // ── Campaign spend (typed in by an admin) ────────────────────────────────

  async listSpend(countryCode?: string) {
    const rows = await this.prisma.growthCampaignSpend.findMany({
      where: countryCode ? { countryCode } : {},
      orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });
    return rows.map((s) => this.spendView(s));
  }

  async createSpend(adminId: string, dto: CreateSpendDto) {
    const start = new Date(`${dto.periodStart.slice(0, 10)}T00:00:00Z`);
    const end = new Date(`${dto.periodEnd.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new BadRequestException('Invalid period');
    if (end < start) throw new BadRequestException('periodEnd must not be before periodStart');
    if ((end.getTime() - start.getTime()) / 86_400_000 > 366) throw new BadRequestException('A spend entry can cover at most one year');
    const country = await this.prisma.country.findUnique({ where: { code: dto.countryCode }, select: { currency: true } });
    if (!country) throw new BadRequestException('Unknown country');
    const row = await this.prisma.growthCampaignSpend.create({
      data: {
        channel: dto.channel,
        campaign: dto.campaign ? dto.campaign : null,
        countryCode: dto.countryCode,
        currency: country.currency,
        amount: new Prisma.Decimal(dto.amount),
        periodStart: start,
        periodEnd: end,
        note: dto.note ?? null,
        createdById: adminId,
      },
    });
    return this.spendView(row);
  }

  async removeSpend(id: string) {
    const row = await this.prisma.growthCampaignSpend.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Spend entry not found');
    await this.prisma.growthCampaignSpend.delete({ where: { id } });
    return { id, deleted: true };
  }

  private spendView(s: { id: string; channel: string; campaign: string | null; countryCode: string; currency: string; amount: Prisma.Decimal; periodStart: Date; periodEnd: Date; note: string | null; createdAt: Date }) {
    return {
      id: s.id,
      channel: s.channel,
      campaign: s.campaign,
      countryCode: s.countryCode,
      currency: s.currency,
      amount: Number(s.amount),
      periodStart: s.periodStart.toISOString().slice(0, 10),
      periodEnd: s.periodEnd.toISOString().slice(0, 10),
      note: s.note,
      createdAt: s.createdAt.toISOString(),
    };
  }
}

