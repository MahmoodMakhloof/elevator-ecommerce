import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminJobsQueryDto,
  AdminKpisQueryDto,
  AdminProviderSettingsDto,
  AdminProvidersQueryDto,
  AdminReviewsQueryDto,
  AdminTierDto,
} from './dto/providers.dto';
import { effectiveTier, isMuted, median } from './provider-policy';
import { PLACE_SELECT, readProviderSettingsForAdmin, writeProviderSettings } from './providers.common';
import { ProvidersService } from './providers.service';

const DAY = 86_400_000;

/** Admin: providers moderation (mute/hide/tier), jobs and offers moderation, reviews, settings and KPIs. */
@Injectable()
export class ProvidersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProvidersService,
  ) {}

  // ── providers ─────────────────────────────────────────────────────────────

  async list(q: AdminProvidersQueryDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const and: Prisma.ServiceProviderProfileWhereInput[] = [];
    if (q.countryCode) and.push({ countryCode: q.countryCode });
    if (q.search) {
      and.push({
        OR: [
          { displayName: { contains: q.search } },
          { user: { name: { contains: q.search } } },
          { user: { loginPhone: { contains: q.search } } },
        ],
      });
    }
    if (q.status === 'hidden') and.push({ hiddenAt: { not: null } });
    if (q.status === 'muted') and.push({ mutedAt: { not: null }, OR: [{ mutedUntil: null }, { mutedUntil: { gt: now } }] });
    if (q.status === 'unverified') and.push({ user: { proVerifiedAt: null } });
    if (q.status === 'active') and.push({ hiddenAt: null, user: { proVerifiedAt: { not: null } }, OR: [{ mutedAt: null }, { mutedUntil: { lte: now } }] });
    if (q.tier === 'EXEMPT') and.push({ tier: 'EXEMPT' });
    if (q.tier === 'SUBSCRIBED') and.push({ tier: { not: 'EXEMPT' }, subscribedUntil: { gt: now } });
    if (q.tier === 'FREE') and.push({ tier: { not: 'EXEMPT' }, OR: [{ subscribedUntil: null }, { subscribedUntil: { lte: now } }] });
    const where: Prisma.ServiceProviderProfileWhereInput = and.length ? { AND: and } : {};
    const [rows, total] = await Promise.all([
      this.prisma.serviceProviderProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          kind: true,
          displayName: true,
          logo: true,
          countryCode: true,
          rating: true,
          ratingCount: true,
          responseRate: true,
          jobsReceived: true,
          offersSent: true,
          tier: true,
          subscribedUntil: true,
          mutedAt: true,
          mutedUntil: true,
          muteReason: true,
          hiddenAt: true,
          hiddenReason: true,
          acceptingJobs: true,
          createdAt: true,
          user: { select: { id: true, name: true, loginPhone: true, proVerifiedAt: true } },
          services: { select: { category: { select: { id: true, slug: true, nameAr: true, group: true } } } },
          _count: { select: { reveals: true } },
        },
      }),
      this.prisma.serviceProviderProfile.count({ where }),
    ]);
    const reports = await this.prisma.serviceReport.groupBy({
      by: ['providerId'],
      where: { providerId: { in: rows.map((r) => r.id) } },
      _count: { _all: true },
    });
    return {
      items: rows.map(({ services, _count, ...r }) => ({
        ...r,
        categories: services.map((s) => s.category),
        contacts: _count.reveals,
        reportsCount: reports.find((x) => x.providerId === r.id)?._count._all ?? 0,
        effectiveTier: effectiveTier(r, now),
        mutedNow: isMuted(r, now),
        verified: !!r.user.proVerifiedAt,
      })),
      total,
      page,
      limit,
    };
  }

  async get(id: string, now = new Date()) {
    const p = await this.prisma.serviceProviderProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, loginPhone: true, phone: true, proType: true, proCompanyName: true, proVerifiedAt: true, isActive: true, createdAt: true } },
        country: { select: { code: true, nameAr: true, currency: true, currencyDecimals: true } },
        services: { select: { category: { select: { id: true, slug: true, nameAr: true, group: true } } } },
        regions: { select: { region: { select: { id: true, nameAr: true } } } },
        brands: { select: { brand: true } },
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!p) throw new NotFoundException('Provider not found');
    const [offers, reviews, reports] = await Promise.all([
      this.prisma.serviceJobOffer.findMany({
        where: { providerId: id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: { id: true, status: true, visitFee: true, estimateMin: true, currency: true, hiddenAt: true, createdAt: true, job: { select: { id: true, reference: true, title: true } } },
      }),
      this.prisma.serviceProviderReview.findMany({ where: { providerId: id }, orderBy: { createdAt: 'desc' }, take: 30, include: { user: { select: { name: true } } } }),
      this.prisma.serviceReport.findMany({ where: { providerId: id }, orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);
    return {
      ...p,
      categories: p.services.map((s) => s.category),
      regions: p.regions.map((r) => r.region),
      brands: p.brands.map((b) => b.brand),
      effectiveTier: effectiveTier(p, now),
      mutedNow: isMuted(p, now),
      offers,
      reviews,
      reports,
    };
  }

  async mute(id: string, reason: string, until?: string, now = new Date()) {
    const untilDate = until ? new Date(until) : null;
    if (untilDate && untilDate <= now) throw new BadRequestException('until must be in the future');
    await this.prisma.serviceProviderProfile.update({ where: { id }, data: { mutedAt: now, mutedUntil: untilDate, muteReason: reason } });
    return { id, muted: true, until: untilDate };
  }

  async unmute(id: string) {
    await this.prisma.serviceProviderProfile.update({ where: { id }, data: { mutedAt: null, mutedUntil: null, muteReason: null } });
    return { id, muted: false };
  }

  async hideProvider(id: string, adminId: string, reason: string, now = new Date()) {
    await this.prisma.serviceProviderProfile.update({ where: { id }, data: { hiddenAt: now, hiddenReason: reason, hiddenById: adminId } });
    return { id, hidden: true };
  }

  async unhideProvider(id: string) {
    await this.prisma.serviceProviderProfile.update({ where: { id }, data: { hiddenAt: null, hiddenReason: null, hiddenById: null } });
    return { id, hidden: false };
  }

  /** Manual tier: EXEMPT (partners, no quota), SUBSCRIBED with a date (a grant), FREE (ends a subscription now). */
  async setTier(id: string, dto: AdminTierDto, now = new Date()) {
    const until = dto.subscribedUntil ? new Date(dto.subscribedUntil) : null;
    if (dto.tier === 'SUBSCRIBED' && (!until || until <= now)) throw new BadRequestException('SUBSCRIBED needs subscribedUntil in the future');
    const data: Prisma.ServiceProviderProfileUpdateInput =
      dto.tier === 'FREE' ? { tier: 'FREE', subscribedUntil: null } : { tier: dto.tier, ...(until ? { subscribedUntil: until } : {}) };
    const p = await this.prisma.serviceProviderProfile.update({ where: { id }, data, select: { id: true, tier: true, subscribedUntil: true } });
    return { ...p, effectiveTier: effectiveTier(p, now) };
  }

  // ── jobs and offers ───────────────────────────────────────────────────────

  async jobs(q: AdminJobsQueryDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.ServiceJobWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.noOffers === 'true' ? { offersCount: 0 } : {}),
      ...(q.hidden === 'true' ? { hiddenAt: { not: null } } : {}),
      ...(q.search ? { OR: [{ reference: { contains: q.search } }, { title: { contains: q.search } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.serviceJob.findMany({
        where,
        orderBy: q.noOffers === 'true' ? { createdAt: 'asc' } : { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reference: true,
          category: { select: { id: true, slug: true, nameAr: true } },
          title: true,
          status: true,
          urgent: true,
          offersCount: true,
          expiresAt: true,
          hiddenAt: true,
          createdAt: true,
          ...PLACE_SELECT,
          user: { select: { id: true, name: true, loginPhone: true } },
          _count: { select: { dispatches: true } },
        },
      }),
      this.prisma.serviceJob.count({ where }),
    ]);
    return {
      items: items.map(({ _count, ...j }) => ({ ...j, providersNotified: _count.dispatches, expiredNow: j.status === 'OPEN' && j.expiresAt <= now })),
      total,
      page,
      limit,
    };
  }

  async job(id: string) {
    const j = await this.prisma.serviceJob.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, loginPhone: true, proType: true } },
        region: { select: { nameAr: true } },
        country: { select: { nameAr: true, currency: true, currencyDecimals: true } },
        category: { select: { id: true, slug: true, nameAr: true } },
        offers: {
          orderBy: { createdAt: 'asc' },
          include: { provider: { select: { id: true, displayName: true, rating: true } }, _count: { select: { reveals: true } } },
        },
        dispatches: {
          orderBy: { createdAt: 'asc' },
          select: { providerId: true, createdAt: true, notifiedAt: true, seenAt: true, declinedAt: true, provider: { select: { displayName: true } } },
        },
      },
    });
    if (!j) throw new NotFoundException('Job not found');
    return j;
  }

  async hideJob(id: string, adminId: string, reason: string, now = new Date()) {
    await this.prisma.serviceJob.update({ where: { id }, data: { hiddenAt: now, hiddenReason: reason, hiddenById: adminId } });
    return { id, hidden: true };
  }

  async unhideJob(id: string) {
    await this.prisma.serviceJob.update({ where: { id }, data: { hiddenAt: null, hiddenReason: null, hiddenById: null } });
    return { id, hidden: false };
  }

  async closeJob(id: string, now = new Date()) {
    const r = await this.prisma.serviceJob.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: now } });
    if (r.count !== 1) throw new NotFoundException('Open job not found');
    return { id, status: 'CLOSED' };
  }

  async hideOffer(id: string, adminId: string, reason: string, now = new Date()) {
    await this.prisma.serviceJobOffer.update({ where: { id }, data: { hiddenAt: now, hiddenReason: reason, hiddenById: adminId } });
    return { id, hidden: true };
  }

  async unhideOffer(id: string) {
    await this.prisma.serviceJobOffer.update({ where: { id }, data: { hiddenAt: null, hiddenReason: null, hiddenById: null } });
    return { id, hidden: false };
  }

  // ── reviews ───────────────────────────────────────────────────────────────

  async reviews(q: AdminReviewsQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.ServiceProviderReviewWhereInput = {
      ...(q.hidden === 'true' ? { isPublic: false } : {}),
      ...(q.providerId ? { providerId: q.providerId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.serviceProviderReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, name: true } }, provider: { select: { id: true, displayName: true, countryCode: true } } },
      }),
      this.prisma.serviceProviderReview.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async setReviewVisibility(id: string, isPublic: boolean) {
    const r = await this.prisma.serviceProviderReview.update({ where: { id }, data: { isPublic }, select: { id: true, providerId: true, isPublic: true } });
    await this.providers.refreshRating(r.providerId);
    return r;
  }

  // ── settings ──────────────────────────────────────────────────────────────

  settings() {
    return readProviderSettingsForAdmin(this.prisma);
  }

  async updateSettings(dto: AdminProviderSettingsDto, adminId: string) {
    if (dto.subscriptionPrices) {
      for (const [k, v] of Object.entries(dto.subscriptionPrices)) {
        if (!/^[A-Za-z]{2}$/.test(k) || typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10_000_000) {
          throw new BadRequestException(`Invalid price for ${k}`);
        }
      }
    }
    return writeProviderSettings(this.prisma, dto, adminId);
  }

  // ── KPIs ──────────────────────────────────────────────────────────────────

  /** Trust badges across listed providers (columns refreshed nightly / on change). */
  async trustKpis(countryCode?: string) {
    const where: Prisma.ServiceProviderProfileWhereInput = { hiddenAt: null, ...(countryCode ? { countryCode } : {}) };
    const [listed, withDeals, withContracts, agg] = await Promise.all([
      this.prisma.serviceProviderProfile.count({ where }),
      this.prisma.serviceProviderProfile.count({ where: { ...where, confirmedDeals: { gt: 0 } } }),
      this.prisma.serviceProviderProfile.count({ where: { ...where, activeContracts: { gt: 0 } } }),
      this.prisma.serviceProviderProfile.aggregate({ where, _sum: { confirmedDeals: true, activeContracts: true }, _avg: { dealRatingShare: true } }),
    ]);
    return {
      listed,
      withConfirmedDeals: withDeals,
      withActiveContracts: withContracts,
      confirmedDeals: agg._sum.confirmedDeals ?? 0,
      activeContracts: agg._sum.activeContracts ?? 0,
      avgDealRatingShare: agg._avg.dealRatingShare != null ? Math.round(agg._avg.dealRatingShare) : null,
    };
  }

  async kpis(q: AdminKpisQueryDto, now = new Date()) {
    const to = q.to ? new Date(`${q.to}T23:59:59.999Z`) : now;
    const from = q.from ? new Date(`${q.from}T00:00:00.000Z`) : new Date(to.getTime() - 30 * DAY);
    if (from > to || to.getTime() - from.getTime() > 366 * DAY) throw new BadRequestException('Invalid range (max 366 days)');
    const country = q.countryCode ? { countryCode: q.countryCode } : {};
    const jobWhere: Prisma.ServiceJobWhereInput = { ...country, createdAt: { gte: from, lte: to } };
    const [jobs, providersTotal, providersMuted, providersHidden, subscribers, pendingReceipts, revenue, reviews, openReports] = await Promise.all([
      this.prisma.serviceJob.findMany({
        where: jobWhere,
        select: {
          id: true,
          category: { select: { slug: true, nameAr: true } },
          createdAt: true,
          offersCount: true,
          offers: { orderBy: { createdAt: 'asc' }, take: 1, select: { createdAt: true } },
          _count: { select: { dispatches: true } },
        },
      }),
      this.prisma.serviceProviderProfile.count({ where: { ...country, hiddenAt: null } }),
      this.prisma.serviceProviderProfile.count({ where: { ...country, mutedAt: { not: null }, OR: [{ mutedUntil: null }, { mutedUntil: { gt: now } }] } }),
      this.prisma.serviceProviderProfile.count({ where: { ...country, hiddenAt: { not: null } } }),
      this.prisma.serviceProviderProfile.count({ where: { ...country, OR: [{ tier: 'EXEMPT' }, { subscribedUntil: { gt: now } }] } }),
      this.prisma.providerSubscription.count({ where: { ...country, status: 'RECEIPT_SUBMITTED' } }),
      this.prisma.providerSubscription.groupBy({
        by: ['currency'],
        where: { ...country, status: 'ACTIVE', reviewedAt: { gte: from, lte: to } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.serviceProviderReview.aggregate({
        where: { createdAt: { gte: from, lte: to }, ...(q.countryCode ? { provider: { countryCode: q.countryCode } } : {}) },
        _count: { _all: true },
        _avg: { rating: true },
      }),
      this.prisma.serviceReport.count({ where: { ...country, status: 'OPEN' } }),
    ]);
    const jobIds = jobs.map((j) => j.id);
    const [reveals, dispatches, offers] = await Promise.all([
      jobIds.length ? this.prisma.serviceContactReveal.count({ where: { jobId: { in: jobIds } } }) : 0,
      jobs.reduce((s, j) => s + j._count.dispatches, 0),
      jobIds.length ? this.prisma.serviceJobOffer.count({ where: { jobId: { in: jobIds } } }) : 0,
    ]);
    const perDay = new Map<string, number>();
    const perService = new Map<string, number>();
    for (const j of jobs) {
      const d = j.createdAt.toISOString().slice(0, 10);
      perDay.set(d, (perDay.get(d) ?? 0) + 1);
      perService.set(j.category.nameAr, (perService.get(j.category.nameAr) ?? 0) + 1);
    }
    const withOffer = jobs.filter((j) => j.offersCount > 0).length;
    const firstOfferMinutes = jobs
      .filter((j) => j.offers[0])
      .map((j) => Math.round((j.offers[0].createdAt.getTime() - j.createdAt.getTime()) / 60_000));
    return {
      range: { from, to },
      jobs: {
        total: jobs.length,
        perDay: [...perDay.entries()].sort().map(([date, count]) => ({ date, count })),
        perCategory: [...perService.entries()].map(([category, count]) => ({ category, count })),
        withOfferPercent: jobs.length ? Math.round((withOffer / jobs.length) * 100) : null,
        medianMinutesToFirstOffer: median(firstOfferMinutes),
        revealPercent: jobs.length ? Math.round((Math.min(reveals, jobs.length) / jobs.length) * 100) : null,
      },
      providers: {
        listed: providersTotal,
        muted: providersMuted,
        hidden: providersHidden,
        subscribers,
        responseRate: dispatches ? Math.round((Math.min(offers, dispatches) / dispatches) * 100) : null,
      },
      ratings: { count: reviews._count._all, average: reviews._avg.rating ? Math.round(reviews._avg.rating * 100) / 100 : null },
      subscriptions: {
        pendingReceipts,
        revenue: revenue.map((r) => ({ currency: r.currency, amount: Number(r._sum.amount ?? 0), count: r._count._all })),
      },
      openReports,
    };
  }
}
