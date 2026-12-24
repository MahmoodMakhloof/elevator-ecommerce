import { AnalyticsDashboardService, COUNT_FROM_KEY } from './analytics-dashboard.service';

const NOW = new Date('2026-12-24T14:00:00Z');

/** Records the dates each query was asked for. */
function make(stored?: string) {
  const asked: Date[][] = [];
  const prisma: any = {
    $queryRaw: jest.fn((strings: any, ...values: any[]) => {
      const flat = (v: any): any[] => (v && typeof v === 'object' && Array.isArray(v.values) ? v.values : [v]);
      asked.push(values.flatMap(flat).filter((v) => v instanceof Date));
      return Promise.resolve([]);
    }),
    systemSetting: {
      findUnique: jest.fn().mockResolvedValue(stored === undefined ? null : { value: stored }),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  return { svc: new AnalyticsDashboardService(prisma), prisma, asked };
}
const earliest = (asked: Date[][]) => new Date(Math.min(...asked.flat().map((d) => d.getTime()))).toISOString();

describe('«المؤشرات» — the counting start', () => {
  it('adds up nothing before it, in the funnels, the active users and the confirmed deals', async () => {
    const { svc, asked } = make('2026-12-24T12:00:00.000Z');
    const r = await svc.overview({ from: '2026-10-02', to: '2026-12-24' }, NOW);
    expect(earliest(asked)).toBe('2026-12-24T12:00:00.000Z');
    expect(r.countFrom).toBe('2026-12-24T12:00:00.000Z');
    // The page keeps the window it was asked for: the weeks before are there, empty.
    expect(r.window).toEqual({ from: '2026-10-02', to: '2026-12-24', countryCode: null });
    expect(r.northStar.series[0].weekStart).toBe('2026-09-26');
    expect(r.activeUsers.daily).toHaveLength(1);
  });

  it('shows the earlier numbers when asked, and always when there is no start', async () => {
    const all = make('2026-12-24T12:00:00.000Z');
    await all.svc.overview({ from: '2026-12-01', to: '2026-12-24', all: '1' }, NOW);
    expect(earliest(all.asked)).toBe('2026-11-28T00:00:00.000Z'); // the Saturday of the first week

    const none = make();
    expect((await none.svc.overview({ from: '2026-12-01', to: '2026-12-24' }, NOW)).countFrom).toBeNull();
    expect(earliest(none.asked)).toBe('2026-11-28T00:00:00.000Z');
  });

  it('changes nothing for a window that begins after it', async () => {
    const { svc, asked } = make('2026-12-01T00:00:00.000Z');
    await svc.overview({ from: '2026-12-19', to: '2026-12-24' }, NOW);
    expect(earliest(asked)).toBe('2026-12-19T00:00:00.000Z');
  });

  it('a broken value counts as no start', async () => {
    expect(await make('soon').svc.countFrom()).toBeNull();
    expect(await make('').svc.countFrom()).toBeNull();
  });

  it('restart marks this moment and who did it; no event is touched', async () => {
    const { svc, prisma } = make();
    expect(await svc.restart('admin-1', NOW)).toEqual({ countFrom: NOW.toISOString() });
    expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: COUNT_FROM_KEY }, update: { value: NOW.toISOString(), updatedBy: 'admin-1' } }),
    );
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
