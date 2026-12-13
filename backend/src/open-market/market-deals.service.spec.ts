import { MarketDealsService } from './market-deals.service';

/**
 * «اشتريت؟ من مين؟ بكام؟» for every ended request (year-1 data), even when the
 * customer never revealed a trader's contact.
 */
describe('MarketDealsService — ended requests without a reveal', () => {
  let prisma: any;
  let svc: MarketDealsService;
  const now = new Date('2026-12-07T12:00:00Z');

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ locale: 'ar' }) },
      partRequest: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      marketDeal: {
        upsert: jest.fn().mockImplementation(({ create }: any) => Promise.resolve({ id: 'd1', ...create })),
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
      },
      notification: { create: jest.fn().mockResolvedValue({ id: 'n1' }) },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
      country: { findMany: jest.fn().mockResolvedValue([]) },
      geoCountry: { findMany: jest.fn().mockResolvedValue([]) },
    };
    prisma.$transaction = jest.fn().mockImplementation((fn: any) => fn(prisma));
    svc = new MarketDealsService(prisma);
  });

  const request = (offers: Array<{ id: string; traderId: string }>, status = 'CLOSED') => ({
    id: 'r1',
    status,
    countryCode: 'EG',
    country: { currency: 'EGP', currencyDecimals: 2 },
    offers,
  });

  it('accepts «bought elsewhere» with a seller name and an amount without a reveal', async () => {
    prisma.partRequest.findFirst.mockResolvedValue(request([]));

    const deal = await svc.answerRequest('u1', 'r1', { outcome: 'BOUGHT_ELSEWHERE', amount: 1200, sellerName: 'محل النور' }, now);

    expect(prisma.marketDeal.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ outcome: 'BOUGHT_ELSEWHERE', sellerName: 'محل النور', amount: 1200, currency: 'EGP', traderId: null }),
      }),
    );
    expect(deal.amount).toBe(1200);
  });

  it('refuses «bought on Montra» when nobody was revealed', async () => {
    prisma.partRequest.findFirst.mockResolvedValue(request([]));

    await expect(svc.answerRequest('u1', 'r1', { outcome: 'BOUGHT' }, now)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'DEAL_NO_REVEAL_OUTCOME' }),
    });
  });

  it('still refuses a cancelled request', async () => {
    prisma.partRequest.findFirst.mockResolvedValue(request([], 'CANCELLED'));

    await expect(svc.answerRequest('u1', 'r1', { outcome: 'GAVE_UP' }, now)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'DEAL_NO_REVEAL' }),
    });
  });

  it('asks an ended request without a reveal once, with the montra_deal_check fallback', async () => {
    prisma.partRequest.findMany.mockResolvedValue([
      {
        id: 'r1',
        userId: 'u1',
        reference: 'PR-1',
        title: 'كارت كنترول',
        lineCount: 1,
        status: 'CLOSED',
        expiresAt: new Date('2026-12-09T00:00:00Z'),
        closedAt: new Date('2026-12-07T10:00:00Z'),
        dealAskCount: 0,
        dealAskedAt: null,
        offersCount: 2,
        user: { locale: 'ar' },
        offers: [{ reveals: [] }, { reveals: [] }],
      },
    ]);

    const sent = await svc.promptRequests(now);

    expect(sent).toBe(1);
    const data = prisma.notification.create.mock.calls[0][0].data;
    expect(data.title).toBe('هل حصلت على القطعة؟');
    expect(data.metadata.noReveal).toBe(true);
    expect(data.metadata.whatsappFallback).toEqual(expect.objectContaining({ template: 'montra_deal_check', button: 'r1' }));
  });
});

describe('MarketDealsService — the trader’s deals list never shows Montra’s sell price', () => {
  it('shows the price the trader quoted on a Montra deal, the customer amount otherwise, and skips cancelled Montra deals', async () => {
    const prisma: any = {
      marketDeal: {
        findMany: jest.fn().mockResolvedValue([
          { requestId: 'r1', source: 'CONCIERGE', amount: 1100, sellAmount: 1100, costAmount: 1000, marginAmount: 100, currency: 'EGP', answeredAt: new Date() },
          { requestId: 'r2', source: 'PROMPT', amount: 900, costAmount: null, currency: 'EGP', answeredAt: new Date() },
        ]),
        count: jest.fn().mockResolvedValue(2),
      },
      partRequest: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new MarketDealsService(prisma);
    const out: any = await svc.traderDeals('t1', {});
    expect(out.items.map((i: any) => i.amount)).toEqual([1000, 900]);
    expect(JSON.stringify(out)).not.toMatch(/1100|margin|sellAmount|costAmount/);
    const where = prisma.marketDeal.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ traderId: 't1', outcome: 'BOUGHT' });
    expect(JSON.stringify(where)).toContain('CANCELLED');
  });
});
