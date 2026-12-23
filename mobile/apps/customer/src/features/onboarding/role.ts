/**
 * «من أنت؟» (A-Welcome): the role a person picked before signing in, kept on the device for one
 * thing: to seed the account at sign-up (`declaredRole` sent with the OTP verify) and to count the
 * onboarding steps. It never shapes what a guest sees, and it is forgotten once somebody is signed
 * in: the next person to sign up on this phone answers for themselves.
 *
 * Signed in, the server's `User.declaredRole` (GET /auth/me, edited in
 * Settings › Profile) is the single source of truth for the Home (v11 roles):
 * OWNER or null → S-Customer, TECHNICIAN → S-Tech, COMPANY → S-Company. A
 * verified provider profile adds provider widgets, never overrides an explicit
 * OWNER.
 */

import { create } from 'zustand';
import { getItem, setItem, type ProType } from '@montra/core';
import type { AppRole } from './roleRules';

export type { AppRole } from './roleRules';

const ROLE_KEY = 'montra.customer.signupRole';
/** Until 2026-12 it also held the role of the last account on the phone, and a guest was shown as «فني». */
const OLD_ROLE_KEY = 'montra.customer.role';
const WELCOME_KEY = 'montra.customer.welcomeSeen';

interface RoleState {
  hydrated: boolean;
  chosen: AppRole | null;
  welcomeSeen: boolean;
  hydrate: () => Promise<void>;
  choose: (role: AppRole) => void;
  /** Signed in: the account answers from now on. */
  forget: () => void;
  markWelcomeSeen: () => void;
}

const isRole = (v: unknown): v is AppRole => v === 'TECHNICIAN' || v === 'COMPANY' || v === 'OWNER';

export const useAppRole = create<RoleState>()((set, get) => ({
  hydrated: false,
  chosen: null,
  welcomeSeen: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const [role, seen] = await Promise.all([getItem(ROLE_KEY), getItem(WELCOME_KEY), setItem(OLD_ROLE_KEY, null)]);
    set({ hydrated: true, chosen: isRole(role) ? role : get().chosen, welcomeSeen: seen === '1' || get().welcomeSeen });
  },
  choose: (role) => {
    set({ chosen: role, welcomeSeen: true });
    void setItem(ROLE_KEY, role);
    void setItem(WELCOME_KEY, '1');
  },
  forget: () => {
    if (!get().chosen) return;
    set({ chosen: null });
    void setItem(ROLE_KEY, null);
  },
  markWelcomeSeen: () => {
    set({ welcomeSeen: true });
    void setItem(WELCOME_KEY, '1');
  },
}));

export function parseRole(v: unknown): AppRole | null {
  return isRole(v) ? v : null;
}

export { effectiveRole, isVerifiedRole } from './roleRules';

export const isProRole = (r: AppRole | null | undefined): r is ProType => r === 'TECHNICIAN' || r === 'COMPANY';

/** Onboarding steps: phone, code, profile (+ PRO verification for technicians and companies). */
export function onboardingTotal(role: AppRole | null | undefined): number {
  return isProRole(role) ? 4 : 3;
}
