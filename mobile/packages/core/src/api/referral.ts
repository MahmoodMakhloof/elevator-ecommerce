/**
 * «هات زميلك» (growth item 4) — backend/src/referral. Exported from @montra/core as `referralApi`.
 * GET /referral/me: the signed-in user's invite code, share links, invited friends (masked) and rewards.
 */
import { http } from './http';
import type { IsoDate } from './types';

export type ReferralInviteState = 'WAITING' | 'QUALIFIED' | 'REWARDED' | 'REJECTED';

export interface ReferralMe {
  enabled: boolean;
  code: string;
  url: string;
  shareText: string;
  whatsappUrl: string;
  reward: { amount: number | null; currency: string | null; withdrawable: boolean; qualifyOn: 'DEAL' | 'DELIVERED' | 'EITHER' };
  stats: { invited: number; qualified: number; rewarded: number; earned: number; rewardedThisMonth: number; monthlyCap: number };
  invites: Array<{ id: string; who: string; state: ReferralInviteState; rewardAmount: number | null; rewardCurrency: string | null; createdAt: IsoDate }>;
}

export function me(locale: 'ar' | 'en', signal?: AbortSignal): Promise<ReferralMe> {
  return http.get<ReferralMe>('/referral/me', { locale }, { signal });
}
