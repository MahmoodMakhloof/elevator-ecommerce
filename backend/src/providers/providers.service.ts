import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isContactProbe } from '../common/search-guard';
import { PrismaService } from '../prisma/prisma.service';
import { notifyMarket } from '../open-market/market-notify';
import { GeoService } from '../geo/geo.service';
import { t } from '../i18n/i18n';
import { waLink } from '../common/phone/international-phone';
import { bestPhone } from '../open-market/open-market.util';
import { aggregateRatings, marketLimits, rateableAt, ratingDecision } from '../open-market/market-policy';
import { foreignMedia, mediaBases } from '../open-market/media-url';
import { DirectoryQueryDto, RateProviderDto, UpsertProviderProfileDto } from './dto/providers.dto';
import { providerEligibility } from './provider-eligibility';
import {
  cleanBrands,
  effectiveTier,
  isMuted,
  monthStart,
  quotaView,
  rankProviders,
  responseStats,
} from './provider-policy';
import {
  PROVIDER_PUBLIC_SELECT,
  isUniqueViolation,
  providerPublicView,
  readProviderSettings,
} from './providers.common';
import { ServiceCategoriesService } from './service-categories';
import { ProviderWorksService } from './provider-works';
import { dealRatingShare } from './trust-badges';
import { DEAL_ASK_DELAY_MS } from '../service-jobs/deal-policy';
import { track } from '../analytics/track';
import { readRegistryNumber } from '../settings/settings-reader';
import { realName } from '../users/phone-account';

/** Profile contacts (without a job) one customer may reveal per rolling day: admin setting services.profileContactsPerDay. */
const PROFILE_CONTACTS_PER_DAY_KEY = 'services.profileContactsPerDay';
/** Directory candidates ranked in memory per query (filters narrow it first). */
const DIRECTORY_SCAN_MAX = 500;
const STATS_WINDOW_MS = 90 * 86_400_000;

/**
 * Service providers: the public directory, a provider's own profile, contact
 * from a profile, ratings (shared with job offers) and response stats.
 */
@Injectable()
export class ProvidersService {
  private readonly logger = new Logger(ProvidersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly categories: ServiceCategoriesService,
    private readonly works: ProviderWorksService,
  ) {}

  private async localeOf(userId: string | null | undefined): Promise<string> {
    if (!userId) return 'ar';
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    return u?.locale ?? 'ar';
  }

  // ── directory (public) ────────────────────────────────────────────────────

  /** Listed: verified (not revoked), active user, not hidden. Muted providers stay listed (they just get no jobs). */
  private listedWhere(): Prisma.ServiceProviderProfileWhereInput {
    return { hiddenAt: null, user: { isActive: true, proVerifiedAt: { not: null }, proType: { not: null } } };
  }

  async directory(q: DirectoryQueryDto, locale = 'ar', now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const and: Prisma.ServiceProviderProfileWhereInput[] = [this.listedWhere()];
    if (q.countryCode) and.push({ countryCode: q.countryCode });
    if (q.regionId) and.push({ OR: [{ coversWholeCountry: true }, { regions: { some: { regionId: q.regionId } } }] });
    if (q.categoryId) and.push({ services: { some: { categoryId: q.categoryId } } });
    if (q.group) and.push({ services: { some: { category: { group: q.group, isActive: true } } } });
    if (q.brand) and.push({ brands: { some: { brand: { contains: q.brand } } } });
    if (q.kind) and.push({ kind: q.kind });
    if (q.minRating) and.push({ rating: { gte: q.minRating }, ratingCount: { gt: 0 } });
    if (q.search) {
      const words = q.search.split(/\s+/).filter((w) => w.length >= 2 && !isContactProbe(w)).slice(0, 5);
      for (const word of words) and.push({ OR: [{ displayName: { contains: word } }, { bio: { contains: word } }] });
    }
    const where: Prisma.ServiceProviderProfileWhereInput = { AND: and };
    const [rows, total, settings] = await Promise.all([
      this.prisma.serviceProviderProfile.findMany({
        where,
        select: PROVIDER_PUBLIC_SELECT,
        orderBy: [{ rating: 'desc' }, { createdAt: 'asc' }],
        take: DIRECTORY_SCAN_MAX,
      }),
      this.prisma.serviceProviderProfile.count({ where }),
      readProviderSettings(this.prisma),
    ]);
    const ranked = rankProviders(rows, settings.phase, now);
    const items = ranked.slice((page - 1) * limit, page * limit).map((p) => providerPublicView(p, locale, now));
    return { items, total, page, limit };
  }

  /** Listed profiles for the storefront sitemap (ids only, no personal data). */
  async sitemap() {
    return this.prisma.serviceProviderProfile.findMany({
      where: this.listedWhere(),
      orderBy: { updatedAt: 'desc' },
      take: 5000,
      select: { id: true, updatedAt: true },
    });
  }

  /** Public profile; `viewerId` (signed in) adds my contact/rating state. */
  async publicProfile(id: string, viewerId: string | null, now = new Date()) {
    const locale = await this.localeOf(viewerId);
    const p = await this.prisma.serviceProviderProfile.findFirst({
      where: { id, ...this.listedWhere() },
      select: { ...PROVIDER_PUBLIC_SELECT, userId: true },
    });
    if (!p) throw new NotFoundException('Provider not found');
    const { userId, ...row } = p;
    const [reviews, works] = await Promise.all([
      this.publicReviews(id, { page: 1, limit: 5 }),
      // «أعمال سابقة»: grouped by the services this profile offers, hidden photos never.
      this.works.publicFor(userId, row.services.map((s) => s.category.id), t(locale, 'market.contactHidden')).catch(() => []),
    ]);
    let me: unknown = null;
    if (viewerId) {
      const reveal = await this.prisma.serviceContactReveal.findFirst({
        where: { userId: viewerId, providerId: id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, createdAt: true, jobId: true, review: { select: { rating: true, comment: true, excludedReason: true } } },
      });
      me = {
        isOwner: userId === viewerId,
        contactedAt: reveal?.createdAt ?? null,
        revealId: reveal?.id ?? null,
        rateableAt: reveal ? rateableAt(reveal.createdAt, marketLimits()) : null,
        myReview: reveal?.review ?? null,
      };
    }
    return { ...providerPublicView(row, locale, now), works, reviews, me };
  }

  async publicReviews(providerId: string, q: { page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.ServiceProviderReviewWhereInput = { providerId, isPublic: true, excludedReason: null };
    const [items, total] = await Promise.all([
      this.prisma.serviceProviderReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        // First name only: reviews are public.
        select: { id: true, rating: true, comment: true, createdAt: true, jobId: true, revealId: true, user: { select: { name: true } } },
      }),
      this.prisma.serviceProviderReview.count({ where }),
    ]);
    const confirmed = await this.confirmedDealKeys(providerId, items);
    return {
      items: items.map(({ user, revealId, ...r }) => ({
        ...r,
        authorName: (user?.name ?? '').split(/\s+/)[0] || null,
        /** «صفقة مؤكدة»: the customer confirmed hiring this provider (or awarded them a tender). */
        confirmedDeal: confirmed.has(revealId) || (!!r.jobId && confirmed.has(`job:${r.jobId}`)),
      })),
      total,
      page,
      limit,
    };
  }

  // ── contact and rating (customer) ─────────────────────────────────────────

  private async providerContact(providerId: string) {
    const p = await this.prisma.serviceProviderProfile.findUnique({
      where: { id: providerId },
      select: { id: true, displayName: true, logo: true, kind: true, rating: true, ratingCount: true, user: { select: { loginPhone: true, phone: true, whatsappPhone: true } } },
    });
    if (!p) throw new NotFoundException('Provider not found');
    const phone = bestPhone(p.user?.loginPhone, p.user?.phone);
    const whatsapp = bestPhone(p.user?.whatsappPhone, p.user?.loginPhone, p.user?.phone);
    return {
      provider: { id: p.id, displayName: p.displayName, logo: p.logo, kind: p.kind, rating: p.rating, ratingCount: p.ratingCount },
      phone,
      whatsapp,
      whatsappUrl: whatsapp ? waLink(whatsapp) : null,
    };
  }

  /** Contact a provider from its profile: recorded as a reveal (a rating is allowed after it). */
  async contactFromProfile(userId: string, providerId: string, now = new Date()) {
    const p = await this.prisma.serviceProviderProfile.findFirst({
      where: { id: providerId, ...this.listedWhere() },
      select: { id: true, userId: true },
    });
    if (!p) throw new NotFoundException('Provider not found');
    if (p.userId === userId) throw new BadRequestException('This is your own profile');
    let reveal = await this.prisma.serviceContactReveal.findFirst({
      where: { userId, providerId, offerId: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true },
    });
    if (!reveal) {
      const used = await this.prisma.serviceContactReveal.count({
        where: { userId, offerId: null, createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
      });
      const contactCap = await readRegistryNumber(this.prisma, PROFILE_CONTACTS_PER_DAY_KEY);
      if (used >= contactCap) {
        throw new HttpException({ statusCode: 429, code: 'PROVIDER_CONTACT_CAP', message: 'Too many contacts today', limit: contactCap }, HttpStatus.TOO_MANY_REQUESTS);
      }
      reveal = await this.prisma.serviceContactReveal.create({ data: { userId, providerId }, select: { id: true, createdAt: true } });
      await this.trackDeal({ userId, revealId: reveal.id, providerId, countryCode: null }, now);
    }
    return { ...(await this.providerContact(providerId)), revealId: reveal.id, rateableAt: rateableAt(reveal.createdAt, marketLimits()) };
  }

  /** Contact for an offer (called by the jobs service after it checked ownership). */
  async contactForOffer(userId: string, offer: { id: string; providerId: string; jobId: string }, now = new Date()) {
    let reveal = await this.prisma.serviceContactReveal.findUnique({
      where: { userId_offerId: { userId, offerId: offer.id } },
      select: { id: true, createdAt: true },
    });
    if (!reveal) {
      try {
        reveal = await this.prisma.serviceContactReveal.create({
          data: { userId, providerId: offer.providerId, jobId: offer.jobId, offerId: offer.id },
          select: { id: true, createdAt: true },
        });
        await this.trackDeal({ userId, jobId: offer.jobId, countryCode: null }, now);
        track('services.contact_revealed', { userId, props: { jobId: offer.jobId, offerId: offer.id } });
        await this.notifyRevealed(offer);
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        reveal = await this.prisma.serviceContactReveal.findUniqueOrThrow({
          where: { userId_offerId: { userId, offerId: offer.id } },
          select: { id: true, createdAt: true },
        });
      }
    }
    return { ...(await this.providerContact(offer.providerId)), revealId: reveal.id, rateableAt: rateableAt(reveal.createdAt, marketLimits()) };
  }

  /**
   * «عميل اطّلع على رقمك بخصوص طلب …»: the provider hears (in-app + push via
   * the central mirror) the first time a customer takes their contact from an
   * offer. The customer's phone is never included. Never throws.
   */
  private async notifyRevealed(offer: { id: string; providerId: string; jobId: string }) {
    try {
      const [provider, job] = await Promise.all([
        this.prisma.serviceProviderProfile.findUnique({ where: { id: offer.providerId }, select: { userId: true } }),
        this.prisma.serviceJob.findUnique({ where: { id: offer.jobId }, select: { title: true } }),
      ]);
      if (!provider?.userId) return;
      await notifyMarket(
        this.prisma,
        { userId: provider.userId },
        'services.revealed',
        { title: job?.title ?? '' },
        `/provider/jobs/${offer.jobId}`,
        { providerJobId: offer.jobId, offerId: offer.id },
      );
    } catch {
      // best-effort
    }
  }

  /** Rates the provider of a reveal: 24 h after it, never your own profile or a shared phone; one per reveal. */
  async rateReveal(userId: string, revealId: string, dto: RateProviderDto, now = new Date()) {
    const reveal = await this.prisma.serviceContactReveal.findFirst({
      where: { id: revealId, userId },
      select: {
        id: true,
        createdAt: true,
        jobId: true,
        providerId: true,
        user: { select: { id: true, createdAt: true, proVerifiedAt: true, loginPhone: true, phone: true, locale: true } },
        provider: { select: { userId: true, user: { select: { loginPhone: true, phone: true, whatsappPhone: true } } } },
      },
    });
    if (!reveal) throw new ForbiddenException('You can rate a provider after contacting them');
    const limits = marketLimits();
    const locale = reveal.user.locale ?? 'ar';
    const decision = ratingDecision(
      {
        now,
        revealedAt: reveal.createdAt,
        rater: { id: reveal.user.id, createdAt: reveal.user.createdAt, proVerifiedAt: reveal.user.proVerifiedAt, phones: [reveal.user.loginPhone, reveal.user.phone] },
        trader: {
          userId: reveal.provider.userId,
          phones: [reveal.provider.user?.loginPhone, reveal.provider.user?.phone, reveal.provider.user?.whatsappPhone],
        },
      },
      limits,
    );
    if (decision.allowed === false) {
      const message =
        decision.reason === 'TOO_SOON'
          ? t(locale, 'services.rating.tooSoon', { hours: Math.round(limits.ratingMinDelayMs / 3_600_000) })
          : decision.reason === 'OWN_TRADER'
            ? t(locale, 'services.rating.own')
            : t(locale, 'services.rating.samePhone');
      const code = decision.reason === 'OWN_TRADER' ? 'RATING_OWN_PROVIDER' : `RATING_${decision.reason}`;
      throw new ForbiddenException({ statusCode: 403, code, message, retryAt: decision.retryAt ?? null });
    }
    try {
      await this.prisma.serviceProviderReview.create({
        data: {
          providerId: reveal.providerId,
          userId,
          revealId: reveal.id,
          jobId: reveal.jobId,
          rating: dto.rating,
          comment: dto.comment ?? null,
          excludedReason: decision.excludedReason,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('You already rated this');
      throw err;
    }
    await this.refreshRating(reveal.providerId).catch((err) => this.logger.warn(`Provider rating refresh failed: ${(err as Error).message}`));
    return { rated: true, counted: !decision.excludedReason };
  }

  /** Rates from the profile: the latest profile contact (no job). */
  async rateFromProfile(userId: string, providerId: string, dto: RateProviderDto) {
    const reveal = await this.prisma.serviceContactReveal.findFirst({
      where: { userId, providerId, offerId: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!reveal) throw new ForbiddenException('You can rate a provider after contacting them');
    return this.rateReveal(userId, reveal.id, dto);
  }

  /** Average of public, counted reviews, each customer once (latest). Moderation calls it too. */
  async refreshRating(providerId: string) {
    const rows = await this.prisma.serviceProviderReview.findMany({
      where: { providerId },
      select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true },
    });
    const agg = aggregateRatings(rows);
    await this.prisma.serviceProviderProfile.update({ where: { id: providerId }, data: { rating: agg.average, ratingCount: agg.count } });
    return agg;
  }

  // ── my profile (provider) ─────────────────────────────────────────────────

  /** The caller's provider profile id, or 403 (not verified) / 404 (no profile yet). */
  async requireProvider(userId: string, opts: { forOffer?: boolean } = {}, now = new Date()) {
    const e = await providerEligibility(this.prisma, userId);
    const locale = await this.localeOf(userId);
    if (!e.verifiedPro) throw new ForbiddenException({ statusCode: 403, code: 'NOT_VERIFIED_PRO', message: t(locale, 'services.notProvider') });
    if (!e.providerId) throw new NotFoundException({ statusCode: 404, code: 'NO_PROVIDER_PROFILE', message: 'Create your provider profile first' });
    const p = await this.prisma.serviceProviderProfile.findUniqueOrThrow({
      where: { id: e.providerId },
      select: { id: true, userId: true, countryCode: true, tier: true, subscribedUntil: true, mutedAt: true, mutedUntil: true, hiddenAt: true, displayName: true, kind: true },
    });
    if (opts.forOffer && (p.hiddenAt || isMuted(p, now))) {
      throw new ForbiddenException({ statusCode: 403, code: 'PROVIDER_MUTED', message: t(locale, 'services.muted') });
    }
    return { ...p, locale };
  }

  /** GET /provider/me: eligibility, my profile (with moderation state), plan and quota. */
  async me(userId: string, now = new Date()) {
    const e = await providerEligibility(this.prisma, userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, proType: true, proCompanyName: true, proVerifiedAt: true, countryCode: true, locale: true },
    });
    const settings = await readProviderSettings(this.prisma);
    if (!e.providerId) {
      return { eligible: e.verifiedPro, proType: e.proType, profile: null, plan: null, suggested: { displayName: user?.proCompanyName || realName(user?.name), countryCode: user?.countryCode ?? 'EG' }, phase: settings.phase };
    }
    const p = await this.prisma.serviceProviderProfile.findUniqueOrThrow({
      where: { id: e.providerId },
      select: {
        ...PROVIDER_PUBLIC_SELECT,
        mutedAt: true,
        mutedUntil: true,
        muteReason: true,
        hiddenAt: true,
        hiddenReason: true,
        jobsReceived: true,
        offersSent: true,
        baseLatitude: true,
        baseLongitude: true,
      },
    });
    const { mutedAt, mutedUntil, muteReason, hiddenAt, hiddenReason, offersSent, ...pub } = p;
    const jobsReceived = p.jobsReceived;
    const tier = effectiveTier(p, now);
    const used = await this.prisma.serviceJobOffer.count({ where: { providerId: p.id, quotaCounted: true, createdAt: { gte: monthStart(now) } } });
    return {
      eligible: e.verifiedPro,
      proType: e.proType,
      phase: settings.phase,
      profile: {
        ...providerPublicView(pub, user?.locale ?? 'ar', now),
        bio: p.bio, // my own text, unmasked
        otherServices: p.otherServices,
        jobsReceived,
        offersSent,
        moderation: { muted: isMuted({ mutedAt, mutedUntil }, now), mutedUntil, muteReason, hidden: !!hiddenAt, hiddenReason },
        subscribedUntil: p.subscribedUntil,
      },
      plan: quotaView({ phase: settings.phase, tier, usedThisMonth: used, freeJobsPerMonth: settings.freeJobsPerMonth, now }),
    };
  }

  async upsertProfile(userId: string, dto: UpsertProviderProfileDto) {
    const e = await providerEligibility(this.prisma, userId);
    const locale = await this.localeOf(userId);
    if (!e.verifiedPro || !e.proType) throw new ForbiddenException({ statusCode: 403, code: 'NOT_VERIFIED_PRO', message: t(locale, 'services.notProvider') });
    const country = await this.geo.country(dto.countryCode);
    if (!country) throw new BadRequestException('Unknown country');
    const categoryIds = await this.categories.assertUsable(dto.categoryIds, country.code);
    const regionIds = dto.coversWholeCountry ? [] : [...new Set(dto.regionIds ?? [])];
    if (!dto.coversWholeCountry && !regionIds.length) throw new BadRequestException('Choose your regions, or the whole country');
    if (regionIds.length) {
      const ok = await this.prisma.region.count({ where: { id: { in: regionIds }, countryCode: country.code, isActive: true } });
      if (ok !== regionIds.length) throw new BadRequestException('A region does not belong to the selected country');
    }
    const images = [...(dto.portfolio ?? []), ...(dto.logo ? [dto.logo] : [])];
    const bad = foreignMedia(images, null, mediaBases());
    if (bad.length) throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: t(locale, 'market.media.invalid'), urls: bad });
    const brands = cleanBrands(dto.brands);
    const data = {
      displayName: dto.displayName,
      logo: dto.logo ?? null,
      bio: dto.bio ?? null,
      countryCode: country.code,
      coversWholeCountry: !!dto.coversWholeCountry,
      yearsExperience: dto.yearsExperience ?? null,
      portfolio: dto.portfolio ?? [],
      ...(dto.otherServices !== undefined ? { otherServices: dto.otherServices || null } : {}),
      ...(dto.acceptingJobs !== undefined ? { acceptingJobs: dto.acceptingJobs } : {}),
      // Base point for INSTANT dispatch ranking: both or neither.
      ...(dto.baseLatitude !== undefined && dto.baseLongitude !== undefined ? { baseLatitude: dto.baseLatitude, baseLongitude: dto.baseLongitude } : {}),
    };
    const providerId = await this.prisma.$transaction(async (tx) => {
      const p = await tx.serviceProviderProfile.upsert({
        where: { userId },
        create: { userId, kind: e.proType!, ...data },
        update: data,
        select: { id: true },
      });
      await tx.serviceProviderService.deleteMany({ where: { providerId: p.id, categoryId: { notIn: categoryIds } } });
      await tx.serviceProviderService.createMany({ data: categoryIds.map((categoryId) => ({ providerId: p.id, categoryId })), skipDuplicates: true });
      await tx.serviceProviderRegion.deleteMany({ where: { providerId: p.id, regionId: { notIn: regionIds } } });
      if (regionIds.length) {
        await tx.serviceProviderRegion.createMany({ data: regionIds.map((regionId) => ({ providerId: p.id, regionId })), skipDuplicates: true });
      }
      await tx.serviceProviderBrand.deleteMany({ where: { providerId: p.id } });
      if (brands.length) await tx.serviceProviderBrand.createMany({ data: brands.map((brand) => ({ providerId: p.id, brand })), skipDuplicates: true });
      return p.id;
    });
    return { id: providerId, ...(await this.me(userId)) };
  }

  async myReviews(userId: string, q: { page?: number; limit?: number }) {
    const p = await this.requireProvider(userId);
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where = { providerId: p.id };
    const [items, total] = await Promise.all([
      this.prisma.serviceProviderReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: { id: true, rating: true, comment: true, isPublic: true, excludedReason: true, createdAt: true, jobId: true },
      }),
      this.prisma.serviceProviderReview.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  // ── deal confirmation and trust badges ───────────────────────────────────

  /**
   * «اتفقت مع مين؟ بكام؟»: one ServiceDeal per job (first reveal) or per
   * profile contact, asked DEAL_ASK_DELAY_MS later by the scheduler. Never throws.
   */
  async trackDeal(d: { userId: string; jobId?: string; revealId?: string; providerId?: string; countryCode: string | null }, now = new Date()) {
    try {
      const countryCode =
        d.countryCode ??
        (d.jobId
          ? (await this.prisma.serviceJob.findUnique({ where: { id: d.jobId }, select: { countryCode: true } }))?.countryCode
          : d.providerId
            ? (await this.prisma.serviceProviderProfile.findUnique({ where: { id: d.providerId }, select: { countryCode: true } }))?.countryCode
            : null) ??
        null;
      await this.prisma.serviceDeal.create({
        data: {
          userId: d.userId,
          jobId: d.jobId ?? null,
          revealId: d.jobId ? null : d.revealId ?? null,
          providerId: d.jobId ? null : d.providerId ?? null,
          countryCode,
          nextAskAt: new Date(now.getTime() + DEAL_ASK_DELAY_MS),
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) this.logger.warn(`Deal tracking failed: ${(err as Error).message}`);
    }
  }

  /**
   * Keys of this provider's confirmed deals among some reviews: `job:<id>` for
   * jobs answered HIRED with it, reveal ids for profile contacts answered HIRED
   * and for tenders awarded to it (an award is a confirmed deal).
   */
  private async confirmedDealKeys(providerId: string, reviews: Array<{ jobId: string | null; revealId: string }>): Promise<Set<string>> {
    const out = new Set<string>();
    if (!reviews.length) return out;
    const jobIds = reviews.map((r) => r.jobId).filter(Boolean) as string[];
    const revealIds = reviews.map((r) => r.revealId);
    const [deals, tenders] = await Promise.all([
      this.prisma.serviceDeal.findMany({
        where: { providerId, answer: 'HIRED', OR: [...(jobIds.length ? [{ jobId: { in: jobIds } }] : []), { revealId: { in: revealIds } }] },
        select: { jobId: true, revealId: true },
      }),
      this.prisma.tender.findMany({ where: { status: 'AWARDED', winnerRevealId: { in: revealIds } }, select: { winnerRevealId: true } }),
    ]);
    for (const d of deals) {
      if (d.jobId) out.add(`job:${d.jobId}`);
      if (d.revealId) out.add(d.revealId);
    }
    for (const t of tenders) if (t.winnerRevealId) out.add(t.winnerRevealId);
    return out;
  }

  /** Recomputes the trust badge columns (nightly and on change: deal answered, contract accepted/ended). */
  async refreshBadges(providerId: string, now = new Date()) {
    const [hiredDeals, reveals, reviews, activeContracts] = await Promise.all([
      this.prisma.serviceDeal.count({ where: { providerId, answer: 'HIRED' } }),
      this.prisma.serviceContactReveal.findMany({ where: { providerId, jobId: null, offerId: null }, select: { id: true }, take: 5000 }),
      this.prisma.serviceProviderReview.findMany({ where: { providerId }, select: { jobId: true, revealId: true, isPublic: true, excludedReason: true } }),
      this.prisma.serviceContract.count({ where: { providerId, status: 'ACTIVE' } }),
    ]);
    const tenderWins = reveals.length
      ? await this.prisma.tender.count({ where: { status: 'AWARDED', winnerRevealId: { in: reveals.map((r) => r.id) } } })
      : 0;
    const confirmed = await this.confirmedDealKeys(providerId, reviews);
    const share = dealRatingShare(
      reviews.map((r) => ({ counted: r.isPublic && !r.excludedReason, confirmedDeal: confirmed.has(r.revealId) || (!!r.jobId && confirmed.has(`job:${r.jobId}`)) })),
    );
    const data = { confirmedDeals: hiredDeals + tenderWins, dealRatingShare: share, activeContracts, badgesUpdatedAt: now };
    await this.prisma.serviceProviderProfile.update({ where: { id: providerId }, data });
    return data;
  }

  // ── response stats ────────────────────────────────────────────────────────

  /** Recomputes jobsReceived / offersSent / responseRate / responseMinutes from the last 90 days. */
  async refreshStats(providerId: string, now = new Date()) {
    const since = new Date(now.getTime() - STATS_WINDOW_MS);
    const [dispatches, offers] = await Promise.all([
      this.prisma.serviceJobDispatch.findMany({ where: { providerId, createdAt: { gte: since } }, select: { jobId: true, createdAt: true } }),
      this.prisma.serviceJobOffer.findMany({ where: { providerId, createdAt: { gte: since } }, select: { jobId: true, createdAt: true } }),
    ]);
    const offeredAt = new Map(offers.map((o) => [o.jobId, o.createdAt]));
    const s = responseStats(dispatches.map((d) => ({ dispatchedAt: d.createdAt, offeredAt: offeredAt.get(d.jobId) ?? null })));
    await this.prisma.serviceProviderProfile.update({
      where: { id: providerId },
      data: { jobsReceived: s.received, offersSent: offers.length, responseRate: s.responseRate, responseMinutes: s.responseMinutes, statsUpdatedAt: now },
    });
    return s;
  }
}
