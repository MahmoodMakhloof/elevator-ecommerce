import type { SiteConfig } from "@/lib/site-config";

/** Is the market in managed mode for Egypt (customers never see suppliers)? Anything else reads as open. */
export function isManagedMarket(config: Pick<SiteConfig, "market"> | null | undefined, country = "EG"): boolean {
  try {
    const modes = JSON.parse(config?.market?.mode || "{}") as Record<string, unknown>;
    return String(modes?.[country.toUpperCase()] ?? "").trim().toUpperCase() === "MANAGED";
  } catch {
    return false;
  }
}
