/**
 * Wallet pays orders (docs/STORE.md "Wallet"). A store order's payment hold
 * (the FULL total or the DEPOSIT) and a cabin order's deposit can be paid
 * from the customer wallet, fully or partly; the rest is the usual bank
 * transfer that finance confirms.
 *
 * Ledger rules (same pattern as tender fees, tenders/tender-payments.service.ts):
 *  - the wallet row is locked (SELECT … FOR UPDATE) and an overdraft refused;
 *  - every debit has an idempotency key derived from the order and the amount
 *    already paid from the wallet, so a retried request replays, never re-debits;
 *  - reason ADJUSTMENT (WalletEntryReason has no payment reason; adding one is a
 *    MODIFY on a shared enum column) with reference "order:<number>" /
 *    "cabin:<number>" and a description, so entries are identifiable;
 *  - a cancellation refunds the wallet part with key "<kind>-wallet-refund:<id>".
 *
 * Pure helpers; specs in order-wallet.spec.ts.
 */

export const WALLET_CHECKOUT_KEY = 'wallet_checkout_enabled';

const n = (v: unknown): number => {
  const x = Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(x) ? x : 0;
};
const r2 = (x: number) => Math.round(x * 100) / 100;

export interface WalletSplit {
  /** What to debit from the wallet now (0 = nothing). */
  walletDebit: number;
  /** Still to pay by transfer after this debit. */
  remaining: number;
  /** The wallet (this debit + earlier ones) covers the whole hold. */
  coversAll: boolean;
}

/**
 * How much of a hold the wallet pays now.
 * hold = what the platform must receive (deposit or full total);
 * alreadyPaid = wallet money already applied to this hold;
 * balance = current wallet balance (negative = debt, pays nothing);
 * cap = optional most the customer wants to use.
 */
export function walletSplit(hold: unknown, alreadyPaid: unknown, balance: unknown, cap?: number | null): WalletSplit {
  const due = Math.max(0, r2(n(hold) - n(alreadyPaid)));
  let debit = Math.min(due, Math.max(0, r2(n(balance))));
  if (cap !== undefined && cap !== null && Number.isFinite(cap)) debit = Math.min(debit, Math.max(0, r2(cap)));
  debit = r2(debit);
  const remaining = r2(due - debit);
  return { walletDebit: debit, remaining, coversAll: remaining <= 0.004 };
}

export const orderWalletKeys = {
  /** One debit per (order, amount already paid) state: a replay finds the same key. */
  pay: (kind: 'order' | 'cabin', id: string, alreadyPaid: unknown) => `${kind}-wallet-pay:${id}:${r2(n(alreadyPaid)).toFixed(2)}`,
  refund: (kind: 'order' | 'cabin', id: string) => `${kind}-wallet-refund:${id}`,
};

/** What is still owed by transfer on a hold, after the wallet part. */
export function transferDue(hold: unknown, walletPaid: unknown): number {
  return Math.max(0, r2(n(hold) - n(walletPaid)));
}

/**
 * A client idempotency key (body `idempotencyKey` or the `Idempotency-Key`
 * header; the body wins). undefined = none sent; null = sent but malformed
 * (the caller answers 400 INVALID_IDEMPOTENCY_KEY).
 */
export function clientIdempotencyKey(body?: unknown, header?: unknown): string | null | undefined {
  const raw = body ?? header;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const k = String(Array.isArray(raw) ? raw[0] : raw).trim();
  return /^[A-Za-z0-9._:-]{8,80}$/.test(k) ? k : null;
}

/** Ledger key of a wallet payment retried with a client key (one per order and client key). */
export const clientPayKey = (kind: 'order' | 'cabin', id: string, key: string) => `${kind}-wallet-pay:${id}:c:${key}`;

/** Replays within this window answer with the first result; older reuse of a key is refused (409). */
export const CLIENT_KEY_WINDOW_MS = 10 * 60_000;

/** A subscription purchase retried with the same client key: within the window → REPLAY, after it → REUSED (409). */
export function subscriptionKeyReplay(firstAt: Date | string, now: Date = new Date(), windowMs = CLIENT_KEY_WINDOW_MS): 'REPLAY' | 'REUSED' {
  return now.getTime() - new Date(firstAt).getTime() <= windowMs ? 'REPLAY' : 'REUSED';
}
