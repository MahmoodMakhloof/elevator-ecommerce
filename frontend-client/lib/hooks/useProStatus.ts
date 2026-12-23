"use client";

/** The signed-in technician's or company's verification, for the one card that talks about it (VerifyCard). */
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { proRole, verifyState, isVerifiedPro, type ProRole, type VerifyState } from "@/lib/home/pro";
import type { MyVerification } from "@/lib/market/types";
import { useAuthStore } from "@/lib/store/auth.store";

export interface ProStatus {
  /** null for guests, customers and business accounts. */
  role: ProRole | null;
  state: VerifyState;
  /** Why the last application was turned down, in the reviewer's words. */
  reason: string | null;
  /** The server answered (nobody is called «not verified» while it has not). */
  ready: boolean;
}

export function useProStatus(): ProStatus {
  const user = useAuthStore((s) => (s.sessionState === "authenticated" ? s.user : null));
  const role = proRole(user);
  const ask = !!role && !isVerifiedPro(user);
  const key = ask ? `${user?.id}:${role}` : null;
  const [answer, setAnswer] = useState<{ key: string; mine: MyVerification | null } | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    apiClient
      .getMyVerification()
      // A failed call still invites: the verification page shows the real state.
      .catch(() => null)
      .then((mine) => {
        if (live) setAnswer({ key, mine });
      });
    return () => {
      live = false;
    };
  }, [key]);

  const latest = answer && answer.key === key ? answer.mine?.latest : null;
  const state = verifyState(user, latest);
  return { role, state, reason: state === "rejected" ? latest?.rejectionReason ?? null : null, ready: !ask || answer?.key === key };
}
