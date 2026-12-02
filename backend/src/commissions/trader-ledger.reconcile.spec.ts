import { TraderLedgerService } from './trader-ledger.service';

/** Balances derive from the ledger; the cached total is only compared. */
describe('TraderLedgerService reconciliation', () => {
  const chain = [
    { id: 'e1', traderId: 't1', entryType: 'ACCRUED', amount: 100, balanceBefore: 0, balanceAfter: 100, idempotencyKey: 'ACCRUED:r1', createdAt: new Date(1) },
    { id: 'e2', traderId: 't1', entryType: 'PAID', amount: -40, balanceBefore: 100, balanceAfter: 60, idempotencyKey: 'PAID:invoice:i1', createdAt: new Date(2) },
  ];

  function make(cached: number) {
    const prisma: any = {
      traderProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 't1', companyName: 'S', commissionBalance: cached }),
        findMany: jest.fn().mockResolvedValue([{ id: 't1' }]),
      },
      commissionLedgerEntry: {
        findMany: jest.fn().mockResolvedValue(chain),
        groupBy: jest.fn().mockResolvedValue([{ traderId: 't1' }]),
      },
    };
    return { prisma, service: new TraderLedgerService(prisma) };
  }

  it('verifyLedgerBalance: Σ ledger amounts vs cached balance', async () => {
    const ok = await make(60).service.verifyLedgerBalance('t1');
    expect(ok.calculatedBalance).toBe(60);
    expect(ok.storedBalance).toBe(60);
    expect(ok.balanceMatch).toBe(true);
    expect(ok.integrity).toBe(true);

    const drift = await make(75).service.verifyLedgerBalance('t1');
    expect(drift.balanceMatch).toBe(false);
    expect(drift.discrepancy).toBe(15);
    expect(drift.integrity).toBe(false);
  });

  it('reconcileAllTraders lists only inconsistent traders, read-only', async () => {
    const good = make(60);
    expect((await good.service.reconcileAllTraders()).inconsistent).toEqual([]);

    const bad = make(10);
    const res = await bad.service.reconcileAllTraders();
    expect(res.traders).toBe(1);
    expect(res.inconsistent).toEqual([
      { traderId: 't1', companyName: 'S', cachedBalance: 10, ledgerBalance: 60, cacheDrift: -50, chainBreaks: 0, duplicateKeys: 0 },
    ]);
    expect(bad.prisma.traderProfile.update).toBeUndefined();
  });
});
