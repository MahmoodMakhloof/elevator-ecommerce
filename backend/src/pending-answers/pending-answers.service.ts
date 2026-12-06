import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { endedAt, isFinalOutcome, showDealCard, DealOutcome } from '../open-market/market-deals';
import { requestHeadline } from '../open-market/market-text';
import { usedLinks } from '../used-market/used-market.util';
import { PendingAnswer, countByType, mergePendingAnswers } from './pending-answers';

/** Older questions are not shown (the scheduler stops asking well before). */
const MAX_AGE_MS = 90 * 86_400_000;
const TAKE = 50;

const iso = (d: Date | null | undefined, fallback: Date) => (d ?? fallback).toISOString();

/**
 * GET /me/pending-answers — every deal question and rating waiting for the
 * signed-in user (pending-answers.ts). Read-only: answering stays on each
 * feature's own endpoint.
 */
@Injectable()
export class PendingAnswersService {
  constructor(private readonly prisma: PrismaService) {}

  async forUser(userId: string, now = new Date()) {
    const since = new Date(now.getTime() - MAX_AGE_MS);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    const locale = user?.locale ?? 'ar';
    const groups = await Promise.all([
      this.marketDeals(userId, since, locale, now),
      this.serviceDeals(userId, since),
      this.usedDeals(userId, since),
      this.traderRatings(userId, since, locale),
      this.providerRatings(userId, since),
      this.tenderRatings(userId, since),
    ]);
    const items = mergePendingAnswers(groups);
    return { items, total: items.length, counts: countByType(items) };
  }

  /** «اشتريت؟»: requests whose deal card is showing (market-deals.showDealCard). */
  private async marketDeals(userId: string, since: Date, locale: string, now: Date): Promise<PendingAnswer[]> {
    const rows = await this.prisma.partRequest.findMany({
      where: {
        userId,
        status: { not: 'CANCELLED' },
        hiddenAt: null,
        updatedAt: { gte: since },
        // With a reveal, or (no reveal) already asked once it ended.
        OR: [{ offers: { some: { reveals: { some: { userId } } } } }, { dealAskCount: { gt: 0 } }],
      },
      orderBy: { updatedAt: 'desc' },
      take: TAKE,
      select: {
        id: true,
        title: true,
        lineCount: true,
        status: true,
        expiresAt: true,
        closedAt: true,
        dealAskCount: true,
        dealAskedAt: true,
        offers: { select: { reveals: { where: { userId }, select: { createdAt: true }, orderBy: { createdAt: 'asc' }, take: 1 } } },
      },
    });
    if (!rows.length) return [];
    const deals = await this.prisma.marketDeal.findMany({ where: { requestId: { in: rows.map((r) => r.id) } }, select: { requestId: true, outcome: true } });
    const outcome = new Map(deals.map((d) => [d.requestId, d.outcome as DealOutcome]));
    const out: PendingAnswer[] = [];
    for (const r of rows) {
      const firsts = r.offers.flatMap((o) => o.reveals.map((v) => v.createdAt.getTime()));
      const firstRevealAt = firsts.length ? new Date(Math.min(...firsts)) : null;
      const ended = endedAt(r, now);
      const status = ended && r.status === 'OPEN' ? 'EXPIRED' : r.status;
      const o = outcome.get(r.id) ?? null;
      if (isFinalOutcome(o)) continue;
      if (!showDealCard({ firstRevealAt, outcome: o, status, dealAskCount: r.dealAskCount, expiresAt: r.expiresAt, closedAt: r.closedAt }, now)) continue;
      // Without a reveal only once actually asked (keeps old ended requests out).
      if (!firstRevealAt && r.dealAskCount === 0) continue;
      out.push({
        type: 'MARKET_DEAL',
        id: r.id,
        title: requestHeadline(r.title, r.lineCount, locale),
        link: `/market/requests/${r.id}#deal`,
        dueAt: iso(r.dealAskedAt ?? ended ?? firstRevealAt, now),
        context: { noReveal: firstRevealAt ? 'false' : 'true' },
      });
    }
    return out;
  }

  /** «اتفقت مع مين؟ بكام؟» on service jobs and profile contacts (asked, not finally answered). */
  private async serviceDeals(userId: string, since: Date): Promise<PendingAnswer[]> {
    const rows = await this.prisma.serviceDeal.findMany({
      where: { userId, askedAt: { not: null, gte: since }, OR: [{ answer: null }, { answer: 'NOT_YET' }] },
      orderBy: { askedAt: 'desc' },
      take: TAKE,
      select: { id: true, jobId: true, revealId: true, providerId: true, askedAt: true },
    });
    if (!rows.length) return [];
    const jobIds = rows.map((r) => r.jobId).filter((x): x is string => !!x);
    const providerIds = rows.map((r) => r.providerId).filter((x): x is string => !!x);
    const [jobs, providers] = await Promise.all([
      jobIds.length ? this.prisma.serviceJob.findMany({ where: { id: { in: jobIds } }, select: { id: true, title: true, hiddenAt: true } }) : [],
      providerIds.length ? this.prisma.serviceProviderProfile.findMany({ where: { id: { in: providerIds } }, select: { id: true, displayName: true } }) : [],
    ]);
    const jobById = new Map(jobs.map((j) => [j.id, j]));
    const providerById = new Map(providers.map((p) => [p.id, p]));
    const out: PendingAnswer[] = [];
    for (const d of rows) {
      if (d.jobId) {
        const job = jobById.get(d.jobId);
        if (!job || job.hiddenAt) continue;
        out.push({ type: 'JOB_DEAL', id: d.jobId, title: job.title, link: `/technicians/jobs/${d.jobId}?deal=1`, dueAt: iso(d.askedAt, since) });
      } else if (d.revealId && d.providerId) {
        const p = providerById.get(d.providerId);
        out.push({
          type: 'PROFILE_DEAL',
          id: d.revealId,
          title: p?.displayName ?? '',
          link: `/technicians/${d.providerId}?deal=1`,
          dueAt: iso(d.askedAt, since),
          context: { providerId: d.providerId },
        });
      }
    }
    return out;
  }

  /** «اشتريت الإعلان ده؟»: used reveals asked and not finally answered. */
  private async usedDeals(userId: string, since: Date): Promise<PendingAnswer[]> {
    const reveals = await this.prisma.usedContactReveal.findMany({
      where: { buyerUserId: userId, listingId: { not: null }, dealAskCount: { gt: 0 }, dealAskedAt: { gte: since } },
      orderBy: { dealAskedAt: 'desc' },
      take: TAKE,
      select: { id: true, listingId: true, dealAskedAt: true },
    });
    if (!reveals.length) return [];
    const listingIds = reveals.map((r) => r.listingId!) as string[];
    const [listings, deals] = await Promise.all([
      this.prisma.usedListing.findMany({ where: { id: { in: listingIds } }, select: { id: true, title: true } }),
      this.prisma.marketDeal.findMany({ where: { listingId: { in: listingIds }, userId }, select: { listingId: true, outcome: true } }),
    ]);
    const title = new Map(listings.map((l) => [l.id, l.title]));
    const answered = new Map(deals.map((d) => [d.listingId, d.outcome as DealOutcome]));
    return reveals
      .filter((r) => title.has(r.listingId!) && !isFinalOutcome(answered.get(r.listingId!)))
      .map((r) => ({
        type: 'USED_DEAL' as const,
        id: r.id,
        title: title.get(r.listingId!) ?? '',
        link: usedLinks.contacts(),
        dueAt: iso(r.dealAskedAt, since),
        context: { listingId: r.listingId! },
      }));
  }

  /** «قيّم التاجر»: reveals whose rating was asked for and not given. */
  private async traderRatings(userId: string, since: Date, locale: string): Promise<PendingAnswer[]> {
    const reveals = await this.prisma.partOfferContactReveal.findMany({
      where: { userId, reviewRequestedAt: { not: null, gte: since }, offer: { reviews: { none: { userId } } } },
      orderBy: { reviewRequestedAt: 'desc' },
      take: TAKE,
      select: { offerId: true, reviewRequestedAt: true, offer: { select: { requestId: true, trader: { select: { companyName: true } } } } },
    });
    void locale;
    return reveals.map((r) => ({
      type: 'RATE_TRADER' as const,
      id: r.offerId,
      title: r.offer.trader?.companyName ?? '',
      link: `/market/requests/${r.offer.requestId}`,
      dueAt: iso(r.reviewRequestedAt, since),
      context: { requestId: r.offer.requestId },
    }));
  }

  /** «قيّم مقدّم الخدمة»: service contacts whose rating was asked for and not given. */
  private async providerRatings(userId: string, since: Date): Promise<PendingAnswer[]> {
    const reveals = await this.prisma.serviceContactReveal.findMany({
      where: { userId, reviewRequestedAt: { not: null, gte: since }, review: { is: null } },
      orderBy: { reviewRequestedAt: 'desc' },
      take: TAKE,
      select: { id: true, jobId: true, providerId: true, reviewRequestedAt: true, provider: { select: { displayName: true, hiddenAt: true } } },
    });
    return reveals
      .filter((r) => !r.provider?.hiddenAt)
      .map((r) => ({
        type: 'RATE_PROVIDER' as const,
        id: r.id,
        title: r.provider?.displayName ?? '',
        link: r.jobId ? `/technicians/jobs/${r.jobId}` : `/technicians/${r.providerId}`,
        dueAt: iso(r.reviewRequestedAt, since),
        context: { providerId: r.providerId, ...(r.jobId ? { jobId: r.jobId } : {}) },
      }));
  }

  /** «قيّم الشركة»: awarded tenders whose rating was asked for and not given. */
  private async tenderRatings(userId: string, since: Date): Promise<PendingAnswer[]> {
    const tenders = await this.prisma.tender.findMany({
      where: { customerId: userId, status: 'AWARDED', rateRequestedAt: { not: null, gte: since }, review: { is: null }, hiddenAt: null },
      orderBy: { rateRequestedAt: 'desc' },
      take: TAKE,
      select: { id: true, title: true, rateRequestedAt: true },
    });
    return tenders.map((t) => ({ type: 'RATE_TENDER' as const, id: t.id, title: t.title, link: `/tenders/${t.id}`, dueAt: iso(t.rateRequestedAt, since) }));
  }
}
