/**
 * Team members in the business app (docs/BUSINESS_ACCOUNT.md).
 *
 * A SALES or ACCOUNTS member invited by phone keeps a plain CUSTOMER account,
 * so its role says nothing about the business. Its ACTIVE memberships
 * (GET /business-invitations/access, most recent first) decide instead:
 *  - which business it acts for: the one picked on «اختر النشاط» when there are
 *    several (remembered per account), else the only one; every request then
 *    carries X-Business-Id (configureApi.getDefaultHeaders);
 *  - which mode it gets: that business's capabilities (a factory that does not
 *    also supply parts → factory mode, otherwise trader mode);
 *  - its team role, which trims the tabs (teamRole.ts).
 * Owners (TRADER / CABIN_MANUFACTURER) never go through here and never send
 * the header. The server re-checks every permission (BusinessGuard, 403).
 */

import { useEffect } from 'react';
import { create } from 'zustand';
import { businessApi, businessModeFor, configureApi, getItem, onBeforeSignOut, setItem, useSession, type BusinessMode } from '@montra/core';

export type MemberBusiness = businessApi.MemberBusiness;

const CHOICE_KEY = 'montra.business.activeBusinessId';

interface MembershipState {
  /** Account the memberships were loaded for. */
  userId: string | null;
  /** null until loaded (or for owners). */
  memberships: MemberBusiness[] | null;
  /** The business the member acts for; null until loaded, or while a pick is needed. */
  active: MemberBusiness | null;
  /** Several businesses and no remembered choice: show «اختر النشاط». */
  needsPick: boolean;
  /** The last load failed (offline): the gate offers a retry. */
  failed: boolean;
  load: (userId: string, force?: boolean) => void;
  choose: (businessId: string) => void;
  reset: () => void;
}

/** Pure: which membership is active given a remembered choice. */
export function pickMembership(
  memberships: readonly MemberBusiness[],
  storedId: string | null,
): { active: MemberBusiness | null; needsPick: boolean } {
  if (!memberships.length) return { active: null, needsPick: false };
  const stored = memberships.find((m) => m.id === storedId);
  if (stored) return { active: stored, needsPick: false };
  if (memberships.length === 1) return { active: memberships[0], needsPick: false };
  return { active: null, needsPick: true };
}

/** Pure: the business-app mode a member gets from the business it acts for. */
export function memberMode(active: MemberBusiness | null): BusinessMode {
  if (!active) return 'unsupported';
  return active.capabilities.cabinManufacturer && !active.capabilities.supplier ? 'factory' : 'trader';
}

export const useMembershipStore = create<MembershipState>()((set, get) => ({
  userId: null,
  memberships: null,
  active: null,
  needsPick: false,
  failed: false,
  load: (userId, force = false) => {
    if (!force && get().userId === userId && (get().memberships !== null || !get().failed)) return;
    set({ userId, memberships: null, active: null, needsPick: false, failed: false });
    Promise.all([businessApi.access(), getItem(`${CHOICE_KEY}:${userId}`).catch(() => null)])
      .then(([memberships, storedId]) => {
        if (get().userId !== userId) return;
        set({ memberships, ...pickMembership(memberships, storedId) });
      })
      .catch(() => {
        if (get().userId === userId) set({ failed: true });
      });
  },
  choose: (businessId) => {
    const { memberships, userId } = get();
    const next = memberships?.find((m) => m.id === businessId);
    if (!next || !userId) return;
    set({ active: next, needsPick: false });
    void setItem(`${CHOICE_KEY}:${userId}`, next.id).catch(() => undefined);
  },
  reset: () => set({ userId: null, memberships: null, active: null, needsPick: false, failed: false }),
}));

// Every request of a member acts for the chosen business; owners send nothing.
configureApi({
  getDefaultHeaders: (): Record<string, string> => {
    const active = useMembershipStore.getState().active;
    return active ? { 'X-Business-Id': active.id } : {};
  },
});
// A different account signing in on this phone starts from scratch.
onBeforeSignOut(() => useMembershipStore.getState().reset());

export interface MembershipInfo {
  /** Signed in with a role that has no mode of its own (a possible team member). */
  isMemberCandidate: boolean;
  loading: boolean;
  failed: boolean;
  needsPick: boolean;
  active: MemberBusiness | null;
  memberships: MemberBusiness[];
  retry: () => void;
}

/** Loads the memberships of a signed-in non-owner account (once per account). */
export function useMembership(): MembershipInfo {
  const user = useSession((s) => (s.status === 'signedIn' ? s.user : null));
  const isMemberCandidate = !!user && businessModeFor(user) === 'unsupported';
  const userId = isMemberCandidate ? user!.id : null;
  const state = useMembershipStore();
  useEffect(() => {
    if (userId) state.load(userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const mine = !!userId && state.userId === userId;
  return {
    isMemberCandidate,
    loading: isMemberCandidate && (!mine || (state.memberships === null && !state.failed)),
    failed: mine && state.failed,
    needsPick: mine && state.needsPick,
    active: mine ? state.active : null,
    memberships: mine ? (state.memberships ?? []) : [],
    retry: () => {
      if (userId) state.load(userId, true);
    },
  };
}
