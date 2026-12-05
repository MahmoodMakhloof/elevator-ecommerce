"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/lib/store/auth.store";
import { setSessionHint, settleSessionAttr } from "@/lib/home/session-hint";

/** Keeps the «signed in last time» hint cookie in step with the real session (lib/home/session-hint). */
export function SessionHintSync() {
  const sessionState = useAuthStore((s) => s.sessionState);
  useEffect(() => {
    if (sessionState === "authenticated") setSessionHint(true);
    else if (sessionState === "anonymous") setSessionHint(false);
    // "unreachable" keeps the cookie (the API is down, the user is not signed out).
    if (sessionState !== "unknown") settleSessionAttr();
  }, [sessionState]);
  return null;
}
