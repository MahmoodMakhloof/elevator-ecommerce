/**
 * Trader dues ledger — keys, chain math and reconciliation (docs/MONEY.md).
 *
 * commission_ledger_entries is THE ledger of what a trader owes the platform
 * (positive balance) or is owed by it (negative). Every money movement is one
 * append-only entry with an exactly-once idempotency key; the balance is the
 * chain: balanceAfter(n) = balanceAfter(n-1) + amount(n), starting at 0, so
 * Σ amount = latest balanceAfter. trader_profiles.commissionBalance is only a
 * cache of that tip, written in the same transaction as the entry.
 *
 * Pure (no Prisma, no Decimal library): amounts are EGP with 2 decimals and
 * are added in integer piastres, so the specs run anywhere and the
 * reconciliation never trips on float noise.
 */
import { createHash } from "crypto";

export type LedgerEntryType =
  | "ACCRUED" //                   + dues booked on a delivered order
  | "DEPOSIT_PAYABLE" //           − money the platform holds for the trader
  | "DEPOSIT_PAYABLE_REVERSED" //  + held money refunded to the customer (return)
  | "REVERSED" //                  − dues reversed by a refund return
  | "WAIVED" //                    − dues waived by an admin
  | "PAID" //                      − dues paid (invoice, or out of a cabin deposit)
  | "PAYOUT"; //                   + platform paid held money out to the trader

export const LEDGER_ENTRY_TYPES: LedgerEntryType[] = [
  "ACCRUED",
  "DEPOSIT_PAYABLE",
  "DEPOSIT_PAYABLE_REVERSED",
  "REVERSED",
  "WAIVED",
  "PAID",
  "PAYOUT",
];

/** Expected sign of each entry type (+1 raises what the trader owes). */
export const LEDGER_ENTRY_SIGN: Record<LedgerEntryType, 1 | -1> = {
  ACCRUED: 1,
  DEPOSIT_PAYABLE: -1,
  DEPOSIT_PAYABLE_REVERSED: 1,
  REVERSED: -1,
  WAIVED: -1,
  PAID: -1,
  PAYOUT: 1,
};

/** Column width of commission_ledger_entries.idempotencyKey. */
export const LEDGER_KEY_MAX = 191;

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/**
 * The idempotency key of every movement. One business event = one key, so a
 * retried request, a second click or a cron re-run can never book it twice.
 * Migration 20261204100000_trader_dues_ledger backfilled old rows with the
 * same shapes.
 */
export const ledgerKeys = {
  accrued: (commissionRecordId: string) => `ACCRUED:${commissionRecordId}`,
  heldPayable: (commissionRecordId: string) => `DEPOSIT_PAYABLE:${commissionRecordId}`,
  heldPayableReversed: (commissionRecordId: string, returnRequestId: string) =>
    `DEPOSIT_PAYABLE_REVERSED:${commissionRecordId}:${returnRequestId}`,
  reversed: (commissionRecordId: string, returnRequestId: string) =>
    `REVERSED:${commissionRecordId}:${returnRequestId}`,
  waived: (commissionRecordId: string) => `WAIVED:${commissionRecordId}`,
  invoicePaid: (invoiceId: string) => `PAID:invoice:${invoiceId}`,
  paidFromDeposit: (commissionRecordId: string) => `PAID:record:${commissionRecordId}`,
  supplierPayout: (traderId: string, reference: string) => {
    const plain = `PAYOUT:ref:${traderId}:${reference}`;
    return plain.length <= LEDGER_KEY_MAX ? plain : `PAYOUT:refsha:${traderId}:${sha256(reference)}`;
  },
  cabinDepositPayout: (commissionRecordId: string) => `PAYOUT:cabin:${commissionRecordId}`,
  /** Managed market deal delivered: Montra owes the trader their own price (DEPOSIT_PAYABLE −cost). */
  managedDealPayable: (dealId: string) => `DEPOSIT_PAYABLE:managed:${dealId}`,
};

export const toPiastres = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? 0));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const fromPiastres = (p: number): number => (p === 0 ? 0 : p / 100);

export interface PlannedEntry {
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
}

/**
 * Chain new entries onto the trader's current balance, skipping keys already
 * booked (exactly-once). Returns the entries to write and the net change the
 * cache must move by. Used by the writer and by the specs.
 */
export function planLedgerAppend(
  currentBalance: number,
  inputs: Array<{ amount: number; idempotencyKey: string }>,
  alreadyBooked: ReadonlySet<string> = new Set(),
): { entries: Array<PlannedEntry & { idempotencyKey: string }>; skipped: string[]; delta: number; balanceAfter: number } {
  let running = toPiastres(currentBalance);
  let delta = 0;
  const seen = new Set(alreadyBooked);
  const entries: Array<PlannedEntry & { idempotencyKey: string }> = [];
  const skipped: string[] = [];
  for (const input of inputs) {
    if (!input.idempotencyKey) throw new Error("Ledger entry without an idempotency key");
    if (seen.has(input.idempotencyKey)) {
      skipped.push(input.idempotencyKey);
      continue;
    }
    seen.add(input.idempotencyKey);
    const amount = toPiastres(input.amount);
    entries.push({
      idempotencyKey: input.idempotencyKey,
      amount: fromPiastres(amount),
      balanceBefore: fromPiastres(running),
      balanceAfter: fromPiastres(running + amount),
    });
    running += amount;
    delta += amount;
  }
  return { entries, skipped, delta: fromPiastres(delta), balanceAfter: fromPiastres(running) };
}

export interface LedgerRowForReconcile {
  id: string;
  entryType: string;
  amount: unknown;
  balanceBefore: unknown;
  balanceAfter: unknown;
  idempotencyKey?: string | null;
}

export interface LedgerReconciliation {
  /** Σ amount over the whole chain — the authoritative balance. */
  ledgerBalance: number;
  /** balanceAfter of the newest entry (must equal ledgerBalance). */
  chainTip: number;
  /** The cached trader_profiles.commissionBalance it was compared with. */
  cachedBalance: number;
  /** cachedBalance − ledgerBalance (0 when consistent). */
  cacheDrift: number;
  totalEntries: number;
  /** Entries whose balanceBefore/After do not follow from the previous one. */
  chainBreaks: Array<{ entryId: string; entryType: string; expectedBalanceAfter: number; actualBalanceAfter: number }>;
  /** Entries whose amount has the wrong sign for their type (0 amounts allowed). */
  signMismatches: Array<{ entryId: string; entryType: string; amount: number }>;
  /** Entries with no idempotency key (must be 0 after the 2A migration). */
  missingKeys: string[];
  /** Keys seen more than once (impossible with the unique index; checked for imports). */
  duplicateKeys: string[];
  consistent: boolean;
}

/**
 * Recompute a trader's balance from the ledger (oldest first) and compare it
 * with the cached total. Tolerance: one piastre.
 */
export function reconcileLedger(rowsOldestFirst: LedgerRowForReconcile[], cachedBalance: unknown): LedgerReconciliation {
  let sum = 0;
  let previousAfter = 0;
  const chainBreaks: LedgerReconciliation["chainBreaks"] = [];
  const signMismatches: LedgerReconciliation["signMismatches"] = [];
  const missingKeys: string[] = [];
  const keyCount = new Map<string, number>();

  for (const row of rowsOldestFirst) {
    const amount = toPiastres(row.amount);
    const before = toPiastres(row.balanceBefore);
    const after = toPiastres(row.balanceAfter);
    sum += amount;
    const expectedAfter = previousAfter + amount;
    if (Math.abs(after - expectedAfter) > 1 || Math.abs(before - previousAfter) > 1) {
      chainBreaks.push({
        entryId: row.id,
        entryType: row.entryType,
        expectedBalanceAfter: fromPiastres(expectedAfter),
        actualBalanceAfter: fromPiastres(after),
      });
    }
    const sign = LEDGER_ENTRY_SIGN[row.entryType as LedgerEntryType];
    if (sign && amount !== 0 && Math.sign(amount) !== sign) {
      signMismatches.push({ entryId: row.id, entryType: row.entryType, amount: fromPiastres(amount) });
    }
    if (!row.idempotencyKey) missingKeys.push(row.id);
    else keyCount.set(row.idempotencyKey, (keyCount.get(row.idempotencyKey) ?? 0) + 1);
    // Follow the stored chain so one break is reported once, not on every later row.
    previousAfter = after;
  }

  const chainTip = rowsOldestFirst.length ? toPiastres(rowsOldestFirst[rowsOldestFirst.length - 1].balanceAfter) : 0;
  const cached = toPiastres(cachedBalance);
  const duplicateKeys = [...keyCount.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  const consistent =
    chainBreaks.length === 0 &&
    Math.abs(chainTip - sum) <= 1 &&
    Math.abs(cached - sum) <= 1 &&
    duplicateKeys.length === 0;

  return {
    ledgerBalance: fromPiastres(sum),
    chainTip: fromPiastres(chainTip),
    cachedBalance: fromPiastres(cached),
    cacheDrift: fromPiastres(cached - sum),
    totalEntries: rowsOldestFirst.length,
    chainBreaks,
    signMismatches,
    missingKeys,
    duplicateKeys,
    consistent,
  };
}
