/**
 * Founding traders (growth item 1). Pure rules, no Nest/Prisma:
 *  - priority dispatch: who is told now, who after the window;
 *  - when the held-back traders are released;
 *  - the free period a founding trader gets;
 *  - the "plan ends soon" notice.
 */
import type { MarketSettings } from './market-phase';

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

export interface MatchedTrader {
  id: string;
  isFounding: boolean;
}

export interface PriorityPlan {
  /** Dispatch rows to create now. */
  immediate: string[];
  /** Created at `releaseAt` (or earlier, see shouldReleaseNow). */
  held: string[];
  releaseAt: Date | null;
}

/**
 * Founding traders first, but never at the price of delaying the others for
 * nothing: with the switch off, a closed window, or fewer founding matches
 * than `priorityMinFounding` everybody gets the request at once.
 */
export function planPriority(
  matches: MatchedTrader[],
  s: Pick<MarketSettings, 'priorityEnabled' | 'priorityWindowMinutes' | 'priorityMinFounding'>,
  now: Date,
): PriorityPlan {
  const all = matches.map((m) => m.id);
  const founding = matches.filter((m) => m.isFounding).map((m) => m.id);
  const others = matches.filter((m) => !m.isFounding).map((m) => m.id);
  if (!s.priorityEnabled || !(s.priorityWindowMinutes > 0)) return { immediate: all, held: [], releaseAt: null };
  if (!others.length || founding.length < Math.max(1, s.priorityMinFounding)) return { immediate: all, held: [], releaseAt: null };
  return { immediate: founding, held: others, releaseAt: new Date(now.getTime() + s.priorityWindowMinutes * MIN_MS) };
}

/**
 * Release the held-back traders when the window is over, or sooner when every
 * founding trader that was told has declined (nobody is left to wait for).
 */
export function shouldReleaseNow(i: { releaseAt: Date; now: Date; foundingDispatches: Array<{ declinedAt: Date | null }> }): boolean {
  if (i.releaseAt.getTime() <= i.now.getTime()) return true;
  return i.foundingDispatches.length > 0 && i.foundingDispatches.every((d) => d.declinedAt != null);
}

export interface PlanLike {
  tier: string;
  subscribedUntil: Date | null;
}

/**
 * The free period granted when the founding flag is set: now + N calendar
 * months, never shortening a longer paid period, never touching EXEMPT plans.
 * Returns null when nothing changes.
 */
export function foundingGrant(plan: PlanLike | null, now: Date, months: number): { subscribedUntil: Date } | null {
  if (plan?.tier === 'EXEMPT') return null;
  const until = addMonths(now, months);
  if (plan?.subscribedUntil && plan.subscribedUntil.getTime() >= until.getTime()) return null;
  return { subscribedUntil: until };
}

export function addMonths(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

/** Window of plans that get the "ends soon" notice: ends in (now, now + days]; EXEMPT never ends. */
export function expiryNoticeWindow(now: Date, days: number): { from: Date; to: Date } {
  return { from: now, to: new Date(now.getTime() + days * DAY_MS) };
}

export function needsExpiryNotice(plan: PlanLike & { expiryNoticeFor?: Date | null }, now: Date, days: number): boolean {
  if (plan.tier === 'EXEMPT' || !plan.subscribedUntil) return false;
  const { from, to } = expiryNoticeWindow(now, days);
  if (plan.subscribedUntil <= from || plan.subscribedUntil > to) return false;
  return !plan.expiryNoticeFor;
}

/** Whole days left, at least 1 (for the notice text). */
export function daysLeft(until: Date, now: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - now.getTime()) / DAY_MS));
}
