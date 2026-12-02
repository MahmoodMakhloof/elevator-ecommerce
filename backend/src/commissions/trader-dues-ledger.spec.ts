import { appendTraderLedgerEntries, ledgerKeys } from './trader-dues-ledger';
import { reconcileLedger } from './ledger-invariants';

/**
 * The one ledger writer against an in-memory transaction double: the rows it
 * writes, the cache it moves, and the exactly-once guarantee.
 */
function makeTx(initialCache = 0) {
  const rows: any[] = [];
  const trader = { id: 't1', commissionBalance: initialCache };
  const tx: any = {
    // Not an array → ledger-lock falls back to the model reads below.
    $queryRaw: jest.fn(async () => undefined),
    commissionLedgerEntry: {
      findFirst: jest.fn(async ({ where, orderBy }: any) => {
        if (where?.idempotencyKey) return rows.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null;
        if (orderBy) return rows.filter((r) => r.traderId === where.traderId).slice(-1)[0] ?? null;
        return null;
      }),
      create: jest.fn(async ({ data }: any) => {
        if (rows.some((r) => r.idempotencyKey === data.idempotencyKey)) throw new Error('P2002 unique idempotencyKey');
        const row = { id: `e${rows.length + 1}`, ...data };
        rows.push(row);
        return row;
      }),
    },
    traderProfile: {
      update: jest.fn(async ({ data }: any) => {
        const c = data.commissionBalance;
        trader.commissionBalance = Math.round((trader.commissionBalance + (c.increment ?? 0) - (c.decrement ?? 0)) * 100) / 100;
        return trader;
      }),
    },
  };
  return { tx, rows, trader };
}

describe('appendTraderLedgerEntries', () => {
  it('locks the trader row before reading the chain', async () => {
    const { tx } = makeTx();
    await appendTraderLedgerEntries(tx, 't1', [
      { entryType: 'ACCRUED', amount: 75, idempotencyKey: ledgerKeys.accrued('r1'), description: 'x' },
    ]);
    const sql = String(tx.$queryRaw.mock.calls[0][0]).toLowerCase();
    expect(sql).toContain('trader_profiles');
    expect(sql).toContain('for update');
  });

  it('chains entries and moves the cache by the net, as one atomic increment/decrement', async () => {
    const { tx, rows, trader } = makeTx();
    const res = await appendTraderLedgerEntries(tx, 't1', [
      { entryType: 'DEPOSIT_PAYABLE', amount: -1000, idempotencyKey: ledgerKeys.heldPayable('r1'), description: 'held' },
      { entryType: 'ACCRUED', amount: 75, idempotencyKey: ledgerKeys.accrued('r1'), description: 'dues', metadata: { takenFromHeld: true } },
    ]);
    expect(rows.map((r) => [r.balanceBefore, r.amount, r.balanceAfter])).toEqual([
      [0, -1000, -1000],
      [-1000, 75, -925],
    ]);
    expect(rows[1].createdAt.getTime()).toBeGreaterThan(rows[0].createdAt.getTime());
    expect(tx.traderProfile.update).toHaveBeenCalledTimes(1);
    expect(tx.traderProfile.update.mock.calls[0][0].data).toEqual({ commissionBalance: { decrement: 925 } });
    expect(trader.commissionBalance).toBe(-925);
    expect(res.created).toBe(2);
    expect(Number(res.delta)).toBe(-925);
  });

  it('idempotent accrual: a replay writes nothing and leaves the cache alone', async () => {
    const { tx, rows, trader } = makeTx();
    const accrue = () =>
      appendTraderLedgerEntries(tx, 't1', [
        { entryType: 'ACCRUED', amount: 150, idempotencyKey: ledgerKeys.accrued('r1'), description: 'dues' },
      ]);
    await accrue();
    const replay = await accrue();
    expect(rows).toHaveLength(1);
    expect(replay.created).toBe(0);
    expect(replay.skipped).toEqual(['ACCRUED:r1']);
    expect(replay.entries[0].id).toBe('e1');
    expect(tx.traderProfile.update).toHaveBeenCalledTimes(1);
    expect(trader.commissionBalance).toBe(150);
  });

  it('a payment cannot double-apply', async () => {
    const { tx, rows, trader } = makeTx();
    await appendTraderLedgerEntries(tx, 't1', [
      { entryType: 'ACCRUED', amount: 1000, idempotencyKey: ledgerKeys.accrued('r1'), description: 'dues' },
    ]);
    const pay = () =>
      appendTraderLedgerEntries(tx, 't1', [
        { entryType: 'PAID', amount: -1000, idempotencyKey: ledgerKeys.invoicePaid('inv-1'), invoiceId: 'inv-1', description: 'paid' },
      ]);
    await pay();
    await pay();
    expect(rows.filter((r) => r.entryType === 'PAID')).toHaveLength(1);
    expect(trader.commissionBalance).toBe(0);
  });

  it('sum of entries = cached balance = chain tip after a mixed history', async () => {
    const { tx, rows, trader } = makeTx();
    const steps: Array<[string, number, string]> = [
      ['ACCRUED', 300.25, ledgerKeys.accrued('r1')],
      ['ACCRUED', 99.75, ledgerKeys.accrued('r2')],
      ['REVERSED', -50, ledgerKeys.reversed('r2', 'ret-1')],
      ['WAIVED', -49.75, ledgerKeys.waived('r2')],
      ['PAID', -300.25, ledgerKeys.invoicePaid('inv-1')],
      ['DEPOSIT_PAYABLE', -400, ledgerKeys.heldPayable('r3')],
      ['PAYOUT', 400, ledgerKeys.supplierPayout('t1', 'TRX-1')],
    ];
    for (const [entryType, amount, idempotencyKey] of steps) {
      await appendTraderLedgerEntries(tx, 't1', [{ entryType: entryType as any, amount, idempotencyKey, description: entryType }]);
    }
    const rec = reconcileLedger(rows, trader.commissionBalance);
    expect(rec.consistent).toBe(true);
    expect(rec.ledgerBalance).toBe(0);
    expect(rows[rows.length - 1].balanceAfter).toBe(0);
  });

  it('cacheAlreadyApplied (legacy backfill) writes the entry but not the cache', async () => {
    const { tx, rows, trader } = makeTx(80);
    await appendTraderLedgerEntries(
      tx,
      't1',
      [{ entryType: 'ACCRUED', amount: 80, idempotencyKey: ledgerKeys.accrued('old'), description: 'backfill' }],
      { cacheAlreadyApplied: true },
    );
    expect(rows).toHaveLength(1);
    expect(tx.traderProfile.update).not.toHaveBeenCalled();
    expect(reconcileLedger(rows, trader.commissionBalance).consistent).toBe(true);
  });

  it('refuses an entry without an idempotency key, before touching anything', async () => {
    const { tx, rows } = makeTx();
    await expect(
      appendTraderLedgerEntries(tx, 't1', [{ entryType: 'ACCRUED', amount: 1, idempotencyKey: '', description: 'x' }]),
    ).rejects.toThrow(/idempotency key/);
    expect(rows).toHaveLength(0);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
