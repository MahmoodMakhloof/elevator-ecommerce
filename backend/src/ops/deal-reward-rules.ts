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
