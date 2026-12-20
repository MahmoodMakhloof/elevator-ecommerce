import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GeoService } from '../geo/geo.service';
import { t } from '../i18n/i18n';
import { DAY_MS, marketLimits, rateableAt } from '../open-market/market-policy';
import { maskText } from '../open-market/contact-mask';
import { foreignMedia, mediaBases } from '../open-market/media-url';
import { ProvidersService } from '../providers/providers.service';
import { RateProviderDto } from '../providers/dto/providers.dto';
import { effectiveTier, isMuted, monthStart, offerGate } from '../providers/provider-policy';
import {
  JOB_CATEGORY_SELECT,
  PLACE_SELECT,
  REQUESTER_SELECT,
  isUniqueViolation,
  maskOfferText,
  newReference,
  readProviderSettings,
  requesterView,
  roundMoney,
} from '../providers/providers.common';
import { CreateServiceJobDto, JobListQueryDto, ProviderInboxQueryDto, SubmitServiceOfferDto } from './dto/service-jobs.dto';
import { ServiceJobsDispatcher } from './service-jobs.dispatcher';
import { ServiceCategoriesService } from '../providers/service-categories';
import { ProviderWorksService } from '../providers/provider-works';
import { otherServiceProblem } from './other-service';
import { track } from '../analytics/track';
import { contractOfferProblem, hasContractTerms, isContractCategory } from './job-close-policy';
import { InstantJobsService } from './instant/instant-jobs.service';
import { acceptsOffers, stampPaymentMode } from './instant/instant-policy';
import { FALLBACK_TEMPLATES, whatsappFallback } from '../notifications/whatsapp-fallback';
import { readRegistryNumber, readRegistryNumbers } from '../settings/settings-reader';

/**
 * Daily anti-spam caps: admin settings (registry keys services.jobsPerDay,
 * services.jobsPerDayPro, services.offersPerDay; the old SERVICE_* env vars
 * still apply when nothing is stored). Jobs a customer may post per rolling
 * day (verified pros more); new offers a provider may send per rolling day
 * (on top of the monthly quota).
 */
const SERVICE_CAP_KEYS = ['services.jobsPerDay', 'services.jobsPerDayPro', 'services.offersPerDay'] as const;
/** The customer hears about new offers at most this often per job. */
export const OFFER_NOTICE_GAP_MS = 10 * 60_000;

/** What a customer sees of a provider on an offer. */
const OFFER_PROVIDER_SELECT = {
  id: true,
  kind: true,
  displayName: true,
  logo: true,
  rating: true,
  ratingCount: true,
  responseRate: true,
  countryCode: true,
  // Only to find the provider's «أعمال سابقة»; stripped before the customer sees the offer.
  userId: true,
} satisfies Prisma.ServiceProviderProfileSelect;

/**
 * «اطلب فني»: customers post jobs, matching providers answer with offers, the
 * customer compares, reveals a contact and deals directly, then rates.
 */
@Injectable()
export class ServiceJobsService {
  private readonly logger = new Logger(ServiceJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly geo: GeoService,
    private readonly providers: ProvidersService,
    private readonly dispatcher: ServiceJobsDispatcher,
    private readonly categories: ServiceCategoriesService,
    private readonly works?: ProviderWorksService,
    @Optional() private readonly instant?: InstantJobsService,
  ) {}

  private async localeOf(userId: string): Promise<string> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    return u?.locale ?? 'ar';
  }

  // ── customer ──────────────────────────────────────────────────────────────

  async createJob(userId: string, dto: CreateServiceJobDto, now = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true, proType: true, proVerifiedAt: true } });
    const locale = user?.locale ?? 'ar';
    const caps = await readRegistryNumbers(this.prisma, SERVICE_CAP_KEYS);
    const cap = user?.proType && user?.proVerifiedAt ? caps['services.jobsPerDayPro'] : caps['services.jobsPerDay'];
    const used = await this.prisma.serviceJob.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
    if (used >= cap) {
      throw new HttpException(
        { statusCode: 429, code: 'SERVICE_JOB_CAP', message: t(locale, 'services.cap.jobs', { limit: cap }), limit: cap },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const bad = foreignMedia(dto.images, dto.voiceNoteUrl, mediaBases());
    if (bad.length) throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: t(locale, 'market.media.invalid'), urls: bad });
    const country = await this.geo.enabledCountry(dto.countryCode);
    await this.geo.assertRegion(country.code, dto.regionId);
    const [categoryId] = await this.categories.assertUsable([dto.categoryId], country.code);
    const cat = await this.prisma.serviceCategory.findUnique({ where: { id: categoryId }, select: { slug: true } });
    const otherProblem = otherServiceProblem(cat?.slug, dto.otherService);
    if (otherProblem) throw new BadRequestException({ statusCode: 400, code: otherProblem, message: t(locale, 'services.otherServiceRequired') });
    const settings = await readProviderSettings(this.prisma);
    if ((dto.latitude == null) !== (dto.longitude == null)) throw new BadRequestException('Send both latitude and longitude, or neither');
    // INSTANT («فني فوري») only when the admin switch is on at this moment, and never for maintenance contracts (they need offers).
    const commissionPercent = settings.instant.jobCommissionEnabled && settings.instant.jobCommissionPercent > 0 ? settings.instant.jobCommissionPercent : 0;
    const instantMode = !!this.instant && settings.instant.dispatchMode === 'INSTANT' && !isContractCategory(cat?.slug);

    let job: { id: string; reference: string } | null = null;
    for (let attempt = 0; attempt < 4 && !job; attempt++) {
      try {
        job = await this.prisma.serviceJob.create({
          data: {
            reference: newReference('SJ'),
            userId,
            categoryId,
            title: dto.title,
            otherService: cat?.slug === 'other' ? dto.otherService!.trim() : null,
            description: dto.description ?? null,
            elevator: (dto.elevator as unknown as Prisma.InputJsonValue) ?? undefined,
            brand: dto.brand ?? null,
            images: dto.images?.length ? dto.images : undefined,
            voiceNoteUrl: dto.voiceNoteUrl ?? null,
            countryCode: country.code,
            regionId: dto.regionId ?? null,
            city: dto.city ?? null,
            preferredTime: dto.preferredTime ?? null,
            preferredDate: dto.preferredDate ? new Date(dto.preferredDate) : null,
            urgent: !!dto.urgent,
            source: dto.source ?? 'APP',
            latitude: dto.latitude ?? null,
            longitude: dto.longitude ?? null,
            addressLine: dto.addressLine ?? null,
            mode: instantMode ? 'INSTANT' : 'OFFERS',
            ...(instantMode
              ? {
                  assignment: {
                    // The payment mode is frozen here too (THROUGH_MONTRA only for EGP jobs). The commission percent is frozen here: a later settings change never reprices this job (0 while the switch is off).
                    create: { state: 'DISPATCHING', paymentMode: stampPaymentMode(settings.instant.jobPayment, country.currency), commissionPercent: commissionPercent, currency: country.currency, currencyDecimals: country.currencyDecimals },
                  },
                }
              : {}),
            expiresAt: new Date(now.getTime() + settings.jobTtlDays * DAY_MS),
          },
          select: { id: true, reference: true },
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!job) throw new ConflictException('Please try again');
    track('services.job_posted', { userId, countryCode: country.code, props: { jobId: job.id } });
    // Remember the country as the default next time (like part requests).
    await this.prisma.user.update({ where: { id: userId }, data: { countryCode: country.code } }).catch(() => undefined);
    const providersNotified = instantMode
      ? await this.instant!.dispatchWave(job.id, now)
          .then((r) => r.sent ?? 0)
          .catch((err) => {
            this.logger.error(`Job ${job!.reference} instant dispatch failed: ${(err as Error).message}`);
            return 0;
          })
      : await this.dispatcher
          .enqueue({ id: job.id, userId, categoryId, countryCode: country.code, regionId: dto.regionId ?? null }, now)
          .catch((err) => {
            this.logger.error(`Job ${job!.reference} dispatch failed: ${(err as Error).message}`);
            return 0;
          });
    // INSTANT: the lifecycle block comes with the job so the client can draw the stepper at once.
    const instant = instantMode ? await this.instant!.customerView(userId, job.id, now).catch(() => undefined) : undefined;
    return { ...(await this.getMyJob(userId, job.id, now)), providersNotified, ...(instant ? { instant } : {}) };
  }

  async listMyJobs(userId: string, q: JobListQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.ServiceJobWhereInput = { userId };
    const [items, total] = await Promise.all([
      this.prisma.serviceJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reference: true,
          category: JOB_CATEGORY_SELECT,
          title: true,
          images: true,
          status: true,
          urgent: true,
          expiresAt: true,
          createdAt: true,
          ...PLACE_SELECT,
          _count: { select: { offers: { where: { status: 'ACTIVE', hiddenAt: null } } } },
        },
      }),
      this.prisma.serviceJob.count({ where }),
    ]);
    return { items: items.map(({ _count, ...j }) => ({ ...j, offersCount: _count.offers })), total, page, limit };
  }

  async getMyJob(userId: string, id: string, now = new Date()) {
    const [job, locale, settings] = await Promise.all([
      this.prisma.serviceJob.findFirst({
        where: { id, userId },
        include: {
          category: JOB_CATEGORY_SELECT,
          region: PLACE_SELECT.region,
          country: PLACE_SELECT.country,
          offers: {
            where: { status: { in: ['ACTIVE', 'EXPIRED'] }, hiddenAt: null },
            orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
            include: {
              provider: { select: OFFER_PROVIDER_SELECT },
              reveals: { where: { userId }, select: { id: true, createdAt: true, review: { select: { rating: true, comment: true, excludedReason: true } } } },
            },
          },
        },
      }),
      this.localeOf(userId),
      readProviderSettings(this.prisma),
    ]);
    if (!job) throw new NotFoundException('Job not found');
    const limits = marketLimits();
    const placeholder = t(locale, 'market.contactHidden');
    const { hiddenById: _h, offers, ...rest } = job;
    // «أعمال سابقة» of each provider for this job's service (visible photos only).
    const works = this.works
      ? await this.works.forOffers(offers.map((o) => o.provider.userId), job.categoryId, placeholder).catch(() => new Map())
      : new Map();
    return {
      ...rest,
      phase: settings.phase,
      canClose: job.status === 'OPEN',
      offers: offers.map(({ reveals, hiddenById: _x, quotaCounted: _q, provider: { userId: providerUserId, ...provider }, ...o }) => {
        const reveal = reveals[0] ?? null;
        const base = {
          ...o,
          provider,
          works: works.get(providerUserId) ?? null,
          contacted: !!reveal,
          contactedAt: reveal?.createdAt ?? null,
          revealId: reveal?.id ?? null,
          rateableAt: reveal ? rateableAt(reveal.createdAt, limits) : null,
          myReview: reveal?.review ?? null,
          // Maintenance contract offer: «اقبل العقد» (POST /service-jobs/offers/:id/accept-contract).
          contractOffer: hasContractTerms(o as any) && o.status === 'ACTIVE' && job.status === 'OPEN',
          // Booking through Montra is not part of the year-1 model (BOOKING phase removed): always false, kept for old clients.
          bookingAvailable: false,
        };
        return reveal ? { ...base, contactMasked: false } : maskOfferText(base, placeholder);
      }),
    };
  }

  /**
   * Close («وجدت فنيًا») or cancel my job. Cancel takes an optional reason; the
   * deal answer given with a close is recorded by the controller
   * (ServiceDealsService.recordAtClose) after this succeeds.
   */
  async closeJob(userId: string, id: string, status: 'CLOSED' | 'CANCELLED', now = new Date(), opts: { reason?: string | null } = {}) {
    const reason = status === 'CANCELLED' ? opts.reason?.trim().slice(0, 500) || null : null;
    // An INSTANT job still being dispatched is stopped through its own lifecycle (POST /service-jobs/:id/instant/cancel).
    const instantJob = await this.prisma.serviceJob.findFirst({ where: { id, userId, mode: 'INSTANT', assignment: { is: { state: { not: 'FELL_BACK' } } } }, select: { id: true } });
    if (instantJob) throw new ConflictException({ statusCode: 409, code: 'JOB_INSTANT', message: 'Use the instant cancel for this job' });
    const r = await this.prisma.serviceJob.updateMany({
      where: { id, userId, status: 'OPEN' },
      data: { status, closedAt: now, ...(reason ? { cancelReason: reason } : {}) },
    });
    if (r.count !== 1) throw new NotFoundException('Open job not found');
    return { id, status, ...(reason ? { cancelReason: reason } : {}) };
  }

  /** The provider's numbers for an offer on my job; the reveal allows a rating later. */
  async revealOffer(userId: string, offerId: string) {
    const offer = await this.prisma.serviceJobOffer.findUnique({
      where: { id: offerId },
      select: { id: true, jobId: true, providerId: true, hiddenAt: true, note: true, availability: true, visitFee: true, estimateMin: true, estimateMax: true, currency: true, job: { select: { userId: true } } },
    });
    if (!offer || offer.job.userId !== userId || offer.hiddenAt) throw new NotFoundException('Offer not found');
    const contact = await this.providers.contactForOffer(userId, offer);
    // The offer text unmasked, now that the customer chose this provider.
    return { ...contact, note: offer.note, availability: offer.availability };
  }

  async rateOffer(userId: string, offerId: string, dto: RateProviderDto) {
    const reveal = await this.prisma.serviceContactReveal.findUnique({ where: { userId_offerId: { userId, offerId } }, select: { id: true } });
    if (!reveal) throw new ForbiddenException('You can rate a provider after contacting them');
    return this.providers.rateReveal(userId, reveal.id, dto);
  }

  /**
   * Phase 3 «احجز عبر مونترا». Settings, flag and data model (ServiceBooking)
   * exist; the payment (wallet debit / receipt, escrow, payout minus
   * commission, refunds) is not built yet.
   * TODO(BOOKING): create a ServiceBooking (PENDING_PAYMENT) with
   * bookingCommission(visitFee, settings.bookingCommissionPercent), take the
   * payment through the wallet/receipt patterns (see provider-subscriptions),
   * mark PAID, reveal the contact, settle to the provider after the visit.
   */
  async bookOffer(userId: string, offerId: string) {
    const offer = await this.prisma.serviceJobOffer.findUnique({ where: { id: offerId }, select: { job: { select: { userId: true } }, hiddenAt: true } });
    if (!offer || offer.job.userId !== userId || offer.hiddenAt) throw new NotFoundException('Offer not found');
    // Year-1 model: no bookings or fees through Montra (BOOKING phase removed).
    throw new ConflictException({ statusCode: 409, code: 'BOOKING_OFF', message: 'Booking through Montra is not available' });
  }

  /** In-app notice + push (central mirror) to the customer, at most every OFFER_NOTICE_GAP_MS per job. */
  async noticeCustomer(jobId: string, now = new Date(), force = false): Promise<boolean> {
    const job = await this.prisma.serviceJob.findUnique({
      where: { id: jobId },
      select: { id: true, userId: true, title: true, reference: true, offersCount: true, offersNotified: true, lastCustomerNoticeAt: true, user: { select: { locale: true } } },
    });
    if (!job || job.offersCount <= job.offersNotified) return false;
    if (!force && job.lastCustomerNoticeAt && now.getTime() - job.lastCustomerNoticeAt.getTime() < OFFER_NOTICE_GAP_MS) return false;
    // Claim the notice (conditional: two ticks cannot both send it).
    const claimed = await this.prisma.serviceJob.updateMany({
      where: { id: job.id, offersNotified: job.offersNotified },
      data: { offersNotified: job.offersCount, lastCustomerNoticeAt: now },
    });
    if (claimed.count !== 1) return false;
    const fresh = job.offersCount - job.offersNotified;
    const locale = job.user?.locale ?? 'ar';
    let name = '';
    if (fresh === 1) {
      const last = await this.prisma.serviceJobOffer.findFirst({ where: { jobId }, orderBy: { createdAt: 'desc' }, select: { provider: { select: { displayName: true } } } });
      name = last?.provider.displayName ?? '';
    }
    await this.notifications.create({
      userId: job.userId,
      type: 'SERVICE_REQUEST_UPDATED',
      title: t(locale, 'services.newOffer.title'),
      message: fresh === 1 && name ? t(locale, 'services.newOffer.body', { title: job.title, name }) : t(locale, 'services.newOffers.body', { title: job.title, count: fresh }),
      link: `/technicians/jobs/${job.id}`,
      metadata: {
        kind: 'SERVICE_OFFER',
        serviceJobId: job.id,
        reference: job.reference,
        // No app: the montra_job_offers template ({{1}} offers so far, {{2}} job title; button: job id).
        ...whatsappFallback(FALLBACK_TEMPLATES.jobOffers, [job.offersCount, job.title], job.id),
      },
    });
    return true;
  }

  // ── provider ──────────────────────────────────────────────────────────────

  async providerInbox(userId: string, q: ProviderInboxQueryDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const open: Prisma.ServiceJobWhereInput = { status: 'OPEN', expiresAt: { gt: now } };
    let job: Prisma.ServiceJobWhereInput;
    let onlyUndeclined = true;
    switch (q.tab) {
      case 'new':
        job = { ...open, offers: { none: { providerId: p.id } } };
        break;
      case 'offered':
        job = { ...open, offers: { some: { providerId: p.id } } };
        break;
      case 'closed':
        job = { OR: [{ status: { not: 'OPEN' } }, { expiresAt: { lte: now } }] };
        onlyUndeclined = false;
        break;
      case 'history':
        job = { offers: { some: { providerId: p.id } } };
        onlyUndeclined = false;
        break;
      default:
        job = open;
    }
    const where: Prisma.ServiceJobDispatchWhereInput = {
      providerId: p.id,
      ...(onlyUndeclined ? { declinedAt: null } : {}),
      // acceptsOffers(): an INSTANT job is in the offers inbox only after it fell back (the instant offer has its own screen).
      job: { ...job, hiddenAt: null, OR: [{ mode: { not: 'INSTANT' } }, { assignment: { is: { state: 'FELL_BACK' } } }] },
    };
    const [rows, total] = await Promise.all([
      this.prisma.serviceJobDispatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          seenAt: true,
          declinedAt: true,
          job: {
            select: {
              id: true,
              reference: true,
              category: JOB_CATEGORY_SELECT,
              title: true,
              images: true,
              brand: true,
              urgent: true,
              status: true,
              expiresAt: true,
              createdAt: true,
              offersCount: true,
              ...PLACE_SELECT,
              user: REQUESTER_SELECT,
              offers: { where: { providerId: p.id }, select: { id: true, status: true, createdAt: true, visitFee: true, estimateMin: true, currency: true, hiddenAt: true, _count: { select: { reveals: true } } } },
            },
          },
        },
      }),
      this.prisma.serviceJobDispatch.count({ where }),
    ]);
    const placeholder = t(p.locale, 'market.contactHidden');
    return {
      items: rows.map(({ job: { user, offers, title, ...j }, seenAt, declinedAt }) => {
        const mine = offers[0];
        return {
          ...j,
          title: maskText(title, placeholder),
          brand: maskText(j.brand, placeholder),
          status: j.status === 'OPEN' && j.expiresAt <= now ? 'EXPIRED' : j.status,
          requester: requesterView(user),
          seen: !!seenAt,
          declined: !!declinedAt,
          myOffer: mine ? { id: mine.id, status: mine.status, createdAt: mine.createdAt, visitFee: mine.visitFee, estimateMin: mine.estimateMin, currency: mine.currency, hidden: !!mine.hiddenAt, contacted: mine._count.reveals > 0 } : null,
        };
      }),
      total,
      page,
      limit,
    };
  }

  /** One job sent to me (marks it seen). Customer text is masked; the customer stays anonymous. */
  async providerGetJob(userId: string, id: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const dispatch = await this.prisma.serviceJobDispatch.findUnique({ where: { jobId_providerId: { jobId: id, providerId: p.id } }, select: { id: true, seenAt: true } });
    const job = await this.prisma.serviceJob.findFirst({
      where: { id, hiddenAt: null },
      select: {
        id: true,
        reference: true,
        category: JOB_CATEGORY_SELECT,
        title: true,
        otherService: true,
        description: true,
        elevator: true,
        brand: true,
        images: true,
        voiceNoteUrl: true,
        preferredTime: true,
        preferredDate: true,
        urgent: true,
        status: true,
        expiresAt: true,
        createdAt: true,
        offersCount: true,
        mode: true,
        assignment: { select: { state: true } },
        ...PLACE_SELECT,
        user: REQUESTER_SELECT,
        offers: { where: { providerId: p.id }, select: { id: true, visitFee: true, estimateMin: true, estimateMax: true, currency: true, availability: true, availableFrom: true, note: true, status: true, hiddenAt: true, hiddenReason: true, createdAt: true, updatedAt: true, _count: { select: { reveals: true } } } },
      },
    });
    if (!job || !dispatch) throw new NotFoundException('Job not found');
    if (!dispatch.seenAt) await this.prisma.serviceJobDispatch.update({ where: { id: dispatch.id }, data: { seenAt: now } }).catch(() => undefined);
    const settings = await readProviderSettings(this.prisma);
    const tier = effectiveTier(p, now);
    const used = await this.prisma.serviceJobOffer.count({ where: { providerId: p.id, quotaCounted: true, createdAt: { gte: monthStart(now) } } });
    const gate = offerGate({ phase: settings.phase, tier, usedThisMonth: used, freeJobsPerMonth: settings.freeJobsPerMonth, now });
    const placeholder = t(p.locale, 'market.contactHidden');
    const { user, offers, mode, assignment, ...j } = job;
    const mine = offers[0];
    return {
      ...j,
      title: maskText(j.title, placeholder),
      otherService: maskText(j.otherService, placeholder),
      description: maskText(j.description, placeholder),
      // Free text typed by the customer: masked like the title (contacts only after the reveal).
      brand: maskText(j.brand, placeholder),
      preferredTime: maskText(j.preferredTime, placeholder),
      status: j.status === 'OPEN' && j.expiresAt <= now ? 'EXPIRED' : j.status,
      requester: requesterView(user),
      myOffer: mine ? { ...mine, contacted: mine._count.reveals > 0 } : null,
      // Edits are always free; only a new offer needs the quota.
      canOffer: acceptsOffers({ mode }, assignment) && j.status === 'OPEN' && j.expiresAt > now && (!!mine || gate.allowed) && !isMuted(p, now) && !p.hiddenAt,
      quota: gate.allowed === true ? { remaining: gate.remaining } : { remaining: 0, limit: gate.limit, resetsAt: gate.resetsAt },
    };
  }

  async submitOffer(userId: string, jobId: string, dto: SubmitServiceOfferDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId, { forOffer: true }, now);
    if (dto.visitFee == null && dto.estimateMin == null && !dto.note && dto.monthlyPrice == null) throw new BadRequestException('Add a visit fee, an estimate, contract terms or a note');
    if (dto.estimateMin != null && dto.estimateMax != null && dto.estimateMax < dto.estimateMin) throw new BadRequestException('estimateMax is below estimateMin');
    const dispatch = await this.prisma.serviceJobDispatch.findUnique({ where: { jobId_providerId: { jobId, providerId: p.id } }, select: { id: true, seenAt: true } });
    const job = await this.prisma.serviceJob.findFirst({
      where: { id: jobId, hiddenAt: null },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        userId: true,
        countryCode: true,
        mode: true,
        assignment: { select: { state: true } },
        category: { select: { slug: true } },
        country: { select: { currency: true, currencyDecimals: true } },
      },
    });
    if (!job || !dispatch) throw new NotFoundException('Job not found');
    if (!acceptsOffers(job, job.assignment)) {
      throw new ConflictException({ statusCode: 409, code: 'JOB_INSTANT', message: t(p.locale, 'services.instant.err.instant') });
    }
    // Contract terms on an offer: companies only (owner, 2026-12-21).
    if ((dto.monthlyPrice != null || dto.visitsPerMonth != null || dto.months != null) && p.kind !== 'COMPANY') {
      throw new ForbiddenException({ statusCode: 403, code: 'CONTRACT_COMPANY_ONLY', message: t(p.locale, 'contracts.err.companyOnly') });
    }
    // Maintenance jobs: the offer may carry contract terms (all three or none).
    const contractProblem = contractOfferProblem(dto, job.category?.slug);
    if (contractProblem) {
      throw new BadRequestException({
        statusCode: 400,
        code: `CONTRACT_OFFER_${contractProblem}`,
        message: t(p.locale, contractProblem === 'NOT_MAINTENANCE' ? 'contracts.err.notMaintenance' : 'contracts.err.offerTerms'),
      });
    }
    if (job.status !== 'OPEN' || job.expiresAt <= now) throw new ConflictException({ statusCode: 409, code: 'JOB_CLOSED', message: 'This job no longer accepts offers' });
    if (job.userId === userId) throw new ForbiddenException('This is your own job');
    const d = job.country.currencyDecimals;
    const data = {
      visitFee: roundMoney(dto.visitFee, d),
      estimateMin: roundMoney(dto.estimateMin, d),
      estimateMax: roundMoney(dto.estimateMax, d),
      currency: job.country.currency,
      availability: dto.availability ?? null,
      availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
      note: dto.note ?? null,
      monthlyPrice: hasContractTerms(dto) ? roundMoney(dto.monthlyPrice, d) : null,
      visitsPerMonth: hasContractTerms(dto) ? dto.visitsPerMonth! : null,
      months: hasContractTerms(dto) ? dto.months! : null,
      status: 'ACTIVE' as const,
    };
    const existing = await this.prisma.serviceJobOffer.findUnique({ where: { jobId_providerId: { jobId, providerId: p.id } }, select: { id: true } });
    let offerId: string;
    if (existing) {
      await this.prisma.serviceJobOffer.update({ where: { id: existing.id }, data });
      offerId = existing.id;
    } else {
      const today = await this.prisma.serviceJobOffer.count({ where: { providerId: p.id, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
      const offerCap = await readRegistryNumber(this.prisma, 'services.offersPerDay');
      if (today >= offerCap) {
        throw new HttpException({ statusCode: 429, code: 'SERVICE_OFFER_CAP', message: 'Too many new offers today', limit: offerCap }, HttpStatus.TOO_MANY_REQUESTS);
      }
      const settings = await readProviderSettings(this.prisma, true);
      const used = await this.prisma.serviceJobOffer.count({ where: { providerId: p.id, quotaCounted: true, createdAt: { gte: monthStart(now) } } });
      const gate = offerGate({ phase: settings.phase, tier: effectiveTier(p, now), usedThisMonth: used, freeJobsPerMonth: settings.freeJobsPerMonth, now });
      if (gate.allowed === false) {
        throw new ForbiddenException({
          statusCode: 403,
          code: 'PROVIDER_QUOTA_EXCEEDED',
          message: t(p.locale, 'services.quota.exceeded', { limit: gate.limit }),
          limit: gate.limit,
          resetsAt: gate.resetsAt,
        });
      }
      try {
        const created = await this.prisma.$transaction(async (tx) => {
          const o = await tx.serviceJobOffer.create({ data: { ...data, jobId, providerId: p.id, quotaCounted: gate.countsAgainstQuota }, select: { id: true } });
          await tx.serviceJob.update({ where: { id: jobId }, data: { offersCount: { increment: 1 } } });
          return o;
        });
        offerId = created.id;
      } catch (err) {
        if (isUniqueViolation(err)) throw new ConflictException('Offer already sent; reload');
        throw err;
      }
      track('services.offer_sent', { userId, countryCode: job.countryCode, props: { jobId, offerId } });
      await this.noticeCustomer(jobId, now).catch((err) => this.logger.warn(`Customer notice failed: ${(err as Error).message}`));
      this.providers.refreshStats(p.id, now).catch(() => undefined);
    }
    if (!dispatch.seenAt) await this.prisma.serviceJobDispatch.update({ where: { id: dispatch.id }, data: { seenAt: now } }).catch(() => undefined);
    return this.prisma.serviceJobOffer.findUniqueOrThrow({
      where: { id: offerId },
      select: { id: true, visitFee: true, estimateMin: true, estimateMax: true, currency: true, availability: true, availableFrom: true, note: true, monthlyPrice: true, visitsPerMonth: true, months: true, status: true, quotaCounted: true, createdAt: true, updatedAt: true },
    });
  }

  async withdrawOffer(userId: string, jobId: string) {
    const p = await this.providers.requireProvider(userId);
    const r = await this.prisma.serviceJobOffer.updateMany({ where: { jobId, providerId: p.id, status: 'ACTIVE' }, data: { status: 'WITHDRAWN' } });
    if (r.count !== 1) throw new NotFoundException('Active offer not found');
    return { withdrawn: true };
  }

  async declineJob(userId: string, jobId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const r = await this.prisma.serviceJobDispatch.updateMany({ where: { jobId, providerId: p.id }, data: { declinedAt: now, seenAt: now } });
    if (r.count !== 1) throw new NotFoundException('Job not found');
    return { declined: true };
  }

  async providerStats(userId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const since = new Date(now.getTime() - 30 * DAY_MS);
    const [received, offered, contacted, declined, stats] = await Promise.all([
      this.prisma.serviceJobDispatch.count({ where: { providerId: p.id, createdAt: { gte: since } } }),
      this.prisma.serviceJobOffer.count({ where: { providerId: p.id, createdAt: { gte: since } } }),
      this.prisma.serviceContactReveal.count({ where: { providerId: p.id, createdAt: { gte: since } } }),
      this.prisma.serviceJobDispatch.count({ where: { providerId: p.id, declinedAt: { gte: since } } }),
      this.prisma.serviceProviderProfile.findUniqueOrThrow({ where: { id: p.id }, select: { rating: true, ratingCount: true, responseRate: true, responseMinutes: true } }),
    ]);
    return {
      jobsReceived: received,
      offersSent: offered,
      contacted,
      declined,
      responseRate: received ? Math.round((Math.min(offered, received) / received) * 100) : null,
      contactRate: offered ? Math.round((Math.min(contacted, offered) / offered) * 100) : null,
      ...stats,
    };
  }
}
