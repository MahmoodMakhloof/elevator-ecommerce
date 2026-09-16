import { Prisma } from '@prisma/client';
import { Decimal, toDecimal } from '../common/money.util';

/**
 * Serialize every write to one trader's commission ledger.
 *
 * Each ledger entry chains off the previous entry's balanceAfter. Two
 * transactions that read "the latest entry" at the same time (two deliveries,
 * a delivery and a reversal, a payment and a waiver) both chain off the same
 * row, and the ledger forks: balanceBefore/After no longer add up even though
 * the atomic commissionBalance increment stays right.
 *
 * Locking the trader_profiles row first makes the read-latest-then-append
 * sequence exclusive per trader. Every ledger writer must call this before
 * reading the previous entry. Lock order: the order/sub-order row (if any),
 * then the trader row, then commission records.
 */
export async function lockTraderLedger(
  tx: Prisma.TransactionClient,
  traderId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM trader_profiles WHERE id = ${traderId} FOR UPDATE`;
}

interface LatestEntryRow {
  balanceAfter: unknown;
  createdAt: Date;
}

/**
 * The trader's latest ledger entry, read with a locking read.
 *
 * Under MySQL REPEATABLE READ a plain SELECT reads the transaction's snapshot,
 * which is fixed at its first non-locking read — often before this
 * transaction queued behind the trader lock. A plain read would then miss the
 * entry the lock holder just committed and fork the chain anyway. A locking
 * read always sees the latest committed row.
 */
async function latestEntry(
  tx: Prisma.TransactionClient,
  traderId: string,
): Promise<LatestEntryRow | null> {
  const rows = await tx.$queryRaw<LatestEntryRow[]>`
    SELECT balanceAfter, createdAt FROM commission_ledger_entries
    WHERE traderId = ${traderId}
    ORDER BY createdAt DESC, id DESC
    LIMIT 1
    FOR UPDATE`;
  if (Array.isArray(rows)) return rows[0] ?? null;
  // Unit-test doubles without SQL: fall back to the model read.
  return tx.commissionLedgerEntry.findFirst({
    where: { traderId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { balanceAfter: true, createdAt: true },
  });
}

/** Balance after the trader's latest ledger entry. Call after lockTraderLedger. */
export async function latestLedgerBalance(
  tx: Prisma.TransactionClient,
  traderId: string,
): Promise<Decimal> {
  const previous = await latestEntry(tx, traderId);
  return toDecimal((previous?.balanceAfter as any) ?? 0);
}

/**
 * A createdAt strictly after the trader's latest entry. Entries written in the
 * same millisecond have no defined order, which breaks the chain for anyone
 * reading it back by createdAt. Call after lockTraderLedger.
 */
export async function nextLedgerTimestamp(
  tx: Prisma.TransactionClient,
  traderId: string,
): Promise<Date> {
  const previous = await latestEntry(tx, traderId);
  const now = Date.now();
  const after = previous?.createdAt ? new Date(previous.createdAt).getTime() + 1 : 0;
  return new Date(Math.max(now, after));
}
