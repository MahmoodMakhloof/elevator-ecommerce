import { localClock, normalizeOpeningHours, openingStatus, readOpeningHours } from './opening-hours';

const CAIRO = 'Africa/Cairo';
// Sat–Thu 09:00–21:00, Friday closed (Egyptian shop week).
const WEEK = { days: [6, 0, 1, 2, 3, 4].map((day) => ({ day, open: '09:00', close: '21:00' })) };

/** A UTC instant whose Cairo local time is the given weekday/time (Cairo is UTC+2 in December). */
const cairo = (iso: string) => new Date(iso);

describe('opening hours: normalize', () => {
  it('sorts ranges and keeps a trimmed note', () => {
    const h = normalizeOpeningHours({ days: [{ day: 3, open: '16:00', close: '22:00' }, { day: 3, open: '09:00', close: '13:00' }], note: '  بعد العصر بموعد  ' });
    expect(h).toEqual({ days: [{ day: 3, open: '09:00', close: '13:00' }, { day: 3, open: '16:00', close: '22:00' }], note: 'بعد العصر بموعد' });
  });

  it('null clears; empty days is allowed (note only)', () => {
    expect(normalizeOpeningHours(null)).toBeNull();
    expect(normalizeOpeningHours({ days: [] })).toEqual({ days: [] });
  });

  it('rejects bad input with a code', () => {
    const code = (v: unknown) => {
      try {
        normalizeOpeningHours(v);
        return 'ok';
      } catch (e) {
        return (e as { code: string }).code;
      }
    };
    expect(code('9-5')).toBe('OPENING_HOURS_BAD_SHAPE');
    expect(code({ days: [{ day: 7, open: '09:00', close: '10:00' }] })).toBe('OPENING_HOURS_BAD_DAY');
    expect(code({ days: [{ day: 1, open: '9:00', close: '10:00' }] })).toBe('OPENING_HOURS_BAD_TIME');
    expect(code({ days: [{ day: 1, open: '24:00', close: '10:00' }] })).toBe('OPENING_HOURS_BAD_TIME');
    expect(code({ days: [{ day: 1, open: '10:00', close: '10:00' }] })).toBe('OPENING_HOURS_EMPTY_RANGE');
    expect(code({ days: [1, 2, 3].map(() => ({ day: 1, open: '01:00', close: '02:00' })) })).toBe('OPENING_HOURS_TOO_MANY_RANGES');
    expect(code({ days: [{ day: 1, open: '09:00', close: '14:00' }, { day: 1, open: '13:00', close: '18:00' }] })).toBe('OPENING_HOURS_OVERLAP');
    expect(code({ days: [{ day: 1, open: '18:00', close: '02:00' }] })).toBe('ok');
    expect(code({ days: [{ day: 1, open: '09:00', close: '24:00' }] })).toBe('ok');
  });

  it('rejects overlaps across midnight, including Saturday night into Sunday', () => {
    const code = (v: unknown) => {
      try {
        normalizeOpeningHours(v);
        return 'ok';
      } catch (e) {
        return (e as { code: string }).code;
      }
    };
    // Monday 18:00–03:00 runs into Tuesday 02:00–…
    expect(code({ days: [{ day: 1, open: '18:00', close: '03:00' }, { day: 2, open: '02:00', close: '06:00' }] })).toBe('OPENING_HOURS_OVERLAP');
    // Saturday 20:00–04:00 runs into Sunday 01:00.
    expect(code({ days: [{ day: 6, open: '20:00', close: '04:00' }, { day: 0, open: '01:00', close: '05:00' }] })).toBe('OPENING_HOURS_OVERLAP');
    // Touching is fine: Monday 18:00–03:00, Tuesday from 03:00.
    expect(code({ days: [{ day: 1, open: '18:00', close: '03:00' }, { day: 2, open: '03:00', close: '09:00' }] })).toBe('ok');
    // Closing exactly at midnight never spills.
    expect(code({ days: [{ day: 1, open: '18:00', close: '24:00' }, { day: 2, open: '00:00', close: '09:00' }] })).toBe('ok');
  });

  it('readOpeningHours tolerates odd stored JSON', () => {
    expect(readOpeningHours(undefined)).toBeNull();
    expect(readOpeningHours({ days: 'x' })).toBeNull();
    expect(readOpeningHours(WEEK)?.days).toHaveLength(6);
  });
});

describe('opening hours: status in the trader time zone', () => {
  it('localClock reads Cairo time', () => {
    // 2026-12-05 is a Saturday; 10:30 UTC = 12:30 Cairo.
    expect(localClock(cairo('2026-12-05T10:30:00Z'), CAIRO)).toEqual({ day: 6, minute: 12 * 60 + 30 });
    expect(localClock(cairo('2026-12-05T10:30:00Z'), 'Not/AZone')).toEqual({ day: 6, minute: 10 * 60 + 30 });
  });

  it('open now: closes at 21:00', () => {
    expect(openingStatus(WEEK, CAIRO, cairo('2026-12-05T10:30:00Z'))).toEqual({ openNow: true, closesAt: '21:00', opensAt: null });
  });

  it('Thursday night → closed, next opening Saturday 09:00 (Friday off)', () => {
    // Thursday 2026-12-03 20:00 UTC = 22:00 Cairo.
    expect(openingStatus(WEEK, CAIRO, cairo('2026-12-03T20:00:00Z'))).toEqual({ openNow: false, closesAt: null, opensAt: { day: 6, time: '09:00' } });
  });

  it('overnight range counts after midnight, including Saturday → Sunday wrap', () => {
    const late = { days: [{ day: 6, open: '18:00', close: '02:00' }] };
    // Sunday 2026-12-06 00:30 Cairo = Saturday 22:30 UTC.
    expect(openingStatus(late, CAIRO, cairo('2026-12-05T22:30:00Z'))).toEqual({ openNow: true, closesAt: '02:00', opensAt: null });
    // Sunday 03:00 Cairo: closed, next Saturday 18:00.
    expect(openingStatus(late, CAIRO, cairo('2026-12-06T01:00:00Z'))).toEqual({ openNow: false, closesAt: null, opensAt: { day: 6, time: '18:00' } });
  });

  it('no hours → null; empty schedule (note only) → null too', () => {
    expect(openingStatus(null, CAIRO, new Date())).toBeNull();
    expect(openingStatus({ days: [] }, CAIRO, new Date())).toBeNull();
  });
});
