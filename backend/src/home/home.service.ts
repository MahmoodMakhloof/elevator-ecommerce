import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { regionDistances } from '../geo/region-distances';
import {
  HOME_LIST_LIMIT,
  NEARBY_JOBS_LIMIT,
  OfferLite,
  linesProgress,
  offerStats,
  providerOrigin,
  waitingForRequester,
} from './home-summary';

/** Open requests read for a home (enough for the counts; lists are cut to HOME_LIST_LIMIT). */
const OPEN_REQUESTS_SCAN = 50;
/** Newest dispatched jobs considered for «شغل قريب منك» before sorting by distance. */
const NEARBY_SCAN = 30;

/**
 * Role home summaries for the customer app (technician / company). One call per
 * home, read-only, scoped to the signed-in user. Contract: docs/API_V2.md.
 * (The trader/factory home is GET /business/home, under the business guard.)
 */
@Injectable()
export class HomeService {
  constructor(private readonly prisma: PrismaService) {}

  /** My open (not expired) part requests with their visible active offers. */
  private async openRequests(userId: string, now: Date) {
    const rows = await this.prisma.partRequest.findMany({
      where: { userId, status: 'OPEN', expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: OPEN_REQUESTS_SCAN,
      select: {
        id: true,
        reference: true,
        title: true,
        lineCount: true,
        images: true,
        expiresAt: true,
        createdAt: true,
        offers: {
          where: { status: 'ACTIVE', hiddenAt: null },
          select: {
            createdAt: true,
            minPrice: true,
            currency: true,
            lineItems: true,
            reveals: { where: { userId }, select: { id: true }, take: 1 },
          },
        },
      },
    });
    return rows.map((r) => {
      const offers: OfferLite[] = r.offers.map((o) => ({
        createdAt: o.createdAt,
        minPrice: o.minPrice,
        currency: o.currency,
        lineItems: o.lineItems,
        contacted: o.reveals.length > 0,
      }));
      const images = Array.isArray(r.images) ? (r.images as unknown[]).filter((u): u is string => typeof u === 'string') : [];
      return {
        id: r.id,
        reference: r.reference,
        title: r.title,
        lineCount: r.lineCount,
        image: images[0] ?? null,
        expiresAt: r.expiresAt,
        createdAt: r.createdAt,
        offers,
        stats: offerStats(offers, now),
        waiting: waitingForRequester(offers),
      };
    });
  }

  private requestKpis(reqs: Awaited<ReturnType<HomeService['openRequests']>>) {
    return {
      openRequests: reqs.length,
      waitingForYou: reqs.filter((r) => r.waiting).length,
      offers: reqs.reduce((n, r) => n + r.stats.offersCount, 0),
      newOffers: reqs.reduce((n, r) => n + r.stats.newOffersCount, 0),
    };
  }

  async technician(userId: string, now = new Date()) {
    const reqs = await this.openRequests(userId, now);
    const waitingForYou = reqs
      .filter((r) => r.waiting)
      .sort((a, b) => (b.stats.latestOfferAt?.getTime() ?? 0) - (a.stats.latestOfferAt?.getTime() ?? 0))
      .slice(0, HOME_LIST_LIMIT)
      .map(({ offers: _o, waiting: _w, stats, ...r }) => ({
        ...r,
        offersCount: stats.offersCount,
        newOffersCount: stats.newOffersCount,
        bestPrice: stats.bestPrice,
        currency: stats.currency,
        latestOfferAt: stats.latestOfferAt,
      }));
    return {
      requests: this.requestKpis(reqs),
      waitingForYou,
      nearbyJobs: await this.nearbyJobs(userId, now),
    };
  }

  /** «شغل قريب منك»: open jobs sent to my provider profile; null when I am not a provider. */
  async nearbyJobs(userId: string, now: Date) {
    const provider = await this.prisma.serviceProviderProfile.findUnique({
      where: { userId },
      select: { id: true, acceptingJobs: true, coversWholeCountry: true, regions: { select: { regionId: true } } },
    });
    if (!provider) return null;
    const [address, dispatches] = await Promise.all([
      this.prisma.address.findFirst({
        where: { userId, isDefault: true, regionId: { not: null } },
        select: { regionId: true },
      }),
      this.prisma.serviceJobDispatch.findMany({
        where: { providerId: provider.id, declinedAt: null, job: { status: 'OPEN', expiresAt: { gt: now }, hiddenAt: null } },
        orderBy: { createdAt: 'desc' },
        take: NEARBY_SCAN,
        select: {
          seenAt: true,
          job: {
            select: {
              id: true,
              reference: true,
              title: true,
              urgent: true,
              regionId: true,
              city: true,
              createdAt: true,
              expiresAt: true,
              category: { select: { id: true, nameAr: true, nameEn: true } },
              offers: { where: { providerId: provider.id, status: 'ACTIVE' }, select: { id: true }, take: 1 },
            },
          },
        },
      }),
    ]);
    const originRegionId = providerOrigin({
      defaultAddressRegionId: address?.regionId,
      coversWholeCountry: provider.coversWholeCountry,
      providerRegionIds: provider.regions.map((r) => r.regionId),
    });
    const [distances, origin] = await Promise.all([
      regionDistances(this.prisma, originRegionId, dispatches.map((d) => [d.job.id, d.job.regionId] as [string, string | null])),
      originRegionId
        ? this.prisma.region.findUnique({ where: { id: originRegionId }, select: { id: true, nameAr: true, nameEn: true } })
        : Promise.resolve(null),
    ]);
    const items = dispatches
      .map(({ seenAt, job: { offers, ...job } }) => ({
        ...job,
        distanceKm: distances.get(job.id) ?? null,
        seen: !!seenAt,
        offered: offers.length > 0,
      }))
      // Nearest first (unknown distance last), then newest.
      .sort((a, b) => {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        return da - db || b.createdAt.getTime() - a.createdAt.getTime();
      })
      .slice(0, NEARBY_JOBS_LIMIT);
    return { providerId: provider.id, acceptingJobs: provider.acceptingJobs, origin, items };
  }

  async company(userId: string, now = new Date()) {
    const [reqs, openTenders, tender] = await Promise.all([
      this.openRequests(userId, now),
      this.prisma.tender.count({ where: { customerId: userId, status: 'OPEN', hiddenAt: null } }),
      this.prisma.tender.findFirst({
        where: { customerId: userId, status: 'OPEN', hiddenAt: null },
        orderBy: { deadline: 'asc' },
        select: {
          id: true,
          reference: true,
          title: true,
          status: true,
          deadline: true,
          participants: { where: { status: 'JOINED' }, select: { id: true } },
          bids: { where: { status: 'SUBMITTED' }, select: { id: true } },
        },
      }),
    ]);
    const projectRequests = reqs
      .filter((r) => r.lineCount > 1)
      .slice(0, HOME_LIST_LIMIT)
      .map((r) => ({
        id: r.id,
        reference: r.reference,
        title: r.title,
        lineCount: r.lineCount,
        offersCount: r.stats.offersCount,
        newOffersCount: r.stats.newOffersCount,
        bestTotal: r.stats.bestPrice,
        currency: r.stats.currency,
        expiresAt: r.expiresAt,
        ...linesProgress(r.lineCount, r.offers),
      }));
    return {
      kpis: { ...this.requestKpis(reqs), openTenders },
      projectRequests,
      openTender: tender
        ? {
            id: tender.id,
            reference: tender.reference,
            title: tender.title,
            status: tender.status,
            deadline: tender.deadline,
            participantsCount: tender.participants.length,
            bidsCount: tender.bids.length,
          }
        : null,
      // No team model for installation companies yet (BusinessMember is for business accounts).
      team: null,
    };
  }
}
