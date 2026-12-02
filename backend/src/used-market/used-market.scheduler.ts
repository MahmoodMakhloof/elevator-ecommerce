import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { DAY_MS, EXPIRY_WARNING_DAYS } from './used-policy';
import { notifyUsed } from './used-market.util';

const TICK_MS = 5 * 60_000;
const BATCH = 200;
/** «قيّم البائع» this long after a reveal (rating opens after 24 h; asking later catches finished deals). */
const RATE_REMINDER_MS = 3 * DAY_MS;
/** Reveals older than this are not reminded any more. */
const RATE_REMINDER_MAX_AGE_MS = 30 * DAY_MS;

/**
 * Every 5 minutes, under a distributed lock:
 *  1. live listings past expiresAt → EXPIRED; the seller is told once and may renew;
 *  2. listings expiring within EXPIRY_WARNING_DAYS → one «سينتهي إعلانك» notice;
 *  3. wanted ads past expiresAt → EXPIRED;
 *  4. buyers are asked once to rate the seller they contacted.
 */
@Injectable()
export class UsedMarketScheduler {
  private readonly logger = new Logger(UsedMarketScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
  ) {}

  @Interval('used-market-tick', TICK_MS)
  async tick() {
    await this.cronLock.withLock('used-market-tick', 4 * 60_000, async () => {
      await this.step('expire', () => this.expireListings());
      await this.step('warn', () => this.warnExpiring());
      await this.step('wanted', () => this.expireWanted());
      await this.step('rate', () => this.rateReminders());
    });
  }

  private async step(name: string, fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`used-market ${name} failed: ${(err as Error).message}`);
    }
  }

  async expireListings(now = new Date()) {
    const due = await this.prisma.usedListing.findMany({
      where: { status: { in: ['ACTIVE', 'RESERVED'] }, expiresAt: { lte: now }, removedAt: null },
      select: { id: true, sellerUserId: true, title: true, reference: true },
      take: BATCH,
    });
    let n = 0;
    for (const l of due) {
      const r = await this.prisma.usedListing.updateMany({
        where: { id: l.id, status: { in: ['ACTIVE', 'RESERVED'] }, expiresAt: { lte: now } },
        data: { status: 'EXPIRED', expiredNotifiedAt: now },
      });
      if (r.count !== 1) continue;
      n++;
      await notifyUsed(this.prisma, l.sellerUserId, 'expired', { title: l.title, reference: l.reference }, { listingId: l.id });
    }
    return n;
  }

  async warnExpiring(now = new Date()) {
    const soon = new Date(now.getTime() + EXPIRY_WARNING_DAYS * DAY_MS);
    const rows = await this.prisma.usedListing.findMany({
      where: { status: { in: ['ACTIVE', 'RESERVED'] }, expiresAt: { gt: now, lte: soon }, expiryWarnedAt: null, removedAt: null, hiddenAt: null },
      select: { id: true, sellerUserId: true, title: true, reference: true, expiresAt: true },
      take: BATCH,
    });
    for (const l of rows) {
      const r = await this.prisma.usedListing.updateMany({ where: { id: l.id, expiryWarnedAt: null }, data: { expiryWarnedAt: now } });
      if (r.count !== 1) continue;
      const days = Math.max(1, Math.ceil((l.expiresAt.getTime() - now.getTime()) / DAY_MS));
      await notifyUsed(this.prisma, l.sellerUserId, 'expiring', { title: l.title, reference: l.reference, days }, { listingId: l.id });
    }
    return rows.length;
  }

  async expireWanted(now = new Date()) {
    const r = await this.prisma.usedWantedAd.updateMany({ where: { status: 'OPEN', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } });
    return r.count;
  }

  async rateReminders(now = new Date()) {
    const rows = await this.prisma.usedContactReveal.findMany({
      where: {
        reviewRequestedAt: null,
        createdAt: { lte: new Date(now.getTime() - RATE_REMINDER_MS), gte: new Date(now.getTime() - RATE_REMINDER_MAX_AGE_MS) },
      },
      select: { id: true, buyerUserId: true, sellerUserId: true, listingId: true },
      take: BATCH,
    });
    for (const r of rows) {
      const claimed = await this.prisma.usedContactReveal.updateMany({ where: { id: r.id, reviewRequestedAt: null }, data: { reviewRequestedAt: now } });
      if (claimed.count !== 1) continue;
      const reviewed = await this.prisma.usedSellerReview.findUnique({ where: { revealId: r.id }, select: { id: true } });
      if (reviewed) continue;
      const seller = await this.prisma.user.findUnique({
        where: { id: r.sellerUserId },
        select: { name: true, proCompanyName: true, traderProfile: { select: { companyName: true } } },
      });
      const name = seller?.traderProfile?.companyName || seller?.proCompanyName || String(seller?.name ?? '').split(/\s+/)[0] || '—';
      await notifyUsed(this.prisma, r.buyerUserId, 'rateSeller', { name }, { revealId: r.id, ...(r.listingId ? { listingId: r.listingId } : {}) });
    }
    return rows.length;
  }
}
