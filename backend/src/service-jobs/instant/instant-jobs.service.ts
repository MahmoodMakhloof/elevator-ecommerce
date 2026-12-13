import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ProvidersService } from '../../providers/providers.service';
import { RateProviderDto } from '../../providers/dto/providers.dto';
import { ServiceJobsDispatcher } from '../service-jobs.dispatcher';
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
  computeReportTotals,
  nextWave,
  noShowDue,
  offerExpiresAt,
  paymentMismatch,
  rankInstantCandidates,
  waveDecision,
} from './instant-policy';
import { JOB_EVENTS_PUBLISHER, JobEventsPublisher } from './job-events.publisher';
import { AcceptInstantDto, CancelInstantDto, ConfirmInstantPaymentDto, InstantReportDto } from '../dto/instant-jobs.dto';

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
          regions: { take: 1, select: { region: { select: { latitude: true, longitude: true } } } },
        },
      }),
      this.prisma.serviceJobDispatch.findMany({ where: { jobId: job.id }, select: { providerId: true } }),
      this.prisma.serviceJobAssignment.groupBy({ by: ['providerId'], where: { providerId: { in: ids }, state: { in: [...ACTIVE_STATES] } }, _count: { _all: true } }),
      job.regionId ? this.prisma.region.findUnique({ where: { id: job.regionId }, select: { latitude: true, longitude: true } }) : null,
    ]);
    const busy = new Map(active.map((g) => [g.providerId as string, g._count._all]));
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
      };
    });
    return rankInstantCandidates(candidates, {
      radiusKm: settings.radiusKm,
      maxActivePerProvider: settings.maxActivePerProvider,
      exclude: new Set(offered.map((o) => o.providerId)),
    });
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
      serverTime: now,
    };
  }

  /** My instant jobs in progress (accepted, on the way, arrived, reported) and the last finished ones. */
  async active(userId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const rows = await this.prisma.serviceJobAssignment.findMany({
      where: { providerId: p.id, state: { in: [...ACTIVE_STATES, 'PAID'] } },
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
    return { items: rows.map((r) => ({ ...r.job, state: r.state, etaMinutes: r.etaMinutes, acceptedAt: r.acceptedAt, version: r.version })), serverTime: now };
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
    const a = await this.prisma.serviceJobAssignment.findUnique({ where: { jobId }, select: { id: true, state: true, providerId: true, acceptedAt: true, job: { select: JOB_BRIEF } } });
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
      select: { id: true, state: true, providerId: true, acceptedAt: true, job: { select: { ...JOB_BRIEF, mode: true } } },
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
  private async stop(job: JobBrief, providerId: string | null, to: string, by: Actor, reason: string | null, now: Date, from: string[]) {
    await this.move(job.id, from, by === 'ADMIN' ? 'ADMIN_CANCEL' : 'CANCEL', { state: to, cancelledBy: by, cancelReason: reason?.slice(0, 500) ?? null, cancelledAt: now, nextWaveAt: null });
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
    assertTransition(a.state, 'CONFIRM_PAYMENT');
    const paid = new Prisma.Decimal(String(dto.amountPaid));
    await this.pay(job, a.providerId!, { amountConfirmed: paid, method: dto.method, by: 'CUSTOMER' }, now);
    return this.customerView(userId, jobId, now);
  }

  /** REPORTED → PAID. Customer confirmation or the scheduler's auto-confirm (amount = the report). */
  async pay(job: JobBrief, providerId: string, input: { amountConfirmed?: Prisma.Decimal; method: string | null; by: 'CUSTOMER' | 'AUTO' | 'ADMIN' }, now: Date): Promise<boolean> {
    const to = assertTransition('REPORTED', 'CONFIRM_PAYMENT');
    const d = job.country.currencyDecimals;
    let won = false;
    await this.prisma.$transaction(async (tx) => {
      const report = await tx.serviceJobReport.findUnique({ where: { jobId: job.id }, select: { total: true, currency: true } });
      if (!report) throw new ConflictException({ statusCode: 409, code: 'REPORT_REQUIRED', message: 'No visit report yet' });
      const confirmed = (input.amountConfirmed ?? report.total).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP);
      const r = await tx.serviceJobAssignment.updateMany({
        where: { jobId: job.id, state: 'REPORTED' },
        data: { state: to, paidAt: now, paidConfirmedBy: input.by, version: { increment: 1 } },
      });
      if (r.count !== 1) {
        if (input.by === 'AUTO') return; // the customer got there first
        throw new ConflictException({ statusCode: 409, code: 'INSTANT_ILLEGAL_STATE', action: 'CONFIRM_PAYMENT' });
      }
      won = true;
      await tx.serviceJobPayment.create({
        data: {
          jobId: job.id,
          mode: 'DIRECT_CASH',
          method: input.method,
          amountReported: report.total,
          amountConfirmed: confirmed,
          currency: report.currency,
          confirmedBy: input.by,
          confirmedAt: now,
          mismatch: paymentMismatch(report.total, confirmed, d),
        },
      });
      // «اتفقت مع مين؟ بكام؟» answered by the payment itself: HIRED at the confirmed amount (feeds trust badges and KPIs).
      await tx.serviceDeal.upsert({
        where: { jobId: job.id },
        create: { userId: job.userId, jobId: job.id, providerId, answer: 'HIRED', price: confirmed, currency: report.currency, countryCode: job.countryCode, answeredAt: now },
        update: { providerId, answer: 'HIRED', price: confirmed, currency: report.currency, answeredAt: now },
      });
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
      select: { id: true, state: true, providerId: true, acceptedAt: true, job: { select: { ...JOB_BRIEF, mode: true } } },
    });
    if (!a || !a.job) throw new NotFoundException('Job not found');
    return { a, job: a.job };
  }

  async adminCancel(jobId: string, reason: string | null, now = new Date()) {
    const { a, job } = await this.anyInstantJob(jobId);
    const to = assertTransition(a.state, 'ADMIN_CANCEL');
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
        providerId: true,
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
    const noShowAvailable = !!a.acceptedAt && ['ACCEPTED', 'EN_ROUTE'].includes(a.state) && noShowDue(a.acceptedAt, now, s.noShowMinutes);
    return {
      state: stage,
      version: a.version,
      serverTime: now,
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
      autoConfirmAt: a.state === 'REPORTED' && a.reportedAt ? new Date(a.reportedAt.getTime() + s.autoConfirmPaymentHours * 3_600_000) : null,
      can: {
        cancel: ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE'].includes(a.state),
        confirmArrival: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        reassign: noShowAvailable,
        confirmPayment: a.state === 'REPORTED',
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
        assignment: { select: { state: true, providerId: true, version: true, etaMinutes: true, acceptedAt: true, enRouteAt: true, arrivalClaimedAt: true, arrivedAt: true, reportedAt: true, paidAt: true } },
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
      can: {
        enRoute: a.state === 'ACCEPTED',
        claimArrival: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        cancel: ['ACCEPTED', 'EN_ROUTE'].includes(a.state),
        report: ['ARRIVED', 'REPORTED'].includes(a.state),
      },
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
          job: { select: { id: true, reference: true, title: true, category: JOB_CATEGORY_SELECT, ...PLACE_SELECT, user: { select: { id: true, name: true } }, payment: { select: { mismatch: true, amountConfirmed: true, currency: true } } } },
          provider: { select: { id: true, displayName: true } },
        },
      }),
      this.prisma.serviceJobAssignment.count({ where }),
    ]);
    const counts = await this.prisma.serviceJobAssignment.groupBy({ by: ['state'], _count: { _all: true } });
    return {
      items: rows.map((r) => ({ ...r, job: { ...r.job, payment: r.job.payment ? { mismatch: r.job.payment.mismatch, amountConfirmed: num(r.job.payment.amountConfirmed), currency: r.job.payment.currency } : null } })),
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
      ['FELL_BACK', rest.fellBackAt],
      ['CANCELLED', rest.cancelledAt],
    ]
      .filter(([, at]) => !!at)
      .map(([event, at]) => ({ event, at }));
    return { ...rest, job: { ...job, report: this.reportView(job.report), payment: this.paymentView(job.payment, false) }, dispatches, timeline };
  }
}
