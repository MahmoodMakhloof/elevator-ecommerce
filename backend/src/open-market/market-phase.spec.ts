import { DEFAULT_MARKET_SETTINGS, marketOfferGate, marketSubscriptionAmount, marketTimings, marketUsage, parseMarketSettings, rankOffers } from './market-phase';

const now = new Date('2026-12-15T12:00:00Z');

describe('parseMarketSettings', () => {
  it('defaults to OPEN, 20 free offers, 6 h rescue', () => {
    expect(parseMarketSettings({})).toEqual(DEFAULT_MARKET_SETTINGS);
    expect(DEFAULT_MARKET_SETTINGS).toMatchObject({ phase: 'OPEN', freeOffersPerMonth: 20, subscriptionPrices: {}, rescueHours: 6 });
  });
  it('reads values and drops garbage', () => {
    const s = parseMarketSettings({
      'market.phase': 'quota',
      'market.freeOffersPerMonth': '7',
      'market.subscriptionPrices': '{"eg": 500, "SA": -1, "x": 3}',
      'market.rescueHours': 'abc',
    });
    expect(s).toEqual({ ...DEFAULT_MARKET_SETTINGS, phase: 'QUOTA', freeOffersPerMonth: 7, subscriptionPrices: { EG: 500 }, rescueHours: 6 });
    expect(parseMarketSettings({ 'market.phase': 'BOOKING' }).phase).toBe('OPEN');
  });
});

describe('market timings (admin settings replace the old constants)', () => {
  it('defaults keep the behaviour the constants had', () => {
    expect(marketTimings(DEFAULT_MARKET_SETTINGS)).toEqual({
      whatsappFallbackMs: 20 * 60_000,
      traderReminderMs: 3 * 3_600_000,
      customerWhatsappBatchMs: 30 * 60_000,
      staleAlertMs: 2 * 3_600_000,
      requestTtlMs: 72 * 3_600_000,
      reviewRequestDelayMs: 72 * 3_600_000,
      traderDealAskMs: 48 * 3_600_000,
      widenAfterMs: 60 * 60_000,
      priorityWindowMs: 10 * 60_000,
    });
  });
  it('overrides are read and converted; out-of-range values fall back to the default', () => {
    const s = parseMarketSettings({
      'market.whatsappFallbackMinutes': '5',
      'market.traderReminderHours': '1',
      'market.requestTtlHours': '168',
      'market.traderDealAskHours': '24',
      'market.customerWhatsappBatchMinutes': '1', // below the minimum of 5
      'market.staleAlertHours': '500', // above the maximum
    });
    const t = marketTimings(s);
    expect(t.whatsappFallbackMs).toBe(5 * 60_000);
    expect(t.traderReminderMs).toBe(3_600_000);
    expect(t.requestTtlMs).toBe(168 * 3_600_000);
    expect(t.traderDealAskMs).toBe(24 * 3_600_000);
    expect(t.customerWhatsappBatchMs).toBe(30 * 60_000);
    expect(t.staleAlertMs).toBe(2 * 3_600_000);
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
