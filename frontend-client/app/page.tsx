import { HomeContent } from "@/components/home/HomeContent";
import { fetchFromApi } from "@/lib/api/server";
import type { Product, TraderProfile } from "@/lib/types";

interface BannerData {
  id: string;
  title: string;
  description?: string;
  image: string;
  link?: string;
}

async function getData() {
  const [bannersResponse, productsResponse, tradersResponse] = await Promise.all([
    fetchFromApi<{ data?: BannerData[] } | BannerData[]>("/banners"),
    fetchFromApi<{ data: Product[] }>("/products?isFeatured=true&limit=6"),
    fetchFromApi<{ data: TraderProfile[] }>("/traders?isFeatured=true&limit=4")
  ]);

  return {
    banners: Array.isArray(bannersResponse)
      ? bannersResponse
      : bannersResponse.data ?? [],
    featuredProducts: productsResponse.data ?? [],
    featuredTraders: tradersResponse.data ?? []
  };
}

export default async function HomePage() {
  const data = await getData();

  return (
    <HomeContent
      banners={data.banners}
      featuredProducts={data.featuredProducts}
      featuredTraders={data.featuredTraders}
    />
  );
}

