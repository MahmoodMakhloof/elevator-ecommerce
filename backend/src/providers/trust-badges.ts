/**
 * Trust badges on provider profiles (directory cards and profile pages):
 * confirmed jobs, member since, response time, share of ratings that come from
 * a confirmed deal («صفقة مؤكدة»), active maintenance contracts. Computed
 * nightly and on change (deal answered, contract accepted/ended) into columns of
 * ServiceProviderProfile, then shaped here for the API. Pure functions.
 */

export const BADGE_CODES = ['CONFIRMED_DEALS', 'FAST_RESPONSE', 'VETERAN', 'MAINTENANCE_CONTRACTS', 'VERIFIED_RATINGS'] as const;
export type BadgeCode = (typeof BADGE_CODES)[number];

/** Thresholds (tuned for a young market: low, but never "1 deal = badge"). */
export const BADGE_RULES = {
  confirmedDealsMin: 3,
  fastResponseMinutes: 60,
  /** Response time is shown only with enough data. */
  responseMinJobs: 5,
  veteranDays: 365,
  contractsMin: 1,
  /** «صفقة مؤكدة» share badge: at least this many counted ratings and this share. */
  verifiedRatingsMin: 3,
  verifiedRatingsShare: 50,
} as const;

export type ResponseBucket = 'UNDER_HOUR' | 'SAME_DAY' | 'WITHIN_DAYS' | null;

export function responseBucket(responseMinutes: number | null | undefined, jobsReceived: number): ResponseBucket {
  if (responseMinutes == null || jobsReceived < BADGE_RULES.responseMinJobs) return null;
  if (responseMinutes <= BADGE_RULES.fastResponseMinutes) return 'UNDER_HOUR';
  if (responseMinutes <= 24 * 60) return 'SAME_DAY';
  return 'WITHIN_DAYS';
}

/**
 * Share (%) of counted public ratings whose contact ended in a confirmed deal
 * with this provider (HIRED). null without counted ratings.
 */
export function dealRatingShare(reviews: Array<{ counted: boolean; confirmedDeal: boolean }>): number | null {
  const counted = reviews.filter((r) => r.counted);
  if (!counted.length) return null;
  return Math.round((counted.filter((r) => r.confirmedDeal).length / counted.length) * 100);
}

export interface TrustInput {
  createdAt: Date;
  confirmedDeals: number;
  responseMinutes: number | null;
  jobsReceived: number;
  dealRatingShare: number | null;
  ratingCount: number;
  activeContracts: number;
}

export interface TrustView {
  memberSince: Date;
  confirmedDeals: number;
  responseMinutes: number | null;
  response: ResponseBucket;
  dealRatingShare: number | null;
  activeContracts: number;
  badges: BadgeCode[];
}

/** The `trust` object served with every public provider view. */
export function trustView(p: TrustInput, now: Date): TrustView {
  const response = responseBucket(p.responseMinutes, p.jobsReceived);
  const badges: BadgeCode[] = [];
  if (p.confirmedDeals >= BADGE_RULES.confirmedDealsMin) badges.push('CONFIRMED_DEALS');
  if (response === 'UNDER_HOUR') badges.push('FAST_RESPONSE');
  if (now.getTime() - p.createdAt.getTime() >= BADGE_RULES.veteranDays * 86_400_000) badges.push('VETERAN');
  if (p.activeContracts >= BADGE_RULES.contractsMin) badges.push('MAINTENANCE_CONTRACTS');
  if (p.ratingCount >= BADGE_RULES.verifiedRatingsMin && (p.dealRatingShare ?? 0) >= BADGE_RULES.verifiedRatingsShare) badges.push('VERIFIED_RATINGS');
  return {
    memberSince: p.createdAt,
    confirmedDeals: p.confirmedDeals,
    responseMinutes: response ? p.responseMinutes : null,
    response,
    dealRatingShare: p.dealRatingShare,
    activeContracts: p.activeContracts,
    badges,
  };
}
