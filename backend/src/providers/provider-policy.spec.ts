import { DEFAULT_INSTANT_SETTINGS } from '../service-jobs/instant/instant-policy';
import {
  addMonths,
  bookingCommission,
  cleanBrands,
  effectiveTier,
  matchesJob,
  median,
  monthStart,
  nextMonthStart,
  offerGate,
  parseProviderSettings,
  quotaView,
  rankProviders,
  responseStats,
  subscriptionAmount,
  subscriptionPeriod,
  weightedRating,
  type MatchProvider,
} from './provider-policy';

const NOW = new Date('2026-12-15T10:00:00Z');
const DAY = 86_400_000;

describe('settings', () => {
  it('defaults to the OPEN phase and sane numbers', () => {
    const s = parseProviderSettings({});
    expect(s).toEqual({ phase: 'OPEN', freeJobsPerMonth: 5, subscriptionPrices: {}, jobTtlDays: 7, contractBilling: false, contractCommissionPercent: 5, instant: DEFAULT_INSTANT_SETTINGS });
    // The dispatch switch ships OFF: OFFERS is today's behaviour.
    expect(s.instant.dispatchMode).toBe('OFFERS');
    expect(parseProviderSettings({ 'providers.contractBilling': '1', 'providers.contractCommissionPercent': '7.5' })).toMatchObject({ contractBilling: true, contractCommissionPercent: 7.5 });
  });

  it('reads stored values and ignores garbage', () => {
    const s = parseProviderSettings({
      'providers.phase': 'subscription',
      'providers.freeJobsPerMonth': '3',
      'providers.subscriptionPrices': '{"eg": 300, "SA": "99", "XX1": 5, "KW": -1}',
      'providers.bookingCommissionPercent': '250',
      'providers.jobTtlDays': 'abc',
    });
    expect(s.phase).toBe('SUBSCRIPTION');
    expect(s.freeJobsPerMonth).toBe(3);
    expect(s.subscriptionPrices).toEqual({ EG: 300, SA: 99 });
    expect((s as any).bookingCommissionPercent).toBeUndefined();
    expect(s.jobTtlDays).toBe(7);
    expect(parseProviderSettings({ 'providers.phase': 'FREE4ALL', 'providers.subscriptionPrices': 'not json' }).phase).toBe('OPEN');
    // The removed BOOKING phase (kept in old rows) reads as OPEN.
    expect(parseProviderSettings({ 'providers.phase': 'BOOKING' }).phase).toBe('OPEN');
  });

  it('prices a subscription per country and month count', () => {
    const s = parseProviderSettings({ 'providers.subscriptionPrices': '{"EG":300,"KW":4.5}' });
    expect(subscriptionAmount(s, 'eg', 3)).toBe(900);
    expect(subscriptionAmount(s, 'KW', 1)).toBe(4.5);
    expect(subscriptionAmount(s, 'SA', 1)).toBeNull();
  });
});

describe('phase gating and the monthly quota', () => {
  const base = { usedThisMonth: 0, freeJobsPerMonth: 5, now: NOW };

  it('OPEN: everyone answers freely, nothing is counted', () => {
    expect(offerGate({ ...base, phase: 'OPEN', tier: 'FREE', usedThisMonth: 99 })).toEqual({ allowed: true, countsAgainstQuota: false, remaining: null });
  });

  it('SUBSCRIPTION: free providers get N answers per month', () => {
    expect(offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'FREE', usedThisMonth: 3 })).toEqual({ allowed: true, countsAgainstQuota: true, remaining: 1 });
    const blocked = offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'FREE', usedThisMonth: 5 });
    expect(blocked.allowed).toBe(false);
    if (blocked.allowed === false) {
      expect(blocked.reason).toBe('QUOTA_EXCEEDED');
      expect(blocked.resetsAt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    }
  });

  it('a quota of 0 means subscribers only', () => {
    expect(offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'FREE', freeJobsPerMonth: 0 }).allowed).toBe(false);
  });

  it('subscribers and exempt providers have no limit', () => {
    expect(offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'SUBSCRIBED', usedThisMonth: 500 }).allowed).toBe(true);
    expect(offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'EXEMPT', usedThisMonth: 500 })).toEqual({ allowed: true, countsAgainstQuota: false, remaining: null });
    expect(offerGate({ ...base, phase: 'SUBSCRIPTION', tier: 'FREE', usedThisMonth: 5 }).allowed).toBe(false);
  });

  it('the quota window is the UTC calendar month', () => {
    expect(monthStart(NOW).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(nextMonthStart(NOW).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('quota view for the dashboard', () => {
    expect(quotaView({ ...base, phase: 'OPEN', tier: 'FREE' })).toMatchObject({ limited: false, limit: null, remaining: null });
    expect(quotaView({ ...base, phase: 'SUBSCRIPTION', tier: 'FREE', usedThisMonth: 7 })).toMatchObject({ limited: true, limit: 5, remaining: 0 });
  });
});

describe('tiers and subscription periods', () => {
  it('a lapsed subscription is FREE; EXEMPT never lapses', () => {
    expect(effectiveTier({ tier: 'SUBSCRIBED', subscribedUntil: new Date(NOW.getTime() + DAY) }, NOW)).toBe('SUBSCRIBED');
    expect(effectiveTier({ tier: 'SUBSCRIBED', subscribedUntil: new Date(NOW.getTime() - 1) }, NOW)).toBe('FREE');
    expect(effectiveTier({ tier: 'FREE', subscribedUntil: new Date(NOW.getTime() + DAY) }, NOW)).toBe('SUBSCRIBED');
    expect(effectiveTier({ tier: 'EXEMPT', subscribedUntil: null }, NOW)).toBe('EXEMPT');
  });

  it('renewing early extends from the current end', () => {
    const until = new Date('2027-01-10T00:00:00Z');
    expect(subscriptionPeriod(until, NOW, 1)).toEqual({ startsAt: until, endsAt: new Date('2027-02-10T00:00:00Z') });
    expect(subscriptionPeriod(null, NOW, 2).endsAt.toISOString()).toBe('2027-02-15T10:00:00.000Z');
  });

  it('adds months without overflowing short months', () => {
    expect(addMonths(new Date('2027-01-31T08:00:00Z'), 1).toISOString()).toBe('2027-02-28T08:00:00.000Z');
    expect(addMonths(new Date('2028-01-31T08:00:00Z'), 1).toISOString()).toBe('2028-02-29T08:00:00.000Z');
    expect(addMonths(new Date('2026-11-30T00:00:00Z'), 12).toISOString()).toBe('2027-11-30T00:00:00.000Z');
  });

  it('booking commission is rounded to the currency', () => {
    expect(bookingCommission(350, 10)).toBe(35);
    expect(bookingCommission(12.345, 7.5, 3)).toBe(0.926);
    expect(bookingCommission(999, 12.5, 0)).toBe(125);
  });
});

describe('matching a job to providers', () => {
  const provider = (over: Partial<MatchProvider> = {}): MatchProvider => ({
    id: 'p1',
    userId: 'u-pro',
    countryCode: 'EG',
    coversWholeCountry: false,
    categoryIds: ['cat-repair', 'cat-maintenance'],
    regionIds: ['monufia'],
    acceptingJobs: true,
    verified: true,
    mutedAt: null,
    mutedUntil: null,
    hiddenAt: null,
    ...over,
  });
  const job = { userId: 'u-customer', categoryId: 'cat-repair', countryCode: 'EG', regionId: 'monufia' };

  it('needs the category, the country and the region', () => {
    expect(matchesJob(provider(), job, NOW)).toBe(true);
    expect(matchesJob(provider(), { ...job, categoryId: 'cat-scaffolding' }, NOW)).toBe(false);
    expect(matchesJob(provider(), { ...job, countryCode: 'SA' }, NOW)).toBe(false);
    expect(matchesJob(provider(), { ...job, regionId: 'cairo' }, NOW)).toBe(false);
  });

  it('whole-country coverage and region-less jobs match any region', () => {
    expect(matchesJob(provider({ coversWholeCountry: true }), { ...job, regionId: 'cairo' }, NOW)).toBe(true);
    expect(matchesJob(provider(), { ...job, regionId: null }, NOW)).toBe(true);
  });

  it('never muted, hidden, paused, unverified or the customer themselves', () => {
    expect(matchesJob(provider({ mutedAt: NOW, mutedUntil: null }), job, NOW)).toBe(false);
    expect(matchesJob(provider({ mutedAt: new Date(NOW.getTime() - 2 * DAY), mutedUntil: new Date(NOW.getTime() - DAY) }), job, NOW)).toBe(true);
    expect(matchesJob(provider({ hiddenAt: NOW }), job, NOW)).toBe(false);
    expect(matchesJob(provider({ acceptingJobs: false }), job, NOW)).toBe(false);
    expect(matchesJob(provider({ verified: false }), job, NOW)).toBe(false);
    expect(matchesJob(provider({ userId: 'u-customer' }), job, NOW)).toBe(false);
  });
});

describe('directory ranking', () => {
  const p = (id: string, rating: number, ratingCount: number, extra: Record<string, unknown> = {}) => ({
    id,
    rating,
    ratingCount,
    responseRate: null as number | null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    tier: 'FREE' as const,
    subscribedUntil: null as Date | null,
    ...extra,
  });

  it('one 5★ review does not beat many 4.8★', () => {
    expect(weightedRating(5, 1)).toBeLessThan(weightedRating(4.8, 20));
    const ranked = rankProviders([p('new', 5, 1), p('steady', 4.8, 20), p('none', 0, 0)], 'OPEN', NOW);
    expect(ranked.map((x) => x.id)).toEqual(['steady', 'new', 'none']);
  });

  it('subscribers first only when the phase is paid', () => {
    const list = [p('top', 4.9, 40), p('paid', 4.0, 5, { tier: 'SUBSCRIBED', subscribedUntil: new Date(NOW.getTime() + DAY) })];
    expect(rankProviders(list, 'OPEN', NOW).map((x) => x.id)).toEqual(['top', 'paid']);
    expect(rankProviders(list, 'SUBSCRIPTION', NOW).map((x) => x.id)).toEqual(['paid', 'top']);
    // A lapsed subscription gets no boost.
    const lapsed = [p('top', 4.9, 40), p('lapsed', 4.0, 5, { tier: 'SUBSCRIBED', subscribedUntil: new Date(NOW.getTime() - DAY) })];
    expect(rankProviders(lapsed, 'SUBSCRIPTION', NOW).map((x) => x.id)).toEqual(['top', 'lapsed']);
  });

  it('ties break on response rate then review count', () => {
    const ranked = rankProviders([p('slow', 0, 0, { responseRate: 20 }), p('fast', 0, 0, { responseRate: 90 })], 'OPEN', NOW);
    expect(ranked[0].id).toBe('fast');
  });
});

describe('response stats', () => {
  it('rate and median minutes', () => {
    const t0 = new Date('2026-12-01T10:00:00Z');
    const rows = [
      { dispatchedAt: t0, offeredAt: new Date(t0.getTime() + 10 * 60_000) },
      { dispatchedAt: t0, offeredAt: new Date(t0.getTime() + 30 * 60_000) },
      { dispatchedAt: t0, offeredAt: null },
      { dispatchedAt: t0, offeredAt: new Date(t0.getTime() + 120 * 60_000) },
    ];
    expect(responseStats(rows)).toEqual({ received: 4, offered: 3, responseRate: 75, responseMinutes: 30 });
    expect(responseStats([])).toEqual({ received: 0, offered: 0, responseRate: null, responseMinutes: null });
    expect(median([1, 2, 3, 4])).toBe(3);
  });
});

describe('brands', () => {
  it('cleans and dedupes', () => {
    expect(cleanBrands(['  Otis ', 'otis', 'Kone', '', 'Schindler   Lift'])).toEqual(['Otis', 'Kone', 'Schindler Lift']);
  });
});
