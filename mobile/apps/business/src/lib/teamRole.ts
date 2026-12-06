/**
 * Team role of the signed-in user in their business (OWNER | SALES | ACCOUNTS,
 * docs/BUSINESS_ACCOUNT.md) and what each role sees in the bottom tabs
 * (docs/UX_IA.md §2). GET /business/me is fetched once per signed-in user.
 *
 * Until it answers (or when it fails) a TRADER / CABIN_MANUFACTURER account is
 * treated as OWNER: such an account is the owner of its own business by
 * construction. Delegated members sign in with customer accounts: they fall
 * back to the role of the membership they act for (membership.ts), and
 * /business/me is refetched when that business changes. Never OWNER for them.
 * Hiding a tab is only navigation: the server enforces every permission on its own (403).
 */

import { useEffect } from 'react';
import { create } from 'zustand';
import { businessApi, isBusiness, useSession } from '@montra/core';
import { useMembership } from './membership';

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
  /** `${userId}:${businessId}` /business/me was fetched for (empty business = own). */
  key: string | null;
  me: businessApi.BusinessMe | null;
  load: (key: string, businessId?: string) => void;
}

const useTeamRoleStore = create<TeamRoleState>()((set, get) => ({
  key: null,
  me: null,
  load: (key, businessId) => {
    if (get().key === key) return;
    set({ key, me: null });
    businessApi
      .me(businessId)
      .then((me) => {
        if (get().key === key) set({ me });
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

/**
 * Whether the business acts as a cabin factory (not a parts supplier): from
 * its capabilities (/business/me, or a member's membership), never from the
 * account role, which is CUSTOMER for team members. Falls back to the mode.
 */
export function useBusinessIsFactory(): boolean {
  const { capabilities } = useTeamRole();
  const user = useSession((s) => (s.status === 'signedIn' ? s.user : null));
  if (capabilities) return capabilities.cabinManufacturer && !capabilities.supplier;
  return user?.role === 'CABIN_MANUFACTURER';
}

export function useTeamRole(): TeamRoleInfo {
  const user = useSession((s) => (s.status === 'signedIn' ? s.user : null));
  const membership = useMembership();
  const owner = isBusiness(user);
  const memberBusinessId = !owner ? membership.active?.id : undefined;
  // A member's role is only asked for once it is known which business it acts for.
  const key = user && (owner || memberBusinessId) ? `${user.id}:${memberBusinessId ?? ''}` : null;
  const me = useTeamRoleStore((s) => (key && s.key === key ? s.me : null));
  const load = useTeamRoleStore((s) => s.load);
  useEffect(() => {
    if (key) load(key, memberBusinessId);
  }, [key, memberBusinessId, load]);
  const fallback: TeamRole | null = owner ? 'OWNER' : (membership.active?.role ?? null);
  const role: TeamRole | null = me?.role ?? fallback;
  return {
    role,
    capabilities: me?.capabilities ?? (!owner ? (membership.active?.capabilities ?? null) : null),
    businessName: me?.business?.companyName ?? (!owner ? (membership.active?.companyName ?? null) : null),
  };
}
