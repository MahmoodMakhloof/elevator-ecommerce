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
  const [bannersResponse, productsResponse, tradersResponse] =
    await Promise.all([
      fetchFromApi<{ data?: BannerData[] } | BannerData[]>("/banners"),
      fetchFromApi<{ data: Item[] }>("/client/items?limit=6"),
      fetchFromApi<TraderProfile[]>("/traders"),
    ]);

  return {
    banners: Array.isArray(bannersResponse)
      ? bannersResponse
      : bannersResponse.data ?? [],
    featuredItems: productsResponse.data ?? [],
    featuredTraders: Array.isArray(tradersResponse)
      ? tradersResponse.slice(0, 4)
      : [],
  };
}

export default async function HomePage() {
  const data = await getData();

  return (
    <HomeContent
      banners={data.banners}
      featuredItems={data.featuredItems}
      featuredTraders={data.featuredTraders}
    />
  );
}
