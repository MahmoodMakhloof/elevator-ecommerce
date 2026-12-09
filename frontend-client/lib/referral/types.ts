/** GET /referral/me (backend/src/referral/referral.service.ts `me`). */
export type ReferralInviteState = "WAITING" | "QUALIFIED" | "REWARDED" | "REJECTED";

export interface ReferralMe {
  enabled: boolean;
  code: string;
  url: string;
  shareText: string;
  whatsappUrl: string;
  reward: { amount: number | null; currency: string | null; withdrawable: boolean; qualifyOn: "DEAL" | "DELIVERED" | "EITHER" };
  stats: { invited: number; qualified: number; rewarded: number; earned: number; rewardedThisMonth: number; monthlyCap: number };
  invites: Array<{ id: string; who: string; state: ReferralInviteState; rewardAmount: number | null; rewardCurrency: string | null; createdAt: string }>;
}
