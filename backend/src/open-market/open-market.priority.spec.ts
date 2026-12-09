import { OpenMarketDispatcher } from './open-market.dispatcher';
import { resetMarketSettingsCache } from './market-settings';

const NOW = new Date('2026-12-09T10:00:00Z');
const REQ = { id: 'r1', userId: 'u1', categoryId: null as string | null, countryCode: 'EG' };

/** In-memory prisma: traders (with the founding flag), dispatch rows, one request row. */
function fake(opts: { traders: Array<{ id: string; isFoundingTrader: boolean }>; settings?: Record<string, string>; held?: any[]; dispatches?: any[] }) {
  const dispatches: any[] = opts.dispatches ?? [];
  const requestUpdates: any[] = [];
  const prisma: any = {
    systemSetting: {
      findMany: jest.fn(async () => Object.entries(opts.settings ?? {}).map(([key, value]) => ({ key, value }))),
    },
    traderProfile: { findMany: jest.fn(async () => opts.traders) },
    partRequestCategory: { findMany: jest.fn(async () => []) },
    partRequestDispatch: {
      createMany: jest.fn(async ({ data }: any) => {
        for (const d of data) if (!dispatches.some((x) => x.requestId === d.requestId && x.traderId === d.traderId)) dispatches.push(d);
        return { count: data.length };
      }),
      findMany: jest.fn(async ({ where }: any) => {
        if (where?.trader?.isFoundingTrader) {
          const ids = new Set(opts.traders.filter((t) => t.isFoundingTrader).map((t) => t.id));
          return dispatches.filter((d) => d.requestId === where.requestId && ids.has(d.traderId));
        }
        return dispatches.filter((d) => d.requestId === where.requestId);
      }),
    },
    partRequest: {
      update: jest.fn(async (a: any) => { requestUpdates.push(a); return {}; }),
      updateMany: jest.fn(async (a: any) => { requestUpdates.push(a); return { count: 1 }; }),
      findMany: jest.fn(async () => opts.held ?? []),
    },
  };
  const d = new OpenMarketDispatcher(prisma, {} as any, {} as any, {} as any);
  (d as any).kick = jest.fn();
  return { d, prisma, dispatches, requestUpdates };
}

const FOUNDING3 = [
  { id: 'f1', isFoundingTrader: true },
  { id: 'f2', isFoundingTrader: true },
  { id: 'f3', isFoundingTrader: true },
  { id: 'o1', isFoundingTrader: false },
  { id: 'o2', isFoundingTrader: false },
];

describe('founding priority dispatch', () => {
  beforeEach(() => resetMarketSettingsCache());

  it('tells the founding traders first and holds the rest until the window ends', async () => {
    const { d, dispatches, requestUpdates } = fake({ traders: FOUNDING3 });
    const n = await d.enqueue(REQ, NOW);
    expect(n).toBe(5);
    expect(dispatches.map((x) => x.traderId).sort()).toEqual(['f1', 'f2', 'f3']);
    const hold = requestUpdates.find((u) => u.data.priorityReleaseAt);
    expect(hold.data.priorityReleaseAt.getTime()).toBe(NOW.getTime() + 10 * 60_000);
  });

  it('everyone at once when there are fewer founding traders than the minimum', async () => {
    const { d, dispatches, requestUpdates } = fake({ traders: [{ id: 'f1', isFoundingTrader: true }, { id: 'o1', isFoundingTrader: false }] });
    await d.enqueue(REQ, NOW);
    expect(dispatches).toHaveLength(2);
    expect(requestUpdates).toHaveLength(0);
  });

  it('everyone at once when the switch is off', async () => {
    const { d, dispatches } = fake({ traders: FOUNDING3, settings: { 'market.priorityEnabled': '0' } });
    await d.enqueue(REQ, NOW);
    expect(dispatches).toHaveLength(5);
  });

  it('release dispatches the others once, after the window, and clears the hold', async () => {
    const held = [{ ...REQ, status: 'OPEN', expiresAt: new Date(NOW.getTime() + 3_600_000), hiddenAt: null, priorityReleaseAt: new Date(NOW.getTime() - 1000) }];
    const { d, dispatches, requestUpdates } = fake({
      traders: FOUNDING3,
      held,
      dispatches: [{ requestId: 'r1', traderId: 'f1', declinedAt: null }, { requestId: 'r1', traderId: 'f2', declinedAt: null }, { requestId: 'r1', traderId: 'f3', declinedAt: null }],
    });
    expect(await d.releasePriority(NOW)).toBe(1);
    expect(dispatches.map((x) => x.traderId).sort()).toEqual(['f1', 'f2', 'f3', 'o1', 'o2']);
    expect(requestUpdates.some((u) => u.data.priorityReleaseAt === null)).toBe(true);
  });

  it('keeps holding inside the window while a founding trader has not answered', async () => {
    const held = [{ ...REQ, status: 'OPEN', expiresAt: new Date(NOW.getTime() + 3_600_000), hiddenAt: null, priorityReleaseAt: new Date(NOW.getTime() + 5 * 60_000) }];
    const { d, dispatches } = fake({
      traders: FOUNDING3,
      held,
      dispatches: [{ requestId: 'r1', traderId: 'f1', declinedAt: new Date() }, { requestId: 'r1', traderId: 'f2', declinedAt: null }],
    });
    expect(await d.releasePriority(NOW)).toBe(0);
    expect(dispatches).toHaveLength(2);
  });

  it('releases early when every founding trader declined', async () => {
    const held = [{ ...REQ, status: 'OPEN', expiresAt: new Date(NOW.getTime() + 3_600_000), hiddenAt: null, priorityReleaseAt: new Date(NOW.getTime() + 5 * 60_000) }];
    const { d } = fake({
      traders: FOUNDING3,
      held,
      dispatches: ['f1', 'f2', 'f3'].map((traderId) => ({ requestId: 'r1', traderId, declinedAt: new Date() })),
    });
    expect(await d.releasePriority(NOW)).toBe(1);
  });
});
