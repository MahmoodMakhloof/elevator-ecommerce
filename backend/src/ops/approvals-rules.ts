/**
 * «طابور الموافقات» rules (docs/APPROVALS.md). The queues themselves are the
 * ops inbox sources (admin/ops-inbox.service.ts); this adds the review deadline,
 * queue owners, the daily digest and the one safe auto-rule.
 */
export const APPROVALS_KEYS = {
  slaHours: 'approvals.slaHours',
  digestHour: 'approvals.digestHour',
  digestEnabled: 'approvals.digestEnabled',
} as const;

/** Distinct reporters after which a used listing hides itself until an admin looks (0 = off). */
export const AUTO_HIDE_REPORTS_KEY = 'approvals.autoHideReportedUsed';

/** A whole queue is owned by one admin: the assignment row uses this item id. */
export const QUEUE_ITEM = '*';

export function shouldAutoHide(threshold: number, distinctReporters: number): boolean {
  return Number.isFinite(threshold) && threshold > 0 && distinctReporters >= threshold;
}

export function isOverdue(oldestAgeHours: number | null | undefined, slaHours: number): boolean {
  return typeof oldestAgeHours === 'number' && oldestAgeHours >= slaHours;
}

/** Calendar day and hour in Cairo (the ops team's clock), DST included. */
export function cairoClock(now: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

/** The digest goes once a day, at or after the configured hour, and only when something waits. */
export function digestDue(now: Date, hour: number, alreadySentToday: boolean, pendingTotal: number): boolean {
  if (alreadySentToday || pendingTotal <= 0) return false;
  return cairoClock(now).hour >= hour;
}

export interface DigestRow {
  label: string;
  count: number;
  overdue: boolean;
}

/** One line per non-empty queue, overdue ones first, at most `max` lines. */
export function digestLines(rows: DigestRow[], max = 8): string {
  const live = rows.filter((r) => r.count > 0).sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.count - a.count);
  const lines = live.slice(0, max).map((r) => `${r.overdue ? '⚠️ ' : ''}${r.label}: ${r.count}`);
  if (live.length > max) lines.push(`+${live.length - max}`);
  return lines.join('\n');
}
