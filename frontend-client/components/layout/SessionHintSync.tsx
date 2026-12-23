"use client";

import { useEffect } from "react";
import { initialOf } from "@/lib/account/name";
import { useAuthStore } from "@/lib/store/auth.store";
import { setCachedInitial, setSessionHint, settleSessionAttr } from "@/lib/home/session-hint";

/** Keeps the «signed in last time» hint cookie in step with the real session (lib/home/session-hint). */
export function SessionHintSync() {
  const sessionState = useAuthStore((s) => s.sessionState);
  const name = useAuthStore((s) => s.user?.name);
  useEffect(() => {
    if (sessionState === "authenticated") {
      setSessionHint(true);
      // Without a name there is no letter to show before /auth/me answers.
      setCachedInitial(name ? initialOf(name) : null);
    } else if (sessionState === "anonymous") {
      setSessionHint(false);
      setCachedInitial(null);
    }
    // "unreachable" keeps the cookie (the API is down, the user is not signed out).
    if (sessionState !== "unknown") settleSessionAttr();
  }, [sessionState, name]);
  return null;
}
