import {
  PRICE_HISTORY_MAX,
  aggregateRatings,
  appendPriceHistory,
  marketLimits,
  offerCap,
  percent,
  previousMinPrice,
  rateableAt,
  ratingDecision,
  requestCap,
  samePrices,
  underCap,
} from './market-policy';

const H = 3_600_000;
const D = 24 * H;

describe('market limits', () => {
  it('has sane defaults and reads the environment', () => {
    const l = marketLimits({} as any);
    expect(l.requestsPerDay).toBe(10);
    expect(l.requestsPerDayPro).toBe(30);
    expect(l.uncategorizedFanout).toBe(25);
    expect(l.ratingMinDelayMs).toBe(24 * H);
    expect(l.ratingMinAccountAgeMs).toBe(14 * D);
    const e = marketLimits({ MARKET_REQUESTS_PER_DAY: '3', MARKET_RATING_MIN_DELAY_HOURS: '48', MARKET_OFFERS_PER_DAY: 'x' } as any);
    expect(e.requestsPerDay).toBe(3);
    expect(e.ratingMinDelayMs).toBe(48 * H);
    expect(e.offersPerDay).toBe(60);
  });

  it('gives verified pros and traders higher caps', () => {
    const l = marketLimits({} as any);
    expect(requestCap(l, false)).toBe(10);
    expect(requestCap(l, true)).toBe(30);
    expect(offerCap(l, false)).toBe(60);
    expect(offerCap(l, true)).toBe(200);
    expect(underCap(9, 10)).toBe(true);
    expect(underCap(10, 10)).toBe(false);
  });
});

describe('rating eligibility', () => {
  const l = marketLimits({} as any);
  const now = new Date('2026-12-10T12:00:00Z');
  const base = {
    now,
    revealedAt: new Date(now.getTime() - 2 * D),
    rater: { id: 'u1', createdAt: new Date(now.getTime() - 60 * D), proVerifiedAt: null, phones: ['01012345678'] },
    trader: { userId: 't-user', phones: ['+201099999999', null] },
  };

  it('allows an old account two days after the reveal, counted', () => {
    expect(ratingDecision(base, l)).toEqual({ allowed: true, excludedReason: null });
  });

  it('refuses before the minimum gap and says when', () => {
    const d = ratingDecision({ ...base, revealedAt: new Date(now.getTime() - 10 * 60_000) }, l);
    expect(d).toEqual({ allowed: false, reason: 'TOO_SOON', retryAt: new Date(now.getTime() - 10 * 60_000 + 24 * H) });
    expect(rateableAt(base.revealedAt, l)).toEqual(new Date(base.revealedAt.getTime() + 24 * H));
  });

  it('refuses rating your own trader account or a trader with your phone (any format)', () => {
    expect(ratingDecision({ ...base, trader: { ...base.trader, userId: 'u1' } }, l)).toEqual({ allowed: false, reason: 'OWN_TRADER' });
    expect(ratingDecision({ ...base, trader: { userId: 'x', phones: ['+20 101 234 5678'] } }, l)).toEqual({
      allowed: false,
      reason: 'SAME_PHONE',
    });
  });

  it('keeps but excludes ratings from young accounts, unless verified pro', () => {
    const young = { ...base.rater, createdAt: new Date(now.getTime() - 3 * D) };
    expect(ratingDecision({ ...base, rater: young }, l)).toEqual({ allowed: true, excludedReason: 'NEW_ACCOUNT' });
    expect(ratingDecision({ ...base, rater: { ...young, proVerifiedAt: new Date() } }, l)).toEqual({ allowed: true, excludedReason: null });
  });
});

describe('rating aggregate', () => {
  const at = (d: number) => new Date(Date.UTC(2026, 11, d));
  it('leaves out hidden and excluded reviews and counts each customer once (latest)', () => {
    const agg = aggregateRatings([
      { userId: 'a', rating: 1, createdAt: at(1), isPublic: true, excludedReason: null },
      { userId: 'a', rating: 5, createdAt: at(3), isPublic: true, excludedReason: null },
      { userId: 'b', rating: 4, createdAt: at(2), isPublic: true, excludedReason: null },
      { userId: 'c', rating: 1, createdAt: at(2), isPublic: false, excludedReason: null },
      { userId: 'd', rating: 1, createdAt: at(2), isPublic: true, excludedReason: 'NEW_ACCOUNT' },
    ]);
    expect(agg).toEqual({ average: 4.5, count: 2 });
    expect(aggregateRatings([])).toEqual({ average: 0, count: 0 });
  });
});

describe('offer price history', () => {
  it('detects changed prices or labels', () => {
    expect(samePrices([{ label: 'a', price: 10 }], [{ label: 'a', price: 10 }])).toBe(true);
    expect(samePrices([{ label: 'a', price: 10 }], [{ label: 'a', price: 11 }])).toBe(false);
    expect(samePrices([{ label: 'a', price: 10 }], [{ label: 'b', price: 10 }])).toBe(false);
    expect(samePrices(null, [{ label: 'a', price: 10 }])).toBe(false);
  });

  it('appends the previous prices and keeps the last few', () => {
    let h: unknown = null;
    for (let i = 0; i < PRICE_HISTORY_MAX + 3; i++) h = appendPriceHistory(h, { at: `t${i}`, minPrice: i, options: [] });
    expect((h as unknown[]).length).toBe(PRICE_HISTORY_MAX);
    expect(previousMinPrice(h)).toBe(PRICE_HISTORY_MAX + 2);
    expect(previousMinPrice(null)).toBeNull();
    expect(previousMinPrice([])).toBeNull();
  });
});

describe('percent', () => {
  it('rounds and guards division by zero', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(5, 0)).toBeNull();
    expect(percent(5, 4)).toBe(100);
  });
});
