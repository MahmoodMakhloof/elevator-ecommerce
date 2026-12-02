import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { t, whatsappLang } from '../i18n/i18n';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { GeoService } from '../geo/geo.service';
import { WHATSAPP_FALLBACK_MS, chatIdFor } from '../open-market/open-market.util';
import { getQuietWindow, isQuietHours } from '../common/quiet-hours';
import { categoryLabel, placeText } from '../providers/providers.common';
import { REVIEW_REQUEST_DELAY_MS } from '../open-market/open-market.util';
import { ProvidersService } from '../providers/providers.service';
import { OFFER_NOTICE_GAP_MS, ServiceJobsService } from './service-jobs.service';

/** Reveals older than this get no rating reminder (the customer forgot; do not nag). */
const REVIEW_REQUEST_MAX_AGE_MS = 30 * 86_400_000;
const STATS_BATCH = 200;
const WA_BATCH = 50;

/**
 * Name of the approved WhatsApp utility template for a new job ({{1}} service,
 * {{2}} place; URL button suffix = job id). Empty = no WhatsApp fallback (the
 * template must be approved in WhatsApp Manager first; see backend/.env.example).
 */
export const serviceJobTemplate = () => (process.env.SERVICE_JOB_WA_TEMPLATE ?? '').trim();

/**
 * Background work for jobs: expiry (+ "expired without offers" notice),
 * batched "new offers" notices, the "rate the provider" reminder 3 days after
 * a contact, and providers' response stats. Push goes through the central
 * mirror (in-app notification → app push). WhatsApp fallback (same rules as the
 * open market: providers who did not open the job 20 min after the push, or
 * have no app; never at night where they are; one attempt per dispatch) once
 * SERVICE_JOB_WA_TEMPLATE names an approved template.
 */
@Injectable()
export class ServiceJobsScheduler {
  private readonly logger = new Logger(ServiceJobsScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly notifications: NotificationsService,
    private readonly jobs: ServiceJobsService,
    private readonly providers: ProvidersService,
    private readonly whatsapp: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    private readonly geo: GeoService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES, { name: 'service-jobs-housekeeping' })
  async housekeeping(): Promise<void> {
    await this.cronLock.withLock('service-jobs-housekeeping', 4 * 60_000, async () => {
      for (const [name, step] of [
        ['expire', () => this.expireJobs()],
        ['offer-notices', () => this.pendingOfferNotices()],
        ['provider-whatsapp', () => this.providerWhatsAppFallback()],
      ] as Array<[string, () => Promise<unknown>]>) {
        try {
          await step();
        } catch (err) {
          this.logger.error(`service jobs ${name} failed: ${(err as Error).message}`);
        }
      }
    });
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'service-jobs-hourly' })
  async hourly(): Promise<void> {
    await this.cronLock.withLock('service-jobs-hourly', 50 * 60_000, async () => {
      for (const [name, step] of [
        ['review-requests', () => this.reviewRequests()],
        ['stats', () => this.refreshStats()],
      ] as Array<[string, () => Promise<unknown>]>) {
        try {
          await step();
        } catch (err) {
          this.logger.error(`service jobs ${name} failed: ${(err as Error).message}`);
        }
      }
    });
  }

  async expireJobs(now = new Date()): Promise<number> {
    const due = await this.prisma.serviceJob.findMany({
      where: { status: 'OPEN', expiresAt: { lte: now } },
      take: 500,
      select: { id: true, userId: true, title: true, reference: true, offersCount: true, hiddenAt: true, user: { select: { locale: true } } },
    });
    for (const j of due) {
      const r = await this.prisma.serviceJob.updateMany({ where: { id: j.id, status: 'OPEN' }, data: { status: 'EXPIRED', closedAt: now } });
      if (r.count !== 1) continue;
      await this.prisma.serviceJobOffer.updateMany({ where: { jobId: j.id, status: 'ACTIVE' }, data: { status: 'EXPIRED' } });
      if (j.offersCount === 0 && !j.hiddenAt) {
        const locale = j.user?.locale ?? 'ar';
        await this.notifications
          .create({
            userId: j.userId,
            type: 'SERVICE_REQUEST_UPDATED',
            title: t(locale, 'services.expired.title'),
            message: t(locale, 'services.expired.body', { title: j.title }),
            link: `/technicians/jobs/${j.id}`,
            metadata: { kind: 'SERVICE_JOB_EXPIRED', serviceJobId: j.id, reference: j.reference },
          })
          .catch((err) => this.logger.warn(`Expiry notice failed: ${(err as Error).message}`));
      }
    }
    return due.length;
  }

  /**
   * WhatsApp fallback for providers who did not open a pushed job (or have no
   * app). Stamped even without a number: one attempt per dispatch. Night-time
   * countries are left out of the query so they cannot starve the others.
   */
  async providerWhatsAppFallback(now = new Date()): Promise<number> {
    const template = serviceJobTemplate();
    if (!template || !this.env.enabled) return 0;
    const quietWindow = await getQuietWindow(this.prisma);
    const quiet = (await this.geo.countries(true)).filter((c) => isQuietHours(c.timezone, now, quietWindow)).map((c) => c.code);
    const due = await this.prisma.serviceJobDispatch.findMany({
      where: {
        seenAt: null,
        whatsappAt: null,
        declinedAt: null,
        notifyPending: false,
        // Backfilled rows (profile just created) never had a push: no WhatsApp either.
        pushSentAt: { not: null, lte: new Date(now.getTime() - WHATSAPP_FALLBACK_MS) },
        job: { status: 'OPEN', expiresAt: { gt: now }, hiddenAt: null },
        provider: {
          hiddenAt: null,
          acceptingJobs: true,
          OR: [{ mutedAt: null }, { mutedUntil: { lte: now } }],
          ...(quiet.length ? { countryCode: { notIn: quiet } } : {}),
        },
      },
      take: WA_BATCH,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        provider: { select: { country: { select: { timezone: true } }, user: { select: { loginPhone: true, phone: true, whatsappPhone: true, locale: true } } } },
        job: {
          select: {
            id: true,
            category: { select: { nameAr: true, nameEn: true, translations: true } },
            city: true,
            region: { select: { nameAr: true, nameEn: true } },
            country: { select: { nameAr: true, nameEn: true } },
          },
        },
      },
    });
    let sent = 0;
    for (const d of due) {
      if (isQuietHours(d.provider.country?.timezone, now, quietWindow)) continue;
      const u = d.provider.user;
      const locale = u?.locale ?? 'ar';
      const chatId = chatIdFor(u?.whatsappPhone, u?.loginPhone, u?.phone);
      if (chatId) {
        try {
          await this.whatsapp.sendTemplate(chatId, {
            name: template,
            params: [categoryLabel(locale, d.job.category), placeText(d.job, locale)],
            buttonParam: d.job.id,
            lang: whatsappLang(locale),
          });
          sent++;
        } catch (err) {
          this.logger.warn(`WhatsApp ${template} failed: ${(err as Error).message}`);
        }
      }
      await this.prisma.serviceJobDispatch.update({ where: { id: d.id }, data: { whatsappAt: now } });
    }
    return sent;
  }

  /** Offers that arrived inside the notice gap are announced together once it passed. */
  async pendingOfferNotices(now = new Date()): Promise<number> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM service_jobs
      WHERE offersCount > offersNotified AND status = 'OPEN'
        AND (lastCustomerNoticeAt IS NULL OR lastCustomerNoticeAt <= ${new Date(now.getTime() - OFFER_NOTICE_GAP_MS)})
      LIMIT 200`;
    let sent = 0;
    for (const r of rows) if (await this.jobs.noticeCustomer(r.id, now)) sent++;
    return sent;
  }

  /** "Rate the provider" 3 days after a contact, once, if not rated yet. */
  async reviewRequests(now = new Date()): Promise<number> {
    const reveals = await this.prisma.serviceContactReveal.findMany({
      where: {
        reviewRequestedAt: null,
        review: { is: null },
        createdAt: { lte: new Date(now.getTime() - REVIEW_REQUEST_DELAY_MS), gte: new Date(now.getTime() - REVIEW_REQUEST_MAX_AGE_MS) },
      },
      take: 200,
      select: { id: true, userId: true, jobId: true, offerId: true, providerId: true, provider: { select: { displayName: true } }, user: { select: { locale: true } } },
    });
    for (const r of reveals) {
      const claimed = await this.prisma.serviceContactReveal.updateMany({ where: { id: r.id, reviewRequestedAt: null }, data: { reviewRequestedAt: now } });
      if (claimed.count !== 1) continue;
      const locale = r.user?.locale ?? 'ar';
      await this.notifications
        .create({
          userId: r.userId,
          type: 'SERVICE_REQUEST_UPDATED',
          title: t(locale, 'services.rate.title', { name: r.provider.displayName }),
          message: t(locale, 'services.rate.body'),
          link: r.jobId ? `/technicians/jobs/${r.jobId}?rate=${r.offerId}` : `/technicians/${r.providerId}?rate=1`,
          metadata: {
            kind: 'SERVICE_RATE',
            ...(r.jobId ? { serviceJobId: r.jobId, offerId: r.offerId } : { serviceProviderId: r.providerId }),
          },
        })
        .catch((err) => this.logger.warn(`Rating reminder failed: ${(err as Error).message}`));
    }
    return reveals.length;
  }

  /** Providers with recent activity whose stats are older than an hour. */
  async refreshStats(now = new Date()): Promise<number> {
    const stale = await this.prisma.serviceProviderProfile.findMany({
      where: {
        OR: [{ statsUpdatedAt: null }, { statsUpdatedAt: { lte: new Date(now.getTime() - 3_600_000) } }],
        dispatches: { some: { createdAt: { gte: new Date(now.getTime() - 90 * 86_400_000) } } },
      },
      take: STATS_BATCH,
      select: { id: true },
    });
    for (const p of stale) await this.providers.refreshStats(p.id, now).catch(() => undefined);
    return stale.length;
  }
}
