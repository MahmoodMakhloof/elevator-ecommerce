/**
 * «محتاج إيه؟» routing (docs/WHAT_DO_YOU_NEED.md). Pure: no React, no I/O.
 * The same decision table lives in frontend-client/lib/needs/route-need.ts
 * (apps cannot share code yet); keep the two in sync. Only the paths differ (Expo Router).
 *
 *   Q1 KIND  — parts or work/service?
 *     PARTS → open-market quote request
 *     WORK  → Q2 SCOPE — a single job or a full project?
 *               SINGLE  → «اطلب فني» (service job)
 *               PROJECT → tender (sealed offers from several companies)
 */

export type NeedKind = 'PARTS' | 'WORK';
export type NeedScope = 'SINGLE' | 'PROJECT';
export type NeedDestination = 'PARTS' | 'TECHNICIAN' | 'TENDER';

export type NeedStep =
  | { type: 'ask'; step: 'KIND' | 'SCOPE' }
  | { type: 'route'; destination: NeedDestination };

/** The existing create flows. None of them accepts a prefill from these answers. */
export const NEED_ROUTES = {
  PARTS: '/request/new',
  TECHNICIAN: '/technicians/request',
  TENDER: '/tender/new',
} as const satisfies Record<NeedDestination, string>;

/** What to show or do next, given the answers so far. */
export function nextNeedStep(kind: NeedKind | null, scope: NeedScope | null): NeedStep {
  if (kind === null) return { type: 'ask', step: 'KIND' };
  if (kind === 'PARTS') return { type: 'route', destination: 'PARTS' };
  if (scope === null) return { type: 'ask', step: 'SCOPE' };
  return { type: 'route', destination: scope === 'PROJECT' ? 'TENDER' : 'TECHNICIAN' };
}
