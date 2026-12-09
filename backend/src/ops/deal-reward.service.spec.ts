import { DealRewardService } from './deal-reward.service';

const NOW = new Date('2026-12-10T12:00:00Z');

function setup(opts: { rated?: boolean; traderOutcome?: string | null; paidThisMonth?: number; amounts?: string; walletCurrency?: string | null } = {}) {
  const rewards: any[] = [];
  const prisma: any = {
    systemSetting: {
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => ({ value: opts.amounts ?? '{"EG": 10}' })),
    },
    marketDeal: {
      findMany: jest.fn(async () => [{ id: 'd1' }]),
      findUnique: jest.fn(async () => ({ id: 'd1', userId: 'u1', requestId: 'r1', traderId: 't1', countryCode: 'EG', outcome: 'BOUGHT', market: 'OPEN' })),
    },
    partOfferContactReveal: { findFirst: jest.fn(async () => ({ traderOutcome: opts.traderOutcome ?? null })) },
    review: { findFirst: jest.fn(async () => (opts.rated === false ? null : { id: 'rv1' })) },
    country: { findUnique: jest.fn(async () => ({ currency: 'EGP' })) },
    customerWallet: {
      findUnique: jest.fn(async () => (opts.walletCurrency === null ? null : { currency: opts.walletCurrency ?? 'EGP' })),
      upsert: jest.fn(async () => ({ id: 'w1' })),
    },
    dealConfirmReward: {
      count: jest.fn(async () => opts.paidThisMonth ?? 0),
      findMany: jest.fn(async () => rewards.filter((r) => r.status === 'PAID').map(() => ({ dealId: 'd1' })).slice(0, 0)),
      findUnique: jest.fn(async ({ where }: any) => rewards.find((r) => (where.dealId ? r.dealId === where.dealId : r.id === where.id)) ?? null),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: 'x1', ...data };
        rewards.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const r = rewards.find((x) => x.id === where.id);
        Object.assign(r, data);
        return r;
      }),
    },
    user: { findUnique: jest.fn(async () => ({ locale: 'ar' })) },
    notification: { create: jest.fn(async () => ({ id: 'n1' })) },
  };
  prisma.$transaction = (fn: any) => fn(prisma);
  const wallet = { applyEntryTx: jest.fn(async () => ({ transactionId: 'tx1', balanceAfter: 10, replayed: false })) };
  const cronLock = { withLock: jest.fn() } as any;
  return { prisma, wallet, rewards, svc: new DealRewardService(prisma, wallet as any, cronLock) };
}

describe('DealRewardService', () => {
  it('pays a rated, confirmed deal once with a keyed wallet credit', async () => {
    const { svc, wallet, rewards } = setup();
    expect(await svc.consider('d1', null, NOW)).toBe('PAID');
    expect(wallet.applyEntryTx).toHaveBeenCalledWith(
      expect.anything(),
      'w1',
      expect.objectContaining({ type: 'CREDIT', reason: 'DEAL_CONFIRM_REWARD', amount: 10, idempotencyKey: 'deal-reward:r1' }),
    );
    expect(rewards[0].status).toBe('PAID');
    // A second pass changes nothing and credits nothing.
    expect(await svc.consider('d1', null, NOW)).toBe('PAID');
    expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
  });

  it('waits for the rating and creates no row', async () => {
    const { svc, rewards, wallet } = setup({ rated: false });
    expect(await svc.consider('d1', null, NOW)).toBe('WAIT');
    expect(rewards).toHaveLength(0);
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it('holds a deal the trader disputes, and an admin can still pay it', async () => {
    const { svc, rewards, wallet } = setup({ traderOutcome: 'NOT_SOLD' });
    expect(await svc.consider('d1', null, NOW)).toBe('HELD');
    expect(rewards[0]).toEqual(expect.objectContaining({ status: 'HELD', reason: 'TRADER_DISPUTE' }));
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    expect(await svc.approve('x1', 'admin1')).toEqual({ status: 'PAID' });
    expect(rewards[0]).toEqual(expect.objectContaining({ status: 'PAID', reviewedById: 'admin1' }));
  });

  it('caps per month', async () => {
    const { svc, rewards } = setup({ paidThisMonth: 5 });
    expect(await svc.consider('d1', null, NOW)).toBe('CAPPED');
    expect(rewards[0].reason).toBe('MONTHLY_CAP');
  });

  it('pays nothing where no amount is set', async () => {
    const { svc, wallet } = setup({ amounts: '{}' });
    expect(await svc.consider('d1', null, NOW)).toBe('SKIP');
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it('never pays into a wallet of another currency', async () => {
    const { svc, wallet } = setup({ walletCurrency: 'SAR' });
    expect(await svc.consider('d1', null, NOW)).toBe('HELD');
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it('a rejected reward stays rejected', async () => {
    const { svc, rewards, wallet } = setup({ traderOutcome: 'NOT_SOLD' });
    await svc.consider('d1', null, NOW);
    expect(await svc.reject('x1', 'admin1')).toEqual({ status: 'REJECTED' });
    expect(await svc.consider('d1', null, NOW)).toBe('REJECTED');
    expect(rewards[0].status).toBe('REJECTED');
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });
});
