/**
 * Trust profile rules (docs/TRUST_PROFILE.md). Pure functions: the service
 * gathers rows from each market, these decide what counts and what is public.
 */

export type TrustKind = 'TRADER' | 'FACTORY' | 'TECHNICIAN' | 'COMPANY' | 'INDIVIDUAL';
export type TrustSource = 'OPEN_MARKET' | 'SERVICES' | 'USED';
export type TrustBadge = 'VERIFIED' | 'CONFIRMED_DEALS' | 'TOP_RATED';

export interface RatingSummary {
  average: number;
  count: number;
}

export const TRUST_RULES = {
  confirmedDealsMin: 3,
  topRatedMinCount: 5,
  topRatedMinAverage: 4.5,
} as const;

const ZERO: RatingSummary = { average: 0, count: 0 };

/** Count-weighted mean over the markets' own (already de-duplicated) ratings. */
export function combineRatings(parts: RatingSummary[]): RatingSummary {
  const count = parts.reduce((s, p) => s + p.count, 0);
  if (!count) return { ...ZERO };
  const sum = parts.reduce((s, p) => s + p.average * p.count, 0);
  return { average: Math.round((sum / count) * 100) / 100, count };
}

/** A report counts publicly only once an admin upheld it (resolved with a real action). */
export function isUpheldReport(r: { status: string; action: string | null }): boolean {
  if (r.status !== 'RESOLVED') return false;
  return !!r.action && r.action !== 'NONE';
}

export function trustBadges(p: { verified: boolean; deals: number; rating: RatingSummary }): TrustBadge[] {
  const out: TrustBadge[] = [];
  if (p.verified) out.push('VERIFIED');
  if (p.deals >= TRUST_RULES.confirmedDealsMin) out.push('CONFIRMED_DEALS');
  if (p.rating.count >= TRUST_RULES.topRatedMinCount && p.rating.average >= TRUST_RULES.topRatedMinAverage) out.push('TOP_RATED');
  return out;
}

export interface TrustReportRow {
  id: string;
  source: TrustSource;
  reason: string;
  note: string | null;
  status: string;
  action: string | null;
  reporterUserId: string;
  createdAt: Date;
}

/** Everything the aggregator knows (admin view). */
export interface FullTrustProfile {
  userId: string;
  displayName: string;
  kind: TrustKind;
  role: string;
  isActive: boolean;
  memberSince: Date;
  verifications: {
    phone: boolean;
    business: boolean;
    professional: 'TECHNICIAN' | 'COMPANY' | null;
    pendingApplication: boolean;
  };
  ratings: {
    overall: RatingSummary;
    openMarket: RatingSummary;
    services: RatingSummary;
    used: RatingSummary;
    /** Tender ratings are mirrored into the public ratings above; shown for information only. */
    tenders: { count: number };
    /** Reviews kept but not counted (new accounts, hidden by an admin). */
    notCounted: number;
  };
  deals: { total: number; openMarket: number; services: number; used: number; tenders: number; asBuyer: number };
  reports: { upheld: number; open: number; total: number; items: TrustReportRow[] };
  moderation: {
    usedMuted: boolean;
    servicesMuted: boolean;
    servicesHidden: boolean;
    openMarketMuted: boolean;
    customerTrustStatus: string;
    failedDeliveries: number;
    /** Winning companies' ratings of this user as a customer (never public). */
    tenderCustomerRating: RatingSummary;
  };
  badges: TrustBadge[];
}

export interface PublicTrustProfile {
  userId: string;
  displayName: string;
  kind: TrustKind;
  memberSince: Date;
  verifications: { phone: boolean; business: boolean; professional: 'TECHNICIAN' | 'COMPANY' | null };
  ratings: { overall: RatingSummary; openMarket: RatingSummary; services: RatingSummary; used: RatingSummary };
  deals: { total: number; openMarket: number; services: number; used: number; tenders: number };
  reports: { count: number };
  badges: TrustBadge[];
}

/**
 * The privacy-safe subset. Never: contact data, reporter identities, notes,
 * open/unresolved reports, moderation state, buyer-side history, customer
 * reliability, not-counted reviews. A market the user is muted/hidden in
 * contributes nothing to the public view (same as that market's own pages).
 */
export function toPublic(f: FullTrustProfile): PublicTrustProfile {
  const m = f.moderation;
  const servicesOff = m.servicesMuted || m.servicesHidden;
  const openMarket = m.openMarketMuted ? { ...ZERO } : f.ratings.openMarket;
  const services = servicesOff ? { ...ZERO } : f.ratings.services;
  const used = m.usedMuted ? { ...ZERO } : f.ratings.used;
  const overall = combineRatings([openMarket, services, used]);
  const deals = {
    openMarket: m.openMarketMuted ? 0 : f.deals.openMarket,
    services: servicesOff ? 0 : f.deals.services,
    used: m.usedMuted ? 0 : f.deals.used,
    tenders: f.deals.tenders,
    total: 0,
  };
  deals.total = deals.openMarket + deals.services + deals.used + deals.tenders;
  return {
    userId: f.userId,
    displayName: f.displayName,
    kind: f.kind,
    memberSince: f.memberSince,
    verifications: { phone: f.verifications.phone, business: f.verifications.business, professional: f.verifications.professional },
    ratings: { overall, openMarket, services, used },
    deals,
    reports: { count: f.reports.upheld },
    badges: trustBadges({ verified: f.verifications.business || !!f.verifications.professional, deals: deals.total, rating: overall }),
  };
}
