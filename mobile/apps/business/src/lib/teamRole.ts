/**
 * Team role of the signed-in user in their business (OWNER | SALES | ACCOUNTS,
 * docs/BUSINESS_ACCOUNT.md) and what each role sees in the bottom tabs
 * (docs/UX_IA.md §2). GET /business/me is fetched once per signed-in user.
 *
 * Until it answers (or when it fails) a TRADER / CABIN_MANUFACTURER account is
 * treated as OWNER: such an account is the owner of its own business by
 * construction (delegated members sign in as customer accounts). Hiding a tab
 * is only navigation: the server enforces every permission on its own (403).
 */

import { useEffect } from 'react';
import { create } from 'zustand';
import { businessApi, isBusiness, useSession } from '@montra/core';

export type BusinessTab = 'inbox' | 'products' | 'finance' | 'team' | 'account';
export type TeamRole = businessApi.MemberRole;

const TAB_ROLES: Record<BusinessTab, readonly TeamRole[]> = {
  inbox: ['OWNER', 'SALES', 'ACCOUNTS'],
  products: ['OWNER', 'SALES'],
  finance: ['OWNER', 'ACCOUNTS'],
  team: ['OWNER'],
  account: ['OWNER', 'SALES', 'ACCOUNTS'],
};

/** Default-deny: an unknown role sees only the tabs every role sees. */
export function canSeeTab(role: TeamRole | null, tab: BusinessTab): boolean {
  if (!role) return tab === 'inbox' || tab === 'account';
  return TAB_ROLES[tab].includes(role);
}

/** Money items (dues invoices) are for the owner and ACCOUNTS; work items for the owner and SALES. */
export const canSeeMoney = (role: TeamRole | null) => role === 'OWNER' || role === 'ACCOUNTS';
export const canSeeWork = (role: TeamRole | null) => role === 'OWNER' || role === 'SALES';

interface TeamRoleState {
  userId: string | null;
  me: businessApi.BusinessMe | null;
  load: (userId: string) => void;
}

const useTeamRoleStore = create<TeamRoleState>()((set, get) => ({
  userId: null,
  me: null,
  load: (userId) => {
    if (get().userId === userId) return;
    set({ userId, me: null });
    businessApi
      .me()
      .then((me) => {
        if (get().userId === userId) set({ me });
      })
      .catch(() => undefined);
  },
}));

export interface TeamRoleInfo {
  role: TeamRole | null;
  /** What kinds of work the business receives; null until /business/me answers. */
  capabilities: businessApi.BusinessMe['capabilities'] | null;
  /** The business's name (headers); null until /business/me answers. */
  businessName: string | null;
}

export function useTeamRole(): TeamRoleInfo {
  const user = useSession((s) => (s.status === 'signedIn' ? s.user : null));
  const me = useTeamRoleStore((s) => (user && s.userId === user.id ? s.me : null));
  const load = useTeamRoleStore((s) => s.load);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (userId) load(userId);
  }, [userId, load]);
  const role: TeamRole | null = me?.role ?? (isBusiness(user) ? 'OWNER' : null);
  return { role, capabilities: me?.capabilities ?? null, businessName: me?.business?.companyName ?? null };
}
