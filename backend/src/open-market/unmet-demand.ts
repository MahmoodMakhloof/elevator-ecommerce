/**
 * «الطلب اللي ما اتلبّاش» (concierge item 4): which closed requests nobody served, and how they
 * group. Pure (spec: unmet-demand.spec.ts); the service reads the rows.
 *
 * Unmet = the request ended (CLOSED / EXPIRED) and either got no offer at all, or got exactly one
 * and the customer neither contacted that trader nor confirmed a purchase.
 */
import { partKey } from './market-match';

export type UnmetReason = 'NO_OFFERS' | 'ONE_OFFER_NOT_BOUGHT';

/** Words of the part title that make the grouping key (the first two meaningful ones). */
export const UNMET_PART_WORDS = 2;

/** "ماكينة مونتناري 10 حصان" → "ماكينه مونتناري": same words, same key; max 80 chars (the column). */
export function unmetPartKey(title: string | null | undefined): string {
  return partKey(title).split(' ').filter(Boolean).slice(0, UNMET_PART_WORDS).join(' ').slice(0, 80);
}

export interface UnmetRequestRow {
  id: string;
  title: string;
  countryCode: string;
  categoryId: string | null;
  regionId: string | null;
  createdAt: Date;
  /** Offers ever made on the request (any status). */
  offerCount: number;
  /** The customer revealed a trader's contact, or a BOUGHT answer exists. */
  chosen: boolean;
}

export function classifyUnmet(r: Pick<UnmetRequestRow, 'offerCount' | 'chosen'>): UnmetReason | null {
  if (r.offerCount === 0) return 'NO_OFFERS';
  if (r.offerCount === 1 && !r.chosen) return 'ONE_OFFER_NOT_BOUGHT';
  return null;
}

export interface UnmetGroup {
  /** countryCode|categoryId|regionId|partKey — also how a task is matched to its group. */
  key: string;
  countryCode: string;
  categoryId: string | null;
  regionId: string | null;
  partKey: string;
  /** The newest request's title. */
  label: string;
  count: number;
  noOffers: number;
  oneOffer: number;
  latestAt: Date;
  /** Newest first, at most 20. */
  requestIds: string[];
}

export function unmetGroupKey(g: { countryCode: string; categoryId: string | null; regionId: string | null; partKey: string }): string {
  return [g.countryCode, g.categoryId ?? '', g.regionId ?? '', g.partKey].join('|');
}

/** Groups the unmet requests; biggest group first, then the most recent. Requests that are not unmet are skipped. */
export function groupUnmet(rows: UnmetRequestRow[]): UnmetGroup[] {
  const groups = new Map<string, UnmetGroup>();
  const newestFirst = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const r of newestFirst) {
    const reason = classifyUnmet(r);
    if (!reason) continue;
    const base = { countryCode: r.countryCode, categoryId: r.categoryId, regionId: r.regionId, partKey: unmetPartKey(r.title) };
    const key = unmetGroupKey(base);
    let g = groups.get(key);
    if (!g) {
      g = { key, ...base, label: r.title, count: 0, noOffers: 0, oneOffer: 0, latestAt: r.createdAt, requestIds: [] };
      groups.set(key, g);
    }
    g.count += 1;
    if (reason === 'NO_OFFERS') g.noOffers += 1;
    else g.oneOffer += 1;
    if (g.requestIds.length < 20) g.requestIds.push(r.id);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.latestAt.getTime() - a.latestAt.getTime());
}

/** Task statuses an admin can still work on. */
export const ACTIVE_TASK_STATUSES = ['OPEN', 'IN_PROGRESS'] as const;
export type SupplierTaskStatusValue = 'OPEN' | 'IN_PROGRESS' | 'TRADER_ADDED' | 'NONE';

/** What the admin may set by hand: TRADER_ADDED only happens by linking a trader. */
export function canSetTaskStatus(from: SupplierTaskStatusValue, to: SupplierTaskStatusValue): boolean {
  if (to === 'TRADER_ADDED') return false;
  if (from === 'TRADER_ADDED') return false;
  return from !== to;
}
