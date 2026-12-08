/**
 * «من أنت؟» (A-Welcome): the role a person picked before signing in, kept on
 * the device. It only seeds the account at sign-up (`declaredRole` sent with the
 * OTP verify) and shapes the guest's Home and the onboarding steps.
 *
 * Signed in, the server's `User.declaredRole` (GET /auth/me, edited in
 * Settings › Profile) is the single source of truth for the Home (v11 roles):
 * OWNER or null → S-Customer, TECHNICIAN → S-Tech, COMPANY → S-Company. A
 * verified provider profile adds provider widgets, never overrides an explicit
 * OWNER. A device choice that disagrees with the server is overwritten (server wins).
 */

import { create } from 'zustand';
import { getItem, setItem, type ProType } from '@montra/core';
import type { AppRole } from './roleRules';

export type { AppRole } from './roleRules';

const ROLE_KEY = 'montra.customer.role';
const WELCOME_KEY = 'montra.customer.welcomeSeen';

interface RoleState {
  hydrated: boolean;
  chosen: AppRole | null;
  welcomeSeen: boolean;
  hydrate: () => Promise<void>;
  choose: (role: AppRole) => void;
  markWelcomeSeen: () => void;
}

const isRole = (v: unknown): v is AppRole => v === 'TECHNICIAN' || v === 'COMPANY' || v === 'OWNER';

export const useAppRole = create<RoleState>()((set, get) => ({
  hydrated: false,
  chosen: null,
  welcomeSeen: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const [role, seen] = await Promise.all([getItem(ROLE_KEY), getItem(WELCOME_KEY)]);
    set({ hydrated: true, chosen: isRole(role) ? role : get().chosen, welcomeSeen: seen === '1' || get().welcomeSeen });
  },
  choose: (role) => {
    set({ chosen: role, welcomeSeen: true });
    void setItem(ROLE_KEY, role);
    void setItem(WELCOME_KEY, '1');
  },
  markWelcomeSeen: () => {
    set({ welcomeSeen: true });
    void setItem(WELCOME_KEY, '1');
  },
}));

export function parseRole(v: unknown): AppRole | null {
  return isRole(v) ? v : null;
}

export { effectiveRole, syncedDeviceRole } from './roleRules';

export const isProRole = (r: AppRole | null | undefined): r is ProType => r === 'TECHNICIAN' || r === 'COMPANY';

/** Onboarding steps: phone, code, profile (+ PRO verification for technicians and companies). */
export function onboardingTotal(role: AppRole | null | undefined): number {
  return isProRole(role) ? 4 : 3;
}
