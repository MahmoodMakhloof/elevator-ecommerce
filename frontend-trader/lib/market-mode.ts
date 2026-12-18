/** GET /public/site-config → `market.mode` is a JSON string such as {"EG":"MANAGED"}. */
export interface SiteConfigMarket {
  market?: { mode?: string | null } | null;
}

/** Is the market in managed mode for Egypt (customers never see the supplier)? Anything else reads as open. */
export function isManagedMarket(config: SiteConfigMarket | null | undefined, country = "EG"): boolean {
  try {
    const modes = JSON.parse(config?.market?.mode || "{}") as Record<string, unknown>;
    return String(modes?.[country.toUpperCase()] ?? "").trim().toUpperCase() === "MANAGED";
  } catch {
    return false;
  }
}
