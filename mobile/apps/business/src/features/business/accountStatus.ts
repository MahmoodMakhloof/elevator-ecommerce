/**
 * Inbox banners' rules, the same as the trader portal's VerificationStatusBanner and
 * CreditStatusBanner (attentionOnly, as on the portal home): unverified → customers do
 * not see the account; credit blocked → new orders paused; owed ≥ 70 % of the limit →
 * near the limit. A null / 0 limit means "no limit set": never "near". Pure.
 */

import type { traderApi } from '@montra/core';

export const NEAR_LIMIT_RATIO = 0.7;

export type CreditState =
  | { kind: 'blocked'; balance: number }
  | { kind: 'near'; balance: number; limit: number; ratio: number }
  | null;

function amount(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function creditState(p: Pick<traderApi.CompanyProfile, 'creditBlocked' | 'commissionBalance' | 'creditLimit' | 'effectiveCreditLimit'> | null | undefined): CreditState {
  if (!p) return null;
  const balance = Math.max(0, amount(p.commissionBalance) ?? 0);
  if (p.creditBlocked === true) return { kind: 'blocked', balance };
  const raw = amount(p.effectiveCreditLimit ?? p.creditLimit);
  const limit = raw !== null && raw > 0 ? raw : null;
  if (limit === null) return null;
  const ratio = balance / limit;
  return ratio >= NEAR_LIMIT_RATIO ? { kind: 'near', balance, limit, ratio } : null;
}

/** Unverified only when the server says so (`isVerified === false`); unknown hides the banner. */
export function isUnverified(p: Pick<traderApi.CompanyProfile, 'isVerified'> | null | undefined): boolean {
  return p?.isVerified === false;
}
