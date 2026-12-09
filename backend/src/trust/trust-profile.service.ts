import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { aggregateRatings, RatingRow } from '../open-market/market-policy';
import { NOT_CANCELLED_DEAL } from '../open-market/concierge-offers';
import { sellerDisplayName, sellerMuted } from '../used-market/used-policy';
import {
  combineRatings,
  FullTrustProfile,
  isUpheldReport,
  PublicTrustProfile,
  RatingSummary,
  toPublic,
  TrustKind,
  trustBadges,
  TrustReportRow,
} from './trust-policy';

const REPORT_CAP = 200;

const mutedNow = (r: { mutedAt: Date | null; mutedUntil: Date | null } | null | undefined, now: Date) => !!r?.mutedAt && (!r.mutedUntil || r.mutedUntil > now);

const notCounted = (rows: RatingRow[]) => rows.filter((r) => !r.isPublic || !!r.excludedReason).length;

/**
 * One trust profile per user, read from the markets' own tables (no
 * denormalised copy): open-market trader ratings, service-provider reviews,
 * used-seller reviews, tender awards; verification flags; confirmed deals;
 * reports. STORE data is never read here: store reviews (order/item reviews)
 * and sub-orders would tie a user to an anonymous supplier identity.
 */
@Injectable()
export class TrustProfileService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public, privacy-safe subset. 404 for unknown, disabled or anonymised accounts. */
  async publicProfile(userId: string, now = new Date()): Promise<PublicTrustProfile> {
    const full = await this.fullProfile(userId, now);
    if (!full.isActive) throw new NotFoundException('User not found');
    return toPublic(full);
  }

  /** Public provider directory entries are already public: resolve the profile id to its user. */
  async publicProfileByProvider(providerId: string, now = new Date()): Promise<PublicTrustProfile> {
    const p = await this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { userId: true, hiddenAt: true } });
    if (!p || p.hiddenAt) throw new NotFoundException('Provider not found');
    return this.publicProfile(p.userId, now);
  }

  /**
   * Open-market traders are named in offers; STORE suppliers stay anonymous, so a
   * trader id resolves only when the trader has sent at least one open-market offer.
   */
  async publicProfileByTrader(traderId: string, now = new Date()): Promise<PublicTrustProfile> {
    const t = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { userId: true, isActive: true } });
    const offered = t?.isActive ? await this.prisma.partOffer.count({ where: { traderId } }) : 0;
    if (!t || !offered) throw new NotFoundException('Trader not found');
    return this.publicProfile(t.userId, now);
  }

  /**
   * GET /trust/:userId (public, by user id). Security audit 2026-12-07:
   *  - the store-supplier anonymity rule of /trust/trader/:id applies here too:
   *    an account with a supplier/factory profile resolves only once it has
   *    sent an open-market offer (it is named there); otherwise 404, so a user
   *    id cannot unmask an anonymous store supplier;
   *  - a plain customer's name is never shown: an INDIVIDUAL profile keeps a
   *    name only when the person sells on the used market (their first name is
   *    already public on their listings).
   * GET /trust/me keeps publicProfile (the owner sees their own view).
   */
  async publicProfileForUser(userId: string, now = new Date()): Promise<PublicTrustProfile> {
    const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { traderProfile: { select: { id: true } } } });
    if (!owner) throw new NotFoundException('User not found');
    if (owner.traderProfile) {
      const offered = await this.prisma.partOffer.count({ where: { traderId: owner.traderProfile.id } });
      if (!offered) throw new NotFoundException('User not found');
    }
    const profile = await this.publicProfile(userId, now);
    if (profile.kind === 'INDIVIDUAL') {
      const sells = await this.prisma.usedListing.count({ where: { sellerUserId: userId } });
      if (!sells) return { ...profile, displayName: '—' };
    }
    return profile;
  }

  /** Admin view: everything, including report details and moderation state. */
  async adminProfile(userId: string, now = new Date()): Promise<FullTrustProfile> {
    return this.fullProfile(userId, now);
  }

  async fullProfile(userId: string, now = new Date()): Promise<FullTrustProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        role: true,
        isActive: true,
        anonymizedAt: true,
        createdAt: true,
        proType: true,
        proCompanyName: true,
        proVerifiedAt: true,
        loginPhoneVerifiedAt: true,
        trustStatus: true,
        failedDeliveries: true,
        traderProfile: {
          select: { id: true, companyName: true, isVerified: true, isActive: true, isCabinManufacturer: true, marketMutedAt: true, marketMutedUntil: true },
        },
        serviceProviderProfile: { select: { id: true, displayName: true, mutedAt: true, mutedUntil: true, hiddenAt: true } },
      },
    });
    if (!user || user.anonymizedAt) throw new NotFoundException('User not found');

    const trader = user.traderProfile && user.traderProfile.isActive ? user.traderProfile : null;
    const provider = user.serviceProviderProfile ?? null;
    const traderId = trader?.id ?? null;
    const providerId = provider?.id ?? null;

    const [openRows, serviceRows, usedRows, tenderReviews, tenderCustomerRows, usedSeller, listingIds, pendingApps] = await Promise.all([
      traderId
        ? // orderId/itemId null = open market (and tender mirrors); store reviews never count.
          this.prisma.review.findMany({ where: { traderId, orderId: null, itemId: null }, select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true } })
        : Promise.resolve([] as RatingRow[]),
      providerId
        ? this.prisma.serviceProviderReview.findMany({ where: { providerId }, select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true } })
        : Promise.resolve([] as RatingRow[]),
      this.prisma.usedSellerReview.findMany({ where: { sellerUserId: userId }, select: { buyerUserId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true } }),
      this.prisma.tenderReview.count({ where: { bidderUserId: userId } }),
      this.prisma.tenderCustomerReview.findMany({ where: { customerId: userId }, select: { rating: true } }),
      this.prisma.usedSeller.findUnique({ where: { userId }, select: { mutedAt: true, mutedUntil: true } }),
      this.prisma.usedListing.findMany({ where: { sellerUserId: userId }, select: { id: true }, take: 5000 }),
      this.prisma.customerVerification.count({ where: { userId, status: 'PENDING' } }),
    ]);

    const open = aggregateRatings(openRows);
    const services = aggregateRatings(serviceRows);
    const used = aggregateRatings(usedRows.map((r) => ({ userId: r.buyerUserId, rating: r.rating, createdAt: r.createdAt, isPublic: r.isPublic, excludedReason: r.excludedReason })));
    const overall = combineRatings([open, services, used]);
    const tenderCustomerRating: RatingSummary = tenderCustomerRows.length
      ? { average: Math.round((tenderCustomerRows.reduce((s, r) => s + r.rating, 0) / tenderCustomerRows.length) * 100) / 100, count: tenderCustomerRows.length }
      : { average: 0, count: 0 };

    // Confirmed deals (self-reported by the buyer: «اشتريت؟», «اتفقت مع مين؟», tender awards).
    const [dealsOpen, dealsUsed, dealsServices, tenderBids, asBuyer] = await Promise.all([
      traderId ? this.prisma.marketDeal.count({ where: { market: 'OPEN', traderId, outcome: 'BOUGHT', ...NOT_CANCELLED_DEAL } }) : Promise.resolve(0),
      this.prisma.marketDeal.count({ where: { market: 'USED', sellerUserId: userId, outcome: 'BOUGHT' } }),
      providerId ? this.prisma.serviceDeal.count({ where: { providerId, answer: 'HIRED' } }) : Promise.resolve(0),
      this.prisma.tenderBid.findMany({
        where: { participant: { userId }, tender: { status: 'AWARDED' } },
        select: { id: true, tender: { select: { awardedBidId: true } } },
        take: 5000,
      }),
      this.prisma.marketDeal.count({ where: { userId, outcome: 'BOUGHT' } }),
    ]);
    const dealsTenders = tenderBids.filter((b) => b.tender?.awardedBidId === b.id).length;

    const reports = await this.reportRows(userId, traderId, providerId, listingIds.map((l) => l.id));
    const upheld = reports.filter((r) => isUpheldReport(r)).length;

    const kind: TrustKind = trader
      ? user.role === 'CABIN_MANUFACTURER' || trader.isCabinManufacturer
        ? 'FACTORY'
        : 'TRADER'
      : user.proType && user.proVerifiedAt
        ? user.proType
        : 'INDIVIDUAL';
    const displayName = sellerDisplayName({
      traderName: trader?.companyName,
      proCompanyName: provider?.displayName ?? (user.proVerifiedAt ? user.proCompanyName : null),
      name: user.name,
    });
    const business = !!trader?.isVerified;
    const professional = user.proType && user.proVerifiedAt ? user.proType : null;
    const dealsTotal = dealsOpen + dealsUsed + dealsServices + dealsTenders;

    return {
      userId: user.id,
      displayName,
      kind,
      role: String(user.role),
      isActive: user.isActive,
      memberSince: user.createdAt,
      verifications: { phone: !!user.loginPhoneVerifiedAt, business, professional, pendingApplication: pendingApps > 0 },
      ratings: {
        overall,
        openMarket: open,
        services,
        used,
        tenders: { count: tenderReviews },
        notCounted: notCounted(openRows) + notCounted(serviceRows) + usedRows.filter((r) => !r.isPublic || !!r.excludedReason).length,
      },
      deals: { total: dealsTotal, openMarket: dealsOpen, services: dealsServices, used: dealsUsed, tenders: dealsTenders, asBuyer },
      reports: { upheld, open: reports.filter((r) => r.status === 'OPEN').length, total: reports.length, items: reports.slice(0, 50) },
      moderation: {
        usedMuted: sellerMuted(usedSeller, now),
        servicesMuted: mutedNow(provider, now),
        servicesHidden: !!provider?.hiddenAt,
        openMarketMuted: mutedNow(user.traderProfile ? { mutedAt: user.traderProfile.marketMutedAt, mutedUntil: user.traderProfile.marketMutedUntil } : null, now),
        customerTrustStatus: String(user.trustStatus),
        failedDeliveries: user.failedDeliveries,
        tenderCustomerRating,
      },
      badges: trustBadges({ verified: business || !!professional, deals: dealsTotal, rating: overall }),
    };
  }

  /** Reports against the user in the three markets (newest first). */
  private async reportRows(userId: string, traderId: string | null, providerId: string | null, listingIds: string[]): Promise<TrustReportRow[]> {
    const marketOr: object[] = [{ targetUserId: userId }];
    if (traderId) marketOr.push({ traderId });
    const serviceOr: object[] = [{ targetUserId: userId }];
    if (providerId) serviceOr.push({ providerId });
    const usedOr: object[] = [{ sellerUserId: userId }];
    if (listingIds.length) usedOr.push({ listingId: { in: listingIds } });
    const [m, s, u] = await Promise.all([
      this.prisma.marketReport.findMany({ where: { OR: marketOr }, orderBy: { createdAt: 'desc' }, take: REPORT_CAP }),
      this.prisma.serviceReport.findMany({ where: { OR: serviceOr }, orderBy: { createdAt: 'desc' }, take: REPORT_CAP }),
      this.prisma.usedReport.findMany({ where: { OR: usedOr }, orderBy: { createdAt: 'desc' }, take: REPORT_CAP }),
    ]);
    const row = (source: TrustReportRow['source']) => (r: { id: string; reason: unknown; note: string | null; status: unknown; action: unknown; reporterUserId: string; createdAt: Date }): TrustReportRow => ({
      id: r.id,
      source,
      reason: String(r.reason),
      note: r.note,
      status: String(r.status),
      action: r.action ? String(r.action) : null,
      reporterUserId: r.reporterUserId,
      createdAt: r.createdAt,
    });
    return [...m.map(row('OPEN_MARKET')), ...s.map(row('SERVICES')), ...u.map(row('USED'))].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
