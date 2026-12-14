import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { CronLockService } from '../../common/cron-lock.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { t } from '../../i18n/i18n';
import { readProviderSettings } from '../../providers/providers.common';
import { InstantJobsService, JOB_BRIEF } from './instant-jobs.service';

const TICK_MS = 15_000;
const BATCH = 100;
/** A just-created job whose first wave never went out (crash between create and dispatch). */
const STUCK_FIRST_WAVE_MS = 30_000;

/**
 * Background work of INSTANT jobs (one 15 s tick under the cron lock): next
 * waves / fallback, auto-confirming a direct payment the customer left
 * unanswered, the «الفني لم يصل» nudge, and settling paid jobs whose dispute
 * window passed. Each step is idempotent: the state
 * machine's conditional updates make a repeated or concurrent run a no-op.
 */
@Injectable()
export class InstantJobsScheduler {
  private readonly logger = new Logger(InstantJobsScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly notifications: NotificationsService,
    private readonly instant: InstantJobsService,
  ) {}

  @Interval('instant-jobs-tick', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('instant-jobs-tick', 2 * 60_000, () => this.runAll());
  }

  async runAll(now = new Date()) {
    const out: Record<string, number> = {};
    for (const [name, step] of [
      ['waves', () => this.advanceWaves(now)],
      ['autoConfirm', () => this.autoConfirmPayments(now)],
      ['noShow', () => this.noShowNudges(now)],
      ['settle', () => this.settleDue(now)],
    ] as Array<[string, () => Promise<number>]>) {
      try {
        out[name] = await step();
      } catch (err) {
        this.logger.error(`instant jobs ${name} failed: ${(err as Error).message}`);
      }
    }
    return out;
  }

  /** Waves whose acceptance window lapsed (or never started): send the next one, fall back, or expire. */
  async advanceWaves(now = new Date()): Promise<number> {
    const due = await this.prisma.serviceJobAssignment.findMany({
      where: {
        state: 'DISPATCHING',
        OR: [{ nextWaveAt: { lte: now } }, { nextWaveAt: null, wave: 0, createdAt: { lte: new Date(now.getTime() - STUCK_FIRST_WAVE_MS) } }],
      },
      orderBy: { nextWaveAt: 'asc' },
      take: BATCH,
      select: { jobId: true },
    });
    let n = 0;
    for (const a of due) {
      const r = await this.instant.dispatchWave(a.jobId, now);
      if (r.action !== 'SKIPPED') n++;
    }
    return n;
  }

  /** Direct payment the customer never answered: confirmed at the technician's reported total after `autoConfirmPaymentHours`. */
  async autoConfirmPayments(now = new Date()): Promise<number> {
    const hours = (await readProviderSettings(this.prisma)).instant.autoConfirmPaymentHours;
    const due = await this.prisma.serviceJobAssignment.findMany({
      where: { state: 'REPORTED', paymentMode: 'DIRECT_CASH', reportedAt: { lte: new Date(now.getTime() - hours * 3_600_000) }, providerId: { not: null } },
      take: BATCH,
      select: { providerId: true, job: { select: JOB_BRIEF } },
    });
    let n = 0;
    for (const a of due) {
      if (!a.job || !a.providerId) continue;
      if (await this.instant.pay(a.job, a.providerId, { method: null, by: 'AUTO' }, now)) n++;
    }
    return n;
  }

  /**
   * PAID jobs whose dispute window passed → SETTLED, one settlement row each and, for a cash job with a
   * commission, one JOB_COMMISSION invoice. Each job is claimed by a conditional update inside its own
   * transaction (InstantJobsService.settle), so overlapping sweeps or instances never double-settle.
   */
  async settleDue(now = new Date()): Promise<number> {
    const due = await this.prisma.serviceJobAssignment.findMany({
      where: { state: 'PAID', settleAfter: { lte: now }, providerId: { not: null } },
      orderBy: { settleAfter: 'asc' },
      take: BATCH,
      select: { jobId: true },
    });
    let n = 0;
    for (const a of due) {
      try {
        if (await this.instant.settle(a.jobId, now)) n++;
      } catch (err) {
        this.logger.error(`settle ${a.jobId} failed: ${(err as Error).message}`);
      }
    }
    return n;
  }

  /** The technician accepted but has not arrived after `noShowMinutes`: the customer hears it can replace him (once). */
  async noShowNudges(now = new Date()): Promise<number> {
    const minutes = (await readProviderSettings(this.prisma)).instant.noShowMinutes;
    const due = await this.prisma.serviceJobAssignment.findMany({
      where: { state: { in: ['ACCEPTED', 'EN_ROUTE'] }, noShowNudgedAt: null, acceptedAt: { lte: new Date(now.getTime() - minutes * 60_000) } },
      take: BATCH,
      select: { id: true, provider: { select: { displayName: true } }, job: { select: { id: true, userId: true, title: true, reference: true, user: { select: { locale: true } } } } },
    });
    let n = 0;
    for (const a of due) {
      const claimed = await this.prisma.serviceJobAssignment.updateMany({ where: { id: a.id, noShowNudgedAt: null }, data: { noShowNudgedAt: now } });
      if (claimed.count !== 1 || !a.job) continue;
      const locale = a.job.user?.locale ?? 'ar';
      const params = { name: a.provider?.displayName ?? '', title: a.job.title };
      await this.notifications
        .create({
          userId: a.job.userId,
          type: 'SERVICE_REQUEST_UPDATED',
          title: t(locale, 'services.instant.noShow.title', params),
          message: t(locale, 'services.instant.noShow.body', params),
          link: `/technicians/jobs/${a.job.id}`,
          metadata: { kind: 'SERVICE_INSTANT', serviceJobId: a.job.id, reference: a.job.reference },
        })
        .catch((err) => this.logger.warn(`no-show notice failed: ${(err as Error).message}`));
      n++;
    }
    return n;
  }
}
