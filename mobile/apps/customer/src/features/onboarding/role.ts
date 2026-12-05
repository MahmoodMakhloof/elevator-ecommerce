/**
 * «من أنت؟» (A-Welcome): the role a person picked before signing in, kept on
 * the device. It shapes the Home (S-Tech / S-Company / S-Customer) and the
 * onboarding steps until the server knows better: a verified `proType` always
 * wins, then a pending verification's type, then this choice.
 */

import { create } from 'zustand';
import { getItem, setItem, type ProType, type User } from '@montra/core';

export type AppRole = 'TECHNICIAN' | 'COMPANY' | 'OWNER';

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

/** The Home to show: verified type → pending type → the device choice → owner. */
export function effectiveRole(user: Pick<User, 'proType'> | null | undefined, chosen: AppRole | null, pendingType?: ProType | null): AppRole {
  if (user?.proType) return user.proType;
  if (pendingType) return pendingType;
  return chosen ?? 'OWNER';
}

export const isProRole = (r: AppRole | null | undefined): r is ProType => r === 'TECHNICIAN' || r === 'COMPANY';

/** Onboarding steps: phone, code, profile (+ PRO verification for technicians and companies). */
export function onboardingTotal(role: AppRole | null | undefined): number {
  return isProRole(role) ? 4 : 3;
}
