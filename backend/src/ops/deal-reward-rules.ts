/**
 * «اشتريت؟ من مين؟ بكام؟» incentive (docs/DEAL_REWARD.md): a customer who
 * confirms an open-market deal AND rates the trader earns a small wallet
 * credit. Pure rules; the sweep in deal-reward.service.ts applies them.
 */
import { monthStart, parseAmounts, rewardFor } from '../referral/referral-rules';

export { monthStart, parseAmounts, rewardFor };

export const DEAL_REWARD_KEYS = {
  amounts: 'dealReward.amounts',
  monthlyCap: 'dealReward.monthlyCap',
  holdHours: 'dealReward.holdHours',
  windowDays: 'dealReward.windowDays',
  withdrawable: 'dealReward.withdrawable',
} as const;

/**
 * Hard ceiling on one deal reward, in the country's own currency units. The
 * programme is a thank-you that lifts the answer rate (docs/DEAL_REWARD.md,
 * audit B-4), not an incentive worth gaming: a typo like {"EG":1000} is
 * refused instead of paid. Worst case per customer per month = this ×
 * `dealReward.monthlyCap` (max 20), and the credit is not withdrawable unless
 * `dealReward.withdrawable` is switched on.
 */
export const DEAL_REWARD_MAX_PER_DEAL = 100;

/** Save-time check for `dealReward.amounts`: {"EG": 10}, each amount 0 … DEAL_REWARD_MAX_PER_DEAL. */
export function validateDealRewardAmounts(value: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return 'صيغة JSON غير صحيحة';
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 'يجب أن تكون القيمة كائنًا مثل {"EG": 10}';
  for (const [country, amount] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[A-Za-z]{2}$/.test(country)) return `رمز الدولة «${country}» غير صحيح (حرفان مثل EG)`;
    const n = typeof amount === 'string' && amount.trim() !== '' ? Number(amount) : amount;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return `مبلغ ${country} يجب أن يكون رقمًا صفرًا أو أكثر`;
    if (n > DEAL_REWARD_MAX_PER_DEAL) return `مبلغ ${country} أعلى من الحد الأقصى للمكافأة الواحدة (${DEAL_REWARD_MAX_PER_DEAL})`;
  }
  return null;
}

export type DealRewardStatus = 'PENDING' | 'PAID' | 'HELD' | 'CAPPED' | 'REJECTED';

export interface DealRewardInput {
  /** Reward for the request's country (null = none set → the feature is off there). */
  amount: number | null;
  /** The confirmation is a purchase from a trader whose contact the customer revealed. */
  boughtFromRevealedTrader: boolean;
  /** The customer rated that trader on this request, and the rating counts (not self / same phone). */
  ratedCounted: boolean;
  /** The trader answered «ما تمتش» (NOT_SOLD) on the same contact. */
  traderSaysNotSold: boolean;
  paidThisMonth: number;
  monthlyCap: number;
  walletCurrency: string | null;
  countryCurrency: string | null;
  adminApproved?: boolean;
}

export type DealRewardDecision =
  | { action: 'PAY'; amount: number }
  | { action: 'WAIT' }
  | { action: 'SKIP' }
  | { action: 'STOP'; status: 'HELD' | 'CAPPED'; reason: string };

export function decideDealReward(i: DealRewardInput): DealRewardDecision {
  if (i.amount === null) return { action: 'SKIP' };
  if (!i.boughtFromRevealedTrader) return { action: 'SKIP' };
  // Not rated yet: try again on a later sweep (within dealReward.windowDays).
  if (!i.ratedCounted && !i.adminApproved) return { action: 'WAIT' };
  if (i.traderSaysNotSold && !i.adminApproved) return { action: 'STOP', status: 'HELD', reason: 'TRADER_DISPUTE' };
  if (!i.adminApproved && i.paidThisMonth >= i.monthlyCap) return { action: 'STOP', status: 'CAPPED', reason: 'MONTHLY_CAP' };
  if (i.walletCurrency && i.countryCurrency && i.walletCurrency !== i.countryCurrency) {
    return { action: 'STOP', status: 'HELD', reason: 'CURRENCY_MISMATCH' };
  }
  return { action: 'PAY', amount: i.amount };
}

/** Deal answers the sweep looks at: old enough for the trader to dispute, young enough to still count. */
export function sweepWindow(now: Date, holdHours: number, windowDays: number): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - windowDays * 86_400_000), to: new Date(now.getTime() - holdHours * 3_600_000) };
}

/**
 * Wallet money a withdrawal may take when some reward credits are not cashable:
 * everything ever credited as a non-cashable reward stays behind (never below 0).
 */
export function cashableBalance(balance: number, nonCashableCredited: number): number {
  return Math.max(0, Math.round((balance - Math.max(0, nonCashableCredited)) * 100) / 100);
}

export { monthStart as rewardMonthStart };
