/**
 * Unified trust profile — backend/src/trust (trust.controller.ts, trust-policy.ts `PublicTrustProfile`),
 * docs/TRUST_PROFILE.md. Exported from @montra/core as `trustApi`.
 * Only the privacy-safe public subset is ever returned: no contact data, report details or reviewer identities.
 */
import { http, isApiError } from './http';
import type { IsoDate } from './types';

export type TrustKind = 'TRADER' | 'FACTORY' | 'TECHNICIAN' | 'COMPANY' | 'INDIVIDUAL';
export type TrustBadgeKey = 'VERIFIED' | 'CONFIRMED_DEALS' | 'TOP_RATED';

export interface TrustRating {
  average: number;
  count: number;
}

export interface PublicTrustProfile {
  userId: string;
  displayName: string;
  kind: TrustKind;
  memberSince: IsoDate;
  verifications: { phone: boolean; business: boolean; professional: 'TECHNICIAN' | 'COMPANY' | null };
  ratings: { overall: TrustRating; openMarket: TrustRating; services: TrustRating; used: TrustRating };
  deals: { total: number; openMarket: number; services: number; used: number; tenders: number };
  reports: { count: number };
  badges: TrustBadgeKey[];
}

/** Who to look up: a user id (used-market seller), a directory provider id, an open-market trader id, or the signed-in user. */
export type TrustTarget = { by: 'user' | 'provider' | 'trader'; id: string } | { by: 'me' };

export function trustPath(target: TrustTarget): string {
  if (target.by === 'me') return '/trust/me';
  return target.by === 'user' ? `/trust/${target.id}` : `/trust/${target.by}/${target.id}`;
}

/**
 * The public trust profile, or null when there is nothing to show: GET /trust/:userId answers 404 for
 * store-only and tender-only suppliers (they stay anonymous) — hide the card, never show an error.
 */
export const getTrust = (target: TrustTarget, signal?: AbortSignal): Promise<PublicTrustProfile | null> =>
  http.get<PublicTrustProfile>(trustPath(target), undefined, { signal }).catch((err: unknown) => {
    if (isApiError(err) && err.status === 404) return null;
    throw err;
  });
