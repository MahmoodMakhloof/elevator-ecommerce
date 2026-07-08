export const dynamic = "force-dynamic";

import { HomeContent } from "@/components/home/HomeContent";
import { fetchFromApi } from "@/lib/api/server";
import type { Item, TraderProfile } from "@/lib/types";

interface BannerData {
  id: string;
  title: string;
  description?: string;
  image: string;
  link?: string;
}

/**
 * Fetch a homepage section, degrading to a fallback if the API fails.
 * The homepage is composed of independent widgets — one failing endpoint
 * (e.g. a 500 from /traders) must never blank the whole page.
 */
async function safeFetch<T>(path: string, fallback: T): Promise<T> {
  try {
    return await fetchFromApi<T>(path);
  } catch (error) {
    console.error(`[home] failed to load ${path}:`, error);
    return fallback;
  }
}

async function getData() {
  const [bannersResponse, featuredItemsResponse, tradersResponse] =
    await Promise.all([
      safeFetch<{ data?: BannerData[] } | BannerData[]>("/banners", []),
      safeFetch<{ items: Item[]; total: number; page: number; limit: number }>(
        "/client/items?limit=8&featured=true",
        { items: [], total: 0, page: 1, limit: 8 },
      ),
      safeFetch<TraderProfile[]>("/traders?sortBy=rating&limit=6", []),
    ]);

  return {
    banners: Array.isArray(bannersResponse)
      ? bannersResponse
      : bannersResponse.data ?? [],
    featuredItems: featuredItemsResponse.items ?? [],
    featuredTraders: Array.isArray(tradersResponse)
      ? tradersResponse
      : [],
  };
}

export default async function HomePage() {
  const data = await getData();

  return (
    <div>
      <HomeContent
        banners={data.banners}
        featuredItems={data.featuredItems}
        featuredTraders={data.featuredTraders}
      />
    </div>
  );
}
