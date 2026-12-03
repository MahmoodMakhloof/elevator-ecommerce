import {
  defaultQuietWindow,
  getQuietWindow,
  hourInQuietWindow,
  isQuietHours,
  isQuietNow,
  localHour,
  resetQuietWindowCache,
} from './quiet-hours';

const at = (iso: string) => new Date(iso);

describe('quiet hours', () => {
  const W = { start: 22, end: 8 };

  it('registry default is 22 -> 8', () => {
    expect(defaultQuietWindow()).toEqual({ start: 22, end: 8 });
  });

  it('reads the local hour of the country time zone (UTC for unknown)', () => {
    expect(localHour('Africa/Cairo', at('2026-12-01T19:30:00Z'))).toBe(21);
    expect(localHour('Asia/Riyadh', at('2026-12-01T19:30:00Z'))).toBe(22);
    expect(localHour('Asia/Kuwait', at('2026-12-01T21:00:00Z'))).toBe(0);
    expect(localHour(null, at('2026-12-01T05:00:00Z'))).toBe(5);
    expect(localHour('Mars/Olympus_Mons', at('2026-12-01T05:00:00Z'))).toBe(5);
  });

  it('wrap-around window: boundaries are start-inclusive, end-exclusive', () => {
    expect(hourInQuietWindow(21, W)).toBe(false);
    expect(hourInQuietWindow(22, W)).toBe(true);
    expect(hourInQuietWindow(0, W)).toBe(true);
    expect(hourInQuietWindow(7, W)).toBe(true);
    expect(hourInQuietWindow(8, W)).toBe(false);
    expect(hourInQuietWindow(13, W)).toBe(false);
  });

  it('same-day window (1 -> 6) does not wrap', () => {
    const w = { start: 1, end: 6 };
    expect(hourInQuietWindow(0, w)).toBe(false);
    expect(hourInQuietWindow(1, w)).toBe(true);
    expect(hourInQuietWindow(5, w)).toBe(true);
    expect(hourInQuietWindow(6, w)).toBe(false);
    expect(hourInQuietWindow(23, w)).toBe(false);
  });

  it('start == end disables quiet hours', () => {
    for (let h = 0; h < 24; h++) expect(hourInQuietWindow(h, { start: 22, end: 22 })).toBe(false);
  });

  it('is evaluated per country time zone', () => {
    const instant = at('2026-12-01T19:30:00Z');
    expect(isQuietHours('Africa/Cairo', instant, W)).toBe(false); // 21:30
    expect(isQuietHours('Asia/Riyadh', instant, W)).toBe(true); // 22:30
    expect(isQuietHours('Asia/Dubai', at('2026-12-01T04:30:00Z'), W)).toBe(false); // 08:30
    expect(isQuietHours('Africa/Cairo', at('2026-12-01T22:00:00+02:00'), W)).toBe(true);
  });

  describe('settings reader + cache', () => {
    beforeEach(() => resetQuietWindowCache());

    it('reads stored hours and hits the DB once within the cache window', async () => {
      const findMany = jest.fn().mockResolvedValue([
        { key: 'notifications.quietStartHour', value: '23' },
        { key: 'notifications.quietEndHour', value: '7' },
      ]);
      const prisma = { systemSetting: { findMany } };
      expect(await getQuietWindow(prisma)).toEqual({ start: 23, end: 7 });
      expect(await isQuietNow(prisma, 'Africa/Cairo', at('2026-12-01T22:30:00+02:00'))).toBe(false);
      expect(await isQuietNow(prisma, 'Africa/Cairo', at('2026-12-01T23:30:00+02:00'))).toBe(true);
      expect(findMany).toHaveBeenCalledTimes(1);
    });

    it('falls back to the default when nothing usable is stored or the read fails', async () => {
      expect(await getQuietWindow({ systemSetting: { findMany: jest.fn().mockResolvedValue([{ key: 'notifications.quietStartHour', value: '99' }]) } })).toEqual({ start: 22, end: 8 });
      resetQuietWindowCache();
      expect(await getQuietWindow({ systemSetting: { findMany: jest.fn().mockRejectedValue(new Error('db down')) } })).toEqual({ start: 22, end: 8 });
    });
  });
});
