import { GrowthKpisService } from './growth-kpis.service';

/** The SQL the funnel runs: a Montra deal Montra cancelled is not a confirmed deal (nor margin). */
describe('GrowthKpisService — funnel deals', () => {
  it('leaves cancelled Montra deals out of the confirmed deals join', async () => {
    const sqls: string[] = [];
    const prisma: any = {
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
        // Prisma.sql fragments carry their text in `.sql` / `.strings`; plain values are ignored.
        const parts = [strings.join('?'), ...values.map((v: any) => (v && typeof v === 'object' && 'strings' in v ? v.strings.join('?') : ''))];
        sqls.push(parts.join(' '));
        return Promise.resolve([]);
      }),
      growthCampaignSpend: { findMany: jest.fn().mockResolvedValue([]) },
      whatsAppConversation: { count: jest.fn().mockResolvedValue(0) },
      region: { findMany: jest.fn().mockResolvedValue([]) },
      traderProfile: { findMany: jest.fn().mockResolvedValue([]) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new GrowthKpisService(prisma);
    await svc.report({} as any, new Date('2026-12-09T12:00:00Z'));
    const funnel = sqls.find((s) => s.includes('market_deals'));
    expect(funnel).toBeDefined();
    expect(funnel).toMatch(/fulfilmentStatus IS NULL OR d\.fulfilmentStatus <> 'CANCELLED'/);
  });
});
