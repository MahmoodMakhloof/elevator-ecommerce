import { ReferralService } from './referral.service';

/**
 * Money paths of «هات زميلك» against an in-memory Prisma double: the sweep qualifies only after a
 * real deal / delivery that happened after the invite, the credit is made once (idempotency key +
 * unique walletTxId), and the cap, the review flag and an unknown currency stop the payout.
 */
type Row = Record<string, any>;

function setup(opts: { settings?: Record<string, string>; reveals?: Row[]; traderReveals?: Row[]; orders?: Row[]; walletCurrency?: string | null; countryCurrency?: string | null } = {}) {
  const settings: Record<string, string> = {
    'referral.enabled': '1',
    'referral.rewardAmounts': '{"EG":50}',
    'referral.monthlyCap': '10',
    'referral.withdrawable': '0',
    'referral.flagSameDevice': '1',
    'referral.qualifyOn': 'EITHER',
    'referral.qualifyWithinDays': '90',
    ...(opts.settings ?? {}),
  };
  const referrals: Row[] = [];
  const credits: Row[] = [];
  const match = (r: Row, where: Row = {}) =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v) return (v.in as unknown[]).includes(r[k]);
        if ('not' in v) return r[k] !== v.not && r[k] != null;
        if ('gte' in v) return r[k] && r[k] >= v.gte;
      }
      return r[k] === v;
    });
  const prisma: any = {
    systemSetting: {
      findMany: async ({ where }: any) => Object.entries(settings).filter(([k]) => where.key.in.includes(k)).map(([key, value]) => ({ key, value })),
      findFirst: async ({ where }: any) => (settings[where.key] !== undefined ? { key: where.key, value: settings[where.key] } : null),
      findUnique: async ({ where }: any) => (settings[where.key] !== undefined ? { key: where.key, value: settings[where.key] } : null),
    },
    referral: {
      findMany: async ({ where, take }: any) => referrals.filter((r) => match(r, where)).slice(0, take ?? 1e9),
      findUnique: async ({ where }: any) => referrals.find((r) => r.id === where.id || r.referredUserId === where.referredUserId) ?? null,
      updateMany: async ({ where, data }: any) => {
        const hit = referrals.filter((r) => match(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
      update: async ({ where, data }: any) => Object.assign(referrals.find((r) => r.id === where.id)!, data),
      count: async ({ where }: any) => referrals.filter((r) => match(r, where)).length,
    },
    partOfferContactReveal: {
      findMany: async ({ where }: any) => (where.userId ? (opts.reveals ?? []).filter((r) => where.userId.in.includes(r.userId)) : opts.traderReveals ?? []),
    },
    order: { findMany: async ({ where }: any) => (opts.orders ?? []).filter((o) => where.userId.in.includes(o.userId) && o.status === 'DELIVERED') },
    user: { findUnique: async () => ({ countryCode: 'EG' }) },
    country: { findUnique: async () => (opts.countryCurrency === null ? null : { currency: opts.countryCurrency ?? 'EGP' }) },
    customerWallet: { findUnique: async () => (opts.walletCurrency === null ? null : { currency: opts.walletCurrency ?? 'EGP' }) },
    notification: { create: async (x: any) => ({ id: 'n1', ...x.data }) },
    $transaction: async (fn: any) =>
      fn({
        customerWallet: { upsert: async () => ({ id: 'w1' }) },
        referral: { update: async ({ where, data }: any) => Object.assign(referrals.find((r) => r.id === where.id)!, data) },
      }),
  };
  const wallet: any = {
    applyEntryTx: jest.fn(async (_tx: any, walletId: string, p: any) => {
      if (credits.some((c) => c.idempotencyKey === p.idempotencyKey)) throw Object.assign(new Error('dup'), { code: 'P2002' });
      credits.push({ walletId, ...p });
      return { transactionId: `tx${credits.length}` };
    }),
  };
  const cronLock: any = { withLock: (_n: string, _t: number, fn: () => Promise<unknown>) => fn() };
  const svc = new ReferralService(prisma, wallet, cronLock);
  const add = (r: Partial<Row>) =>
    referrals.push({
      id: `r${referrals.length + 1}`, referrerId: 'inviter', referredUserId: `u${referrals.length + 1}`, countryCode: 'EG',
      status: 'PENDING', qualifiedAt: null, createdAt: new Date('2026-12-01T00:00:00Z'), ...r,
    });
  return { svc, referrals, credits, wallet, add };
}

const NOW = new Date('2026-12-10T00:00:00Z');

describe('ReferralService money paths', () => {
  it('a sign-up with no deal and no delivery earns nothing', async () => {
    const t = setup();
    t.add({});
    expect(await t.svc.sweep(NOW)).toEqual({ qualified: 0, paid: 0 });
    expect(t.credits).toHaveLength(0);
  });

  it('pays once after the first deal made after the invite', async () => {
    const t = setup({ reveals: [{ userId: 'u1', createdAt: new Date('2026-12-05T00:00:00Z') }] });
    t.add({});
    expect(await t.svc.sweep(NOW)).toEqual({ qualified: 1, paid: 1 });
    expect(t.credits).toEqual([expect.objectContaining({ amount: 50, reason: 'REFERRAL_REWARD', type: 'CREDIT', idempotencyKey: 'referral:r1:reward' })]);
    expect(t.referrals[0]).toMatchObject({ status: 'REWARDED', rewardCurrency: 'EGP' });
    // A second tick pays nothing more.
    await t.svc.sweep(NOW);
    expect(t.credits).toHaveLength(1);
  });

  it('a deal from before the invite does not count', async () => {
    const t = setup({ reveals: [{ userId: 'u1', createdAt: new Date('2026-11-20T00:00:00Z') }] });
    t.add({});
    expect((await t.svc.sweep(NOW)).qualified).toBe(0);
  });

  it('respects the setting: DELIVERED ignores deals, counts a delivered store order', async () => {
    const deal = setup({ settings: { 'referral.qualifyOn': 'DELIVERED' }, reveals: [{ userId: 'u1', createdAt: new Date('2026-12-05T00:00:00Z') }] });
    deal.add({});
    expect((await deal.svc.sweep(NOW)).paid).toBe(0);
    const order = setup({ settings: { 'referral.qualifyOn': 'DELIVERED' }, orders: [{ userId: 'u1', status: 'DELIVERED', createdAt: new Date('2026-12-03T00:00:00Z') }] });
    order.add({});
    expect((await order.svc.sweep(NOW)).paid).toBe(1);
  });

  it('an invited trader qualifies when a customer chooses their offer', async () => {
    const t = setup({ traderReveals: [{ createdAt: new Date('2026-12-05T00:00:00Z'), offer: { trader: { userId: 'u1' } } }] });
    t.add({});
    expect((await t.svc.sweep(NOW)).paid).toBe(1);
  });

  it('a flagged invite is qualified but waits for an admin', async () => {
    const t = setup({ reveals: [{ userId: 'u1', createdAt: new Date('2026-12-05T00:00:00Z') }] });
    t.add({ status: 'FLAGGED', flagReason: 'SAME_DEVICE' });
    expect(await t.svc.sweep(NOW)).toEqual({ qualified: 1, paid: 0 });
    expect(t.credits).toHaveLength(0);
    expect((await t.svc.approve('r1', 'admin1')).status).toBe('REWARDED');
    expect(t.credits).toHaveLength(1);
  });

  it('stops at the monthly cap', async () => {
    const t = setup({ settings: { 'referral.monthlyCap': '1' } });
    t.add({ status: 'REWARDED', rewardedAt: new Date('2026-12-02T00:00:00Z'), qualifiedAt: new Date('2026-12-02T00:00:00Z') });
    t.add({ qualifiedAt: new Date('2026-12-05T00:00:00Z') });
    expect((await t.svc.pay('r2', null, NOW)).status).toBe('CAPPED');
    expect(t.credits).toHaveLength(0);
  });

  it('never guesses a currency', async () => {
    const t = setup({ countryCurrency: null, walletCurrency: null });
    t.add({ qualifiedAt: new Date('2026-12-05T00:00:00Z') });
    expect((await t.svc.pay('r1', null, NOW)).status).toBe('HELD');
    expect(t.credits).toHaveLength(0);
  });

  it('a racing second payout is absorbed by the idempotency key', async () => {
    const t = setup();
    t.add({ qualifiedAt: new Date('2026-12-05T00:00:00Z') });
    await t.svc.pay('r1', null, NOW);
    t.referrals[0].status = 'PENDING'; // simulate the other worker reading before the first commit
    expect((await t.svc.pay('r1', null, NOW)).status).toBe('REWARDED');
    expect(t.credits).toHaveLength(1);
  });

  it('a rejected invite can never be approved', async () => {
    const t = setup();
    t.add({ status: 'FLAGGED' });
    await t.svc.reject('r1', 'admin1');
    await expect(t.svc.approve('r1', 'admin1')).rejects.toThrow();
  });
});
