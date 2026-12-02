/** Pure helpers for the open-market admin tools (no Nest/Prisma imports: unit-testable). */

const DAY_MS = 86_400_000;
export const DEFAULT_KPI_DAYS = 30;
export const MAX_KPI_DAYS = 366;
/** A request with no offer after this long is "stale" (same as the admin alert). */
export const STALE_AFTER_MS = 2 * 3_600_000;

function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * The KPI window as [start, endExclusive), whole UTC days. Defaults to the last
 * 30 days including today; swapped when reversed; capped at 366 days.
 */
export function kpiWindow(from: string | undefined, to: string | undefined, now = new Date()): { start: Date; end: Date; days: number } {
  const parse = (s: string | undefined) => {
    if (!s) return null;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : utcDay(d);
  };
  let last = parse(to) ?? utcDay(now);
  let first = parse(from) ?? new Date(last.getTime() - (DEFAULT_KPI_DAYS - 1) * DAY_MS);
  if (first > last) [first, last] = [last, first];
  let days = Math.round((last.getTime() - first.getTime()) / DAY_MS) + 1;
  if (days > MAX_KPI_DAYS) {
    first = new Date(last.getTime() - (MAX_KPI_DAYS - 1) * DAY_MS);
    days = MAX_KPI_DAYS;
  }
  return { start: first, end: new Date(last.getTime() + DAY_MS), days };
}

/** part / whole as a percentage with one decimal; null when there is nothing to divide. */
export function pct(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/**
 * Rows to read, after sorting n values ascending, to get the median:
 * OFFSET and LIMIT (1 for odd n, 2 for even n). null when n is 0.
 */
export function medianSlice(n: number): { offset: number; limit: number } | null {
  if (n <= 0) return null;
  return n % 2 === 1 ? { offset: (n - 1) / 2, limit: 1 } : { offset: n / 2 - 1, limit: 2 };
}

export function medianOf(slice: number[]): number | null {
  if (!slice.length) return null;
  return slice.length === 1 ? slice[0] : (slice[0] + slice[1]) / 2;
}

/** BigInt / Decimal / string from a raw query → number (null stays null). */
export function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return v;
  const n = Number(String(v));
  return Number.isFinite(n) ? n : 0;
}

/** Every UTC day of the window as YYYY-MM-DD, so days with no request still show as 0. */
export function daysOf(start: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => new Date(start.getTime() + i * DAY_MS).toISOString().slice(0, 10));
}

/** A raw DATE() value (Date or string) → YYYY-MM-DD. */
export function dayKey(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}
