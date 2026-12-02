/**
 * STORE <-> USED link (docs/USED_MARKET.md): two small public reads.
 * Kept out of the shared lib/used/api.ts (same file in frontend-trader).
 */
import { usedHttp } from "./adapter";
import type { PriceMode } from "./types";

export interface UsedAlternative {
  id: string;
  reference: string;
  title: string;
  brand: string | null;
  model: string | null;
  image: string | null;
  price: number | null;
  priceMode: PriceMode;
  currency: string;
  currencyDecimals: number;
  condition: string | null;
  safetyCritical: boolean;
  city: string | null;
}

export interface NewEquivalent {
  id: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: string | null;
  image: string | null;
  price: number;
  currency: string;
  inStock: true;
}

export const storeLinkApi = {
  alternatives: async (itemId: string, countryCode?: string | null) =>
    (await usedHttp.get<{ itemId: string; unavailable: boolean; items: UsedAlternative[] }>("/used/alternatives", { params: { itemId, ...(countryCode ? { countryCode } : {}) } })).data,
  newEquivalent: async (listingId: string) =>
    (await usedHttp.get<{ listingId: string; item: NewEquivalent | null }>(`/used/listings/${listingId}/new-equivalent`)).data,
};
