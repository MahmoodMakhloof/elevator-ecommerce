import { marketOfferGate, marketSubscriptionAmount, marketUsage, parseMarketSettings, rankOffers } from './market-phase';

const now = new Date('2026-12-15T12:00:00Z');

describe('parseMarketSettings', () => {
  it('defaults to OPEN, 20 free offers, 6 h rescue', () => {
    expect(parseMarketSettings({})).toEqual({ phase: 'OPEN', freeOffersPerMonth: 20, subscriptionPrices: {}, rescueHours: 6 });
  });
  it('reads values and drops garbage', () => {
    const s = parseMarketSettings({
      'market.phase': 'quota',
      'market.freeOffersPerMonth': '7',
      'market.subscriptionPrices': '{"eg": 500, "SA": -1, "x": 3}',
      'market.rescueHours': 'abc',
    });
    expect(s).toEqual({ phase: 'QUOTA', freeOffersPerMonth: 7, subscriptionPrices: { EG: 500 }, rescueHours: 6 });
    expect(parseMarketSettings({ 'market.phase': 'BOOKING' }).phase).toBe('OPEN');
  });
});

describe('marketOfferGate', () => {
  it('OPEN never limits', () => {
    expect(marketOfferGate({ phase: 'OPEN', tier: 'FREE', usedThisMonth: 999, freeOffersPerMonth: 1, now })).toMatchObject({ allowed: true, remaining: null });
  });
  it('QUOTA and SUBSCRIPTION limit free traders, not subscribers', () => {
    expect(marketOfferGate({ phase: 'QUOTA', tier: 'FREE', usedThisMonth: 19, freeOffersPerMonth: 20, now })).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = marketOfferGate({ phase: 'SUBSCRIPTION', tier: 'FREE', usedThisMonth: 20, freeOffersPerMonth: 20, now });
    expect(blocked).toMatchObject({ allowed: false, reason: 'QUOTA_EXCEEDED', limit: 20 });
    expect((blocked as any).resetsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(marketOfferGate({ phase: 'QUOTA', tier: 'SUBSCRIBED', usedThisMonth: 500, freeOffersPerMonth: 20, now }).allowed).toBe(true);
  });
});

describe('marketUsage', () => {
  it('shows the meter only outside OPEN', () => {
    expect(marketUsage({ phase: 'OPEN', tier: 'FREE', usedThisMonth: 3, freeOffersPerMonth: 20, now }).show).toBe(false);
    expect(marketUsage({ phase: 'QUOTA', tier: 'FREE', usedThisMonth: 7, freeOffersPerMonth: 20, now })).toMatchObject({ show: true, used: 7, limit: 20, remaining: 13 });
  });
});

describe('rankOffers', () => {
  const offers = [{ traderId: 'a' }, { traderId: 'b' }, { traderId: 'c' }];
  it('moves subscribers first only in SUBSCRIPTION (stable)', () => {
    expect(rankOffers(offers, 'SUBSCRIPTION', new Set(['c', 'b'])).map((o) => o.traderId)).toEqual(['b', 'c', 'a']);
    expect(rankOffers(offers, 'QUOTA', new Set(['c'])).map((o) => o.traderId)).toEqual(['a', 'b', 'c']);
  });
  it('subscription amount', () => {
    expect(marketSubscriptionAmount({ subscriptionPrices: { EG: 499.5 } }, 'eg', 3)).toBe(1498.5);
    expect(marketSubscriptionAmount({ subscriptionPrices: {} }, 'SA', 1)).toBeNull();
  });
});
