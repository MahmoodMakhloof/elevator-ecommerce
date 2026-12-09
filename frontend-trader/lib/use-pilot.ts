"use client";

/**
 * The pilot scope (GET /public/pilot), fetched once and shared. Until it answers,
 * or when it fails, everything is open (the API fails open too).
 */
import { useEffect } from "react";
import { create } from "zustand";

import { apiClient } from "@/lib/api/client";
import { OPEN_PILOT, parsePilot, type PilotScope } from "@/lib/pilot";

interface PilotState {
  scope: PilotScope;
  requested: boolean;
  load: () => void;
}

const usePilotStore = create<PilotState>()((set, get) => ({
  scope: OPEN_PILOT,
  requested: false,
  load: () => {
    if (get().requested) return;
    set({ requested: true });
    apiClient
      .getPilotScope()
      .then((raw) => set({ scope: parsePilot(raw) }))
      .catch(() => undefined);
  },
}));

export function usePilot(): PilotScope {
  const scope = usePilotStore((s) => s.scope);
  const load = usePilotStore((s) => s.load);
  useEffect(() => {
    load();
  }, [load]);
  return scope;
}
