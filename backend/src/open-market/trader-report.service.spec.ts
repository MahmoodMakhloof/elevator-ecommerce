import { TraderReportService } from './trader-report.service';

const NOW = new Date('2026-12-09T09:00:00Z');

function prismaFor(opts: { rows: any[]; peers?: any[]; category?: boolean; shop?: number; trader?: boolean }) {
  return {
    systemSetting: { findMany: jest.fn(async () => [{ key: 'growth.traderReportMissedLimit', value: '5' }]) },
    traderProfile: {
      findUnique: jest.fn(async () =>
        opts.trader === false
          ? null
          : {
              id: 'me',
              countryCode: 'EG',
              monthlyReportOptOut: false,
              countryRef: { timezone: 'Africa/Cairo' },
              interestCategories: opts.category === false ? [] : [{ category: { id: 'cat1', name: 'Doors', nameAr: 'أبواب' } }],
            },
      ),
      update: jest.fn(async () => ({})),
    },
    partRequestDispatch: { findMany: jest.fn(async () => opts.rows) },
    partRequestAttribution: { count: jest.fn(async () => opts.shop ?? 0) },
    $queryRaw: jest.fn(async () => opts.peers ?? []),
  } as any;
}

const row = (id: string, over: any = {}) => ({
  createdAt: new Date('2026-12-02T10:00:00Z'),
  seenAt: null,
  declinedAt: null,
  ...over,
  request: {
    id,
    reference: `PR-${id}`,
    title: `t ${id}`,
    status: 'CLOSED',
    expiresAt: new Date('2026-12-05T10:00:00Z'),
    hiddenAt: null,
    offers: [],
    ...(over.request ?? {}),
  },
});

describe('TraderReportService.report', () => {
  it('reads the month in the trader zone and maps dispatches, offers and reveals', async () => {
    const prisma = prismaFor({
      rows: [
        row('a', { seenAt: new Date('2026-12-02T10:01:00Z'), request: { offers: [{ createdAt: new Date('2026-12-02T10:15:00Z'), reveals: [{ id: 'r' }] }] } }),
        row('b'),
      ],
      peers: [
        { traderId: 'me', received: BigInt(2), replied: BigInt(1) },
        { traderId: 'x', received: BigInt(3), replied: BigInt(3) },
      ],
      shop: 4,
    });
    const r = await new TraderReportService(prisma).report('me', 0, NOW);
    const where = prisma.partRequestDispatch.findMany.mock.calls[0][0].where;
    expect(where.traderId).toBe('me');
    expect(where.createdAt.gte.toISOString()).toBe('2026-11-30T22:00:00.000Z');
    expect(where.createdAt.lt.toISOString()).toBe('2026-12-31T22:00:00.000Z');
    expect(r).toMatchObject({
      month: '2026-12',
      period: 'current',
      received: 2,
      seen: 1,
      replied: 1,
      chosen: 1,
      responseMinutes: 15,
      missedCount: 1,
      rank: { rank: 2, of: 2 },
      rankCategory: { id: 'cat1', name: 'Doors', nameAr: 'أبواب' },
      shopRequests: 4,
      timezone: 'Africa/Cairo',
    });
  });

  it('no category → no rank; unknown trader → null', async () => {
    const r = await new TraderReportService(prismaFor({ rows: [], category: false })).report('me', -1, NOW);
    expect(r?.rank).toBeNull();
    expect(r?.month).toBe('2026-11');
    expect(r?.period).toBe('previous');
    expect(await new TraderReportService(prismaFor({ rows: [], trader: false })).report('me', 0, NOW)).toBeNull();
  });

  it('opt-out writes only the trader preference', async () => {
    const prisma = prismaFor({ rows: [] });
    expect(await new TraderReportService(prisma).setOptOut('me', true)).toEqual({ monthlyReportOptOut: true });
    expect(prisma.traderProfile.update).toHaveBeenCalledWith({ where: { id: 'me' }, data: { monthlyReportOptOut: true } });
  });
});
