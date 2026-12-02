import { dayKey, daysOf, kpiWindow, medianOf, medianSlice, num, pct } from './open-market-admin.util';
import { isTraderMuted } from './open-market-admin.filters';

describe('open-market admin helpers', () => {
  const now = new Date('2026-11-30T15:00:00Z');

  it('defaults the KPI window to the last 30 UTC days including today', () => {
    const w = kpiWindow(undefined, undefined, now);
    expect(w.days).toBe(30);
    expect(w.start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('swaps a reversed window and caps it at 366 days', () => {
    const w = kpiWindow('2026-11-10', '2026-11-01', now);
    expect([w.start.toISOString().slice(0, 10), w.days]).toEqual(['2026-11-01', 10]);
    expect(kpiWindow('2020-01-01', '2026-11-30', now).days).toBe(366);
  });

  it('median slices and values', () => {
    expect(medianSlice(0)).toBeNull();
    expect(medianSlice(5)).toEqual({ offset: 2, limit: 1 });
    expect(medianSlice(4)).toEqual({ offset: 1, limit: 2 });
    expect(medianOf([10, 20])).toBe(15);
    expect(medianOf([7])).toBe(7);
    expect(medianOf([])).toBeNull();
  });

  it('percentages, numbers and days', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(1, 0)).toBeNull();
    expect(num(BigInt(5))).toBe(5);
    expect(num('2.5')).toBe(2.5);
    expect(num(null)).toBe(0);
    expect(daysOf(new Date('2026-11-29T00:00:00Z'), 2)).toEqual(['2026-11-29', '2026-11-30']);
    expect(dayKey(new Date('2026-11-29T00:00:00Z'))).toBe('2026-11-29');
  });

  it('a mute without an end date lasts until lifted; with one, until it passes', () => {
    expect(isTraderMuted({ marketMutedAt: null, marketMutedUntil: null }, now)).toBe(false);
    expect(isTraderMuted({ marketMutedAt: now, marketMutedUntil: null }, now)).toBe(true);
    expect(isTraderMuted({ marketMutedAt: now, marketMutedUntil: new Date('2026-12-01T00:00:00Z') }, now)).toBe(true);
    expect(isTraderMuted({ marketMutedAt: now, marketMutedUntil: new Date('2026-11-30T00:00:00Z') }, now)).toBe(false);
  });
});
