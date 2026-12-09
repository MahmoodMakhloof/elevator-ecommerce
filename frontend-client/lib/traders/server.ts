import "server-only";
import { fetchFromApi } from "@/lib/api/server";

/** GET /public/traders/:slug (backend traders/public-trader.view.ts): no contact data by design. */
export interface PublicTrader {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  description: string | null;
  descriptionAr: string | null;
  countryCode: string;
  country: { code: string; nameAr: string; nameEn: string } | null;
  categories: { id: string; slug: string; name: string; nameAr: string | null }[];
  rating: number;
  ratingCount: number;
  verified: boolean;
  isFoundingTrader?: boolean;
  memberSince: string;
  reviews: { rating: number; comment: string | null; createdAt: string; author: string | null }[];
}

/** GET /public/market/requests/:id (backend growth/public-request.view.ts). */
export interface PublicRequestTeaser {
  id: string;
  reference: string;
  status: "OPEN" | "CLOSED" | "EXPIRED" | "CANCELLED";
  offersCount: number;
  createdAt: string;
  category: { id: string; slug: string; name: string; nameAr: string | null } | null;
  country: { code: string; nameAr: string; nameEn: string } | null;
}

/** Slugs are company slugs (or ids): letters, digits, dashes, Arabic. */
export const TRADER_SLUG_RE = /^[\p{L}\p{N}_-]{1,120}$/u;

export async function fetchPublicTrader(slug: string): Promise<PublicTrader | null> {
  if (!TRADER_SLUG_RE.test(slug)) return null;
  try {
    return await fetchFromApi<PublicTrader>(`/public/traders/${encodeURIComponent(slug)}`, undefined, { revalidate: 600 });
  } catch {
    return null;
  }
}

export async function fetchPublicTraderSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  try {
    const rows = await fetchFromApi<{ slug: string; updatedAt: string }[]>("/public/traders", undefined, { revalidate: 3600 });
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchRequestTeaser(id: string): Promise<PublicRequestTeaser | null> {
  if (!UUID_RE.test(id)) return null;
  try {
    return await fetchFromApi<PublicRequestTeaser>(`/public/market/requests/${id}`, undefined, { revalidate: 60 });
  } catch {
    return null;
  }
}
