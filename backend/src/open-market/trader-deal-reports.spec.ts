import { MarketDealsService } from './market-deals.service';
import { traderDealReportsFor, traderReportOf } from './trader-deal-reports';

/**
 * GET /admin/market/deals (and GET /admin/deals MARKET rows): the trader's own
 * «هل تمت الصفقة؟» answer beside the customer's, as `traderReport`, read for
 * the whole page in one query.
 */

const AT = new Date('2026-12-06T09:00:00Z');
const offers = [
  { requestId: 'r1', traderId: 't1', currency: 'EGP', reveals: [{ traderOutcome: 'SOLD', traderAmount: '1200.000', traderReportedAt: AT }] },
  { requestId: 'r2', traderId: 't2', currency: 'SAR', reveals: [{ traderOutcome: 'NOT_SOLD', traderAmount: null, traderReportedAt: AT }] },
];

describe('traderDealReportsFor', () => {
  it('one query for every (request, trader) pair, keyed by the pair', async () => {
    const db = { partOffer: { findMany: jest.fn(async (..._a: any[]) => offers) } };
    const map = await traderDealReportsFor(db, [
      { requestId: 'r1', traderId: 't1' },
      { requestId: 'r2', traderId: 't2' },
      { requestId: 'r3', traderId: null },
      { requestId: null, traderId: 't9' },
    ]);
    expect(db.partOffer.findMany).toHaveBeenCalledTimes(1);
    const args = db.partOffer.findMany.mock.calls[0][0];
    expect(args.where.requestId).toEqual({ in: ['r1', 'r2'] });
    expect(args.where.traderId).toEqual({ in: ['t1', 't2'] });
    expect(args.select.reveals).toMatchObject({ orderBy: { createdAt: 'asc' }, take: 1 });
    expect(traderReportOf(map, { requestId: 'r1', traderId: 't1' })).toEqual({ outcome: 'SOLD', amount: 1200, currency: 'EGP', reportedAt: AT });
    expect(traderReportOf(map, { requestId: 'r2', traderId: 't2' })).toEqual({ outcome: 'NOT_SOLD', amount: null, currency: 'SAR', reportedAt: AT });
    // Cross pairs the IN filter may return never leak onto another row.
    expect(traderReportOf(map, { requestId: 'r1', traderId: 't2' })).toBeNull();
    expect(traderReportOf(map, { requestId: 'r3', traderId: null })).toBeNull();
  });

  it('no pairs: no query', async () => {
    const db = { partOffer: { findMany: jest.fn(async (..._a: any[]) => []) } };
    expect((await traderDealReportsFor(db, [{ requestId: null, traderId: null }])).size).toBe(0);
    expect(db.partOffer.findMany).not.toHaveBeenCalled();
  });
});

describe('MarketDealsService.adminList: traderReport beside the customer answer', () => {
  it('OPEN rows get the named trader report or null; USED rows null; one report query', async () => {
    const rows = [
      { id: 'd1', market: 'OPEN', requestId: 'r1', traderId: 't1', listingId: null, outcome: 'BOUGHT', amount: '1250.000', currency: 'EGP', answeredAt: AT },
      { id: 'd2', market: 'OPEN', requestId: 'r4', traderId: null, listingId: null, outcome: 'GAVE_UP', amount: null, currency: null, answeredAt: AT },
      { id: 'd3', market: 'USED', requestId: null, traderId: null, listingId: 'l1', outcome: 'BOUGHT', amount: null, currency: null, answeredAt: AT },
    ];
    const prisma: any = {
      marketDeal: { findMany: jest.fn(async (..._a: any[]) => rows), count: jest.fn(async (..._a: any[]) => 3) },
      partRequest: { findMany: jest.fn(async (..._a: any[]) => [{ id: 'r1', reference: 'PR-1', title: 'باب' }]) },
      traderProfile: { findMany: jest.fn(async (..._a: any[]) => [{ id: 't1', companyName: 'مورد' }]) },
      usedListing: { findMany: jest.fn(async (..._a: any[]) => []) },
      partOffer: { findMany: jest.fn(async (..._a: any[]) => offers) },
    };
    const out: any = await new MarketDealsService(prisma).adminList({});
    expect(out.items.map((i: any) => i.traderReport)).toEqual([
      { outcome: 'SOLD', amount: 1200, currency: 'EGP', reportedAt: AT },
      null,
      null,
    ]);
    // The customer answer is unchanged beside it.
    expect(out.items[0]).toMatchObject({ outcome: 'BOUGHT', amount: 1250, trader: { id: 't1', companyName: 'مورد' } });
    expect(prisma.partOffer.findMany).toHaveBeenCalledTimes(1);
  });
});
