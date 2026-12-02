import { Prisma } from '@prisma/client';
import { Decimal, DecimalLike, round2, toDecimal, toNumber } from '../common/money.util';
import { lockTraderLedger, latestLedgerBalance, nextLedgerTimestamp } from './ledger-lock.util';
import { LedgerEntryType } from './ledger-invariants';

export { ledgerKeys } from './ledger-invariants';
export type { LedgerEntryType } from './ledger-invariants';

/**
 * THE writer of the trader dues ledger (docs/MONEY.md, reorg phase 2A).
 *
 * commission_ledger_entries is the authoritative ledger: every accrual, held
 * money credit, reversal, waiver, payment and payout is one append-only row
 * here, and trader_profiles.commissionBalance is a cache of its tip that only
 * this function moves. No other code may create ledger rows or touch the
 * cached balance (guarded by ledger-single-writer.spec.ts).
 *
 * Must run inside the caller's transaction, together with the state change
 * the movement belongs to (record status, invoice paid, deposit settled…).
 *
 *  - Takes the trader ledger lock (re-entrant inside one transaction).
 *  - Exactly-once: an entry whose idempotencyKey is already booked is skipped
 *    and returned as-is; the cache only moves by what was actually written.
 *  - Chains each entry off the previous balanceAfter with strictly increasing
 *    createdAt, so the chain reads back in order.
 *  - Moves the cache with an atomic increment/decrement, never an absolute
 *    write (a concurrent writer outside the lock can never be erased).
 */
export interface LedgerEntryInput {
  entryType: LedgerEntryType;
  /** Signed: + raises what the trader owes the platform, − lowers it. */
  amount: DecimalLike;
  idempotencyKey: string;
  description: string;
  commissionRecordId?: string | null;
  invoiceId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export interface LedgerAppendResult {
  /** One row per input, in order: the new entry or the already-booked one. */
  entries: any[];
  created: number;
  /** Keys that were already booked (nothing written for them). */
  skipped: string[];
  /** Net change written to the ledger and the cache. */
  delta: Decimal;
}

export interface LedgerAppendOptions {
  /**
   * Legacy backfill only (delivery-notes: a pre-ledger record whose amount the
   * cache already carries): write the entries but leave the cache alone.
   */
  cacheAlreadyApplied?: boolean;
}

async function findBooked(tx: Prisma.TransactionClient, key: string): Promise<any | null> {
  const row = await tx.commissionLedgerEntry.findFirst({ where: { idempotencyKey: key } });
  // Compare the key itself: a row that is not this movement is never a replay.
  return row && (row as any).idempotencyKey === key ? row : null;
}

export async function appendTraderLedgerEntries(
  tx: Prisma.TransactionClient,
  traderId: string,
  inputs: LedgerEntryInput[],
  options: LedgerAppendOptions = {},
): Promise<LedgerAppendResult> {
  for (const input of inputs) {
    if (!input.idempotencyKey) {
      throw new Error(`Ledger entry ${input.entryType} for trader ${traderId} has no idempotency key`);
    }
  }

  await lockTraderLedger(tx, traderId);

  const entries: any[] = [];
  const skipped: string[] = [];
  let created = 0;
  let delta = toDecimal(0);
  let running: Decimal | null = null;
  let at: Date | null = null;
  const writtenThisCall = new Set<string>();

  for (const input of inputs) {
    const booked = writtenThisCall.has(input.idempotencyKey)
      ? entries.find((e) => e?.idempotencyKey === input.idempotencyKey) ?? null
      : await findBooked(tx, input.idempotencyKey);
    if (booked || writtenThisCall.has(input.idempotencyKey)) {
      skipped.push(input.idempotencyKey);
      entries.push(booked);
      continue;
    }

    if (running === null) {
      running = await latestLedgerBalance(tx, traderId);
      at = await nextLedgerTimestamp(tx, traderId);
    }
    const amount = round2(toDecimal(input.amount));
    const balanceAfter = round2(running.plus(amount));
    const row = await tx.commissionLedgerEntry.create({
      data: {
        traderId,
        entryType: input.entryType,
        amount: toNumber(amount),
        balanceBefore: toNumber(running),
        balanceAfter: toNumber(balanceAfter),
        idempotencyKey: input.idempotencyKey,
        commissionRecordId: input.commissionRecordId ?? undefined,
        invoiceId: input.invoiceId ?? undefined,
        description: input.description,
        metadata: input.metadata,
        createdAt: at!,
      },
    });
    entries.push(row ?? { idempotencyKey: input.idempotencyKey });
    writtenThisCall.add(input.idempotencyKey);
    created++;
    running = balanceAfter;
    at = new Date(at!.getTime() + 1);
    delta = delta.plus(amount);
  }

  const net = round2(delta);
  if (!options.cacheAlreadyApplied && !net.isZero()) {
    await tx.traderProfile.update({
      where: { id: traderId },
      data: {
        commissionBalance: net.isPositive()
          ? { increment: toNumber(net) }
          : { decrement: toNumber(net.negated()) },
      },
    });
  }

  return { entries, created, skipped, delta: net };
}
