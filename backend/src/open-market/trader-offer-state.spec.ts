import { OpenMarketService } from './open-market.service';
import { traderDealReport } from './market-deals';

/**
 * Trader request detail and list expose the same offer state:
 *  - `myOffer.contacted`: the customer revealed this trader's contact;
 *  - `myOffer.dealReport`: the trader's own «هل تمت الصفقة؟» answer
 *    (POST /trader/market/offers/:offerId/deal), so the apps show «تم الإبلاغ».
 */

const svc = (prisma: any) => new OpenMarketService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);
const NOW = new Date('2026-12-07T12:00:00Z');
const REPORTED = new Date('2026-12-06T10:00:00Z');
const USER = { proType: null, proVerifiedAt: null, proCompanyName: null, _count: { partRequests: 3 } };
const PLACE = { city: 'Cairo', region: null, country: { nameAr: 'مصر', nameEn: 'Egypt' } };

const offer = (reveals: any[]) => ({
  id: 'of1',
  requestId: 'r1',
  traderId: 't1',
  minPrice: 1500,
  currency: 'EGP',
  status: 'ACTIVE',
  options: [{ label: 'أصلي', price: 1500 }],
  lineItems: null,
  attachment: null,
  priceHistory: null,
  priceUpdatedAt: null,
  createdAt: NOW,
  _count: { reveals: reveals.length },
  reveals: reveals.slice(0, 1),
});

describe('traderDealReport (pure)', () => {
  it('maps the stored answer; null until reported', () => {
    expect(traderDealReport({ traderOutcome: 'SOLD', traderAmount: '1450.000', traderReportedAt: REPORTED }, 'EGP')).toEqual({
      outcome: 'SOLD', amount: 1450, currency: 'EGP', reportedAt: REPORTED,
    });
    expect(traderDealReport({ traderOutcome: 'NOT_SOLD', traderAmount: '9', traderReportedAt: REPORTED }, 'EGP')).toEqual({
      outcome: 'NOT_SOLD', amount: null, currency: 'EGP', reportedAt: REPORTED,
    });
    expect(traderDealReport({ traderOutcome: 'SOLD', traderAmount: null, traderReportedAt: REPORTED }, 'SAR')?.amount).toBeNull();
    expect(traderDealReport({ traderOutcome: null, traderAmount: null, traderReportedAt: null }, 'EGP')).toBeNull();
    expect(traderDealReport({ traderOutcome: 'WHATEVER', traderReportedAt: REPORTED }, 'EGP')).toBeNull();
    expect(traderDealReport(undefined, 'EGP')).toBeNull();
  });
});

describe('trader request detail: contacted + dealReport', () => {
  function setup(reveals: any[], offers?: any[]) {
    const prisma: any = {
      partRequestDispatch: {
        findUnique: jest.fn(async () => ({ seenAt: NOW })),
        update: jest.fn(async () => ({})),
      },
      partRequest: {
        findUnique: jest.fn(async (args: any) => {
          if (args?.select?.hiddenAt) return { hiddenAt: null };
          return {
            id: 'r1', reference: 'PR-1', title: 'باب', description: null, images: [], voiceNoteUrl: null, brand: null, specs: null,
            quantity: 1, categoryId: 'c1', lines: null, lineCount: 1, attachments: null, ...PLACE, user: USER, status: 'OPEN',
            offersCount: 1, expiresAt: new Date(NOW.getTime() + 86_400_000), editedAt: null, createdAt: NOW, category: null,
            offers: offers ?? [offer(reveals)],
          };
        }),
      },
      traderProfile: { findUnique: jest.fn(async () => ({ user: { locale: 'ar' } })) },
    };
    return { prisma, run: () => svc(prisma).traderGetRequest('t1', 'r1', NOW) };
  }

  it('reads the reveal count and the earliest reveal (where the trader answer is stored)', async () => {
    const { prisma, run } = setup([]);
    await run();
    const offers = prisma.partRequest.findUnique.mock.calls.find((c: any[]) => c[0].select?.offers)[0].select.offers;
    expect(offers.where).toEqual({ traderId: 't1' });
    expect(offers.include._count).toEqual({ select: { reveals: true } });
    expect(offers.include.reveals).toMatchObject({ orderBy: { createdAt: 'asc' }, take: 1 });
  });

  it('not contacted yet: contacted false, no report, no raw reveal fields leak', async () => {
    const out: any = await setup([]).run();
    expect(out.myOffer.contacted).toBe(false);
    expect(out.myOffer.dealReport).toBeNull();
    expect('reveals' in out.myOffer).toBe(false);
    expect('_count' in out.myOffer).toBe(false);
    expect(out.myOffer.id).toBe('of1');
  });

  it('contacted and answered: contacted true with the stored answer', async () => {
    const out: any = await setup([{ traderOutcome: 'SOLD', traderAmount: '1450.000', traderReportedAt: REPORTED }]).run();
    expect(out.myOffer.contacted).toBe(true);
    expect(out.myOffer.dealReport).toEqual({ outcome: 'SOLD', amount: 1450, currency: 'EGP', reportedAt: REPORTED });
  });

  it('contacted, not answered yet: contacted true, dealReport null', async () => {
    const out: any = await setup([{ traderOutcome: null, traderAmount: null, traderReportedAt: null }]).run();
    expect(out.myOffer.contacted).toBe(true);
    expect(out.myOffer.dealReport).toBeNull();
  });

  it('no offer from me: myOffer null', async () => {
    const out: any = await setup([], []).run();
    expect(out.myOffer).toBeNull();
  });
});

describe('trader market list: dealReport on the list item', () => {
  function setup(reveals: any[]) {
    const row = {
      seenAt: NOW,
      declinedAt: null,
      backfill: false,
      request: {
        id: 'r1', reference: 'PR-1', title: 'باب', lineCount: 1, images: [], brand: null, quantity: 1, status: 'OPEN', ...PLACE,
        offersCount: 1, expiresAt: new Date(NOW.getTime() + 86_400_000), createdAt: NOW, user: USER,
        offers: [offer(reveals)],
      },
    };
    const prisma: any = {
      partRequestDispatch: { findMany: jest.fn(async () => [row]), count: jest.fn(async () => 1) },
      marketDeal: { findMany: jest.fn(async () => []) },
      traderProfile: { findUnique: jest.fn(async () => ({ user: { locale: 'ar' } })) },
    };
    return { prisma, run: () => svc(prisma).traderInbox('t1', {} as any, NOW) };
  }

  it('selects the earliest reveal with the trader answer', async () => {
    const { prisma, run } = setup([]);
    await run();
    const sel = prisma.partRequestDispatch.findMany.mock.calls[0][0].select.request.select.offers.select;
    expect(sel._count).toEqual({ select: { reveals: true } });
    expect(sel.reveals).toMatchObject({ orderBy: { createdAt: 'asc' }, take: 1 });
  });

  it('answered NOT_SOLD shows on the item; unanswered is null', async () => {
    const answered: any = await setup([{ traderOutcome: 'NOT_SOLD', traderAmount: null, traderReportedAt: REPORTED }]).run();
    expect(answered.items[0].myOffer.contacted).toBe(true);
    expect(answered.items[0].myOffer.dealReport).toEqual({ outcome: 'NOT_SOLD', amount: null, currency: 'EGP', reportedAt: REPORTED });
    const open: any = await setup([]).run();
    expect(open.items[0].myOffer.contacted).toBe(false);
    expect(open.items[0].myOffer.dealReport).toBeNull();
  });
});
