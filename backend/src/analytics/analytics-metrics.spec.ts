import { EVENT_CATALOGUE } from './event-catalogue';
import {
  FUNNELS,
  MAX_RANGE_DAYS,
  activeUsersBySurface,
  dailyActiveSeries,
  metricsWindow,
  northStarSeries,
  weekStartOf,
  weekStarts,
  withConversion,
} from './analytics-metrics';

const NOW = new Date('2026-12-03T12:00:00Z'); // a Thursday

describe('metrics window', () => {
  it('defaults to the last 12 weeks ending today (inclusive)', () => {
    const w = metricsWindow(undefined, undefined, NOW);
    expect(w.to).toBe('2026-12-03');
    expect(w.from).toBe('2026-09-11');
    expect(w.end.toISOString()).toBe('2026-12-04T00:00:00.000Z');
  });

  it('swaps a reversed range and clamps a too-long one', () => {
    expect(metricsWindow('2026-12-01', '2026-11-01', NOW)).toMatchObject({ from: '2026-11-01', to: '2026-12-01' });
    const w = metricsWindow('2020-01-01', '2026-12-01', NOW);
    expect((w.end.getTime() - w.start.getTime()) / 864e5).toBe(MAX_RANGE_DAYS);
  });

  it('ignores malformed dates', () => {
    expect(metricsWindow('nope', '2026-13-45', NOW).to).toBe('2026-12-03');
  });
});

describe('weeks (Saturday start)', () => {
  it('maps every day to its Saturday', () => {
    expect(weekStartOf('2026-11-28')).toBe('2026-11-28'); // Saturday
    expect(weekStartOf('2026-12-03')).toBe('2026-11-28'); // Thursday
    expect(weekStartOf('2026-12-04')).toBe('2026-11-28'); // Friday
    expect(weekStartOf('2026-12-05')).toBe('2026-12-05'); // next Saturday
    expect(weekStartOf(new Date('2026-12-03T23:59:00Z'))).toBe('2026-11-28');
  });

  it('lists the weeks of a window', () => {
    expect(weekStarts(new Date('2026-11-20T00:00:00Z'), new Date('2026-12-04T00:00:00Z'))).toEqual(['2026-11-14', '2026-11-21', '2026-11-28']);
  });
});

describe('north-star: confirmed deals per week', () => {
  const start = new Date('2026-11-14T00:00:00Z');
  const end = new Date('2026-12-04T00:00:00Z');

  it('sums BOUGHT (open + used) and HIRED (services) per week, zero-filling empty weeks', () => {
    const r = northStarSeries(
      [
        { day: '2026-11-22', market: 'OPEN', n: 3 },
        { day: new Date('2026-11-25T00:00:00Z'), market: 'USED', n: BigInt(1) },
        { day: '2026-11-27', market: 'SERVICES', n: '2' },
        { day: '2026-11-29', market: 'OPEN', n: 4 },
        { day: '2026-11-29', market: 'WHAT', n: 9 },
        { day: '2026-10-01', market: 'OPEN', n: 99 },
      ],
      start,
      end,
      NOW,
    );
    expect(r.series).toEqual([
      { weekStart: '2026-11-14', open: 0, used: 0, services: 0, total: 0 },
      { weekStart: '2026-11-21', open: 3, used: 1, services: 2, total: 6 },
      { weekStart: '2026-11-28', open: 4, used: 0, services: 0, total: 4 },
    ]);
    expect(r.total).toBe(10);
    expect(r.lastFullWeek?.weekStart).toBe('2026-11-21');
    expect(r.thisWeekSoFar?.total).toBe(4);
    expect(r.changePct).toBeNull(); // previous full week had 0
  });

  it('reports the change between the last two full weeks', () => {
    const r = northStarSeries(
      [
        { day: '2026-11-15', market: 'OPEN', n: 4 },
        { day: '2026-11-22', market: 'OPEN', n: 5 },
      ],
      start,
      end,
      NOW,
    );
    expect(r.changePct).toBe(25);
  });
});

describe('funnels', () => {
  it('only reference catalogued events and props', () => {
    for (const f of FUNNELS) {
      expect(f.steps.length).toBeGreaterThanOrEqual(2);
      for (const s of f.steps) {
        const spec = EVENT_CATALOGUE[s.event];
        expect(spec).toBeDefined();
        if (s.distinctBy) expect(Object.keys(spec.props)).toContain(s.distinctBy);
        for (const k of Object.keys(s.where ?? {})) expect(Object.keys(spec.props)).toContain(k);
      }
    }
  });

  it('counts each confirmed deal once (distinct by refId), even if re-answered', () => {
    for (const f of FUNNELS) {
      const deal = f.steps.find((s) => s.event === 'deal.answered');
      if (deal) expect(deal.distinctBy).toBe('refId');
    }
  });

  it('computes conversion from the previous and the first step', () => {
    expect(withConversion([{ key: 'a', label: 'A', count: 200 }, { key: 'b', label: 'B', count: 50 }, { key: 'c', label: 'C', count: 0 }, { key: 'd', label: 'D', count: 0 }])).toEqual([
      { key: 'a', label: 'A', count: 200, fromPrevious: null, fromFirst: null },
      { key: 'b', label: 'B', count: 50, fromPrevious: 25, fromFirst: 25 },
      { key: 'c', label: 'C', count: 0, fromPrevious: 0, fromFirst: 0 },
      { key: 'd', label: 'D', count: 0, fromPrevious: null, fromFirst: 0 },
    ]);
  });
});

describe('active users', () => {
  it('returns every client surface in a stable order', () => {
    const r = activeUsersBySurface([{ surface: 'WEB_CLIENT', users: BigInt(7), signedIn: BigInt(2), events: BigInt(40) }]);
    expect(r.map((x) => x.surface)).toEqual(['CUSTOMER_APP', 'BUSINESS_APP', 'WEB_CLIENT', 'WEB_TRADER', 'WEB_ADMIN']);
    expect(r[2]).toEqual({ surface: 'WEB_CLIENT', users: 7, signedIn: 2, events: 40 });
    expect(r[0].users).toBe(0);
  });

  it('builds a zero-filled daily series', () => {
    const d = dailyActiveSeries([{ day: '2026-12-02', surface: 'CUSTOMER_APP', users: 3 }], new Date('2026-12-01T00:00:00Z'), new Date('2026-12-03T00:00:00Z'));
    expect(d).toEqual([
      { day: '2026-12-01', CUSTOMER_APP: 0, BUSINESS_APP: 0, WEB_CLIENT: 0, WEB_TRADER: 0, WEB_ADMIN: 0 },
      { day: '2026-12-02', CUSTOMER_APP: 3, BUSINESS_APP: 0, WEB_CLIENT: 0, WEB_TRADER: 0, WEB_ADMIN: 0 },
    ]);
  });
});
