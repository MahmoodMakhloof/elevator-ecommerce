import { dealRatingShare, responseBucket, trustView } from './trust-badges';

const NOW = new Date('2026-12-15T10:00:00Z');
const DAY = 86_400_000;

describe('trust badges', () => {
  it('response bucket needs enough jobs', () => {
    expect(responseBucket(30, 2)).toBeNull();
    expect(responseBucket(30, 10)).toBe('UNDER_HOUR');
    expect(responseBucket(300, 10)).toBe('SAME_DAY');
    expect(responseBucket(3000, 10)).toBe('WITHIN_DAYS');
    expect(responseBucket(null, 10)).toBeNull();
  });

  it('«صفقة مؤكدة» share counts only counted ratings', () => {
    expect(dealRatingShare([])).toBeNull();
    expect(dealRatingShare([{ counted: true, confirmedDeal: true }, { counted: true, confirmedDeal: false }, { counted: false, confirmedDeal: true }])).toBe(50);
  });

  it('badges', () => {
    const fresh = trustView({ createdAt: new Date(NOW.getTime() - 10 * DAY), confirmedDeals: 1, responseMinutes: 20, jobsReceived: 2, dealRatingShare: null, ratingCount: 0, activeContracts: 0 }, NOW);
    expect(fresh.badges).toEqual([]);
    expect(fresh.responseMinutes).toBeNull();
    const pro = trustView({ createdAt: new Date(NOW.getTime() - 400 * DAY), confirmedDeals: 7, responseMinutes: 45, jobsReceived: 30, dealRatingShare: 60, ratingCount: 5, activeContracts: 2 }, NOW);
    expect(pro.badges).toEqual(['CONFIRMED_DEALS', 'FAST_RESPONSE', 'VETERAN', 'MAINTENANCE_CONTRACTS', 'VERIFIED_RATINGS']);
    expect(pro.response).toBe('UNDER_HOUR');
  });
});
