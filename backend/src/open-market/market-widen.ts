/**
 * Auto-widening of open-market requests (growth item 2). Pure rules; the
 * database work is in OpenMarketDispatcher.widenRequest and the trigger in
 * OpenMarketScheduler.widen.
 *
 * A request that stays open without enough active offers is sent to MORE
 * traders, always in its own country (matching on countryCode or
 * servedCountries, never across countries):
 *   step 1  adjacent categories: parent, siblings and children of its categories;
 *   step 2+ any trader of the country (verified first, then best rated).
 * Each step adds at most `widenMaxExtraTraders` traders who were not already
 * dispatched, and steps are `widenAfterMinutes` apart, at most `widenMaxSteps`.
 */
import type { MarketSettings } from './market-phase';

export type WidenSettings = Pick<MarketSettings, 'widenEnabled' | 'widenAfterMinutes' | 'widenMinOffers' | 'widenMaxExtraTraders' | 'widenMaxSteps'>;

export interface WidenRequestState {
  status: string;
  hiddenAt: Date | null;
  expiresAt: Date;
  offersCount: number;
  widenSteps: number;
  widenedAt: Date | null;
  createdAt: Date;
}

/** Is it time for the next widening step of this request? */
export function widenDue(r: WidenRequestState, s: WidenSettings, now: Date): boolean {
  if (!s.widenEnabled) return false;
  if (r.status !== 'OPEN' || r.hiddenAt || r.expiresAt.getTime() <= now.getTime()) return false;
  if (r.offersCount >= s.widenMinOffers) return false;
  if (r.widenSteps >= s.widenMaxSteps) return false;
  // The first step counts from the request, later steps from the previous step.
  const since = (r.widenedAt ?? r.createdAt).getTime();
  return now.getTime() - since >= s.widenAfterMinutes * 60_000;
}

/** The step the next widening is (1-based). */
export const nextWidenStep = (r: Pick<WidenRequestState, 'widenSteps'>): number => r.widenSteps + 1;

export interface CategoryNode {
  id: string;
  parentId: string | null;
}

/**
 * Adjacent categories of `own`: the categories themselves, their parents, their
 * children and their siblings (children of the same parent). `nodes` is any
 * superset of those rows (the dispatcher fetches by id/parentId).
 */
export function adjacentCategoryIds(own: string[], nodes: CategoryNode[]): string[] {
  const ownSet = new Set(own);
  const parents = new Set(nodes.filter((n) => ownSet.has(n.id) && n.parentId).map((n) => n.parentId as string));
  const out = new Set<string>(own);
  for (const p of parents) out.add(p);
  for (const n of nodes) {
    if (n.parentId && (ownSet.has(n.parentId) || parents.has(n.parentId))) out.add(n.id);
  }
  return [...out];
}

/**
 * Which categories to match at a step: step 1 the adjacent ones (when the
 * request has categories), later steps (or a request without a category) none,
 * i.e. every trader of the country. `null` = no category filter.
 */
export function widenCategoryFilter(step: number, own: string[], nodes: CategoryNode[]): string[] | null {
  if (step <= 1 && own.length) return adjacentCategoryIds(own, nodes);
  return null;
}

/** How many extra traders this step may add. */
export const widenLimit = (s: Pick<WidenSettings, 'widenMaxExtraTraders'>, hardCap = 100): number => Math.max(0, Math.min(s.widenMaxExtraTraders, hardCap));
