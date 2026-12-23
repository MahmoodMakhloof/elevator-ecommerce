/**
 * Where a technician or a company stands with its verification: one answer for the Home, the
 * account tab and the provider area, so the invitation to verify is worded and shown once.
 */

import { isCustomer, useApi, useSession, verificationApi, type ProType } from '@montra/core';
import { effectiveRole, isProRole, isVerifiedRole } from '../onboarding/role';

export type VerifyState = 'verified' | 'pending' | 'rejected' | 'none';

export interface ProStatus {
  /** What the account says it is; null for guests and customers. */
  role: ProType | null;
  /** `verified` is for this role: a verified technician who now says «شركة» has not applied as one yet. */
  state: VerifyState;
  /** Why the last application was turned down, in the reviewer's words. */
  reason: string | null;
  /** The server answered (nobody is called «not verified» while it has not). */
  ready: boolean;
  refresh: () => Promise<void>;
}

export function useProStatus(): ProStatus {
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const declared = effectiveRole(signedIn && isCustomer(user) ? user : null);
  const role = isProRole(declared) ? declared : null;
  const verified = !!role && isVerifiedRole(user);
  const enabled = !!role && !verified;
  const mine = useApi(() => verificationApi.myVerification(), [user?.id, role], { enabled });

  const latest = enabled ? mine.data?.latest : null;
  const state: VerifyState = verified ? 'verified' : latest?.status === 'PENDING' ? 'pending' : latest?.status === 'REJECTED' ? 'rejected' : 'none';
  return {
    role,
    state,
    reason: state === 'rejected' ? latest?.rejectionReason ?? null : null,
    // A failed call still invites: the verification screen shows the real state.
    ready: !enabled || !!mine.data || !!mine.error,
    refresh: async () => {
      if (enabled) await mine.refresh();
    },
  };
}
