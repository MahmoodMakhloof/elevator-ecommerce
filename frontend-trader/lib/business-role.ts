"use client";

/**
 * The signed-in user's team role (GET /business/me), fetched once per user and shared.
 * Until it answers, or when it fails, a portal account (TRADER / CABIN_MANUFACTURER) is
 * the OWNER of its own business by construction — the same fallback as the app's
 * useTeamRole; a team member falls back to the role their sign-in returned for
 * the business they act for. Refetched when a member switches business.
 * Rules per role: lib/team-access.ts.
 */
import { useEffect } from "react";
import { create } from "zustand";

import { apiClient } from "@/lib/api/client";
import { canUsePortal } from "@/lib/portal-access";
import { useAuthStore } from "@/lib/store/auth.store";
import type { MemberRole } from "@/lib/types/business";

export { canSeeMoney, canSeeNav, canSeeWork, canEditProfile } from "./team-access";

interface RoleState {
  /** `${userId}:${businessId}` the role was fetched for. */
  key: string | null;
  role: MemberRole | null;
  load: (key: string) => void;
}

const useRoleStore = create<RoleState>()((set, get) => ({
  key: null,
  role: null,
  load: (key) => {
    if (get().key === key) return;
    set({ key, role: null });
    apiClient
      .getBusinessMe()
      .then((me) => {
        if (get().key === key) set({ role: me.role });
      })
      .catch(() => undefined);
  },
}));

export function useBusinessRole(): MemberRole | null {
  const user = useAuthStore((s) => s.user);
  const active = useAuthStore((s) => s.activeBusiness);
  const key = user?.id ? `${user.id}:${active?.id ?? ""}` : null;
  const fetched = useRoleStore((s) => (key && s.key === key ? s.role : null));
  const load = useRoleStore((s) => s.load);
  useEffect(() => {
    if (key) load(key);
  }, [key, load]);
  return fetched ?? (canUsePortal(user?.role) ? "OWNER" : (active?.role ?? null));
}
