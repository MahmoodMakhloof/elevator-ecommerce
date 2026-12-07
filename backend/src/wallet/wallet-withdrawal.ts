/**
 * Wallet withdrawals («سحب الرصيد»): the customer asks for their wallet balance
 * to be paid out to a bank / InstaPay / mobile-wallet account; finance pays it
 * and records the transfer reference, or rejects it (the money goes back).
 * The amount is reserved (debited) when asked, so it can't be spent twice.
 * Pure rules, unit-tested in wallet-withdrawal.spec.ts.
 */

export const WITHDRAWAL_METHODS = ['BANK_TRANSFER', 'INSTAPAY', 'MOBILE_WALLET'] as const;
export type WithdrawalMethod = (typeof WITHDRAWAL_METHODS)[number];

export const WITHDRAWAL_DETAILS_MAX = 500;

export type WithdrawalProblem = 'AMOUNT' | 'BALANCE' | 'PENDING' | 'DETAILS';

/** How much to withdraw (default: the whole balance), or the reason it can't be. */
export function withdrawalAmount(
  input: { amount?: number | null; accountDetails?: string | null },
  balance: number,
  pendingCount: number,
): { ok: true; amount: number } | { ok: false; code: WithdrawalProblem } {
  if (pendingCount > 0) return { ok: false, code: 'PENDING' };
  const details = String(input.accountDetails ?? '').trim();
  if (details.length < 4 || details.length > WITHDRAWAL_DETAILS_MAX) return { ok: false, code: 'DETAILS' };
  const bal = Math.round(Number(balance) * 100) / 100;
  const raw = input.amount === undefined || input.amount === null ? bal : Number(input.amount);
  if (!Number.isFinite(raw) || raw <= 0) return { ok: false, code: bal > 0 ? 'AMOUNT' : 'BALANCE' };
  const amount = Math.round(raw * 100) / 100;
  if (amount <= 0) return { ok: false, code: 'AMOUNT' };
  if (amount > bal) return { ok: false, code: 'BALANCE' };
  return { ok: true, amount };
}

/** Ledger keys: one reserve and at most one release per withdrawal (exactly once). */
export const withdrawalKeys = {
  reserve: (id: string) => `withdrawal:${id}:reserve`,
  release: (id: string) => `withdrawal:${id}:release`,
};
