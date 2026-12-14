import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ProvidersService } from '../../providers/providers.service';
import { RateProviderDto } from '../../providers/dto/providers.dto';
import { ServiceJobsDispatcher } from '../service-jobs.dispatcher';
import { PlatformChargesService, chargesLink } from '../../platform-charges/platform-charges.service';
import { WalletService } from '../../wallet/wallet.service';
import { getPlatformBankDetails } from '../../common/platform-settings.util';
import { JOB_COMMISSION_DUE_DAYS, OPEN_STATUSES, chargeKeys } from '../../platform-charges/platform-charge-policy';
import { haversineKm } from '../../geo/distance';
import { formatMoney, t } from '../../i18n/i18n';
import { maskText } from '../../open-market/contact-mask';
import { foreignMedia, mediaBases } from '../../open-market/media-url';
import { bestPhone } from '../../open-market/open-market.util';
import { marketLimits, rateableAt } from '../../open-market/market-policy';
import { waLink } from '../../common/phone/international-phone';
import { JOB_CATEGORY_SELECT, PLACE_SELECT, categoryLabel, placeText, readProviderSettings, requesterView, REQUESTER_SELECT } from '../../providers/providers.common';
import { weightedRating } from '../../providers/provider-policy';
import { trustView } from '../../providers/trust-badges';
import { track } from '../../analytics/track';
import {
  ACTIVE_STATES,
  InstantAction,
  assertTransition,
  customerStage,
} from './instant-job.state';
import {
  InstantCandidate,
  InstantSettings,
  computeCommission,
  computeReportTotals,
  disputeOpen,
  duesExceeded,
  nextWave,
  noShowDue,
  offerExpiresAt,
  paymentMismatch,
  rankInstantCandidates,
  settleAfterAt,
  jobMoneyKeys,
  throughMontraSplit,
  waveDecision,
} from './instant-policy';
import { recordJobPaymentTx } from './job-payment-tx';
import { JOB_EVENTS_PUBLISHER, JobEventsPublisher } from './job-events.publisher';
import { AcceptInstantDto, CancelInstantDto, ConfirmInstantPaymentDto, DisputeInstantDto, InstantReportDto, PayInstantJobDto, ResolveInstantDisputeDto } from '../dto/instant-jobs.dto';

type MsgKey = Parameters<typeof t>[1];
type Actor = 'CUSTOMER' | 'PROVIDER' | 'ADMIN' | 'SYSTEM';

export const JOB_BRIEF = {
  id: true,
  reference: true,
  title: true,
  userId: true,
  categoryId: true,
  countryCode: true,
  regionId: true,
  latitude: true,
  longitude: true,
  urgent: true,
  city: true,
  category: { select: { nameAr: true, nameEn: true, translations: true } },
  region: { select: { nameAr: true, nameEn: true } },
  country: { select: { nameAr: true, nameEn: true, currency: true, currencyDecimals: true } },
  user: { select: { locale: true } },
} satisfies Prisma.ServiceJobSelect;

type JobBrief = Prisma.ServiceJobGetPayload<{ select: typeof JOB_BRIEF }>;

const num = (d: Prisma.Decimal | null | undefined): number | null => (d == null ? null : d.toNumber());

export type WaveResult = { action: 'SENT' | 'FELL_BACK' | 'EXPIRED' | 'SKIPPED'; sent?: number };

/**
 * INSTANT («فني فوري», Uber-like) jobs: the first technician to accept gets the
 * job, then it runs ACCEPTED → EN_ROUTE → ARRIVED → REPORTED → PAID with the
 * customer paying the technician directly (cash / transfer, no commission:
 * docs/plans/TECHNICIANS_INSTANT_PLAN.md PR1). Every transition is a
 * conditional `updateMany` on the assignment (state machine in
 * instant-job.state.ts), so two actors can never both win. The OFFERS flow is
 * untouched: a job only enters here when `services.dispatchMode = INSTANT` at
 * its creation (ServiceJob.mode).
 */
@Injectable()
export class InstantJobsService {
  private readonly logger = new Logger(InstantJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly providers: ProvidersService,
    private readonly dispatcher: ServiceJobsDispatcher,
    private readonly charges: PlatformChargesService,
    private readonly wallet: WalletService,
    @Inject(JOB_EVENTS_PUBLISHER) private readonly events: JobEventsPublisher,
  ) {}

  private async settings(): Promise<InstantSettings> {
    return (await readProviderSettings(this.prisma)).instant;
  }

  private async emit(jobId: string, userIds: Array<string | null | undefined>): Promise<void> {
    try {
      const a = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { version: true } });
      await this.events.publish(userIds.filter(Boolean) as string[], jobId, a?.version ?? 0);
    } catch (err) {
      this.logger.warn(`job event failed: ${(err as Error).message}`);
    }
  }

  /** In-app notice (the central mirror pushes it). Never throws into a transition. */
  private async notice(
    userId: string,
    type: NotificationType,
    key: string,
    params: Record<string, string | number>,
    link: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
      const locale = u?.locale ?? 'ar';
      await this.notifications.create({
        userId,
        type,
        title: t(locale, `${key}.title` as MsgKey, params),
        message: t(locale, `${key}.body` as MsgKey, params),
        link,
        metadata,
      });
    } catch (err) {
      this.logger.warn(`instant notice ${key} failed: ${(err as Error).message}`);
    }
  }

  private noticeCustomer(job: { id: string; userId: string; reference: string }, key: string, params: Record<string, string | number>) {
    return this.notice(job.userId, 'SERVICE_REQUEST_UPDATED', key, params, `/technicians/jobs/${job.id}`, {
      kind: 'SERVICE_INSTANT',
      serviceJobId: job.id,
      reference: job.reference,
    });
  }

  private noticeProvider(userId: string, job: { id: string; reference: string }, key: string, params: Record<string, string | number>) {
    return this.notice(userId, 'SERVICE_REQUEST_UPDATED', key, params, `/provider/instant/${job.id}`, {
      kind: 'SERVICE_INSTANT',
      providerInstantJobId: job.id,
      reference: job.reference,
    });
  }

  // ── dispatch (waves) ──────────────────────────────────────────────────────

  /** Job point: its own coordinates, else its region's centre. */
  private jobPoint(job: JobBrief, regionCentre: { latitude: number | null; longitude: number | null } | null) {
    if (job.latitude != null && job.longitude != null) return { latitude: job.latitude, longitude: job.longitude };
    return regionCentre ?? null;
  }

  /** Matching providers ranked for this job, minus everyone already offered it. */
  async rankCandidates(job: JobBrief, settings: InstantSettings, now: Date): Promise<InstantCandidate[]> {
    const ids = await this.dispatcher.matchProviders(
      { id: job.id, userId: job.userId, categoryId: job.categoryId, countryCode: job.countryCode, regionId: job.regionId },
      now,
    );
    if (!ids.length) return [];
    const [profiles, offered, active, region] = await Promise.all([
      this.prisma.serviceProviderProfile.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          baseLatitude: true,
          baseLongitude: true,
          rating: true,
          ratingCount: true,
          responseRate: true,
          userId: true,
          regions: { take: 1, select: { region: { select: { latitude: true, longitude: true } } } },
        },
      }),
      this.prisma.serviceJobDispatch.findMany({ where: { jobId: job.id }, select: { providerId: true } }),
      this.prisma.serviceJobAssignment.groupBy({ by: ['providerId'], where: { providerId: { in: ids }, state: { in: [...ACTIVE_STATES] } }, _count: { _all: true } }),
      job.regionId ? this.prisma.region.findUnique({ where: { id: job.regionId }, select: { latitude: true, longitude: true } }) : null,
    ]);
    const busy = new Map(active.map((g) => [g.providerId as string, g._count._all]));
    // Technicians who owe Montra more than the country's limit are skipped (instant waves only; offers never ask).
    const duesLimit = settings.providerDuesLimit[job.countryCode] ?? null;
    const dues = duesLimit ? await this.openDuesByUser(profiles.map((p) => p.userId), job.country.currency) : new Map<string, number>();
    const point = this.jobPoint(job, region);
    const candidates: InstantCandidate[] = profiles.map((p) => {
      const from =
        p.baseLatitude != null && p.baseLongitude != null
          ? { latitude: p.baseLatitude, longitude: p.baseLongitude }
          : (p.regions[0]?.region ?? null);
      const d = point && from ? haversineKm(point, from) : null;
      return {
        providerId: p.id,
        distanceKm: d === null ? null : Math.round(d * 10) / 10,
        weightedRating: weightedRating(p.rating, p.ratingCount),
        responseRate: p.responseRate,
        activeJobs: busy.get(p.id) ?? 0,
        openDues: dues.get(p.userId) ?? 0,
      };
    });
    return rankInstantCandidates(candidates, {
      radiusKm: settings.radiusKm,
      maxActivePerProvider: settings.maxActivePerProvider,
      exclude: new Set(offered.map((o) => o.providerId)),
      duesLimit,
    });
  }

  /** Open (unpaid) JOB_COMMISSION invoices per payer, in one currency. */
  private async openDuesByUser(userIds: string[], currency: string): Promise<Map<string, number>> {
    if (!userIds.length) return new Map();
    const rows = await this.prisma.platformCharge.groupBy({
      by: ['payerUserId'],
      where: { kind: 'JOB_COMMISSION', currency, status: { in: [...OPEN_STATUSES] }, payerUserId: { in: userIds } },
      _sum: { amount: true },
    });
    return new Map(rows.map((r) => [r.payerUserId, num(r._sum.amount) ?? 0]));
  }

  /**
   * Send the next wave of an INSTANT job, or fall back / expire when waves or
   * candidates ran out. Safe to call from several workers: the wave counter is
   * claimed with a conditional update before anything is sent.
   */
  async dispatchWave(jobId: string, now = new Date()): Promise<WaveResult> {
    const a = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { state: true, wave: true, job: { select: JOB_BRIEF } } });
    if (!a || a.state !== 'DISPATCHING' || !a.job) return { action: 'SKIPPED' };
    const s = await this.settings();
    const ranked = await this.rankCandidates(a.job, s, now);
    const decision = waveDecision({ wavesSent: a.wave, remaining: ranked.length, maxWaves: s.maxWaves, fallbackToOffers: s.fallbackToOffers });
    if (decision === 'FALL_BACK') return this.fallBack(a.job, now);
    if (decision === 'EXPIRE') return this.expire(a.job, now);
    const chosen = nextWave(ranked, s.waveSize);
    const until = offerExpiresAt(now, s.acceptWindowSeconds);
    const claimed = await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId, state: 'DISPATCHING', wave: a.wave },
      data: { wave: a.wave + 1, nextWaveAt: until, version: { increment: 1 } },
    });
    if (claimed.count !== 1) return { action: 'SKIPPED' };
    await this.prisma.serviceJobDispatch.createMany({
      data: chosen.map((c) => ({ jobId, providerId: c.providerId, wave: a.wave + 1, offerExpiresAt: until, distanceKm: c.distanceKm, notifiedAt: now })),
      skipDuplicates: true,
    });
    const rows = await this.prisma.serviceJobDispatch.findMany({
      where: { jobId, providerId: { in: chosen.map((c) => c.providerId) } },
      select: { provider: { select: { userId: true, user: { select: { locale: true } } } } },
    });
    await Promise.all(
      rows.map((r) => {
        const locale = r.provider.user?.locale ?? 'ar';
        return this.notice(
          r.provider.userId,
          'SERVICE_REQUEST_CREATED',
          'services.instant.offer',
          {
            service: categoryLabel(locale, a.job.category),
            title: maskText(a.job.title, t(locale, 'market.contactHidden')) ?? '',
            place: placeText(a.job, locale),
            seconds: s.acceptWindowSeconds,
          },
          `/provider/instant/${jobId}`,
          { kind: 'SERVICE_INSTANT_OFFER', providerInstantJobId: jobId, reference: a.job.reference },
        );
      }),
    );
    await this.emit(jobId, [a.job.userId]);
    return { action: 'SENT', sent: chosen.length };
  }

  private async closeOffers(jobId: string, now: Date, exceptProviderId?: string) {
    await this.prisma.serviceJobDispatch.updateMany({
      where: { jobId, acceptedAt: null, offerExpiresAt: { gt: now }, ...(exceptProviderId ? { providerId: { not: exceptProviderId } } : {}) },
      data: { offerExpiresAt: now },
    });
  }

  /** Waves exhausted, fallback on: the job becomes a normal OFFERS job for every matching technician. */
  private async fallBack(job: JobBrief, now: Date): Promise<WaveResult> {
    assertTransition('DISPATCHING', 'FALL_BACK');
    const r = await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId: job.id, state: 'DISPATCHING' },
      data: { state: 'FELL_BACK', fellBackAt: now, nextWaveAt: null, version: { increment: 1 } },
    });
    if (r.count !== 1) return { action: 'SKIPPED' };
    await this.closeOffers(job.id, now);
    // Offered-but-silent technicians hear about it as a normal job now; the rest are matched fresh.
    await this.prisma.serviceJobDispatch.updateMany({ where: { jobId: job.id, declinedAt: null }, data: { notifyPending: true } });
    await this.dispatcher
      .enqueue({ id: job.id, userId: job.userId, categoryId: job.categoryId, countryCode: job.countryCode, regionId: job.regionId }, now)
      .catch((err) => this.logger.error(`fallback enqueue failed: ${(err as Error).message}`));
    this.dispatcher.kick();
    await this.noticeCustomer(job, 'services.instant.fellBack', { title: job.title });
    await this.emit(job.id, [job.userId]);
    return { action: 'FELL_BACK' };
  }

  private async expire(job: JobBrief, now: Date): Promise<WaveResult> {
    assertTransition('DISPATCHING', 'EXPIRE');
    const r = await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId: job.id, state: 'DISPATCHING' },
      data: { state: 'EXPIRED', nextWaveAt: null, version: { increment: 1 } },
    });
    if (r.count !== 1) return { action: 'SKIPPED' };
    await this.prisma.serviceJob.updateMany({ where: { id: job.id, status: 'OPEN' }, data: { status: 'EXPIRED', closedAt: now } });
    await this.closeOffers(job.id, now);
    await this.noticeCustomer(job, 'services.instant.expired', { title: job.title });
    await this.emit(job.id, [job.userId]);
    return { action: 'EXPIRED' };
  }

  // ── technician side ───────────────────────────────────────────────────────

  /** Instant jobs offered to me right now (masked: no customer identity, no address). */
  async pending(userId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const rows = await this.prisma.serviceJobDispatch.findMany({
      where: { providerId: p.id, declinedAt: null, acceptedAt: null, offerExpiresAt: { gt: now }, job: { mode: 'INSTANT', hiddenAt: null, assignment: { is: { state: 'DISPATCHING' } } } },
      orderBy: { offerExpiresAt: 'asc' },
      take: 20,
      select: {
        offerExpiresAt: true,
        distanceKm: true,
        job: {
          select: { id: true, reference: true, title: true, urgent: true, category: JOB_CATEGORY_SELECT, createdAt: true, ...PLACE_SELECT },
        },
      },
    });
    const placeholder = t(p.locale, 'market.contactHidden');
    return {
      items: rows.map((r) => ({
        ...r.job,
        title: maskText(r.job.title, placeholder),
        distanceKm: r.distanceKm,
        offerExpiresAt: r.offerExpiresAt,
        secondsLeft: Math.max(0, Math.round((r.offerExpiresAt!.getTime() - now.getTime()) / 1000)),
      })),
      dues: await this.duesBanner(p),
      serverTime: now,
    };
  }

  /** My instant jobs in progress (accepted, on the way, arrived, reported) and the last finished ones. */
  async active(userId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const rows = await this.prisma.serviceJobAssignment.findMany({
      where: { providerId: p.id, state: { in: [...ACTIVE_STATES, 'PAID', 'DISPUTED'] } },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      select: {
        state: true,
        etaMinutes: true,
        acceptedAt: true,
        version: true,
        job: { select: { id: true, reference: true, title: true, category: JOB_CATEGORY_SELECT, ...PLACE_SELECT } },
      },
    });
    return { items: rows.map((r) => ({ ...r.job, state: r.state, etaMinutes: r.etaMinutes, acceptedAt: r.acceptedAt, version: r.version })), dues: await this.duesBanner(p), serverTime: now };
  }

  async decline(userId: string, jobId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const r = await this.prisma.serviceJobDispatch.updateMany({ where: { jobId, providerId: p.id, acceptedAt: null, declinedAt: null }, data: { declinedAt: now, seenAt: now } });
    if (r.count !== 1) throw new NotFoundException('Job not found');
    // Everyone of the current wave said no: do not wait for the clock.
    const a = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { state: true, wave: true } });
    if (a?.state === 'DISPATCHING') {
      const waiting = await this.prisma.serviceJobDispatch.count({ where: { jobId, wave: a.wave, declinedAt: null, acceptedAt: null, offerExpiresAt: { gt: now } } });
      if (waiting === 0) await this.dispatchWave(jobId, now).catch((err) => this.logger.warn(`early wave failed: ${(err as Error).message}`));
    }
    return { declined: true };
  }

  /** First accept wins (plan §2): one transaction, provider row locked, assignment claimed by a conditional update. */
  async accept(userId: string, jobId: string, dto: AcceptInstantDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId, { forOffer: true }, now);
    const s = await this.settings();
    const job = await this.prisma.serviceJob.findUnique({ where: { id: jobId }, select: { ...JOB_BRIEF, mode: true } });
    if (!job || job.mode !== 'INSTANT') throw new NotFoundException('Job not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM service_provider_profiles WHERE id = ${p.id} FOR UPDATE`;
      const active = await tx.serviceJobAssignment.count({ where: { providerId: p.id, state: { in: [...ACTIVE_STATES] } } });
      if (active >= s.maxActivePerProvider) {
        throw new ConflictException({ statusCode: 409, code: 'PROVIDER_BUSY', message: t(p.locale, 'services.instant.err.busy') });
      }
      // Lock the assignment row (after the provider row, always in this order): racing accepters queue here and the
      // losers read the winner's committed state, never a stale snapshot.
      const [cur] = await tx.$queryRaw<Array<{ state: string }>>`SELECT state FROM service_job_assignments WHERE jobId = ${jobId} FOR UPDATE`;
      if (!cur) throw new NotFoundException('Job not found');
      if (cur.state !== 'DISPATCHING') {
        const taken = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED', 'PAID', 'SETTLED', 'DISPUTED'].includes(cur.state);
        throw new ConflictException({
          statusCode: 409,
          code: taken ? 'JOB_TAKEN' : 'JOB_CLOSED',
          message: t(p.locale, taken ? 'services.instant.err.taken' : 'services.instant.err.closed'),
        });
      }
      const dispatch = await tx.serviceJobDispatch.findUnique({ where: { jobId_providerId: { jobId, providerId: p.id } }, select: { id: true, declinedAt: true, offerExpiresAt: true } });
      if (!dispatch) throw new NotFoundException('Job not found');
      if (dispatch.declinedAt || !dispatch.offerExpiresAt || dispatch.offerExpiresAt <= now) {
        throw new ConflictException({ statusCode: 409, code: 'OFFER_EXPIRED', message: t(p.locale, 'services.instant.err.expired') });
      }
      const claimed = await tx.serviceJobAssignment.updateMany({
        where: { jobId, state: 'DISPATCHING', providerId: null },
        data: { state: assertTransition('DISPATCHING', 'ACCEPT'), providerId: p.id, acceptedAt: now, etaMinutes: dto.etaMinutes ?? null, nextWaveAt: null, version: { increment: 1 } },
      });
      if (claimed.count !== 1) throw new ConflictException({ statusCode: 409, code: 'JOB_TAKEN', message: t(p.locale, 'services.instant.err.taken') });
      await tx.serviceJob.update({ where: { id: jobId }, data: { status: 'CLOSED', closedAt: now } });
      await tx.serviceJobDispatch.update({ where: { id: dispatch.id }, data: { acceptedAt: now, seenAt: now } });
      await tx.serviceContactReveal.create({ data: { userId: job.userId, providerId: p.id, jobId, offerId: null } });
    });
    await this.closeOffers(jobId, now, p.id);
    track('services.instant_accepted', { userId, countryCode: job.countryCode, props: { jobId } });
    await this.noticeCustomer(job, 'services.instant.accepted', { name: p.displayName, title: job.title });
    await this.emit(jobId, [job.userId, userId]);
    return this.providerJob(userId, jobId, now);
  }

  private async myAssignment(userId: string, jobId: string) {
    const p = await this.providers.requireProvider(userId);
    const a = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { id: true, state: true, providerId: true, acceptedAt: true, paymentMode: true, job: { select: JOB_BRIEF } } });
    if (!a || a.providerId !== p.id) throw new NotFoundException('Job not found');
    return { p, a, job: a.job! };
  }

  /** Conditional transition on the assignment: exactly one concurrent actor wins. */
  private async move(jobId: string, from: string[], action: InstantAction, data: Prisma.ServiceJobAssignmentUncheckedUpdateManyInput, extra: Prisma.ServiceJobAssignmentWhereInput = {}) {
    const r = await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId, state: { in: from }, ...extra },
      data: { ...data, version: { increment: 1 } },
    });
    if (r.count !== 1) {
      const cur = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { state: true } });
      assertTransition(cur?.state ?? 'NONE', action);
      throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', state: cur?.state, action });
    }
  }

  async enRoute(userId: string, jobId: string, now = new Date()) {
    const { p, a, job } = await this.myAssignment(userId, jobId);
    const to = assertTransition(a.state, 'EN_ROUTE');
    await this.move(jobId, ['ACCEPTED'], 'EN_ROUTE', { state: to, enRouteAt: now }, { providerId: p.id });
    await this.noticeCustomer(job, 'services.instant.enRoute', { name: p.displayName, title: job.title });
    await this.emit(jobId, [job.userId, userId]);
    return this.providerJob(userId, jobId, now);
  }

  /** «وصلت»: only a claim + a notice; the customer's confirmation moves the state. */
  async claimArrival(userId: string, jobId: string, now = new Date()) {
    const { p, a, job } = await this.myAssignment(userId, jobId);
    assertTransition(a.state, 'CONFIRM_ARRIVAL');
    await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId, providerId: p.id, state: { in: ['ACCEPTED', 'EN_ROUTE'] } },
      data: { arrivalClaimedAt: now, version: { increment: 1 } },
    });
    await this.noticeCustomer(job, 'services.instant.arrivedClaim', { name: p.displayName, title: job.title });
    await this.emit(jobId, [job.userId, userId]);
    return this.providerJob(userId, jobId, now);
  }

  /** The technician withdraws before arrival: excluded from this job, the next wave goes out at once. */
  async providerCancel(userId: string, jobId: string, dto: CancelInstantDto, now = new Date()) {
    const { p, a, job } = await this.myAssignment(userId, jobId);
    assertTransition(a.state, 'PROVIDER_CANCEL');
    await this.release(job, p.id, 'PROVIDER_CANCEL', now, dto.reason ?? null, 'PROVIDER');
    await this.noticeCustomer(job, 'services.instant.providerCancelled', { name: p.displayName, title: job.title });
    await this.dispatchWave(jobId, now).catch((err) => this.logger.warn(`re-dispatch failed: ${(err as Error).message}`));
    await this.emit(jobId, [job.userId, userId]);
    return { cancelled: true };
  }

  /** Back to DISPATCHING without this provider (provider cancel, no-show reassign, admin reassign). */
  private async release(job: JobBrief, providerId: string, action: 'PROVIDER_CANCEL' | 'REASSIGN', now: Date, reason: string | null, by: Actor) {
    const to = assertTransition(action === 'PROVIDER_CANCEL' ? 'ACCEPTED' : 'ACCEPTED', action);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.serviceJobAssignment.updateMany({
        where: { jobId: job.id, providerId, state: { in: ['ACCEPTED', 'EN_ROUTE'] } },
        data: {
          state: to,
          providerId: null,
          acceptedAt: null,
          enRouteAt: null,
          arrivalClaimedAt: null,
          etaMinutes: null,
          noShowNudgedAt: null,
          cancelledBy: by,
          cancelReason: reason ? reason.slice(0, 500) : null,
          cancelledAt: now,
          version: { increment: 1 },
        },
      });
      if (r.count !== 1) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action });
      await tx.serviceJob.update({ where: { id: job.id }, data: { status: 'OPEN', closedAt: null } });
      await tx.serviceJobDispatch.updateMany({ where: { jobId: job.id, providerId }, data: { declinedAt: now, acceptedAt: null, offerExpiresAt: now } });
      await tx.serviceContactReveal.deleteMany({ where: { jobId: job.id, providerId, offerId: null, review: null } });
    });
  }

  /** Visit report (also a revision while the customer has not paid). */
  async report(userId: string, jobId: string, dto: InstantReportDto, now = new Date()) {
    const { p, a, job } = await this.myAssignment(userId, jobId);
    assertTransition(a.state, 'REPORT');
    if (a.paymentMode === 'THROUGH_MONTRA' && (await this.montraCharge(jobId))?.status === 'RECEIPT_SUBMITTED') {
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_UNDER_REVIEW', message: t(p.locale, 'services.instant.err.reviewing') });
    }
    const bad = foreignMedia(dto.photos, null, mediaBases());
    if (bad.length) throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: t(p.locale, 'market.media.invalid'), urls: bad });
    const s = await this.settings();
    const d = job.country.currencyDecimals;
    const totals = computeReportTotals({ parts: dto.parts, labour: dto.labour ?? 0, visitFee: dto.visitFee ?? 0 }, { decimals: d, visitFeePolicy: s.visitFeePolicy });
    if (totals.total.lte(0)) throw new BadRequestException({ statusCode: 400, code: 'REPORT_TOTAL_REQUIRED', message: 'Enter the visit fee or the work price' });
    const data = {
      providerId: p.id,
      findings: dto.findings,
      workDone: dto.workDone ?? null,
      recommendations: dto.recommendations ?? null,
      photos: (dto.photos?.length ? dto.photos : Prisma.JsonNull) as Prisma.InputJsonValue,
      parts: totals.parts as unknown as Prisma.InputJsonValue,
      partsTotal: totals.partsTotal,
      labour: totals.labour,
      visitFee: totals.visitFee,
      total: totals.total,
      currency: job.country.currency,
    };
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.serviceJobAssignment.updateMany({
        where: { jobId, providerId: p.id, state: { in: ['ARRIVED', 'REPORTED'] } },
        data: { state: 'REPORTED', reportedAt: now, version: { increment: 1 } },
      });
      if (r.count !== 1) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'REPORT' });
      const existing = await tx.serviceJobReport.findUnique({ where: { jobId }, select: { revision: true } });
      if (existing) await tx.serviceJobReport.update({ where: { jobId }, data: { ...data, revision: existing.revision + 1 } });
      else await tx.serviceJobReport.create({ data: { ...data, jobId } });
    });
    await this.noticeCustomer(job, 'services.instant.reported', {
      name: p.displayName,
      title: job.title,
      amount: formatMoney(totals.total.toNumber(), job.country.currency, d),
    });
    await this.emit(jobId, [job.userId, userId]);
    return this.providerJob(userId, jobId, now);
  }

  // ── customer side ─────────────────────────────────────────────────────────

  private async myInstantJob(userId: string, jobId: string) {
    const a = await this.prisma.serviceJobAssignment.findUnique({
      where: { jobId },
      select: { id: true, state: true, providerId: true, acceptedAt: true, paymentMode: true, job: { select: { ...JOB_BRIEF, mode: true } } },
    });
    if (!a || !a.job || a.job.userId !== userId) throw new NotFoundException('Job not found');
    return { a, job: a.job };
  }

  async customerCancel(userId: string, jobId: string, dto: CancelInstantDto, now = new Date()) {
    const { a, job } = await this.myInstantJob(userId, jobId);
    const to = assertTransition(a.state, 'CANCEL');
    await this.stop(job, a.providerId, to, 'CUSTOMER', dto.reason ?? null, now, ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE']);
    return { id: jobId, status: 'CANCELLED' };
  }

  /** Customer / admin / system stops the job for good. */
  private async stop(job: JobBrief, providerId: string | null, to: string, by: Actor, reason: string | null, now: Date, from: string[], extra: Prisma.ServiceJobAssignmentUncheckedUpdateManyInput = {}) {
    await this.move(job.id, from, by === 'ADMIN' ? 'ADMIN_CANCEL' : 'CANCEL', { state: to, cancelledBy: by, cancelReason: reason?.slice(0, 500) ?? null, cancelledAt: now, nextWaveAt: null, ...extra });
    await this.afterStop(job, providerId, by, reason, now);
  }

  /** Everything that follows a cancelled assignment (the job row, the open offers, an unpaid Montra payment, the notices). */
  private async afterStop(job: JobBrief, providerId: string | null, by: Actor, reason: string | null, now: Date) {
    // A payment the customer never made is dead with the job (a paid one is refunded by the dispute decision, never voided here).
    await this.prisma.platformCharge.updateMany({ where: { idempotencyKey: chargeKeys.jobPayment(job.id), status: 'PENDING' }, data: { status: 'VOID', rejectionReason: 'job cancelled' } });
    await this.prisma.serviceJob.updateMany({ where: { id: job.id, status: { in: ['OPEN', 'CLOSED'] } }, data: { status: 'CANCELLED', closedAt: now, ...(reason ? { cancelReason: reason.slice(0, 500) } : {}) } });
    await this.closeOffers(job.id, now);
    let providerUserId: string | null = null;
    if (providerId) {
      const p = await this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { userId: true } });
      providerUserId = p?.userId ?? null;
      if (providerUserId) await this.noticeProvider(providerUserId, job, 'services.instant.cancelled', { title: job.title });
    }
    if (by !== 'CUSTOMER') await this.noticeCustomer(job, 'services.instant.cancelled', { title: job.title });
    await this.emit(job.id, [job.userId, providerUserId]);
  }

  async confirmArrival(userId: string, jobId: string, now = new Date(), by: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER') {
    const { a, job } = by === 'CUSTOMER' ? await this.myInstantJob(userId, jobId) : await this.anyInstantJob(jobId);
    const to = assertTransition(a.state, 'CONFIRM_ARRIVAL');
    await this.move(jobId, ['ACCEPTED', 'EN_ROUTE'], 'CONFIRM_ARRIVAL', { state: to, arrivedAt: now, arrivedBy: by });
    const prov = a.providerId ? await this.prisma.serviceProviderProfile.findUnique({ where: { id: a.providerId }, select: { userId: true } }) : null;
    if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.arrived', { title: job.title });
    await this.emit(jobId, [job.userId, prov?.userId]);
    return this.customerView(job.userId, jobId, now);
  }

  /** The technician did not come: after `noShowMinutes` the customer may replace him (never earlier). */
  async customerReassign(userId: string, jobId: string, now = new Date()) {
    const { a, job } = await this.myInstantJob(userId, jobId);
    assertTransition(a.state, 'REASSIGN');
    const s = await this.settings();
    if (!a.acceptedAt || !noShowDue(a.acceptedAt, now, s.noShowMinutes)) {
      throw new ConflictException({ statusCode: 409, code: 'REASSIGN_TOO_EARLY', message: 'The technician still has time to arrive' });
    }
    await this.reassign(job, a.providerId!, 'CUSTOMER', now);
    return this.customerView(userId, jobId, now);
  }

  private async reassign(job: JobBrief, providerId: string, by: Actor, now: Date) {
    const prov = await this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { userId: true } });
    await this.release(job, providerId, 'REASSIGN', now, null, by);
    if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.replaced', { title: job.title });
    await this.dispatchWave(job.id, now).catch((err) => this.logger.warn(`re-dispatch failed: ${(err as Error).message}`));
    await this.emit(job.id, [job.userId, prov?.userId]);
  }

  /** Customer confirms what he paid the technician (cash / transfer straight to him). */
  async confirmPayment(userId: string, jobId: string, dto: ConfirmInstantPaymentDto, now = new Date()) {
    const { a, job } = await this.myInstantJob(userId, jobId);
    if (a.paymentMode === 'THROUGH_MONTRA') {
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_THROUGH_MONTRA', message: t(job.user?.locale ?? 'ar', 'services.instant.err.viaMontra') });
    }
    assertTransition(a.state, 'CONFIRM_PAYMENT');
    const paid = new Prisma.Decimal(String(dto.amountPaid));
    await this.pay(job, a.providerId!, { amountConfirmed: paid, method: dto.method, by: 'CUSTOMER' }, now);
    return this.customerView(userId, jobId, now);
  }

  // ── payment through Montra (switch 3) ─────────────────────────────────────

  /** The JOB_PAYMENT charge of a job, if the customer started paying. */
  private montraCharge(jobId: string) {
    return this.prisma.platformCharge.findUnique({
      where: { idempotencyKey: chargeKeys.jobPayment(jobId) },
      select: { id: true, status: true, amount: true, currency: true, referenceCode: true, method: true, proofImageUrl: true, rejectionReason: true },
    });
  }

  /**
   * The customer pays Montra for a THROUGH_MONTRA job: WALLET debits and confirms in ONE transaction (the confirmation
   * hook marks the job PAID in that same transaction); BANK_TRANSFER attaches the receipt and waits for ADMIN/FINANCE.
   * The charge (key `JOB_PAYMENT:<jobId>`, amount = the report total) is created on the first attempt and follows the
   * report while it is unpaid; a second submit of a paid job is a 409, never a second debit.
   */
  async payToMontra(userId: string, jobId: string, dto: PayInstantJobDto, now = new Date()) {
    const { a, job } = await this.myInstantJob(userId, jobId);
    const locale = job.user?.locale ?? 'ar';
    if (a.paymentMode !== 'THROUGH_MONTRA') {
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_DIRECT', message: t(locale, 'services.instant.err.direct') });
    }
    assertTransition(a.state, 'CONFIRM_PAYMENT');
    if (!a.providerId) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'CONFIRM_PAYMENT' });
    if (dto.method === 'BANK_TRANSFER' && !dto.proofImageUrl) {
      throw new BadRequestException({ statusCode: 400, code: 'RECEIPT_REQUIRED', message: 'Attach the transfer receipt' });
    }
    const report = await this.prisma.serviceJobReport.findUnique({ where: { jobId }, select: { total: true, currency: true } });
    if (!report) throw new ConflictException({ statusCode: 409, code: 'REPORT_REQUIRED', message: 'No visit report yet' });
    const amount = report.total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
    const { charge } = await this.charges.issue({
      kind: 'JOB_PAYMENT',
      payerUserId: userId,
      subjectType: 'ServiceJob',
      subjectId: jobId,
      description: `دفع الطلب الفوري ${job.reference} عبر مونترا`,
      amount,
      currency: report.currency,
      idempotencyKey: chargeKeys.jobPayment(jobId),
      meta: { jobId, reference: job.reference },
    });
    if (charge.payerUserId !== userId) throw new NotFoundException('Job not found');
    if (charge.status === 'RECEIPT_SUBMITTED' && dto.method === 'WALLET') {
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_UNDER_REVIEW', message: t(locale, 'services.instant.err.reviewing') });
    }
    if (!['PENDING', 'RECEIPT_SUBMITTED'].includes(charge.status)) {
      throw new ConflictException({ statusCode: 409, code: 'JOB_PAYMENT_STATE', message: 'This payment can no longer be made' });
    }
    // The report may have been revised since the charge was first issued: an unpaid charge follows it.
    if (charge.status === 'PENDING' && Number(charge.amount) !== amount) {
      await this.prisma.platformCharge.updateMany({ where: { id: charge.id, status: 'PENDING' }, data: { amount } });
    }
    const prov = await this.prisma.serviceProviderProfile.findUnique({ where: { id: a.providerId }, select: { userId: true } });
    if (dto.method === 'WALLET') {
      await this.charges.payWithWallet(userId, charge.id, now, 'JOB');
      await this.afterMontraPaid(job, a.providerId, { notifyCustomer: false }, now);
    } else {
      await this.charges.submitReceipt(userId, charge.id, dto.proofImageUrl!, now, 'JOB');
      if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.paymentReceipt', { title: job.title, amount: formatMoney(amount, report.currency, 2) });
      await this.emit(jobId, [job.userId, prov?.userId]);
    }
    return this.customerView(userId, jobId, now);
  }

  /** After the customer's payment to Montra is confirmed (wallet, or an admin confirming the receipt). */
  private async afterMontraPaid(job: JobBrief, providerId: string, opts: { notifyCustomer: boolean }, now: Date) {
    const prov = await this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { userId: true } });
    const pay = await this.prisma.serviceJobPayment.findUnique({ where: { jobId: job.id }, select: { amountConfirmed: true } });
    const amount = formatMoney(pay?.amountConfirmed?.toNumber() ?? 0, job.country.currency, job.country.currencyDecimals);
    track('services.instant_paid', { userId: job.userId, countryCode: job.countryCode, props: { jobId: job.id, by: 'MONTRA' } });
    if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.paidMontra', { title: job.title, amount });
    if (opts.notifyCustomer) await this.noticeCustomer(job, 'services.instant.paid', { title: job.title, amount });
    await this.providers.refreshBadges(providerId, now).catch(() => undefined);
    await this.providers.refreshStats(providerId, now).catch(() => undefined);
    await this.emit(job.id, [job.userId, prov?.userId]);
  }

  /** ADMIN/FINANCE confirms the customer's bank receipt: the charge is confirmed and the job goes REPORTED → PAID in one transaction. */
  async adminConfirmPayment(chargeId: string, adminId: string, now = new Date()) {
    const c = await this.prisma.platformCharge.findUnique({ where: { id: chargeId }, select: { kind: true, subjectId: true, status: true } });
    if (!c || c.kind !== 'JOB_PAYMENT') throw new NotFoundException('Payment not found');
    if (c.status === 'CONFIRMED') return { replayed: true, jobId: c.subjectId };
    const { a, job } = await this.anyInstantJob(c.subjectId);
    await this.charges.confirm(chargeId, adminId, now, 'JOB');
    if (a.providerId) await this.afterMontraPaid(job, a.providerId, { notifyCustomer: true }, now);
    return { replayed: false, jobId: c.subjectId };
  }

  /** ADMIN/FINANCE rejects a receipt: the charge goes back to PENDING so the customer can upload a valid one or pay from the wallet. */
  async adminRejectPayment(chargeId: string, adminId: string, reason: string, now = new Date()) {
    const c = await this.prisma.platformCharge.findUnique({ where: { id: chargeId }, select: { kind: true, subjectId: true } });
    if (!c || c.kind !== 'JOB_PAYMENT') throw new NotFoundException('Payment not found');
    await this.charges.reject(chargeId, adminId, reason, now, 'JOB');
    const { job } = await this.anyInstantJob(c.subjectId);
    await this.noticeCustomer(job, 'services.instant.paymentRejected', { title: job.title, reason: reason.trim() });
    await this.emit(job.id, [job.userId]);
    return { jobId: c.subjectId };
  }

  /** The receipts waiting for ADMIN/FINANCE (and recent decisions): the instant jobs side of the charges queue. */
  async adminPayments(q: { status?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.PlatformChargeWhereInput = { kind: 'JOB_PAYMENT', status: q.status ?? 'RECEIPT_SUBMITTED' };
    const [rows, total] = await Promise.all([
      this.prisma.platformCharge.findMany({ where, orderBy: { updatedAt: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.platformCharge.count({ where }),
    ]);
    const jobs = await this.prisma.serviceJob.findMany({ where: { id: { in: rows.map((r) => r.subjectId) } }, select: { id: true, reference: true, title: true, user: { select: { id: true, name: true } } } });
    return {
      items: rows.map((r) => ({ ...PlatformChargesService.view(r), proofImageUrl: r.proofImageUrl, job: jobs.find((j) => j.id === r.subjectId) ?? null })),
      total,
      page,
      limit,
    };
  }

  /** The payment row and the «hired» deal of a paid job: one place (job-payment-tx.ts), shared with the Montra confirmation hook. */
  private recordPaymentTx(
    tx: Prisma.TransactionClient,
    job: { id: string; userId: string; countryCode: string },
    providerId: string,
    input: { confirmed: Prisma.Decimal; reported: Prisma.Decimal; currency: string; decimals: number; method: string | null; by: 'CUSTOMER' | 'AUTO' | 'ADMIN'; mode?: string },
    now: Date,
  ) {
    return recordJobPaymentTx(tx, job, providerId, input, now);
  }

  /** REPORTED → PAID. Customer confirmation or the scheduler's auto-confirm (amount = the report). */
  async pay(job: JobBrief, providerId: string, input: { amountConfirmed?: Prisma.Decimal; method: string | null; by: 'CUSTOMER' | 'AUTO' | 'ADMIN' }, now: Date): Promise<boolean> {
    const to = assertTransition('REPORTED', 'CONFIRM_PAYMENT');
    const d = job.country.currencyDecimals;
    const s = await this.settings();
    // Dispute window: settlement waits until this instant (0 hours = the next sweep).
    const settleAfter = settleAfterAt(now, s.disputeWindowHours);
    let won = false;
    await this.prisma.$transaction(async (tx) => {
      const report = await tx.serviceJobReport.findUnique({ where: { jobId: job.id }, select: { total: true, currency: true } });
      if (!report) throw new ConflictException({ statusCode: 409, code: 'REPORT_REQUIRED', message: 'No visit report yet' });
      const confirmed = (input.amountConfirmed ?? report.total).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP);
      const r = await tx.serviceJobAssignment.updateMany({
        where: { jobId: job.id, state: 'REPORTED' },
        data: { state: to, paidAt: now, settleAfter, paidConfirmedBy: input.by, version: { increment: 1 } },
      });
      if (r.count !== 1) {
        if (input.by === 'AUTO') return; // the customer got there first
        throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'CONFIRM_PAYMENT' });
      }
      won = true;
      await this.recordPaymentTx(tx, job, providerId, { confirmed, reported: report.total, currency: report.currency, decimals: d, method: input.method, by: input.by }, now);
    });
    if (!won) return false;
    const prov = await this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { userId: true } });
    const pay = await this.prisma.serviceJobPayment.findUnique({ where: { jobId: job.id }, select: { amountConfirmed: true } });
    track('services.instant_paid', { userId: job.userId, countryCode: job.countryCode, props: { jobId: job.id, by: input.by } });
    if (prov) {
      await this.noticeProvider(prov.userId, job, 'services.instant.paid', {
        title: job.title,
        amount: formatMoney(pay?.amountConfirmed?.toNumber() ?? 0, job.country.currency, d),
      });
    }
    await this.providers.refreshBadges(providerId, now).catch(() => undefined);
    await this.providers.refreshStats(providerId, now).catch(() => undefined);
    await this.emit(job.id, [job.userId, prov?.userId]);
    return true;
  }

  // ── disputes ──────────────────────────────────────────────────────────────

  /**
   * REPORTED (the sides cannot agree on the amount) or PAID inside the dispute window → DISPUTED.
   * A DISPUTED job is never settled; only an admin decision moves it on. Conditional update on the
   * state AND the window, so a dispute racing the settlement sweep has exactly one winner.
   */
  private async openDispute(jobId: string, by: 'CUSTOMER' | 'PROVIDER', reason: string, now: Date): Promise<void> {
    const cur = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { state: true } });
    const to = assertTransition(cur?.state ?? 'NONE', 'DISPUTE');
    const r = await this.prisma.serviceJobAssignment.updateMany({
      where: { jobId, OR: [{ state: 'REPORTED' }, { state: 'PAID', settleAfter: { gt: now } }] },
      data: { state: to, disputeFrom: cur!.state, disputedAt: now, disputedBy: by, disputeReason: reason.slice(0, 1000), version: { increment: 1 } },
    });
    if (r.count !== 1) {
      const again = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { state: true } });
      if (again?.state === 'PAID' || again?.state === 'SETTLED') {
        throw new ConflictException({ statusCode: 409, code: 'DISPUTE_WINDOW_CLOSED', message: 'The dispute window of this job has closed' });
      }
      throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', state: again?.state, action: 'DISPUTE' });
    }
  }

  /**
   * Through Montra there is nothing to dispute before the customer pays: he simply does not pay a report he disagrees with
   * (the technician can revise it), so a dispute always concerns money Montra already holds.
   */
  private assertDisputable(a: { state: string; paymentMode: string }) {
    if (a.paymentMode === 'THROUGH_MONTRA' && a.state === 'REPORTED') {
      throw new ConflictException({ statusCode: 409, code: 'DISPUTE_AFTER_PAYMENT', message: 'A job paid through Montra can be disputed after it is paid' });
    }
  }

  async customerDispute(userId: string, jobId: string, dto: DisputeInstantDto, now = new Date()) {
    const { a, job } = await this.myInstantJob(userId, jobId);
    assertTransition(a.state, 'DISPUTE');
    this.assertDisputable(a);
    await this.openDispute(jobId, 'CUSTOMER', dto.reason, now);
    const prov = a.providerId ? await this.prisma.serviceProviderProfile.findUnique({ where: { id: a.providerId }, select: { userId: true } }) : null;
    if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.disputed', { title: job.title });
    await this.emit(jobId, [job.userId, prov?.userId]);
    return this.customerView(userId, jobId, now);
  }

  async providerDispute(userId: string, jobId: string, dto: DisputeInstantDto, now = new Date()) {
    const { a, job } = await this.myAssignment(userId, jobId);
    assertTransition(a.state, 'DISPUTE');
    this.assertDisputable(a);
    await this.openDispute(jobId, 'PROVIDER', dto.reason, now);
    await this.noticeCustomer(job, 'services.instant.disputed', { title: job.title });
    await this.emit(jobId, [job.userId, userId]);
    return this.providerJob(userId, jobId, now);
  }

  /** What Montra holds for a THROUGH_MONTRA job: its CONFIRMED JOB_PAYMENT charge, unless it was already refunded. */
  private async heldPayment(jobId: string): Promise<{ chargeId: string; paid: Prisma.Decimal } | null> {
    const pay = await this.prisma.serviceJobPayment.findUnique({ where: { jobId }, select: { platformChargeId: true, refundWalletTxId: true } });
    if (!pay?.platformChargeId || pay.refundWalletTxId) return null;
    const charge = await this.prisma.platformCharge.findUnique({ where: { id: pay.platformChargeId }, select: { id: true, status: true, amount: true } });
    return charge?.status === 'CONFIRMED' ? { chargeId: charge.id, paid: new Prisma.Decimal(charge.amount.toString()) } : null;
  }

  /**
   * An admin (or finance) decides a dispute: CONFIRM (the report / paid amount stands) · ADJUST (a new
   * confirmed amount, the commission is computed from it at settlement) · CANCEL (the job ends) · REFUND
   * (through Montra only: the job ends and everything goes back to the customer's wallet).
   * CONFIRM and ADJUST return the job to PAID with `settleAfter = now`, so the next sweep settles it.
   *
   * Through Montra the money is Montra's to hand out, and conservation holds on every branch:
   *   customer paid = technician net + Montra commission + customer refund
   *   CONFIRM → refund 0 · ADJUST (a lower amount) → refund = paid − amount, credited to the customer wallet
   *   (`job-refund:<jobId>`) in the same transaction as the decision · REFUND / CANCEL → refund = paid, no payout.
   */
  async adminResolveDispute(jobId: string, adminId: string, dto: ResolveInstantDisputeDto, now = new Date()) {
    const { a, job } = await this.anyInstantJob(jobId);
    assertTransition(a.state, 'ADMIN_RESOLVE');
    const through = a.paymentMode === 'THROUGH_MONTRA';
    if (dto.resolution === 'REFUND' && !through) {
      throw new BadRequestException({ statusCode: 400, code: 'REFUND_NOT_HELD', message: 'Montra holds no money for a direct-cash job: use CANCEL' });
    }
    if (dto.resolution === 'ADJUST' && !(dto.amount && dto.amount > 0)) {
      throw new BadRequestException({ statusCode: 400, code: 'AMOUNT_REQUIRED', message: 'ADJUST needs the new confirmed amount' });
    }
    const d = job.country.currencyDecimals;
    const held = through ? await this.heldPayment(jobId) : null;
    if (through && !held && dto.resolution !== 'CANCEL') {
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_NOT_HELD', message: 'Montra holds no payment for this job' });
    }
    const adjusted = dto.resolution === 'ADJUST' ? new Prisma.Decimal(String(dto.amount)).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP) : null;
    if (held && adjusted && adjusted.gt(held.paid)) {
      throw new BadRequestException({ statusCode: 400, code: 'ADJUST_ABOVE_PAID', message: 'The adjusted amount cannot exceed what the customer paid Montra' });
    }
    const resolution = { resolution: dto.resolution, ...(dto.amount !== undefined && dto.resolution === 'ADJUST' ? { amount: dto.amount } : {}), note: dto.note, by: adminId, at: now.toISOString() };
    const prov = a.providerId ? await this.prisma.serviceProviderProfile.findUnique({ where: { id: a.providerId }, select: { userId: true } }) : null;
    const walletRow = held ? await this.wallet.getOrCreateWallet(job.userId) : null;
    const refundNote = (amount: Prisma.Decimal) => ({
      type: 'CREDIT' as const,
      reason: 'REFUND' as const,
      amount: amount.toNumber(),
      reference: `service-job:${job.reference}`,
      idempotencyKey: jobMoneyKeys.refund(jobId),
      description: `Montra instant job ${job.reference} refund`,
      createdById: adminId,
    });
    let refunded = new Prisma.Decimal(0);
    if (dto.resolution === 'CANCEL' || dto.resolution === 'REFUND') {
      if (held && walletRow) {
        // Claim + refund + payment bookkeeping are ONE transaction: a retry replays the same idempotency key, never a second credit.
        await this.prisma.$transaction(async (tx) => {
          const claim = await tx.serviceJobAssignment.updateMany({
            where: { jobId, state: 'DISPUTED' },
            data: { state: assertTransition('DISPUTED', 'ADMIN_CANCEL'), cancelledBy: 'ADMIN', cancelReason: dto.note.slice(0, 500), cancelledAt: now, nextWaveAt: null, disputeResolution: resolution as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
          });
          if (claim.count !== 1) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'ADMIN_RESOLVE' });
          const entry = await this.wallet.applyEntryTx(tx, walletRow.id, refundNote(held.paid));
          await tx.serviceJobPayment.update({ where: { jobId }, data: { refundAmount: held.paid, refundWalletTxId: entry.transactionId, refundedAt: now } });
        });
        refunded = held.paid;
        await this.afterStop(job, a.providerId, 'ADMIN', dto.note, now);
      } else {
        await this.stop(job, a.providerId, assertTransition(a.state, 'ADMIN_CANCEL'), 'ADMIN', dto.note, now, ['DISPUTED'], { disputeResolution: resolution as unknown as Prisma.InputJsonValue });
      }
      // The job did not happen: the «hired» answer the payment wrote no longer stands.
      await this.prisma.serviceDeal.updateMany({ where: { jobId, answer: 'HIRED' }, data: { answer: 'NO_DEAL' } });
    } else {
      if (!a.providerId) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', state: a.state, action: 'ADMIN_RESOLVE' });
      await this.prisma.$transaction(async (tx) => {
        const r = await tx.serviceJobAssignment.updateMany({
          where: { jobId, state: 'DISPUTED' },
          data: { state: assertTransition('DISPUTED', 'ADMIN_RESOLVE'), paidAt: a.paidAt ?? now, paidConfirmedBy: 'ADMIN', settleAfter: now, disputeResolution: resolution as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
        });
        if (r.count !== 1) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'ADMIN_RESOLVE' });
        const report = await tx.serviceJobReport.findUnique({ where: { jobId }, select: { total: true, currency: true } });
        const payment = await tx.serviceJobPayment.findUnique({ where: { jobId }, select: { amountConfirmed: true, amountReported: true, currency: true } });
        const reported = payment?.amountReported ?? report?.total;
        const currency = payment?.currency ?? report?.currency;
        if (!reported || !currency) throw new ConflictException({ statusCode: 409, code: 'REPORT_REQUIRED', message: 'No visit report yet' });
        const confirmed = (adjusted ?? payment?.amountConfirmed ?? reported).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP);
        if (!confirmed.gt(0)) throw new BadRequestException({ statusCode: 400, code: 'AMOUNT_REQUIRED', message: 'The confirmed amount must be above zero' });
        await this.recordPaymentTx(tx, job, a.providerId!, { confirmed, reported, currency, decimals: d, method: null, by: 'ADMIN' }, now);
        if (held && walletRow) {
          const split = throughMontraSplit({ paid: held.paid, gross: confirmed, partsTotal: null, percent: 0, base: 'TOTAL' }, d);
          if (split.refund.gt(0)) {
            const entry = await this.wallet.applyEntryTx(tx, walletRow.id, refundNote(split.refund));
            await tx.serviceJobPayment.update({ where: { jobId }, data: { refundAmount: split.refund, refundWalletTxId: entry.transactionId, refundedAt: now } });
            refunded = split.refund;
          }
        }
      });
      await this.providers.refreshBadges(a.providerId, now).catch(() => undefined);
      await this.providers.refreshStats(a.providerId, now).catch(() => undefined);
    }
    const outcome = dto.resolution === 'CONFIRM' ? 'تم تثبيت المبلغ' : dto.resolution === 'ADJUST' ? 'تم تعديل المبلغ' : dto.resolution === 'REFUND' ? 'تم رد المبلغ لمحفظتك' : 'تم إلغاء الطلب';
    await this.noticeCustomer(job, 'services.instant.disputeResolved', { title: job.title, outcome });
    if (refunded.gt(0)) await this.noticeCustomer(job, 'services.instant.refunded', { title: job.title, amount: formatMoney(refunded.toNumber(), job.country.currency, d) });
    if (prov) await this.noticeProvider(prov.userId, job, 'services.instant.disputeResolved', { title: job.title, outcome });
    await this.emit(jobId, [job.userId, prov?.userId]);
    return { id: jobId, state: dto.resolution === 'CANCEL' || dto.resolution === 'REFUND' ? 'CANCELLED' : 'PAID', resolution: dto.resolution, refunded: refunded.toNumber() };
  }

  // ── settlement (PAID → SETTLED, exactly once) ─────────────────────────────

  /**
   * PAID past its dispute window → SETTLED. The claim (conditional update on state AND settleAfter),
   * the settlement row (unique per job) and the commission invoice (idempotency key
   * `JOB_COMMISSION:<jobId>`) are ONE transaction: two sweeps racing, a retry after a crash, or a
   * dispute landing at the same instant all end with one row and at most one charge. At 0 % the row is
   * still written (statistics) and no invoice exists. THROUGH_MONTRA: no invoice at all: the technician's net
   * is credited to his wallet (`SERVICE_JOB_PAYOUT`, key `job-payout:<jobId>`) in the same transaction, and the
   * commission (gross − net) stays with Montra, recorded on the settlement row.
   */
  async settle(jobId: string, now = new Date()): Promise<boolean> {
    const pre = await this.prisma.serviceJobAssignment.findUnique({
      where: { jobId },
      select: {
        state: true,
        providerId: true,
        paymentMode: true,
        commissionPercent: true,
        currency: true,
        currencyDecimals: true,
        job: { select: { id: true, reference: true, title: true, userId: true, countryCode: true, report: { select: { partsTotal: true } }, payment: { select: { amountConfirmed: true, platformChargeId: true, refundAmount: true } } } },
        provider: { select: { userId: true, user: { select: { role: true } } } },
      },
    });
    if (!pre || pre.state !== 'PAID' || !pre.providerId || !pre.provider || !pre.job) return false;
    const s = await this.settings();
    const confirmed = pre.job.payment?.amountConfirmed;
    if (!confirmed) {
      this.logger.error(`instant job ${jobId} is PAID without a confirmed payment: not settling`);
      return false;
    }
    const calc = computeCommission({ confirmed, partsTotal: pre.job.report?.partsTotal, percent: pre.commissionPercent, base: s.jobCommissionBase }, pre.currencyDecimals);
    const through = pre.paymentMode === 'THROUGH_MONTRA';
    const billed = !through && calc.amount.gt(0);
    if (through) {
      // Never pay out money Montra did not receive: the customer's JOB_PAYMENT charge must be CONFIRMED and cover what the job is worth.
      const paidCharge = pre.job.payment?.platformChargeId ? await this.prisma.platformCharge.findUnique({ where: { id: pre.job.payment.platformChargeId }, select: { status: true, amount: true } }) : null;
      const expected = confirmed.plus(pre.job.payment?.refundAmount ?? 0);
      if (!paidCharge || paidCharge.status !== 'CONFIRMED' || !new Prisma.Decimal(paidCharge.amount.toString()).equals(expected)) {
        this.logger.error(`instant job ${jobId} is paid through Montra but its payment does not cover the settlement: not settling`);
        return false;
      }
    }
    const walletRow = through && calc.net.gt(0) ? await this.wallet.getOrCreateWallet(pre.provider.userId) : null;
    let chargeId: string | null = null;
    let referenceCode: string | null = null;
    const won = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.serviceJobAssignment.updateMany({
        where: { jobId, state: 'PAID', settleAfter: { lte: now } },
        data: { state: assertTransition('PAID', 'SETTLE'), settledAt: now, version: { increment: 1 } },
      });
      if (claim.count !== 1) return false;
      let platformChargeId: string | null = null;
      if (billed) {
        const { charge } = await this.charges.issue(
          {
            kind: 'JOB_COMMISSION',
            payerUserId: pre.provider!.userId,
            subjectType: 'ServiceJob',
            subjectId: jobId,
            description: `عمولة مونترا على الطلب الفوري ${pre.job!.reference}`,
            amount: calc.amount.toNumber(),
            currency: pre.currency,
            idempotencyKey: chargeKeys.jobCommission(jobId),
            dueAt: new Date(now.getTime() + JOB_COMMISSION_DUE_DAYS * 86_400_000),
            meta: { jobId, reference: pre.job!.reference, percent: pre.commissionPercent.toString(), base: s.jobCommissionBase, commissionBase: calc.base.toString(), gross: confirmed.toString() },
          },
          tx,
        );
        platformChargeId = charge.id;
        chargeId = charge.id;
        referenceCode = charge.referenceCode;
      }
      let walletTxId: string | null = null;
      if (walletRow) {
        const entry = await this.wallet.applyEntryTx(tx, walletRow.id, {
          type: 'CREDIT',
          reason: 'SERVICE_JOB_PAYOUT',
          amount: calc.net.toNumber(),
          reference: `service-job:${pre.job!.reference}`,
          idempotencyKey: jobMoneyKeys.payout(jobId),
          description: `Montra instant job ${pre.job!.reference} payout`,
          createdById: pre.provider!.userId,
        });
        walletTxId = entry.transactionId;
      }
      await tx.serviceJobSettlement.create({
        data: {
          jobId,
          providerId: pre.providerId!,
          mode: pre.paymentMode,
          currency: pre.currency,
          gross: confirmed,
          commissionBase: calc.base,
          commissionPercent: pre.commissionPercent,
          commissionAmount: calc.amount,
          netToProvider: calc.net,
          platformChargeId,
          walletTxId,
          idempotencyKey: `JOB_SETTLE:${jobId}`,
          settledAt: now,
        },
      });
      return true;
    });
    if (!won) return false;
    const job = pre.job;
    const money = (v: Prisma.Decimal) => formatMoney(v.toNumber(), pre.currency, pre.currencyDecimals);
    await this.noticeProvider(pre.provider.userId, job, through ? 'services.instant.payout' : 'services.instant.settled', { title: job.title, gross: money(confirmed), commission: money(calc.amount), net: money(calc.net) });
    if (chargeId) {
      await this.notice(pre.provider.userId, 'SYSTEM_ALERT', 'services.instant.commissionInvoice', { title: job.title, amount: money(calc.amount) }, chargesLink(pre.provider.user?.role), {
        kind: 'JOB_COMMISSION',
        platformChargeId: chargeId,
        referenceCode,
      });
    }
    await this.emit(jobId, [pre.provider.userId]);
    return true;
  }

  /** Rating of the accepted technician (same rules as any contact: 24 h after the reveal, once per job). */
  async review(userId: string, jobId: string, dto: RateProviderDto) {
    const { a } = await this.myInstantJob(userId, jobId);
    if (!['PAID', 'SETTLED'].includes(a.state)) throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', state: a.state, action: 'REVIEW' });
    const reveal = await this.prisma.serviceContactReveal.findFirst({ where: { userId, jobId, providerId: a.providerId ?? undefined }, select: { id: true } });
    if (!reveal) throw new ForbiddenException('You can rate a technician after he accepted your job');
    return this.providers.rateReveal(userId, reveal.id, dto);
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  private async anyInstantJob(jobId: string) {
    const a = await this.prisma.serviceJobAssignment.findUnique({
      where: { jobId },
      select: { id: true, state: true, providerId: true, acceptedAt: true, paidAt: true, paymentMode: true, job: { select: { ...JOB_BRIEF, mode: true } } },
    });
    if (!a || !a.job) throw new NotFoundException('Job not found');
    return { a, job: a.job };
  }

  async adminCancel(jobId: string, reason: string | null, now = new Date()) {
    const { a, job } = await this.anyInstantJob(jobId);
    const to = assertTransition(a.state, 'ADMIN_CANCEL');
    if (a.paymentMode === 'THROUGH_MONTRA') {
      const charge = await this.montraCharge(jobId);
      if (charge?.status === 'RECEIPT_SUBMITTED') throw new ConflictException({ statusCode: 409, code: 'PAYMENT_UNDER_REVIEW', message: 'Confirm or reject the customer receipt first' });
      if (charge?.status === 'CONFIRMED') throw new ConflictException({ statusCode: 409, code: 'USE_RESOLVE_DISPUTE', message: 'Montra holds this payment: decide it with resolve-dispute (REFUND / CANCEL) so it goes back to the customer' });
    }
    await this.stop(job, a.providerId, to, 'ADMIN', reason, now, ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED', 'DISPUTED']);
    return { id: jobId, state: to };
  }

  async adminReassign(jobId: string, now = new Date()) {
    const { a, job } = await this.anyInstantJob(jobId);
    assertTransition(a.state, 'REASSIGN');
    await this.reassign(job, a.providerId!, 'ADMIN', now);
    return { id: jobId, state: 'DISPATCHING' };
  }

  async adminForceArrival(jobId: string, now = new Date()) {
    return this.confirmArrival('', jobId, now, 'ADMIN');
  }

  // ── views ─────────────────────────────────────────────────────────────────

  private reportView(r: { revision: number; findings: string; workDone: string | null; recommendations: string | null; photos: Prisma.JsonValue; parts: Prisma.JsonValue; partsTotal: Prisma.Decimal; labour: Prisma.Decimal; visitFee: Prisma.Decimal; total: Prisma.Decimal; currency: string; updatedAt: Date } | null) {
    if (!r) return null;
    return {
      revision: r.revision,
      findings: r.findings,
      workDone: r.workDone,
      recommendations: r.recommendations,
      photos: Array.isArray(r.photos) ? r.photos : [],
      parts: Array.isArray(r.parts) ? r.parts : [],
      partsTotal: num(r.partsTotal),
      labour: num(r.labour),
      visitFee: num(r.visitFee),
      total: num(r.total),
      currency: r.currency,
      updatedAt: r.updatedAt,
    };
  }

  private paymentView(p: { method: string | null; amountReported: Prisma.Decimal; amountConfirmed: Prisma.Decimal | null; currency: string; confirmedBy: string | null; confirmedAt: Date | null; mismatch: boolean } | null, forCustomer: boolean) {
    if (!p) return null;
    return {
      method: p.method,
      amountReported: num(p.amountReported),
      amountConfirmed: num(p.amountConfirmed),
      currency: p.currency,
      confirmedBy: p.confirmedBy,
      confirmedAt: p.confirmedAt,
      ...(forCustomer ? {} : { mismatch: p.mismatch }),
    };
  }

  /** What the customer sees on his job page (never a commission or an internal field). */
  async customerView(userId: string, jobId: string, now = new Date()) {
    const a = await this.prisma.serviceJobAssignment.findUnique({
      where: { jobId },
      select: {
        state: true,
        version: true,
        wave: true,
        nextWaveAt: true,
        etaMinutes: true,
        acceptedAt: true,
        enRouteAt: true,
        arrivalClaimedAt: true,
        arrivedAt: true,
        reportedAt: true,
        paidAt: true,
        settleAfter: true,
        disputedAt: true,
        disputedBy: true,
        disputeResolution: true,
        providerId: true,
        paymentMode: true,
        job: { select: { userId: true, report: true, payment: true } },
        provider: {
          select: {
            id: true,
            kind: true,
            displayName: true,
            logo: true,
            rating: true,
            ratingCount: true,
            responseMinutes: true,
            jobsReceived: true,
            confirmedDeals: true,
            dealRatingShare: true,
            activeContracts: true,
            createdAt: true,
            user: { select: { loginPhone: true, phone: true, whatsappPhone: true } },
          },
        },
      },
    });
    if (!a || a.job.userId !== userId) throw new NotFoundException('Job not found');
    const s = await this.settings();
    const stage = customerStage(a.state);
    const holds = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED', 'PAID', 'SETTLED', 'DISPUTED'].includes(a.state);
    let provider: Record<string, unknown> | null = null;
    if (a.provider && holds) {
      const p = a.provider;
      const phone = bestPhone(p.user?.loginPhone, p.user?.phone);
      const whatsapp = bestPhone(p.user?.whatsappPhone, p.user?.loginPhone, p.user?.phone);
      provider = {
        id: p.id,
        kind: p.kind,
        displayName: p.displayName,
        logo: p.logo,
        rating: p.rating,
        ratingCount: p.ratingCount,
        trust: trustView(
          { createdAt: p.createdAt, confirmedDeals: p.confirmedDeals, responseMinutes: p.responseMinutes, jobsReceived: p.jobsReceived, dealRatingShare: p.dealRatingShare, ratingCount: p.ratingCount, activeContracts: p.activeContracts },
          now,
        ),
        ...(s.shareContactsAfterAccept ? { phone, whatsapp, whatsappUrl: whatsapp ? waLink(whatsapp) : null } : {}),
      };
    }
    const reveal = a.providerId ? await this.prisma.serviceContactReveal.findFirst({ where: { userId, jobId, providerId: a.providerId }, select: { id: true, createdAt: true, review: { select: { rating: true, comment: true } } } }) : null;
    const through = a.paymentMode === 'THROUGH_MONTRA';
    // Paying Montra: what the customer needs to pay (wallet balance, Montra's bank details, the state of his payment).
    let pay: Record<string, unknown> | null = null;
    if (through && a.state === 'REPORTED') {
      const [charge, bank, balance] = await Promise.all([this.montraCharge(jobId), getPlatformBankDetails(this.prisma).catch(() => null), this.wallet.getBalance(userId).catch(() => 0)]);
      pay = {
        amount: num(a.job.report?.total),
        currency: a.job.report?.currency ?? null,
        methods: { wallet: true, bankTransfer: true },
        walletBalance: balance,
        bankDetails: bank,
        charge: charge ? { status: charge.status, referenceCode: charge.referenceCode, amount: Number(charge.amount), hasReceipt: !!charge.proofImageUrl, rejectionReason: charge.rejectionReason } : null,
      };
    }
    const noShowAvailable = !!a.acceptedAt && ['ACCEPTED', 'EN_ROUTE'].includes(a.state) && noShowDue(a.acceptedAt, now, s.noShowMinutes);
    return {
      state: stage,
      version: a.version,
      serverTime: now,
      /** DIRECT_CASH (pay the technician) or THROUGH_MONTRA (pay Montra, which pays the technician after the dispute window). */
      paymentMode: a.paymentMode,
      pay,
      wave: a.wave,
      nextWaveAt: a.state === 'DISPATCHING' ? a.nextWaveAt : null,
      etaMinutes: a.etaMinutes,
      acceptedAt: a.acceptedAt,
      enRouteAt: a.enRouteAt,
      arrivalClaimedAt: a.arrivalClaimedAt,
      arrivedAt: a.arrivedAt,
      reportedAt: a.reportedAt,
      paidAt: a.paidAt,
      provider,
      report: this.reportView(a.job.report),
      payment: this.paymentView(a.job.payment, true),
      // Customers see only that they may object until this time and what the admin decided: never a commission.
      disputeUntil: a.state === 'PAID' ? a.settleAfter : null,
      dispute: a.state === 'DISPUTED' ? { by: a.disputedBy, at: a.disputedAt } : null,
      resolution: (a.disputeResolution as { resolution?: string; note?: string } | null)?.resolution ? { resolution: (a.disputeResolution as { resolution: string }).resolution, note: (a.disputeResolution as { note?: string }).note ?? null } : null,
      autoConfirmAt: !through && a.state === 'REPORTED' && a.reportedAt ? new Date(a.reportedAt.getTime() + s.autoConfirmPaymentHours * 3_600_000) : null,
      can: {
        cancel: ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE'].includes(a.state),
        confirmArrival: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        reassign: noShowAvailable,
        confirmPayment: a.state === 'REPORTED' && !through,
        pay: a.state === 'REPORTED' && through && (pay?.charge as { status?: string } | null | undefined)?.status !== 'RECEIPT_SUBMITTED',
        dispute: (a.state === 'REPORTED' && !through) || (a.state === 'PAID' && disputeOpen(a.settleAfter, now)),
        review: ['PAID', 'SETTLED'].includes(a.state) && !!reveal && !reveal.review,
      },
      review: reveal
        ? { revealId: reveal.id, rateableAt: rateableAt(reveal.createdAt, marketLimits()), mine: reveal.review ?? null }
        : null,
    };
  }

  /** The technician's job page: masked preview while offered; customer, address and contact after accepting. */
  async providerJob(userId: string, jobId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const job = await this.prisma.serviceJob.findFirst({
      where: { id: jobId, mode: 'INSTANT', hiddenAt: null },
      select: {
        id: true,
        reference: true,
        title: true,
        description: true,
        elevator: true,
        brand: true,
        images: true,
        voiceNoteUrl: true,
        urgent: true,
        latitude: true,
        longitude: true,
        addressLine: true,
        createdAt: true,
        category: JOB_CATEGORY_SELECT,
        ...PLACE_SELECT,
        user: { select: { ...REQUESTER_SELECT.select, name: true, loginPhone: true, phone: true, whatsappPhone: true } },
        report: true,
        payment: true,
        assignment: { select: { state: true, providerId: true, version: true, etaMinutes: true, acceptedAt: true, enRouteAt: true, arrivalClaimedAt: true, arrivedAt: true, reportedAt: true, paidAt: true, settleAfter: true, settledAt: true, commissionPercent: true, paymentMode: true, currencyDecimals: true, disputedAt: true, disputedBy: true, disputeReason: true, disputeResolution: true } },
      },
    });
    const dispatch = await this.prisma.serviceJobDispatch.findUnique({ where: { jobId_providerId: { jobId, providerId: p.id } }, select: { offerExpiresAt: true, distanceKm: true, declinedAt: true, acceptedAt: true } });
    const a = job?.assignment;
    if (!job || !a || !dispatch) throw new NotFoundException('Job not found');
    const mine = a.providerId === p.id;
    const offeredNow = a.state === 'DISPATCHING' && !dispatch.declinedAt && !!dispatch.offerExpiresAt && dispatch.offerExpiresAt > now;
    if (!mine && !offeredNow) throw new NotFoundException('Job not found');
    const s = await this.settings();
    const placeholder = t(p.locale, 'market.contactHidden');
    const { user, report, payment, assignment: _a, latitude, longitude, addressLine, ...base } = job;
    const out: Record<string, unknown> = {
      ...base,
      title: maskText(base.title, placeholder),
      description: maskText(base.description, placeholder),
      brand: maskText(base.brand, placeholder),
      state: a.state,
      version: a.version,
      mine,
      serverTime: now,
      distanceKm: dispatch.distanceKm,
      offerExpiresAt: offeredNow ? dispatch.offerExpiresAt : null,
      secondsLeft: offeredNow ? Math.max(0, Math.round((dispatch.offerExpiresAt!.getTime() - now.getTime()) / 1000)) : 0,
    };
    if (!mine) return out;
    const share = s.shareContactsAfterAccept;
    const wa = bestPhone(user.whatsappPhone, user.loginPhone, user.phone);
    return {
      ...out,
      // Un-masked now: the customer chose this technician by being matched with him.
      title: base.title,
      description: base.description,
      brand: base.brand,
      etaMinutes: a.etaMinutes,
      acceptedAt: a.acceptedAt,
      enRouteAt: a.enRouteAt,
      arrivalClaimedAt: a.arrivalClaimedAt,
      arrivedAt: a.arrivedAt,
      reportedAt: a.reportedAt,
      paidAt: a.paidAt,
      requester: requesterView(user),
      customer: {
        name: user.name,
        ...(share ? { phone: bestPhone(user.loginPhone, user.phone), whatsapp: wa, whatsappUrl: wa ? waLink(wa) : null } : {}),
      },
      address: { line: addressLine, latitude, longitude },
      report: this.reportView(report),
      payment: this.paymentView(payment, false),
      paymentMode: a.paymentMode,
      // Through Montra: the customer's payment to Montra (never an amount he can act on) while the job is reported.
      montraPayment: a.paymentMode === 'THROUGH_MONTRA' && a.state === 'REPORTED' ? await this.montraPaymentView(jobId) : null,
      // The technician sees what Montra takes and what he keeps: customers never do.
      money: await this.providerMoney(jobId, a, payment, report, s),
      dispute: a.disputedAt || a.disputeResolution ? { by: a.disputedBy, at: a.disputedAt, reason: a.disputeReason, resolution: a.disputeResolution } : null,
      can: {
        enRoute: a.state === 'ACCEPTED',
        claimArrival: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        cancel: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        report: ['ARRIVED', 'REPORTED'].includes(a.state),
        dispute: (a.state === 'REPORTED' && a.paymentMode !== 'THROUGH_MONTRA') || (a.state === 'PAID' && disputeOpen(a.settleAfter, now)),
      },
    };
  }

  private async montraPaymentView(jobId: string) {
    const c = await this.montraCharge(jobId);
    return c ? { status: c.status, hasReceipt: !!c.proofImageUrl } : { status: 'NOT_STARTED', hasReceipt: false };
  }

  /** What a technician earns and owes on one job: projected until SETTLED, then the settlement row. */
  private async providerMoney(
    jobId: string,
    a: { state: string; commissionPercent: Prisma.Decimal; currencyDecimals: number; settleAfter: Date | null; settledAt: Date | null; paymentMode: string },
    payment: { amountConfirmed: Prisma.Decimal | null; currency: string } | null,
    report: { partsTotal: Prisma.Decimal } | null,
    s: InstantSettings,
  ) {
    if (!payment?.amountConfirmed || !['PAID', 'SETTLED', 'DISPUTED'].includes(a.state)) return null;
    const st = await this.prisma.serviceJobSettlement.findUnique({ where: { jobId } });
    const calc = st
      ? { base: st.commissionBase, amount: st.commissionAmount, net: st.netToProvider }
      : computeCommission({ confirmed: payment.amountConfirmed, partsTotal: report?.partsTotal, percent: a.commissionPercent, base: s.jobCommissionBase }, a.currencyDecimals);
    const charge = st?.platformChargeId ? await this.prisma.platformCharge.findUnique({ where: { id: st.platformChargeId }, select: { id: true, status: true, referenceCode: true, dueAt: true } }) : null;
    const through = a.paymentMode === 'THROUGH_MONTRA';
    return {
      currency: payment.currency,
      mode: a.paymentMode,
      /** Through Montra the customer paid Montra: the technician's net is credited to his wallet at settlement (never an invoice). */
      heldByMontra: through && ['PAID', 'DISPUTED'].includes(a.state),
      paidToWallet: through && !!st?.walletTxId,
      gross: num(payment.amountConfirmed),
      commissionPercent: num(st?.commissionPercent ?? a.commissionPercent),
      commissionBase: num(calc.base),
      commission: num(calc.amount),
      net: num(calc.net),
      settled: !!st,
      settleAfter: a.settleAfter,
      charge,
    };
  }

  /** «عليك مستحقات لمونترا»: the open commission invoices of a technician and whether they already block him from instant waves. */
  private async duesBanner(p: { userId: string; countryCode: string }): Promise<{ currency: string; open: number; count: number; limit: number | null; blocked: boolean; link: string } | null> {
    const [s, country, rows] = await Promise.all([
      this.settings(),
      this.prisma.country.findUnique({ where: { code: p.countryCode }, select: { currency: true } }),
      this.prisma.platformCharge.groupBy({ by: ['currency'], where: { kind: 'JOB_COMMISSION', payerUserId: p.userId, status: { in: [...OPEN_STATUSES] } }, _sum: { amount: true }, _count: { _all: true } }),
    ]);
    if (!rows.length) return null;
    const row = rows.find((r) => r.currency === country?.currency) ?? rows[0];
    const open = num(row._sum.amount) ?? 0;
    const limit = s.providerDuesLimit[p.countryCode] ?? null;
    return { currency: row.currency, open, count: row._count._all, limit, blocked: duesExceeded(open, limit), link: '/account/charges' };
  }

  /**
   * GET /provider/earnings: the technician's paid jobs in a period (default last 30 days) with the gross he
   * collected, Montra's commission (projected until the job settles) and what he keeps, plus the open dues.
   */
  async earnings(userId: string, q: { from?: string; to?: string }, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const to = q.to && !Number.isNaN(Date.parse(q.to)) ? new Date(q.to) : now;
    if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) to.setUTCHours(23, 59, 59, 999);
    const from = q.from && !Number.isNaN(Date.parse(q.from)) ? new Date(q.from) : new Date(to.getTime() - 30 * 86_400_000);
    const s = await this.settings();
    const rows = await this.prisma.serviceJobAssignment.findMany({
      where: { providerId: p.id, state: { in: ['PAID', 'SETTLED', 'DISPUTED'] }, paidAt: { gte: from, lte: to } },
      orderBy: { paidAt: 'desc' },
      take: 200,
      select: {
        state: true,
        paidAt: true,
        settleAfter: true,
        currency: true,
        currencyDecimals: true,
        commissionPercent: true,
        paymentMode: true,
        job: { select: { id: true, reference: true, title: true, report: { select: { partsTotal: true } }, payment: { select: { amountConfirmed: true } }, settlement: true } },
      },
    });
    const totals = new Map<string, { jobs: number; gross: Prisma.Decimal; commission: Prisma.Decimal; net: Prisma.Decimal }>();
    const chargeIds = rows.map((r) => r.job.settlement?.platformChargeId).filter((x): x is string => !!x);
    const charges = chargeIds.length ? await this.prisma.platformCharge.findMany({ where: { id: { in: chargeIds } }, select: { id: true, status: true, referenceCode: true } }) : [];
    const items = rows
      .filter((r) => r.job.payment?.amountConfirmed)
      .map((r) => {
        const st = r.job.settlement;
        const gross = r.job.payment!.amountConfirmed!;
        const calc = st
          ? { amount: st.commissionAmount, net: st.netToProvider }
          : computeCommission({ confirmed: gross, partsTotal: r.job.report?.partsTotal, percent: r.commissionPercent, base: s.jobCommissionBase }, r.currencyDecimals);
        // A disputed job is not money yet: listed, not totalled.
        if (r.state !== 'DISPUTED') {
          const t0 = totals.get(r.currency) ?? { jobs: 0, gross: new Prisma.Decimal(0), commission: new Prisma.Decimal(0), net: new Prisma.Decimal(0) };
          totals.set(r.currency, { jobs: t0.jobs + 1, gross: t0.gross.plus(gross), commission: t0.commission.plus(calc.amount), net: t0.net.plus(calc.net) });
        }
        const charge = charges.find((c) => c.id === st?.platformChargeId) ?? null;
        return {
          jobId: r.job.id,
          reference: r.job.reference,
          title: r.job.title,
          state: r.state,
          mode: r.paymentMode,
          /** Through Montra: «تم الدفع لمونترا، والتحويل لمحفظتك بعد مهلة الاعتراض». */
          paidToWallet: r.paymentMode === 'THROUGH_MONTRA' && !!st?.walletTxId,
          paidAt: r.paidAt,
          settleAfter: r.state === 'PAID' ? r.settleAfter : null,
          settledAt: st?.settledAt ?? null,
          currency: r.currency,
          gross: num(gross),
          commissionPercent: num(st?.commissionPercent ?? r.commissionPercent),
          commission: num(calc.amount),
          net: num(calc.net),
          charge,
        };
      });
    return {
      from,
      to,
      summary: [...totals.entries()].map(([currency, t]) => ({ currency, jobs: t.jobs, gross: num(t.gross), commission: num(t.commission), net: num(t.net) })),
      items,
      dues: await this.duesBanner(p),
      serverTime: now,
    };
  }

  /** Admin board: live INSTANT jobs. */
  async adminList(q: { state?: string; country?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.ServiceJobAssignmentWhereInput = {
      ...(q.state ? { state: q.state } : {}),
      ...(q.country ? { job: { countryCode: q.country } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.serviceJobAssignment.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          state: true,
          wave: true,
          nextWaveAt: true,
          version: true,
          createdAt: true,
          acceptedAt: true,
          updatedAt: true,
          paidAt: true,
          settleAfter: true,
          disputedAt: true,
          disputedBy: true,
          disputeReason: true,
          disputeFrom: true,
          disputeResolution: true,
          paymentMode: true,
          job: { select: { id: true, reference: true, title: true, category: JOB_CATEGORY_SELECT, ...PLACE_SELECT, user: { select: { id: true, name: true } }, report: { select: { total: true } }, payment: { select: { mismatch: true, amountConfirmed: true, currency: true } } } },
          provider: { select: { id: true, displayName: true } },
        },
      }),
      this.prisma.serviceJobAssignment.count({ where }),
    ]);
    const counts = await this.prisma.serviceJobAssignment.groupBy({ by: ['state'], _count: { _all: true } });
    // The board's «payment» column for jobs paid through Montra: the state of the customer's JOB_PAYMENT charge.
    const throughIds = rows.filter((r) => r.paymentMode === 'THROUGH_MONTRA' && r.job).map((r) => r.job!.id);
    const charges = throughIds.length
      ? await this.prisma.platformCharge.findMany({ where: { kind: 'JOB_PAYMENT', subjectId: { in: throughIds } }, select: { id: true, subjectId: true, status: true, referenceCode: true } })
      : [];
    const awaitingReceipts = await this.prisma.platformCharge.count({ where: { kind: 'JOB_PAYMENT', status: 'RECEIPT_SUBMITTED' } });
    return {
      awaitingReceipts,
      items: rows.map((r) => ({ ...r, montraPayment: charges.find((c) => c.subjectId === r.job?.id) ?? null, job: { ...r.job, payment: r.job.payment ? { mismatch: r.job.payment.mismatch, amountConfirmed: num(r.job.payment.amountConfirmed), currency: r.job.payment.currency } : null } })),
      total,
      page,
      limit,
      counts: Object.fromEntries(counts.map((c) => [c.state, c._count._all])),
    };
  }

  async adminGet(jobId: string) {
    const a = await this.prisma.serviceJobAssignment.findUnique({
      where: { jobId },
      select: {
        state: true,
        version: true,
        wave: true,
        nextWaveAt: true,
        etaMinutes: true,
        createdAt: true,
        acceptedAt: true,
        enRouteAt: true,
        arrivalClaimedAt: true,
        arrivedAt: true,
        arrivedBy: true,
        reportedAt: true,
        paidAt: true,
        paidConfirmedBy: true,
        fellBackAt: true,
        cancelledAt: true,
        cancelledBy: true,
        cancelReason: true,
        paymentMode: true,
        commissionPercent: true,
        settleAfter: true,
        settledAt: true,
        disputedAt: true,
        disputedBy: true,
        disputeReason: true,
        disputeFrom: true,
        disputeResolution: true,
        job: { select: { id: true, reference: true, title: true, addressLine: true, latitude: true, longitude: true, category: JOB_CATEGORY_SELECT, ...PLACE_SELECT, user: { select: { id: true, name: true } }, report: true, payment: true } },
        provider: { select: { id: true, displayName: true, userId: true } },
      },
    });
    if (!a) throw new NotFoundException('Job not found');
    const dispatches = await this.prisma.serviceJobDispatch.findMany({
      where: { jobId, wave: { not: null } },
      orderBy: [{ wave: 'asc' }, { createdAt: 'asc' }],
      select: { wave: true, offerExpiresAt: true, acceptedAt: true, declinedAt: true, distanceKm: true, provider: { select: { id: true, displayName: true } } },
    });
    const { job, ...rest } = a;
    const timeline = [
      ['CREATED', rest.createdAt],
      ['ACCEPTED', rest.acceptedAt],
      ['EN_ROUTE', rest.enRouteAt],
      ['ARRIVAL_CLAIMED', rest.arrivalClaimedAt],
      ['ARRIVED', rest.arrivedAt],
      ['REPORTED', rest.reportedAt],
      ['PAID', rest.paidAt],
      ['DISPUTED', rest.disputedAt],
      ['SETTLED', rest.settledAt],
      ['FELL_BACK', rest.fellBackAt],
      ['CANCELLED', rest.cancelledAt],
    ]
      .filter(([, at]) => !!at)
      .map(([event, at]) => ({ event, at }));
    const settlement = await this.prisma.serviceJobSettlement.findUnique({ where: { jobId } });
    const montraCharge = rest.paymentMode === 'THROUGH_MONTRA' ? await this.montraCharge(jobId) : null;
    const pay = job.payment;
    return {
      ...rest,
      montraPayment: montraCharge
        ? { id: montraCharge.id, status: montraCharge.status, method: montraCharge.method, referenceCode: montraCharge.referenceCode, amount: Number(montraCharge.amount), proofImageUrl: montraCharge.proofImageUrl, rejectionReason: montraCharge.rejectionReason, refundAmount: num(pay?.refundAmount), refundedAt: pay?.refundedAt ?? null }
        : null,
      commissionPercent: num(rest.commissionPercent),
      job: { ...job, report: this.reportView(job.report), payment: this.paymentView(job.payment, false) },
      settlement: settlement ? this.settlementView(settlement) : null,
      dispatches,
      timeline,
    };
  }

  private settlementView(r: { id: string; jobId: string; providerId: string; mode: string; currency: string; gross: Prisma.Decimal; commissionBase: Prisma.Decimal; commissionPercent: Prisma.Decimal; commissionAmount: Prisma.Decimal; netToProvider: Prisma.Decimal; platformChargeId: string | null; walletTxId?: string | null; settledAt: Date }) {
    return {
      id: r.id,
      jobId: r.jobId,
      providerId: r.providerId,
      mode: r.mode,
      currency: r.currency,
      gross: num(r.gross),
      commissionBase: num(r.commissionBase),
      commissionPercent: num(r.commissionPercent),
      commissionAmount: num(r.commissionAmount),
      netToProvider: num(r.netToProvider),
      platformChargeId: r.platformChargeId,
      walletTxId: r.walletTxId ?? null,
      settledAt: r.settledAt,
    };
  }

  /** GET /admin/services/instant/settlements: the money statement of settled jobs with KPIs for the period. */
  async adminSettlements(q: { from?: string; to?: string; country?: string; page?: number; limit?: number }, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const to = q.to && !Number.isNaN(Date.parse(q.to)) ? new Date(q.to) : now;
    if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) to.setUTCHours(23, 59, 59, 999);
    const from = q.from && !Number.isNaN(Date.parse(q.from)) ? new Date(q.from) : new Date(to.getTime() - 30 * 86_400_000);
    const where: Prisma.ServiceJobSettlementWhereInput = { settledAt: { gte: from, lte: to }, ...(q.country ? { job: { countryCode: q.country } } : {}) };
    const [rows, total, agg, billed, dues, disputes, awaiting] = await Promise.all([
      this.prisma.serviceJobSettlement.findMany({
        where,
        orderBy: { settledAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, jobId: true, providerId: true, mode: true, currency: true, gross: true, commissionBase: true, commissionPercent: true, commissionAmount: true, netToProvider: true, platformChargeId: true, walletTxId: true, settledAt: true,
          job: { select: { reference: true, title: true, countryCode: true } },
        },
      }),
      this.prisma.serviceJobSettlement.count({ where }),
      this.prisma.serviceJobSettlement.groupBy({ by: ['currency'], where, _count: { _all: true }, _sum: { gross: true, commissionAmount: true, netToProvider: true } }),
      this.prisma.serviceJobSettlement.count({ where: { ...where, platformChargeId: { not: null } } }),
      this.prisma.platformCharge.groupBy({ by: ['currency'], where: { kind: 'JOB_COMMISSION', status: { in: [...OPEN_STATUSES] } }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.serviceJobAssignment.count({ where: { state: 'DISPUTED' } }),
      this.prisma.serviceJobAssignment.count({ where: { state: 'PAID' } }),
    ]);
    const names = await this.prisma.serviceProviderProfile.findMany({ where: { id: { in: rows.map((r) => r.providerId) } }, select: { id: true, displayName: true } });
    return {
      from,
      to,
      items: rows.map((r) => ({ ...this.settlementView(r), job: r.job, provider: names.find((n) => n.id === r.providerId) ?? null })),
      total,
      page,
      limit,
      kpis: {
        settled: total,
        billed,
        awaitingSettlement: awaiting,
        openDisputes: disputes,
        byCurrency: agg.map((g) => ({ currency: g.currency, jobs: g._count._all, gross: num(g._sum.gross), commission: num(g._sum.commissionAmount), net: num(g._sum.netToProvider) })),
        openDues: dues.map((d) => ({ currency: d.currency, count: d._count._all, total: num(d._sum.amount) })),
      },
    };
  }
}
