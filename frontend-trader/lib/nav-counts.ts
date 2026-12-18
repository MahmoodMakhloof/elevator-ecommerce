/**
 * Pending-work counts for the menu badges, from GET /business/home (the same numbers as the
 * inbox chips). Pure mapping in navCounts(); use-nav-counts.ts refreshes it once a minute.
 */
import type { BusinessHome } from "@/lib/types/business";

export type NavCounts = Partial<Record<string, number>>;

/** nav key → pending number (0 and unknown are left out so no empty badge shows). */
export function navCounts(home: BusinessHome | null | undefined): NavCounts {
  if (!home) return {};
  const f = home.filters;
  const raw: NavCounts = {
    inbox: f.all,
    market: f.awaitingPrice ?? undefined,
    orders: f.storeOrders ?? undefined,
    "cabin-orders": f.cabinOrders ?? undefined,
    tenders: f.tenders ?? undefined,
  };
  const out: NavCounts = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "number" && v > 0) out[k] = v;
  return out;
}

