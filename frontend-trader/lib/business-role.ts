"use client";

/**
 * The signed-in user's team role (GET /business/me), fetched once per user and shared.
 * Until it answers, or when it fails, a portal account (TRADER / CABIN_MANUFACTURER) is
 * the OWNER of its own business by construction — the same fallback as the app's
 * useTeamRole. Rules per role: lib/team-access.ts.
 */
import { useEffect } from "react";
import { create } from "zustand";

import { apiClient } from "@/lib/api/client";
import { canUsePortal } from "@/lib/portal-access";
import { useAuthStore } from "@/lib/store/auth.store";
import type { MemberRole } from "@/lib/types/business";

export { canSeeMoney, canSeeNav, canSeeWork, canEditProfile } from "./team-access";

interface RoleState {
  userId: string | null;
  role: MemberRole | null;
  load: (userId: string) => void;
}

const useRoleStore = create<RoleState>()((set, get) => ({
  userId: null,
  role: null,
  load: (userId) => {
    if (get().userId === userId) return;
    set({ userId, role: null });
    apiClient
      .getBusinessMe()
      .then((me) => {
        if (get().userId === userId) set({ role: me.role });
      })
      .catch(() => undefined);
  },
}));

export function useBusinessRole(): MemberRole | null {
  const user = useAuthStore((s) => s.user);
  const userId = user?.id ?? null;
  const fetched = useRoleStore((s) => (userId && s.userId === userId ? s.role : null));
  const load = useRoleStore((s) => s.load);
  useEffect(() => {
    if (userId) load(userId);
  }, [userId, load]);
  return fetched ?? (canUsePortal(user?.role) ? "OWNER" : null);
}
