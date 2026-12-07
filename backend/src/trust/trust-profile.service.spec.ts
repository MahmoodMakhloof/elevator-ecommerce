import { NotFoundException } from '@nestjs/common';
import { TrustProfileService } from './trust-profile.service';
import { combineRatings, isUpheldReport, toPublic, trustBadges } from './trust-policy';

const NOW = new Date('2026-12-15T10:00:00Z');
const OLD = new Date('2026-01-01T00:00:00Z');
const rev = (userId: string, rating: number, extra: Record<string, unknown> = {}) => ({ userId, rating, createdAt: OLD, isPublic: true, excludedReason: null, ...extra });

function makePrisma(over: Record<string, unknown> = {}) {
  const user = {
    id: 'u1',
    name: 'Ahmed Ali Hassan',
    role: 'TRADER',
    isActive: true,
    anonymizedAt: null,
    createdAt: OLD,
    proType: null,
    proCompanyName: null,
    proVerifiedAt: null,
    loginPhoneVerifiedAt: OLD,
    trustStatus: 'NORMAL',
    failedDeliveries: 0,
    traderProfile: { id: 't1', companyName: 'Nile Lifts', isVerified: true, isActive: true, isCabinManufacturer: false, marketMutedAt: null, marketMutedUntil: null },
    serviceProviderProfile: null,
  };
  const m = (rows: unknown = []) => ({ findMany: jest.fn().mockResolvedValue(rows), count: jest.fn().mockResolvedValue(0), findUnique: jest.fn().mockResolvedValue(null) });
  return {
    user: { findUnique: jest.fn().mockResolvedValue(user) },
    review: m(),
    serviceProviderReview: m(),
    usedSellerReview: m(),
    tenderReview: m(),
    tenderCustomerReview: m(),
    usedSeller: m(),
    usedListing: m(),
    customerVerification: m(),
    marketDeal: m(),
    serviceDeal: m(),
    tenderBid: m(),
    marketReport: m(),
    serviceReport: m(),
    usedReport: m(),
    ...over,
  } as any;
}

describe('combineRatings / isUpheldReport / badges', () => {
  it('weights by count and handles empty', () => {
    expect(combineRatings([])).toEqual({ average: 0, count: 0 });
    expect(combineRatings([{ average: 5, count: 1 }, { average: 4, count: 3 }])).toEqual({ average: 4.25, count: 4 });
  });
  it('only resolved reports with a real action are upheld', () => {
    expect(isUpheldReport({ status: 'OPEN', action: null })).toBe(false);
    expect(isUpheldReport({ status: 'DISMISSED', action: null })).toBe(false);
    expect(isUpheldReport({ status: 'RESOLVED', action: 'NONE' })).toBe(false);
    expect(isUpheldReport({ status: 'RESOLVED', action: 'MUTE_TRADER' })).toBe(true);
  });
  it('badges', () => {
    expect(trustBadges({ verified: false, deals: 2, rating: { average: 5, count: 4 } })).toEqual([]);
    expect(trustBadges({ verified: true, deals: 3, rating: { average: 4.6, count: 5 } })).toEqual(['VERIFIED', 'CONFIRMED_DEALS', 'TOP_RATED']);
  });
});

describe('TrustProfileService', () => {
  it('empty profile: zeros, no badges, no reports', async () => {
    const p = makePrisma({ user: { findUnique: jest.fn().mockResolvedValue({ ...(makePrisma().user.findUnique as any).mock, id: 'u2' }) } });
    p.user.findUnique = jest.fn().mockResolvedValue({
      id: 'u2', name: 'Sara Mohamed', role: 'CUSTOMER', isActive: true, anonymizedAt: null, createdAt: OLD, proType: null, proCompanyName: null, proVerifiedAt: null,
      loginPhoneVerifiedAt: null, trustStatus: 'NORMAL', failedDeliveries: 0, traderProfile: null, serviceProviderProfile: null,
    });
    const svc = new TrustProfileService(p);
    const pub = await svc.publicProfile('u2', NOW);
    expect(pub.displayName).toBe('Sara');
    expect(pub.kind).toBe('INDIVIDUAL');
    expect(pub.ratings.overall).toEqual({ average: 0, count: 0 });
    expect(pub.deals).toEqual({ total: 0, openMarket: 0, services: 0, used: 0, tenders: 0 });
    expect(pub.reports.count).toBe(0);
    expect(pub.badges).toEqual([]);
    expect(pub.verifications).toEqual({ phone: false, business: false, professional: null });
    // no trader / provider: those queries never ran
    expect(p.review.findMany).not.toHaveBeenCalled();
    expect(p.serviceProviderReview.findMany).not.toHaveBeenCalled();
  });

  it('aggregates each source: ratings, deals, reports', async () => {
    const p = makePrisma();
    p.user.findUnique.mockResolvedValue({
      ...(await makePrisma().user.findUnique()),
      serviceProviderProfile: { id: 'p1', displayName: 'Nile Lifts', mutedAt: null, mutedUntil: null, hiddenAt: null },
    });
    p.review.findMany.mockResolvedValue([rev('c1', 5), rev('c2', 4), rev('c3', 1, { excludedReason: 'NEW_ACCOUNT' }), rev('c4', 1, { isPublic: false })]);
    p.serviceProviderReview.findMany.mockResolvedValue([rev('c1', 4)]);
    p.usedSellerReview.findMany.mockResolvedValue([{ buyerUserId: 'b1', rating: 3, createdAt: OLD, isPublic: true, excludedReason: null }]);
    p.tenderReview.count.mockResolvedValue(2);
    p.marketDeal.count.mockImplementation(({ where }: any) => Promise.resolve(where.market === 'OPEN' ? 4 : where.market === 'USED' ? 2 : 7));
    p.serviceDeal.count.mockResolvedValue(3);
    p.tenderBid.findMany.mockResolvedValue([
      { id: 'b1', tender: { awardedBidId: 'b1' } },
      { id: 'b2', tender: { awardedBidId: 'other' } },
    ]);
    p.marketReport.findMany.mockResolvedValue([
      { id: 'r1', reason: 'FRAUD', note: 'secret', status: 'RESOLVED', action: 'MUTE_TRADER', reporterUserId: 'x', createdAt: OLD },
      { id: 'r2', reason: 'SPAM', note: null, status: 'OPEN', action: null, reporterUserId: 'y', createdAt: OLD },
    ]);
    p.usedReport.findMany.mockResolvedValue([{ id: 'r3', reason: 'SPAM', note: null, status: 'DISMISSED', action: null, reporterUserId: 'z', createdAt: OLD }]);

    const full = await new TrustProfileService(p).adminProfile('u1', NOW);
    expect(full.ratings.openMarket).toEqual({ average: 4.5, count: 2 });
    expect(full.ratings.services).toEqual({ average: 4, count: 1 });
    expect(full.ratings.used).toEqual({ average: 3, count: 1 });
    expect(full.ratings.overall).toEqual({ average: 4, count: 4 });
    expect(full.ratings.tenders.count).toBe(2);
    expect(full.ratings.notCounted).toBe(2);
    expect(full.deals).toMatchObject({ openMarket: 4, used: 2, services: 3, tenders: 1, total: 10, asBuyer: 7 });
    expect(full.reports).toMatchObject({ upheld: 1, open: 1, total: 3 });
    expect(full.reports.items.find((r) => r.id === 'r1')?.note).toBe('secret');
    expect(full.verifications.business).toBe(true);
    expect(full.kind).toBe('TRADER');
    expect(full.displayName).toBe('Nile Lifts');
    // store reviews never read: the query is pinned to market rows
    expect(p.review.findMany.mock.calls[0][0].where).toMatchObject({ traderId: 't1', orderId: null, itemId: null });
  });

  it('public view hides reporter ids, notes, open reports, moderation and buyer history', async () => {
    const p = makePrisma();
    p.marketReport.findMany.mockResolvedValue([
      { id: 'r1', reason: 'FRAUD', note: 'secret note', status: 'RESOLVED', action: 'MUTE_TRADER', reporterUserId: 'reporter-id', createdAt: OLD },
      { id: 'r2', reason: 'SPAM', note: null, status: 'OPEN', action: null, reporterUserId: 'reporter-2', createdAt: OLD },
    ]);
    p.marketDeal.count.mockResolvedValue(5);
    const pub = await new TrustProfileService(p).publicProfile('u1', NOW);
    const json = JSON.stringify(pub);
    expect(pub.reports).toEqual({ count: 1 });
    for (const secret of ['secret note', 'reporter-id', 'reporter-2', 'asBuyer', 'failedDeliveries', 'moderation', 'notCounted', 'tenderCustomerRating', 'loginPhone', 'email', 'items', '@']) {
      expect(json).not.toContain(secret);
    }
  });

  it('public view drops a market the user is muted in', async () => {
    const p = makePrisma();
    p.review.findMany.mockResolvedValue([rev('c1', 5)]);
    p.usedSellerReview.findMany.mockResolvedValue([{ buyerUserId: 'b1', rating: 1, createdAt: OLD, isPublic: true, excludedReason: null }]);
    p.usedSeller.findUnique.mockResolvedValue({ mutedAt: OLD, mutedUntil: null });
    p.marketDeal.count.mockResolvedValue(2);
    const svc = new TrustProfileService(p);
    const pub = await svc.publicProfile('u1', NOW);
    expect(pub.ratings.used).toEqual({ average: 0, count: 0 });
    expect(pub.ratings.overall).toEqual({ average: 5, count: 1 });
    expect(pub.deals.used).toBe(0);
    expect((await svc.adminProfile('u1', NOW)).ratings.used.count).toBe(1);
  });

  it('404 for unknown, anonymised and disabled accounts (public)', async () => {
    const p = makePrisma();
    p.user.findUnique.mockResolvedValueOnce(null);
    await expect(new TrustProfileService(p).publicProfile('x')).rejects.toBeInstanceOf(NotFoundException);
    const base = await makePrisma().user.findUnique();
    p.user.findUnique.mockResolvedValueOnce({ ...base, anonymizedAt: OLD });
    await expect(new TrustProfileService(p).publicProfile('x')).rejects.toBeInstanceOf(NotFoundException);
    p.user.findUnique.mockResolvedValueOnce({ ...base, isActive: false });
    await expect(new TrustProfileService(p).publicProfile('x')).rejects.toBeInstanceOf(NotFoundException);
    p.user.findUnique.mockResolvedValueOnce({ ...base, isActive: false });
    await expect(new TrustProfileService(p).adminProfile('x')).resolves.toMatchObject({ isActive: false });
  });

  it('toPublic recomputes deal total from visible markets', () => {
    const pub = toPublic({
      userId: 'u', displayName: 'n', kind: 'TRADER', role: 'TRADER', isActive: true, memberSince: OLD,
      verifications: { phone: false, business: false, professional: null, pendingApplication: false },
      ratings: { overall: { average: 0, count: 0 }, openMarket: { average: 0, count: 0 }, services: { average: 0, count: 0 }, used: { average: 0, count: 0 }, tenders: { count: 0 }, notCounted: 0 },
      deals: { total: 9, openMarket: 3, services: 2, used: 4, tenders: 0, asBuyer: 0 },
      reports: { upheld: 0, open: 2, total: 2, items: [] },
      moderation: { usedMuted: true, servicesMuted: false, servicesHidden: true, openMarketMuted: false, customerTrustStatus: 'NORMAL', failedDeliveries: 0, tenderCustomerRating: { average: 0, count: 0 } },
      badges: [],
    });
    expect(pub.deals).toEqual({ openMarket: 3, services: 0, used: 0, tenders: 0, total: 3 });
  });
});

describe('GET /trust/:userId privacy (security audit 2026-12-07)', () => {
  it('a store-only supplier (no open-market offer) stays anonymous: 404', async () => {
    const prisma = makePrisma({ partOffer: { count: jest.fn().mockResolvedValue(0) } });
    await expect(new TrustProfileService(prisma).publicProfileForUser('u1', NOW)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a trader that sent open-market offers resolves (named as in its offers)', async () => {
    const prisma = makePrisma({ partOffer: { count: jest.fn().mockResolvedValue(3) } });
    const p = await new TrustProfileService(prisma).publicProfileForUser('u1', NOW);
    expect(p.displayName).toBe('Nile Lifts');
  });

  it("never shows a plain customer's name", async () => {
    const prisma = makePrisma({ partOffer: { count: jest.fn().mockResolvedValue(0) } });
    const customer = { id: 'c1', name: 'Mona Salem', role: 'CUSTOMER', isActive: true, anonymizedAt: null, createdAt: OLD, proType: null, proCompanyName: null, proVerifiedAt: null, loginPhoneVerifiedAt: OLD, trustStatus: 'NORMAL', failedDeliveries: 0, traderProfile: null, serviceProviderProfile: null };
    prisma.user.findUnique.mockResolvedValue(customer);
    const p = await new TrustProfileService(prisma).publicProfileForUser('c1', NOW);
    expect(p.displayName).toBe('—');
    expect(JSON.stringify(p)).not.toContain('Mona');
  });

  it('a used-market seller keeps the first name already shown on their listings', async () => {
    const prisma = makePrisma({ partOffer: { count: jest.fn().mockResolvedValue(0) } });
    prisma.usedListing.count.mockResolvedValue(2);
    prisma.user.findUnique.mockResolvedValue({ id: 'c1', name: 'Mona Salem', role: 'CUSTOMER', isActive: true, anonymizedAt: null, createdAt: OLD, proType: null, proCompanyName: null, proVerifiedAt: null, loginPhoneVerifiedAt: OLD, trustStatus: 'NORMAL', failedDeliveries: 0, traderProfile: null, serviceProviderProfile: null });
    const p = await new TrustProfileService(prisma).publicProfileForUser('c1', NOW);
    expect(p.displayName).toBe('Mona');
  });
});
