/**
 * Opening hours editor model (PATCH /traders/me { openingHours }, docs/API_V2.md §4).
 * The screen edits a week of 7 days (Saturday first, the Egyptian work week), each
 * closed or with 1–2 ranges; this file converts to/from the API shape and runs the
 * same checks as the server so the trader sees the fix before sending.
 * Pure. Same model as the business app (mobile/apps/business/src/features/trader/hours/openingHoursModel.ts).
 */

/** PATCH /traders/me { openingHours } shape (docs/API_V2.md §4). */
export interface OpeningRange {
  day: number;
  open: string;
  close: string;
}
export interface OpeningHours {
  days: OpeningRange[];
  note?: string | null;
}

export interface DayRange {
  open: string;
  close: string;
}

export interface DayModel {
  day: number;
  ranges: DayRange[];
}

export interface HoursModel {
  days: DayModel[];
  note: string;
}

/** Saturday … Friday. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;
export const MAX_RANGES = 2;
export const NOTE_MAX = 120;
export const DEFAULT_RANGE: DayRange = { open: '09:00', close: '21:00' };

export function fromApi(h: OpeningHours | null): HoursModel {
  return {
    days: WEEK_ORDER.map((day) => ({
      day,
      ranges: (h?.days ?? []).filter((r) => r.day === day).slice(0, MAX_RANGES).map((r) => ({ open: r.open, close: r.close })),
    })),
    note: h?.note ?? '',
  };
}

/** Every day closed and no note = nothing to show customers: null clears the schedule on the server. */
export function isCleared(m: HoursModel): boolean {
  return m.days.every((d) => d.ranges.length === 0) && !m.note.trim();
}

/** The PATCH body; null when the trader cleared the schedule (docs/API_V2.md §4: null clears). */
export function toApi(m: HoursModel): OpeningHours | null {
  if (isCleared(m)) return null;
  const note = m.note.trim();
  return {
    days: m.days.flatMap((d) => d.ranges.map((r) => ({ day: d.day, open: r.open.trim(), close: r.close.trim() }))),
    ...(note ? { note } : {}),
  };
}

/** Every day closed, no note (the «مسح المواعيد» action; saving it sends null). */
export function clearedModel(m: HoursModel): HoursModel {
  return { days: m.days.map((d) => ({ ...d, ranges: [] })), note: '' };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

/** "9:5" / "٩:٠٠" / "0900" → "09:05" / "09:00"; anything else is returned as typed (the check flags it). */
export function normalizeTime(raw: string): string {
  const latin = raw.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[٫.]/g, ':').trim();
  const compact = /^(\d{3,4})$/.exec(latin);
  const m = compact ? /^(\d{1,2})(\d{2})$/.exec(compact[1]) : /^(\d{1,2}):(\d{1,2})$/.exec(latin);
  if (!m) return latin;
  return `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
}

/** Every time as the server expects it («9:5» → «09:05»), so a save right after typing (no blur) still passes. */
export function normalizeModel(m: HoursModel): HoursModel {
  return { ...m, days: m.days.map((d) => ({ ...d, ranges: d.ranges.map((r) => ({ open: normalizeTime(r.open), close: normalizeTime(r.close) })) })) };
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export type HoursError = 'time' | 'empty' | 'overlap';

/** Per day (keyed by `day`): the first problem, mirroring OPENING_HOURS_BAD_TIME / _EMPTY_RANGE / _OVERLAP. */
export function validate(m: HoursModel): Record<number, HoursError> {
  const out: Record<number, HoursError> = {};
  for (const d of m.days) {
    const spans: Array<[number, number]> = [];
    for (const r of d.ranges) {
      if (!TIME.test(r.open) || !TIME.test(r.close) || r.open === '24:00') {
        out[d.day] = 'time';
        break;
      }
      const a = minutes(r.open);
      const b = r.close === '24:00' ? 1440 : minutes(r.close);
      if (a === b) {
        out[d.day] = 'empty';
        break;
      }
      // close ≤ open runs past midnight and belongs to the opening day.
      spans.push([a, b < a ? b + 1440 : b]);
    }
    if (out[d.day] || spans.length < 2) continue;
    const [x, y] = spans.sort((p, q) => p[0] - q[0]);
    if (y[0] < x[1]) out[d.day] = 'overlap';
  }
  return out;
}
