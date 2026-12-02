import { MarketInsightsService } from './market-insights.service';

/**
 * QUOTA phase race: the month's count and the new offer's insert are one
 * atomic step. Inside the creating transaction the trader row is locked
 * FOR UPDATE first and the count runs on that transaction, so two offers sent
 * at once serialise: the second sees the first and is refused.
 */
describe('MarketInsightsService.assertCanSendNew (atomic quota)', () => {
  const now = new Date('2026-12-10T10:00:00Z');

  function setup(phase: string, used: number) {
    const order: string[] = [];
    const prisma: any = {
      systemSetting: { findMany: jest.fn(async () => [{ key: 'market.phase', value: phase }, { key: 'market.freeOffersPerMonth', value: '20' }]), findUnique: jest.fn(async () => null) },
      marketTraderPlan: { findUnique: jest.fn(async () => null) },
      partOffer: { count: jest.fn(async () => { order.push('outer-count'); return 0; }) },
    };
    const tx: any = {
      $queryRaw: jest.fn(async () => { order.push('lock'); return []; }),
      partOffer: { count: jest.fn(async () => { order.push('tx-count'); return used; }) },
    };
    const svc = new MarketInsightsService(prisma);
    (svc as any).settings = async () => ({ phase, freeOffersPerMonth: 20, subscriptionPrices: {}, rescueHours: 6 });
    return { svc, tx, order, prisma };
  }

  it('locks the trader row, then counts inside the transaction', async () => {
    const { svc, tx, order } = setup('QUOTA', 19);
    await svc.assertCanSendNew('t-1', 'ar', now, tx);
    expect(order).toEqual(['lock', 'tx-count']);
    const sql = tx.$queryRaw.mock.calls[0][0].join('?');
    expect(sql).toContain('FROM trader_profiles WHERE id = ? FOR UPDATE');
  });

  it('refuses the offer that would exceed the quota (402)', async () => {
    const { svc, tx } = setup('QUOTA', 20);
    await expect(svc.assertCanSendNew('t-1', 'ar', now, tx)).rejects.toThrow();
  });

  it('OPEN phase takes no lock', async () => {
    const { svc, tx } = setup('OPEN', 999);
    await svc.assertCanSendNew('t-1', 'ar', now, tx);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
