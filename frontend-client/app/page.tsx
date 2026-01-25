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

async function getData() {
  const [bannersResponse, featuredItemsResponse, regularItemsResponse, tradersResponse] =
    await Promise.all([
      fetchFromApi<{ data?: BannerData[] } | BannerData[]>("/banners"),
      fetchFromApi<{ items: Item[]; total: number; page: number; limit: number }>("/client/items?limit=8&featured=true"),
      fetchFromApi<{ items: Item[]; total: number; page: number; limit: number }>("/client/items?limit=6"),
      fetchFromApi<TraderProfile[]>("/traders?sortBy=rating&limit=6"),
    ]);

  return {
    banners: Array.isArray(bannersResponse)
      ? bannersResponse
      : bannersResponse.data ?? [],
    featuredItems: featuredItemsResponse.items ?? [],
    regularItems: regularItemsResponse.items ?? [],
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
        regularItems={data.regularItems}
        featuredTraders={data.featuredTraders}
      />
    </div>
  );
}
