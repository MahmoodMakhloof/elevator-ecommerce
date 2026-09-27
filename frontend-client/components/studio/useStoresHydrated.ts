"use client";

import { useSyncExternalStore } from "react";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

function subscribe(onChange: () => void) {
  const offUi = useStudioUiStore.persist.onFinishHydration(onChange);
  const offDesign = useCabinDesignStore.persist.onFinishHydration(onChange);
  return () => {
    offUi();
    offDesign();
  };
}

const bothHydrated = () =>
  useStudioUiStore.persist.hasHydrated() && useCabinDesignStore.persist.hasHydrated();

/**
 * True once the persisted studio stores (mode, saved design) have been read
 * back on the client. Always false on the server and during hydration, so a
 * component gated on it renders the same markup on both sides — a returning
 * Pro user or a saved freight design never causes a hydration mismatch.
 */
export function useStoresHydrated(): boolean {
  return useSyncExternalStore(subscribe, bothHydrated, () => false);
}
