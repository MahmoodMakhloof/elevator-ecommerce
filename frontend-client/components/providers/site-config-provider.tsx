"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { isManagedMarket } from "@/lib/market-mode";
import { OPEN_PILOT, type PilotScope } from "@/lib/pilot";

/**
 * Admin-managed contact details, fetched once in the root layout and shared
 * with every client component that shows a phone number, email or social link.
 *
 * Without this, each of those places keeps its own hardcoded copy and they
 * drift apart the moment an admin edits one setting.
 */
const SiteConfigContext = createContext<SiteConfig | null>(null);

export function SiteConfigProvider({
  config,
  children,
}: {
  config: SiteConfig;
  children: ReactNode;
}) {
  return (
    <SiteConfigContext.Provider value={config}>
      {children}
    </SiteConfigContext.Provider>
  );
}

const EMPTY: SiteConfig = {
  contact: {},
  social: {},
  company: {},
  site: {},
  services: {},
};

/**
 * Never throws: a component rendered outside the provider (a test, a preview)
 * gets empty config and simply omits the contact details rather than crashing
 * the page around them.
 */
export function useSiteConfig(): SiteConfig {
  return useContext(SiteConfigContext) ?? EMPTY;
}

/** Pilot scope from the site config (everything open when absent). */
export function usePilot(): PilotScope {
  return useSiteConfig().pilot ?? OPEN_PILOT;
}

/** Managed market on (customers never see suppliers): marketing copy must not promise direct contact. */
export function useManagedMarket(): boolean {
  return isManagedMarket(useSiteConfig());
}
