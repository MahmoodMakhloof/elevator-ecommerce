import { MarketSubscriptionsService } from './market-subscriptions.service';

/** GET /trader/market/plan: a team member sees plan + usage, never the owner's wallet or payments. */
describe('MarketSubscriptionsService.plan for team members', () => {
  const usage = { phase: 'QUOTA', show: true, tier: 'FREE', limited: true, used: 3, limit: 20, remaining: 17, resetsAt: null, subscribedUntil: null };
  const make = () => {
    const prisma: any = {
      traderProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'biz1', isActive: true, countryCode: 'EG', companyName: 'Lift Co', user: { locale: 'ar' } }),
      },
      marketSubscription: { findMany: jest.fn().mockResolvedValue([{ id: 's1', amount: '100.0000', status: 'ACTIVE' }]) },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    };
    const wallet: any = { getBalance: jest.fn().mockResolvedValue(950) };
    const geo: any = { country: jest.fn().mockResolvedValue({ code: 'EG', currency: 'EGP', currencyDecimals: 2 }) };
    const insights: any = {
      settings: jest.fn().mockResolvedValue({ phase: 'QUOTA', freeOffersPerMonth: 20, subscriptionPrices: {} }),
      usage: jest.fn().mockResolvedValue(usage),
    };
    const svc = new MarketSubscriptionsService(prisma, {} as any, geo, wallet, {} as any, insights);
    return { svc, prisma, wallet };
  };

  it('member: plan and usage only; the wallet and the payment history are never read', async () => {
    const { svc, prisma, wallet } = make();
    const res: any = await svc.plan('owner1', new Date('2026-12-06T10:00:00Z'), { member: true });
    expect(res.phase).toBe('QUOTA');
    expect(res.usage).toEqual(usage);
    expect(res.freeOffersPerMonth).toBe(20);
    expect('walletBalance' in res).toBe(false);
    expect('history' in res).toBe(false);
    expect('bankDetails' in res).toBe(false);
    expect(wallet.getBalance).not.toHaveBeenCalled();
    expect(prisma.marketSubscription.findMany).not.toHaveBeenCalled();
  });

  it('owner: unchanged (wallet balance and history included)', async () => {
    const { svc, wallet } = make();
    const res: any = await svc.plan('owner1', new Date('2026-12-06T10:00:00Z'));
    expect(res.walletBalance).toBe(950);
    expect(res.history).toEqual([{ id: 's1', amount: 100, status: 'ACTIVE' }]);
    expect(wallet.getBalance).toHaveBeenCalledWith('owner1');
  });
});
