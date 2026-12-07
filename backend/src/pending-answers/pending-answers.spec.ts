import { countByType, mergePendingAnswers } from './pending-answers';
import { PendingAnswersService } from './pending-answers.service';

describe('mergePendingAnswers', () => {
  it('sorts newest first, drops duplicates and caps the list', () => {
    const a = { type: 'MARKET_DEAL' as const, id: 'r1', title: 'a', link: '/a', dueAt: '2026-12-01T00:00:00.000Z' };
    const b = { type: 'RATE_TRADER' as const, id: 'o1', title: 'b', link: '/b', dueAt: '2026-12-03T00:00:00.000Z' };
    const out = mergePendingAnswers([[a, a], [b]]);
    expect(out.map((x) => x.id)).toEqual(['o1', 'r1']);
    expect(mergePendingAnswers([[a], [b]], 1)).toHaveLength(1);
    expect(countByType(out).MARKET_DEAL).toBe(1);
    expect(countByType(out).RATE_TENDER).toBe(0);
  });
});

describe('PendingAnswersService', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  let prisma: any;
  beforeEach(() => {
    const empty = () => ({ findMany: jest.fn().mockResolvedValue([]) });
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ locale: 'ar' }) },
      partRequest: empty(),
      marketDeal: empty(),
      serviceDeal: empty(),
      serviceJob: empty(),
      serviceProviderProfile: empty(),
      usedContactReveal: empty(),
      usedListing: empty(),
      partOfferContactReveal: empty(),
      serviceContactReveal: empty(),
      tender: empty(),
    };
  });

  it('aggregates every kind of question in one shape', async () => {
    prisma.partRequest.findMany.mockResolvedValue([
      {
        id: 'r1', title: 'كارت', lineCount: 1, status: 'CLOSED', expiresAt: new Date('2026-12-10'), closedAt: new Date('2026-12-05'),
        dealAskCount: 1, dealAskedAt: new Date('2026-12-05T10:00:00Z'), offers: [{ reveals: [{ createdAt: new Date('2026-12-02') }] }],
      },
    ]);
    prisma.serviceDeal.findMany.mockResolvedValue([{ id: 'd1', jobId: 'j1', revealId: null, providerId: null, askedAt: new Date('2026-12-04') }]);
    prisma.serviceJob.findMany.mockResolvedValue([{ id: 'j1', title: 'صيانة', hiddenAt: null }]);
    prisma.usedContactReveal.findMany.mockResolvedValue([{ id: 'u1', listingId: 'l1', dealAskedAt: new Date('2026-12-03') }]);
    prisma.usedListing.findMany.mockResolvedValue([{ id: 'l1', title: 'ماكينة' }]);
    prisma.partOfferContactReveal.findMany.mockResolvedValue([{ offerId: 'o1', reviewRequestedAt: new Date('2026-12-06'), offer: { requestId: 'r1', trader: { companyName: 'النور' } } }]);
    prisma.serviceContactReveal.findMany.mockResolvedValue([{ id: 'sr1', jobId: 'j1', providerId: 'p1', reviewRequestedAt: new Date('2026-12-01'), provider: { displayName: 'فني', hiddenAt: null } }]);
    prisma.tender.findMany.mockResolvedValue([{ id: 't1', title: 'مناقصة', rateRequestedAt: new Date('2026-11-30') }]);

    const res = await new PendingAnswersService(prisma).forUser('user-1', now);

    expect(res.items.map((i: any) => i.type)).toEqual(['RATE_TRADER', 'MARKET_DEAL', 'JOB_DEAL', 'USED_DEAL', 'RATE_PROVIDER', 'RATE_TENDER']);
    expect(res.items[1]).toEqual(expect.objectContaining({ id: 'r1', link: '/market/requests/r1#deal', dueAt: '2026-12-05T10:00:00.000Z' }));
    expect(res.counts.USED_DEAL).toBe(1);
  });

  it('leaves out a request already answered for good', async () => {
    prisma.partRequest.findMany.mockResolvedValue([
      { id: 'r1', title: 'x', lineCount: 1, status: 'CLOSED', expiresAt: new Date('2026-12-10'), closedAt: new Date('2026-12-05'), dealAskCount: 1, dealAskedAt: new Date('2026-12-05'), offers: [{ reveals: [{ createdAt: new Date('2026-12-02') }] }] },
    ]);
    prisma.marketDeal.findMany.mockResolvedValue([{ requestId: 'r1', outcome: 'BOUGHT' }]);
    const res = await new PendingAnswersService(prisma).forUser('user-1', now);
    expect(res.items).toHaveLength(0);
  });
});
