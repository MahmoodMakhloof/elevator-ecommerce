import { OpenMarketService } from './open-market.service';
import { TRADER_DEAL_ASK_MS } from './market-deals';
import { cabinEta } from '../cabin/cabin-orders.service';
import { soldDetails } from '../used-market/used-sold';
import { DECLINE_REASONS } from './dto/seller-ops.dto';

const svc = (prisma: any) => new OpenMarketService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);
const NOW = new Date('2026-12-07T12:00:00Z');

describe('open market: decline reasons', () => {
  it('stores the optional reason and note; no body keeps the old behaviour', async () => {
    const prisma: any = { partRequestDispatch: { updateMany: jest.fn(async (..._a: any[]) => ({ count: 1 })) } };
    await svc(prisma).declineRequest('t1', 'r1', NOW, { reason: 'OUT_OF_STOCK', note: 'نفد' });
    expect(prisma.partRequestDispatch.updateMany.mock.calls[0][0].data).toEqual({
      declinedAt: NOW, seenAt: NOW, declineReason: 'OUT_OF_STOCK', declineNote: 'نفد',
    });
    await svc(prisma).declineRequest('t1', 'r1', NOW);
    expect(prisma.partRequestDispatch.updateMany.mock.calls[1][0].data).toEqual({ declinedAt: NOW, seenAt: NOW, declineReason: null, declineNote: null });
    expect([...DECLINE_REASONS]).toEqual(['OUT_OF_STOCK', 'NOT_MY_CATEGORY', 'PRICE_UNKNOWN', 'OTHER']);
  });
});

describe('open market: trader deal self-report', () => {
  const reveal = (ageMs: number) => ({
    id: 'rv1',
    createdAt: new Date(NOW.getTime() - ageMs),
    offer: { request: { country: { currency: 'EGP', currencyDecimals: 2 } } },
  });

  it('from 48 h after the reveal: SOLD with an amount is stored on the reveal row', async () => {
    const prisma: any = {
      partOfferContactReveal: { findFirst: jest.fn(async (..._a: any[]) => reveal(TRADER_DEAL_ASK_MS + 1)), update: jest.fn(async (..._a: any[]) => ({})) },
    };
    const out = await svc(prisma).reportTraderDeal('t1', 'o1', { outcome: 'SOLD', amount: 1234.567 }, NOW);
    expect(out).toEqual({ offerId: 'o1', outcome: 'SOLD', amount: 1234.57, currency: 'EGP' });
    expect(prisma.partOfferContactReveal.findFirst.mock.calls[0][0].where).toEqual({ offerId: 'o1', offer: { traderId: 't1' } });
    expect(prisma.partOfferContactReveal.update.mock.calls[0][0].data).toEqual({ traderOutcome: 'SOLD', traderAmount: 1234.57, traderReportedAt: NOW });
  });

  it('NOT_SOLD drops any amount; too soon or never revealed is refused', async () => {
    const prisma: any = {
      partOfferContactReveal: { findFirst: jest.fn(async (..._a: any[]) => reveal(TRADER_DEAL_ASK_MS)), update: jest.fn(async (..._a: any[]) => ({})) },
    };
    expect((await svc(prisma).reportTraderDeal('t1', 'o1', { outcome: 'NOT_SOLD', amount: 50 }, NOW)).amount).toBeNull();
    prisma.partOfferContactReveal.findFirst = jest.fn(async (..._a: any[]) => reveal(TRADER_DEAL_ASK_MS - 60_000));
    await expect(svc(prisma).reportTraderDeal('t1', 'o1', { outcome: 'SOLD' }, NOW)).rejects.toThrow('48 hours');
    prisma.partOfferContactReveal.findFirst = jest.fn(async (..._a: any[]) => null);
    await expect(svc(prisma).reportTraderDeal('t1', 'o1', { outcome: 'SOLD' }, NOW)).rejects.toThrow('No customer contacted you');
  });
});

describe('cabin SHIPPED eta and used sold price helpers', () => {
  it('cabinEta accepts a date up to a year out', () => {
    expect(cabinEta('2026-12-10', NOW)?.toISOString().slice(0, 10)).toBe('2026-12-10');
    expect(cabinEta('nonsense', NOW)).toBeNull();
    expect(cabinEta('2028-01-01', NOW)).toBeNull();
    expect(cabinEta(undefined, NOW)).toBeNull();
  });

  it('used sold price (canonical soldDetails) rounds to the currency; empty is null, non-positive is rejected', () => {
    const price = (v: number | undefined, d?: number) => {
      const r = soldDetails({ soldPrice: v }, [], d);
      return r.ok === false ? r.code : r.soldPrice;
    };
    expect(price(1500.555, 2)).toBe(1500.56);
    expect(price(12.3456, 3)).toBe(12.346);
    expect(price(undefined)).toBeNull();
    expect(price(0)).toBe('PRICE');
  });
});
