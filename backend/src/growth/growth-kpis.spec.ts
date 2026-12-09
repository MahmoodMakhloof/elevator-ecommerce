import {
  costPerRequest, overlapDays, percentile, safeInt, summarizeRequests, summarizeReturns, totalsByChannel, weekKeysOf, weekStartKey,
  type RequestFact,
} from './growth-kpis';

const at = (s: string) => new Date(s);
const MIN = 60_000;
const target = { offers: 2, minutes: 120 };
const now = at('2026-12-09T12:00:00Z');
const win = { start: at('2026-11-30T00:00:00Z'), end: at('2026-12-10T00:00:00Z') };

function fact(createdAt: string, offersAtMinutes: number[]): RequestFact {
  const c = at(createdAt).getTime();
  const sorted = [...offersAtMinutes].sort((a, b) => a - b);
  return {
    createdAt: at(createdAt),
    firstOfferAt: sorted.length ? new Date(c + sorted[0] * MIN) : null,
    nthOfferAt: sorted.length >= target.offers ? new Date(c + sorted[target.offers - 1] * MIN) : null,
  };
}

describe('percentile', () => {
  it('uses nearest rank', () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([5], 90)).toBe(5);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
    expect(percentile([1, 2, 3], 0)).toBe(1);
    expect(percentile([1, 2, 3], 100)).toBe(3);
  });
});

describe('weeks (ISO, Monday, UTC)', () => {
  it('puts Sunday 23:59Z in the old week and Monday 00:00Z in the new one', () => {
    expect(weekStartKey(at('2026-12-06T23:59:59Z'))).toBe('2026-11-30');
    expect(weekStartKey(at('2026-12-07T00:00:00Z'))).toBe('2026-12-07');
    expect(weekStartKey(at('2026-12-09T12:00:00Z'))).toBe('2026-12-07');
  });
  it('lists every week touching the window, including empty ones', () => {
    expect(weekKeysOf(at('2026-11-18T00:00:00Z'), at('2026-12-10T00:00:00Z'))).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weekKeysOf(at('2026-12-07T00:00:00Z'), at('2026-12-08T00:00:00Z'))).toEqual(['2026-12-07']);
  });
});

describe('summarizeRequests', () => {
  it('counts a request that got 2 offers in time, and leaves a fresh one out of the denominator', () => {
    const rows = [
      fact('2026-12-08T10:00:00Z', [10, 50]), // reached
      fact('2026-12-08T10:00:00Z', [10, 300]), // second offer too late → missed
      fact('2026-12-09T11:30:00Z', [5]), // 30 min old, one offer: pending
      fact('2026-12-09T11:30:00Z', [5, 20]), // 30 min old but already reached: settled
    ];
    const s = summarizeRequests(rows, { now, target, ...win });
    expect(s.total).toBe(4);
    expect(s.reachedTarget).toBe(2);
    expect(s.pending).toBe(1);
    expect(s.settled).toBe(3);
    expect(s.reachedTargetPct).toBe(66.7);
  });

  it('is null (not 0 %) when nothing is settled yet', () => {
    const s = summarizeRequests([fact('2026-12-09T11:59:00Z', [])], { now, target, ...win });
    expect(s.settled).toBe(0);
    expect(s.reachedTargetPct).toBeNull();
    expect(s.noOfferPct).toBeNull();
  });

  it('reports no-offer share among requests older than the window, and first-offer median / p90', () => {
    const rows = [
      fact('2026-12-08T10:00:00Z', []), // old, no offer
      fact('2026-12-08T11:00:00Z', [10]),
      fact('2026-12-08T12:00:00Z', [20]),
      fact('2026-12-08T13:00:00Z', [30]),
      fact('2026-12-09T11:59:00Z', []), // fresh, no offer yet: not counted as "no offer"
    ];
    const s = summarizeRequests(rows, { now, target, ...win });
    expect(s.noOffer).toBe(1);
    expect(s.noOfferPct).toBe(25);
    expect(s.firstOfferMinutes).toEqual({ median: 20, p90: 30, sample: 3 });
  });

  it('exactly on the limit still counts; one minute over does not', () => {
    const s = summarizeRequests([fact('2026-12-08T10:00:00Z', [1, 120]), fact('2026-12-08T10:00:00Z', [1, 121])], { now, target, ...win });
    expect(s.reachedTarget).toBe(1);
  });

  it('builds a zero-filled weekly trend with the week boundary respected', () => {
    const rows = [fact('2026-12-06T23:59:00Z', [1, 2]), fact('2026-12-07T00:00:00Z', [1, 2]), fact('2026-12-07T00:01:00Z', [])];
    const s = summarizeRequests(rows, { now: at('2026-12-20T00:00:00Z'), target, ...win });
    expect(s.weekly.map((w) => [w.week, w.requests, w.reachedTarget, w.reachedTargetPct])).toEqual([
      ['2026-11-30', 1, 1, 100],
      ['2026-12-07', 2, 1, 50],
    ]);
  });

  it('respects other targets (3 offers in 30 minutes)', () => {
    const t = { offers: 3, minutes: 30 };
    const c = at('2026-12-08T10:00:00Z');
    const row: RequestFact = { createdAt: c, firstOfferAt: new Date(c.getTime() + 5 * MIN), nthOfferAt: new Date(c.getTime() + 25 * MIN) };
    expect(summarizeRequests([row], { now, target: t, ...win }).reachedTarget).toBe(1);
  });
});

describe('summarizeReturns', () => {
  it('only counts people who have had the full N days, and returns inside N days', () => {
    const rows = [
      { firstAt: at('2026-09-01T00:00:00Z'), nextAt: at('2026-09-20T00:00:00Z') }, // back in 19 days
      { firstAt: at('2026-09-01T00:00:00Z'), nextAt: at('2026-10-20T00:00:00Z') }, // back in 49 days
      { firstAt: at('2026-09-01T00:00:00Z'), nextAt: null },
      { firstAt: at('2026-12-01T00:00:00Z'), nextAt: at('2026-12-02T00:00:00Z') }, // too young for 30 and 60
    ];
    const r = summarizeReturns(rows, now, [30, 60]);
    expect(r.cohort).toBe(4);
    expect(r.windows[0]).toEqual({ days: 30, eligible: 3, returned: 1, returnedPct: 33.3 });
    expect(r.windows[1]).toEqual({ days: 60, eligible: 3, returned: 2, returnedPct: 66.7 });
  });
  it('is null with an empty cohort', () => {
    expect(summarizeReturns([], now, [30]).windows[0].returnedPct).toBeNull();
  });
});

describe('sources and cost per request', () => {
  const groups = [
    { countryCode: 'EG', channel: 'ADS', campaign: 'spring', requests: 10 },
    { countryCode: 'EG', channel: 'ADS', campaign: 'summer', requests: 30 },
    { countryCode: 'SA', channel: 'ADS', campaign: 'spring', requests: 5 },
    { countryCode: 'EG', channel: 'QR', campaign: null, requests: 4 },
    { countryCode: 'EG', channel: 'weird', campaign: null, requests: 1 },
  ];
  it('folds unknown channels into OTHER and keeps the list order', () => {
    const t = totalsByChannel(groups, [{ channel: 'ADS', n: 7 }, { channel: 'nope', n: 2 }]);
    expect(t.map((x) => x.channel)).toEqual(['ADS', 'QR', 'REFERRAL', 'SEO', 'WHATSAPP', 'PHONE', 'DIRECT', 'OTHER']);
    expect(t[0]).toEqual({ channel: 'ADS', requests: 45, signups: 7 });
    expect(t[7]).toEqual({ channel: 'OTHER', requests: 1, signups: 2 });
  });

  it('overlapDays is inclusive of the last day and clipped to the window', () => {
    expect(overlapDays(at('2026-12-01T00:00:00Z'), at('2026-12-09T00:00:00Z'), win.start, win.end)).toBe(9);
    expect(overlapDays(at('2026-12-01T00:00:00Z'), at('2026-12-20T00:00:00Z'), win.start, win.end)).toBe(9);
    expect(overlapDays(at('2026-11-20T00:00:00Z'), at('2026-12-04T00:00:00Z'), win.start, win.end)).toBe(5);
    expect(overlapDays(at('2026-10-01T00:00:00Z'), at('2026-10-31T00:00:00Z'), win.start, win.end)).toBe(0);
  });

  it('spreads spend over its days, divides by that channel/campaign, never mixes currencies or countries', () => {
    const entries = [
      { channel: 'ADS', campaign: 'spring', countryCode: 'EG', currency: 'EGP', amount: 1000, periodStart: at('2026-12-01T00:00:00Z'), periodEnd: at('2026-12-09T00:00:00Z') },
      { channel: 'ADS', campaign: null, countryCode: 'SA', currency: 'SAR', amount: 500, periodStart: at('2026-12-01T00:00:00Z'), periodEnd: at('2026-12-09T00:00:00Z') },
      { channel: 'ADS', campaign: null, countryCode: 'EG', currency: 'EGP', amount: 400, periodStart: at('2026-11-20T00:00:00Z'), periodEnd: at('2026-12-09T00:00:00Z') }, // 20 days, 10 inside
      { channel: 'SEO', campaign: null, countryCode: 'EG', currency: 'EGP', amount: 90, periodStart: at('2026-12-01T00:00:00Z'), periodEnd: at('2026-12-01T00:00:00Z') }, // no SEO requests
    ];
    const lines = costPerRequest(entries, groups, win.start, win.end);
    const by = (c: string, ch: string, camp: string | null) => lines.find((l) => l.countryCode === c && l.channel === ch && l.campaign === camp)!;
    expect(by('EG', 'ADS', 'spring')).toMatchObject({ spend: 1000, requests: 10, costPerRequest: 100, currency: 'EGP' });
    expect(by('SA', 'ADS', null)).toMatchObject({ spend: 500, requests: 5, costPerRequest: 100, currency: 'SAR' });
    expect(by('EG', 'ADS', null)).toMatchObject({ spend: 200, requests: 40, costPerRequest: 5 });
    expect(by('EG', 'SEO', null)).toMatchObject({ spend: 90, requests: 0, costPerRequest: null });
  });

  it('two currencies in one country stay separate lines', () => {
    const e = (currency: string) => ({ channel: 'QR', campaign: null, countryCode: 'EG', currency, amount: 100, periodStart: at('2026-12-01T00:00:00Z'), periodEnd: at('2026-12-01T00:00:00Z') });
    const lines = costPerRequest([e('EGP'), e('USD')], groups, win.start, win.end);
    expect(lines.map((l) => l.currency).sort()).toEqual(['EGP', 'USD']);
  });
});

describe('safeInt', () => {
  it('clamps and falls back', () => {
    expect(safeInt('3', 1, 20, 2)).toBe(3);
    expect(safeInt(99, 1, 20, 2)).toBe(20);
    expect(safeInt(0, 1, 20, 2)).toBe(1);
    expect(safeInt('x; DROP', 1, 20, 2)).toBe(2);
    expect(safeInt(2.9, 1, 20, 2)).toBe(2);
  });
});
