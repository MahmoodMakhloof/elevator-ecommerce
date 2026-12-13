import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { t } from '../i18n/i18n';
import { maskText } from '../open-market/contact-mask';
import { matchesJob } from '../providers/provider-policy';
import { categoryLabel, placeText } from '../providers/providers.common';

export interface JobTarget {
  id: string;
  userId: string;
  categoryId: string;
  countryCode: string;
  regionId: string | null;
}

const TICK_MS = 15_000;
const BATCH = 300;
/** Open jobs a provider gets (silently, in its inbox) when it creates or changes its profile. */
const BACKFILL_MAX = 20;

/**
 * Fan-out of new jobs, off the request path (same pattern as the open-market
 * dispatcher): POST /service-jobs inserts the dispatch rows (notifyPending)
 * and returns; this worker creates the in-app notices, which the central push
 * mirror (NotificationPushService) sends to the providers' devices with
 * `data.screen = 'provider-job'`.
 *
 * WhatsApp fallback: ServiceJobsScheduler.providerWhatsAppFallback (template
 * named by SERVICE_JOB_WA_TEMPLATE, e.g. `montra_service_job`).
 */
@Injectable()
export class ServiceJobsDispatcher {
  private readonly logger = new Logger(ServiceJobsDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Providers a job goes to (DB pre-filter, then the pure rule in provider-policy.matchesJob). */
  async matchProviders(job: JobTarget, now = new Date()): Promise<string[]> {
    const rows = await this.prisma.serviceProviderProfile.findMany({
      where: {
        countryCode: job.countryCode,
        hiddenAt: null,
        acceptingJobs: true,
        userId: { not: job.userId },
        user: { isActive: true, proVerifiedAt: { not: null }, proType: { not: null } },
        services: { some: { categoryId: job.categoryId } },
        OR: [{ mutedAt: null }, { mutedUntil: { lte: now } }],
        ...(job.regionId ? { AND: [{ OR: [{ coversWholeCountry: true }, { regions: { some: { regionId: job.regionId } } }] }] } : {}),
      },
      select: {
        id: true,
        userId: true,
        countryCode: true,
        coversWholeCountry: true,
        acceptingJobs: true,
        mutedAt: true,
        mutedUntil: true,
        hiddenAt: true,
        services: { select: { categoryId: true } },
        regions: { select: { regionId: true } },
      },
    });
    return rows
      .filter((p) =>
        matchesJob(
          { ...p, verified: true, categoryIds: p.services.map((s) => s.categoryId), regionIds: p.regions.map((r) => r.regionId) },
          job,
          now,
        ),
      )
      .map((p) => p.id);
  }

  async enqueue(job: JobTarget, now = new Date()): Promise<number> {
    const ids = await this.matchProviders(job, now);
    if (!ids.length) return 0;
    await this.prisma.serviceJobDispatch.createMany({
      data: ids.map((providerId) => ({ jobId: job.id, providerId, notifyPending: true })),
      skipDuplicates: true,
    });
    this.kick();
    return ids.length;
  }

  /** A provider that just set up (or changed) its profile sees the matching open jobs in its inbox, without a notice per job. */
  async backfill(providerId: string, now = new Date()): Promise<number> {
    const p = await this.prisma.serviceProviderProfile.findUnique({
      where: { id: providerId },
      select: {
        id: true,
        userId: true,
        countryCode: true,
        coversWholeCountry: true,
        acceptingJobs: true,
        mutedAt: true,
        mutedUntil: true,
        hiddenAt: true,
        services: { select: { categoryId: true } },
        regions: { select: { regionId: true } },
        user: { select: { isActive: true, proVerifiedAt: true } },
      },
    });
    if (!p) return 0;
    const provider = {
      ...p,
      verified: !!p.user?.isActive && !!p.user?.proVerifiedAt,
      categoryIds: p.services.map((s) => s.categoryId),
      regionIds: p.regions.map((r) => r.regionId),
    };
    if (!provider.categoryIds.length) return 0;
    const open = await this.prisma.serviceJob.findMany({
      where: {
        status: 'OPEN',
        expiresAt: { gt: now },
        hiddenAt: null,
        countryCode: p.countryCode,
        categoryId: { in: provider.categoryIds },
        userId: { not: p.userId },
        dispatches: { none: { providerId } },
        // INSTANT jobs reach the inbox only after they fell back (acceptsOffers).
        OR: [{ mode: { not: 'INSTANT' } }, { assignment: { is: { state: 'FELL_BACK' } } }],
      },
      orderBy: { createdAt: 'desc' },
      take: BACKFILL_MAX * 3,
      select: { id: true, userId: true, categoryId: true, countryCode: true, regionId: true },
    });
    const matching = open.filter((j) => matchesJob(provider, j, now)).slice(0, BACKFILL_MAX);
    if (!matching.length) return 0;
    await this.prisma.serviceJobDispatch.createMany({
      data: matching.map((j) => ({ jobId: j.id, providerId, notifyPending: false, notifiedAt: now })),
      skipDuplicates: true,
    });
    return matching.length;
  }

  kick(): void {
    setImmediate(() => {
      this.runLocked().catch((err) => this.logger.warn(`Service dispatch kick failed: ${(err as Error).message}`));
    });
  }

  @Interval('service-jobs-dispatch', TICK_MS)
  async tick(): Promise<void> {
    await this.runLocked();
  }

  runLocked(): Promise<unknown> {
    return this.cronLock.withLock('service-jobs-dispatch', 2 * 60_000, () => this.notifyPending());
  }

  async notifyPending(now = new Date()): Promise<number> {
    // Jobs closed/hidden before we got to them: nothing to announce.
    await this.prisma.serviceJobDispatch.updateMany({
      where: {
        notifyPending: true,
        OR: [{ job: { status: { not: 'OPEN' } } }, { job: { expiresAt: { lte: now } } }, { job: { hiddenAt: { not: null } } }],
      },
      data: { notifyPending: false, notifiedAt: now },
    });
    const rows = await this.prisma.serviceJobDispatch.findMany({
      where: { notifyPending: true },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true,
        provider: { select: { userId: true, user: { select: { locale: true } } } },
        job: {
          select: {
            id: true,
            reference: true,
            title: true,
            category: { select: { nameAr: true, nameEn: true, translations: true } },
            city: true,
            region: { select: { nameAr: true, nameEn: true } },
            country: { select: { nameAr: true, nameEn: true } },
          },
        },
      },
    });
    if (!rows.length) return 0;
    const CHUNK = 20;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await Promise.all(
        rows.slice(i, i + CHUNK).map((r) => {
          const locale = r.provider.user?.locale ?? 'ar';
          const job = r.job;
          return this.notifications
            .create({
              userId: r.provider.userId,
              type: 'SERVICE_REQUEST_CREATED',
              title: t(locale, 'services.newJob.title', { service: categoryLabel(locale, job.category) }),
              message: t(locale, 'services.newJob.body', {
                title: maskText(job.title, t(locale, 'market.contactHidden')) ?? '',
                place: placeText(job, locale),
              }),
              link: `/provider/jobs/${job.id}`,
              metadata: { kind: 'SERVICE_JOB_NEW', providerJobId: job.id, reference: job.reference },
            })
            .catch((err) => this.logger.warn(`Job notice failed for ${r.provider.userId}: ${(err as Error).message}`));
        }),
      );
    }
    await this.prisma.serviceJobDispatch.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { notifyPending: false, notifiedAt: now, pushSentAt: now },
    });
    return rows.length;
  }
}
