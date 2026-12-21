import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { TendersService } from './tenders.service';
import { TenderFilesService } from './tender-files.service';
import { notifyTender, readTenderSettings } from './tenders.util';
import { followUpDue, isCabinTender, traderMuted } from './tender-policy';
import { quietCountryCodes } from '../common/quiet-countries.util';

const TICK_MS = 60_000;
const BATCH = 50;
/** New-tender notices per tender (verified companies first, then traders for SUPPLY). */
const ANNOUNCE_MAX = 500;
/** "Rate the winner" this long after the award. */
const RATE_REMINDER_MS = 3 * 86_400_000;

/**
 * Once a minute, under a distributed lock:
 *  1. deadlines: OPEN tenders past their deadline close (bids revealed) or expire
 *     without bids (creation fee refunded) — TendersService.closeAtDeadline, one
 *     transaction per tender, idempotent (re-checks status under the row lock);
 *  2. announce newly published tenders to eligible bidders in the country (once: announcedAt);
 *  3. remind the customer to rate the winner (once: rateRequestedAt);
 *  4. delete uploads never attached to a tender or bid (after 7 days);
 *  5. «المشروع ماشي؟» to both sides tenders.followUpDays after the award (once: followUpAt).
 */
@Injectable()
export class TendersScheduler {
  private readonly logger = new Logger(TendersScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly tenders: TendersService,
    private readonly files: TenderFilesService,
  ) {}

  @Interval('tenders-tick', TICK_MS)
  async tick() {
    await this.cronLock.withLock('tenders-tick', 5 * 60_000, async () => {
      await this.step('deadlines', () => this.closeDue());
      await this.step('announce', () => this.announce());
      await this.step('rate', () => this.rateReminders());
      await this.step('follow-up', () => this.followUps());
      await this.step('orphans', () => this.files.sweepOrphans());
    });
  }

  private async step(name: string, fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`tenders ${name} failed: ${(err as Error).message}`);
    }
  }

  async closeDue(now = new Date()) {
    const due = await this.prisma.tender.findMany({
      where: { status: 'OPEN', deadline: { lte: now } },
      select: { id: true },
      orderBy: { deadline: 'asc' },
      take: BATCH,
    });
    for (const t of due) {
      try {
        await this.tenders.closeAtDeadline(t.id, now);
      } catch (err) {
        this.logger.error(`closing tender ${t.id} failed: ${(err as Error).message}`);
      }
    }
    return due.length;
  }

  async announce(now = new Date()) {
    const fresh = await this.prisma.tender.findMany({
      where: { status: 'OPEN', announcedAt: null, hiddenAt: null, deadline: { gt: now } },
      take: 10,
    });
    for (const t of fresh) {
      // Claim first: a crash means some companies miss the notice, never a duplicate.
      const { count } = await this.prisma.tender.updateMany({ where: { id: t.id, announcedAt: null }, data: { announcedAt: now } });
      if (!count) continue;
      // A cabin design's request for quotes goes to the cabin factories only.
      if (isCabinTender(t.services)) {
        const factories = await this.prisma.traderProfile.findMany({
          where: {
            isCabinManufacturer: true,
            isActive: true,
            anonymizedAt: null,
            userId: { not: t.customerId },
            OR: [{ countryCode: t.countryCode }, { servedCountries: { some: { countryCode: t.countryCode } } }],
          },
          select: { userId: true, marketMutedAt: true, marketMutedUntil: true },
          take: ANNOUNCE_MAX,
        });
        for (const f of factories) if (!traderMuted(f, now)) await notifyTender(this.prisma, f.userId, 'bidder', t, 'newTender');
        continue;
      }
      const companies = await this.prisma.user.findMany({
        where: {
          id: { not: t.customerId },
          isActive: true,
          proType: 'COMPANY',
          proVerifiedAt: { not: null },
          serviceProviderProfile: { is: { countryCode: t.countryCode, hiddenAt: null } },
        },
        select: { id: true },
        take: ANNOUNCE_MAX,
      });
      const ids = new Set(companies.map((c) => c.id));
      if (t.hasSupply && ids.size < ANNOUNCE_MAX) {
        const traders = await this.prisma.traderProfile.findMany({
          where: {
            isActive: true,
            anonymizedAt: null,
            userId: { not: t.customerId },
            OR: [{ countryCode: t.countryCode }, { servedCountries: { some: { countryCode: t.countryCode } } }],
          },
          select: { userId: true, marketMutedAt: true, marketMutedUntil: true },
          take: ANNOUNCE_MAX,
        });
        for (const tr of traders) {
          if (ids.size >= ANNOUNCE_MAX) break;
          if (!traderMuted(tr, now)) ids.add(tr.userId);
        }
      }
      for (const userId of ids) await notifyTender(this.prisma, userId, 'bidder', t, 'newTender');
    }
    return fresh.length;
  }

  /** «المشروع ماشي؟» to the owner and the winner, once, tenders.followUpDays after the award (0 = off). */
  async followUps(now = new Date()) {
    const s = await readTenderSettings(this.prisma);
    if (s.followUpDays <= 0) return 0;
    const quiet = await quietCountryCodes(this.prisma, now);
    const due = await this.prisma.tender.findMany({
      where: { status: 'AWARDED', followUpAt: null, ...(quiet.length ? { countryCode: { notIn: quiet } } : {}), awardedAt: { lte: new Date(now.getTime() - s.followUpDays * 86_400_000) } },
      take: BATCH,
    });
    for (const t of due) {
      if (!followUpDue({ status: 'AWARDED', awardedAt: t.awardedAt, followUpAt: t.followUpAt }, s.followUpDays, now)) continue;
      const { count } = await this.prisma.tender.updateMany({ where: { id: t.id, followUpAt: null }, data: { followUpAt: now } });
      if (!count) continue;
      await notifyTender(this.prisma, t.customerId, 'owner', t, 'followUp');
      if (t.awardedBidId) {
        const bid = await this.prisma.tenderBid.findUnique({ where: { id: t.awardedBidId }, select: { participant: { select: { userId: true } } } });
        if (bid) await notifyTender(this.prisma, bid.participant.userId, 'bidder', t, 'followUp');
      }
    }
    return due.length;
  }

  async rateReminders(now = new Date()) {
    const due = await this.prisma.tender.findMany({
      where: { status: 'AWARDED', rateRequestedAt: null, awardedAt: { lte: new Date(now.getTime() - RATE_REMINDER_MS) }, review: { is: null } },
      take: BATCH,
    });
    for (const t of due) {
      const { count } = await this.prisma.tender.updateMany({ where: { id: t.id, rateRequestedAt: null }, data: { rateRequestedAt: now } });
      if (count) await notifyTender(this.prisma, t.customerId, 'owner', t, 'rateWinner');
    }
    return due.length;
  }
}
