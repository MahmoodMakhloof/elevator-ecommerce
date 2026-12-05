/**
 * Trader opening hours (TraderProfile.openingHours), optional. The trader sets
 * a weekly schedule on PATCH /traders/me; the customer sees it, with «مفتوح
 * حتى 9 م» worked out in the trader's country time zone, when they reveal the
 * contact (docs/API_V2.md). Pure functions, unit-tested in opening-hours.spec.ts.
 *
 * Stored shape (normalized):
 *   { days: [{ day: 0..6 (0 = Sunday), open: "HH:MM", close: "HH:MM" }], note?: string }
 * - up to 2 ranges per day (split shifts), sorted by day then open time;
 * - close "24:00" = midnight; close <= open = the range runs past midnight
 *   (e.g. 18:00–02:00) and belongs to the day it opens;
 * - a day with no range is closed. `{ days: [] }` = no fixed hours (note only):
 *   openingStatus is then null, like having no hours at all;
 * - ranges never overlap, also across midnight (an overnight range must end
 *   before the next day's first range opens).
 */

export interface OpeningRange {
  day: number;
  open: string;
  close: string;
}

export interface OpeningHours {
  days: OpeningRange[];
  note?: string;
}

export interface OpeningStatus {
  /** Open right now in the trader's time zone. */
  openNow: boolean;
  /** "HH:MM" the current range closes at (when open now). */
  closesAt: string | null;
  /** Next opening (when closed now): weekday 0..6 and "HH:MM"; null if the schedule is empty. */
  opensAt: { day: number; time: string } | null;
}

export const MAX_RANGES_PER_DAY = 2;
export const MAX_NOTE_LENGTH = 120;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Error code → i18n key (traders.service answers 400 in the trader's language). */
export const OPENING_HOURS_MESSAGE_KEYS = {
  OPENING_HOURS_BAD_SHAPE: 'trader.openingHours.badShape',
  OPENING_HOURS_BAD_DAY: 'trader.openingHours.badDay',
  OPENING_HOURS_BAD_TIME: 'trader.openingHours.badTime',
  OPENING_HOURS_EMPTY_RANGE: 'trader.openingHours.emptyRange',
  OPENING_HOURS_TOO_MANY_RANGES: 'trader.openingHours.tooManyRanges',
  OPENING_HOURS_OVERLAP: 'trader.openingHours.overlap',
} as const;

export class OpeningHoursError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

function minutes(hhmm: string): number {
  if (hhmm === '24:00') return 24 * 60;
  const m = HHMM.exec(hhmm);
  if (!m) throw new OpeningHoursError('OPENING_HOURS_BAD_TIME');
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Validates and normalizes what the trader sent. `null` clears the hours.
 * Throws OpeningHoursError (code) on bad input; the caller maps it to 400.
 */
export function normalizeOpeningHours(input: unknown): OpeningHours | null {
  if (input === null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw new OpeningHoursError('OPENING_HOURS_BAD_SHAPE');
  const raw = input as { days?: unknown; note?: unknown };
  if (!Array.isArray(raw.days) || raw.days.length > 7 * MAX_RANGES_PER_DAY) throw new OpeningHoursError('OPENING_HOURS_BAD_SHAPE');
  const days: OpeningRange[] = raw.days.map((d) => {
    if (!d || typeof d !== 'object') throw new OpeningHoursError('OPENING_HOURS_BAD_SHAPE');
    const { day, open, close } = d as Record<string, unknown>;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) throw new OpeningHoursError('OPENING_HOURS_BAD_DAY');
    if (typeof open !== 'string' || typeof close !== 'string' || open === '24:00') throw new OpeningHoursError('OPENING_HOURS_BAD_TIME');
    const o = minutes(open);
    const c = minutes(close);
    if (o === c) throw new OpeningHoursError('OPENING_HOURS_EMPTY_RANGE');
    return { day, open, close };
  });
  days.sort((a, b) => a.day - b.day || minutes(a.open) - minutes(b.open));
  for (let d = 0; d < 7; d++) {
    const ranges = days.filter((r) => r.day === d);
    if (ranges.length > MAX_RANGES_PER_DAY) throw new OpeningHoursError('OPENING_HOURS_TOO_MANY_RANGES');
    // Same-day ranges must not overlap (an overnight range is the day's last).
    for (let i = 1; i < ranges.length; i++) {
      const prevEnd = endOf(ranges[i - 1]);
      if (minutes(ranges[i].open) < prevEnd) throw new OpeningHoursError('OPENING_HOURS_OVERLAP');
    }
  }
  // A range running past midnight must end before the next day's first range
  // opens (Saturday night wraps to Sunday).
  for (let d = 0; d < 7; d++) {
    const ranges = days.filter((r) => r.day === d);
    const last = ranges[ranges.length - 1];
    if (!last) continue;
    const spill = endOf(last) - 24 * 60;
    if (spill <= 0) continue;
    const next = days.find((r) => r.day === (d + 1) % 7);
    if (next && minutes(next.open) < spill) throw new OpeningHoursError('OPENING_HOURS_OVERLAP');
  }
  const out: OpeningHours = { days };
  if (raw.note !== undefined && raw.note !== null) {
    if (typeof raw.note !== 'string') throw new OpeningHoursError('OPENING_HOURS_BAD_SHAPE');
    const note = raw.note.trim().slice(0, MAX_NOTE_LENGTH);
    if (note) out.note = note;
  }
  return out;
}

/** End minute of a range counted from its own day's midnight (> 1440 when it runs past midnight). */
function endOf(r: OpeningRange): number {
  const o = minutes(r.open);
  const c = minutes(r.close);
  return c > o ? c : c + 24 * 60;
}

/** Stored JSON → hours, tolerant of odd data (returns null rather than throwing). */
export function readOpeningHours(v: unknown): OpeningHours | null {
  if (v === null || v === undefined) return null;
  try {
    return normalizeOpeningHours(v);
  } catch {
    return null;
  }
}

/** Weekday (0 = Sunday) and minute of day of `now` in `timeZone` (falls back to UTC). */
export function localClock(now: Date, timeZone: string | null | undefined): { day: number; minute: number } {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = fmt(timeZone || 'UTC');
  } catch {
    parts = fmt('UTC');
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const hour = Number(get('hour')) % 24;
  return { day: day < 0 ? 0 : day, minute: hour * 60 + Number(get('minute')) };
}

/** Open now / closes at / next opening, in the trader's country time zone; null without fixed hours. */
export function openingStatus(hours: OpeningHours | null, timeZone: string | null | undefined, now: Date): OpeningStatus | null {
  // No schedule, or no fixed hours (`{ days: [] }`, note only): nothing to say.
  if (!hours || !hours.days.length) return null;
  const { day, minute } = localClock(now, timeZone);
  // Minutes since the start of the week (Sunday 00:00), local.
  const t = day * 1440 + minute;
  const WEEK = 7 * 1440;
  for (const r of hours.days) {
    const start = r.day * 1440 + minutes(r.open);
    const end = r.day * 1440 + endOf(r);
    // Check this week and the wrap from last week (Saturday night → Sunday).
    for (const shift of [0, -WEEK]) {
      if (t >= start + shift && t < end + shift) return { openNow: true, closesAt: r.close === '24:00' ? '00:00' : r.close, opensAt: null };
    }
  }
  let best: { at: number; r: OpeningRange } | null = null;
  for (const r of hours.days) {
    let at = r.day * 1440 + minutes(r.open);
    if (at <= t) at += WEEK;
    if (!best || at < best.at) best = { at, r };
  }
  return { openNow: false, closesAt: null, opensAt: best ? { day: best.r.day, time: best.r.open } : null };
}
