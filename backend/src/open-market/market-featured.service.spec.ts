import { MarketFeaturedService } from './market-featured.service';
import { MarketInsightsService } from './market-insights.service';
import { DEFAULT_MARKET_SETTINGS } from './market-phase';

/**
 * Growth item 8 — «ظهور مميز»: money paths (wallet debit once, idempotent;
 * bank transfer → receipt → admin approval), capacity, and the switch.
 */
describe('MarketFeaturedService', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const ON = { ...DEFAULT_MARKET_SETTINGS, featuredEnabled: true, featuredPrices: { EG: { '*': 300, cat1: 500 } }, featuredMaxPerCategory: 2 };

  const make = (opts: { settings?: any; booked?: Array<{ traderId: string }>; balance?: number; currency?: string; current?: Date | null; row?: any } = {}) => {
    const created: any[] = [];
    const updates: any[] = [];
    const prisma: any = {
      traderProfile: {
        findUnique: jest.fn(async (a: any) =>
          a.where.userId
            ? { id: 'tr1', isActive: true, countryCode: 'EG', user: { locale: 'ar' }, interestCategories: [{ categoryId: 'cat1', category: { id: 'cat1', name: 'Doors', nameAr: 'أبواب' } }] }
            : { id: a.where.id, countryCode: 'EG' },
        ),
        findMany: jest.fn(async () => []),
      },
      category: {
        findUnique: jest.fn(async (a: any) => ({ id: a.where.id, name: 'Doors', nameAr: 'أبواب', parentId: null })),
        findMany: jest.fn(async () => []),
      },
      marketFeaturedPlacement: {
        findMany: jest.fn(async () => opts.booked ?? []),
        findFirst: jest.fn(async (a: any) => (a.where.walletTransactionId ? null : opts.current ? { endsAt: opts.current } : null)),
        findUnique: jest.fn(async () => opts.row ?? null),
        findUniqueOrThrow: jest.fn(async (a: any) => ({ id: a.where.id, status: 'X' })),
        create: jest.fn(async (a: any) => {
          created.push(a.data);
          return { id: `p${created.length}`, ...a.data };
        }),
        update: jest.fn(async (a: any) => {
          updates.push(a);
          return {};
        }),
        updateMany: jest.fn(async () => ({ count: 1 })),
        count: jest.fn(async () => 0),
      },
      walletTransaction: { findUnique: jest.fn(async () => null) },
      notification: { create: jest.fn(async () => ({ id: 'n1' })) },
      $queryRaw: jest.fn(async () => [{ balance: opts.balance ?? 1000 }]),
    };
    prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));
    const wallet: any = {
      getOrCreateWallet: jest.fn(async () => ({ id: 'w1' })),
      getBalance: jest.fn(async () => opts.balance ?? 1000),
      applyEntryTx: jest.fn(async () => ({ transactionId: 'tx1', balanceAfter: 500 })),
      recordWalletAudit: jest.fn(async () => undefined),
    };
    const geo: any = { country: jest.fn(async () => ({ code: 'EG', currency: opts.currency ?? 'EGP', currencyDecimals: 2 })) };
    const insights: any = { settings: jest.fn(async () => opts.settings ?? ON) };
    const notifications: any = { create: jest.fn(async () => ({})) };
    const assets: any = {
      resolveReceiptForAttach: jest.fn(async () => ({ asset: { id: 'a1' }, url: '/r.jpg' })),
      claimExclusive: jest.fn(async () => undefined),
    };
    const svc = new MarketFeaturedService(prisma, notifications, geo, wallet, assets, insights);
    return { svc, prisma, wallet, created, updates, notifications };
  };

  const err = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e: any) {
      return e.getResponse ? e.getResponse() : e;
    }
    throw new Error('expected a rejection');
  };

  describe('switch off (default)', () => {
    it('GET answers { enabled: false } and reads nothing else', async () => {
      const { svc, wallet, prisma } = make({ settings: DEFAULT_MARKET_SETTINGS });
      expect(await svc.plan('u1', now)).toEqual({ enabled: false });
      expect(wallet.getBalance).not.toHaveBeenCalled();
      expect(prisma.marketFeaturedPlacement.findMany).not.toHaveBeenCalled();
    });

    it('a purchase is refused with FEATURED_OFF and nothing is debited', async () => {
      const { svc, wallet, created } = make({ settings: DEFAULT_MARKET_SETTINGS });
      const r: any = await err(svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('FEATURED_OFF');
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
      expect(created).toHaveLength(0);
    });

    it('an admin placement still saves (testing) but the trader is not notified', async () => {
      const { svc, created, prisma } = make({ settings: { ...DEFAULT_MARKET_SETTINGS } });
      await svc.adminCreate({ traderId: 'tr9', categoryId: 'cat1', months: 1 }, 'admin1', now);
      expect(created[0]).toMatchObject({ method: 'ADMIN', status: 'ACTIVE', amount: 0, currency: 'EGP', reviewedById: 'admin1' });
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('no customer effect: featuredIds is empty without touching placements', async () => {
      const prisma: any = {
        systemSetting: { findMany: jest.fn(async () => []) },
        marketFeaturedPlacement: { findMany: jest.fn(async () => [{ traderId: 't1' }]) },
        category: { findUnique: jest.fn(async () => ({ parentId: null })) },
      };
      const insights = new MarketInsightsService(prisma);
      jest.spyOn(insights, 'settings').mockResolvedValue(DEFAULT_MARKET_SETTINGS);
      expect((await insights.featuredIds(['t1'], 'cat1', 'EG', now)).size).toBe(0);
      expect(prisma.marketFeaturedPlacement.findMany).not.toHaveBeenCalled();
    });
  });

  describe('switch on', () => {
    it('featuredIds: live ACTIVE placements in the category or its parent, this country only', async () => {
      const prisma: any = {
        marketFeaturedPlacement: { findMany: jest.fn(async () => [{ traderId: 't1' }]) },
        category: { findUnique: jest.fn(async () => ({ parentId: 'parent' })) },
      };
      const insights = new MarketInsightsService(prisma);
      jest.spyOn(insights, 'settings').mockResolvedValue(ON as any);
      const ids = await insights.featuredIds(['t1', 't2'], 'child', 'EG', now);
      expect([...ids]).toEqual(['t1']);
      const where = prisma.marketFeaturedPlacement.findMany.mock.calls[0][0].where;
      expect(where).toEqual({
        traderId: { in: ['t1', 't2'] },
        categoryId: { in: ['child', 'parent'] },
        countryCode: 'EG',
        status: 'ACTIVE',
        startsAt: { lte: now },
        endsAt: { gt: now },
      });
    });

    it('only one of my own categories can be featured', async () => {
      const { svc } = make();
      const r: any = await err(svc.create('u1', { categoryId: 'other', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('FEATURED_CATEGORY');
    });

    it('no price for my country: FEATURED_NOT_AVAILABLE', async () => {
      const { svc } = make({ settings: { ...ON, featuredPrices: { SA: { '*': 10 } } } });
      const r: any = await err(svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('FEATURED_NOT_AVAILABLE');
    });

    it('a full category: FEATURED_FULL, nothing debited', async () => {
      const { svc, wallet } = make({ booked: [{ traderId: 'x' }, { traderId: 'y' }] });
      const r: any = await err(svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('FEATURED_FULL');
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    });

    it('wallet: one debit of the category price × months, keyed by the placement, active at once', async () => {
      const { svc, wallet, created, updates } = make();
      await svc.create('u1', { categoryId: 'cat1', months: 2, method: 'WALLET' }, now);
      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({ traderId: 'tr1', categoryId: 'cat1', countryCode: 'EG', months: 2, amount: 1000, currency: 'EGP', method: 'WALLET', status: 'ACTIVE' });
      expect(created[0].startsAt.getTime()).toBe(now.getTime());
      expect(created[0].endsAt.toISOString()).toBe('2027-02-09T12:00:00.000Z');
      expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
      expect(wallet.applyEntryTx.mock.calls[0][2]).toMatchObject({ type: 'DEBIT', amount: 1000, idempotencyKey: 'market-featured:p1' });
      expect(updates[0]).toEqual({ where: { id: 'p1' }, data: { walletTransactionId: 'tx1' } });
      expect(wallet.recordWalletAudit).toHaveBeenCalledTimes(1);
    });

    it('wallet: a client key becomes the ledger key (a retry replays instead of paying twice)', async () => {
      const { svc, wallet } = make();
      await svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET', idempotencyKey: 'retry-key-123' }, now);
      expect(wallet.applyEntryTx.mock.calls[0][2].idempotencyKey).toBe('market-featured-client:tr1:retry-key-123');
    });

    it('wallet: a replayed client key returns the first placement without a second debit', async () => {
      const { svc, wallet, prisma } = make();
      prisma.walletTransaction.findUnique = jest.fn(async () => ({ id: 'tx0', createdAt: new Date(now.getTime() - 60_000) }));
      prisma.marketFeaturedPlacement.findFirst = jest.fn(async (a: any) => (a.where.walletTransactionId === 'tx0' ? { id: 'first' } : null));
      const res: any = await svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET', idempotencyKey: 'retry-key-123' }, now);
      expect(res.replayed).toBe(true);
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    });

    it('wallet: insufficient balance is refused before any row or debit', async () => {
      const { svc, wallet, created } = make({ balance: 100 });
      const r: any = await err(svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('WALLET_INSUFFICIENT');
      expect(created).toHaveLength(0);
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    });

    it('wallet: another currency must use a bank transfer', async () => {
      const { svc } = make({ currency: 'SAR' });
      const r: any = await err(svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now));
      expect(r.code).toBe('WALLET_CURRENCY');
    });

    it('a second purchase starts when my current placement ends', async () => {
      const ends = new Date('2026-12-20T00:00:00Z');
      const { svc, created } = make({ current: ends });
      await svc.create('u1', { categoryId: 'cat1', months: 1, method: 'WALLET' }, now);
      expect(created[0].startsAt.getTime()).toBe(ends.getTime());
    });

    it('bank transfer: a PENDING row and no debit', async () => {
      const { svc, wallet, created } = make();
      await svc.create('u1', { categoryId: 'cat1', months: 1, method: 'BANK_TRANSFER' }, now);
      expect(created[0]).toMatchObject({ method: 'BANK_TRANSFER', amount: 500, currency: 'EGP' });
      expect(created[0].status).toBeUndefined(); // PENDING is the column default
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
    });
  });

  describe('admin review', () => {
    it('approve needs a submitted receipt', async () => {
      const { svc } = make({ row: { id: 'p1', status: 'PENDING', proofImageUrl: null } });
      await expect(svc.approve('p1', 'admin1', now)).rejects.toThrow('submitted receipt');
    });

    it('approve activates for the paid months and notifies the trader', async () => {
      const row = { id: 'p1', traderId: 'tr1', categoryId: 'cat1', countryCode: 'EG', months: 3, status: 'RECEIPT_SUBMITTED', proofImageUrl: '/r.jpg' };
      const { svc, updates, prisma } = make({ row });
      await svc.approve('p1', 'admin1', now);
      expect(updates[0].data).toMatchObject({ status: 'ACTIVE', reviewedById: 'admin1' });
      expect(updates[0].data.endsAt.toISOString()).toBe('2027-03-09T12:00:00.000Z');
      expect(prisma.notification.create).toHaveBeenCalled();
    });

    it('approve refuses when the category filled up meanwhile', async () => {
      const row = { id: 'p1', traderId: 'tr1', categoryId: 'cat1', countryCode: 'EG', months: 1, status: 'RECEIPT_SUBMITTED', proofImageUrl: '/r.jpg' };
      const { svc, updates } = make({ row, booked: [{ traderId: 'x' }, { traderId: 'y' }] });
      const r: any = await err(svc.approve('p1', 'admin1', now));
      expect(r.code).toBe('FEATURED_FULL');
      expect(updates).toHaveLength(0);
    });

    it('reject only an open placement', async () => {
      const { svc, prisma } = make({ row: { traderId: 'tr1' } });
      prisma.marketFeaturedPlacement.updateMany = jest.fn(async () => ({ count: 0 }));
      await expect(svc.reject('p1', 'admin1', 'blurry', now)).rejects.toThrow('can no longer be rejected');
    });

    it('end: an active placement ends now, never extended', async () => {
      const { svc, prisma } = make({ row: { status: 'ACTIVE', endsAt: new Date('2027-01-01T00:00:00Z') } });
      await svc.adminEnd('p1', 'admin1', now);
      const data = prisma.marketFeaturedPlacement.updateMany.mock.calls[0][0].data;
      expect(data.status).toBe('CANCELLED');
      expect(data.endsAt.getTime()).toBe(now.getTime());
    });
  });
});
