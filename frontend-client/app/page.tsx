export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { HomeContent } from "@/components/home/HomeContent";
import { fetchFromApi } from "@/lib/api/server";
import { SITE_URL } from "@/lib/seo/site";
import type { Item, TraderProfile } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const isEn = store.get("preferred-locale")?.value === "en";

  const title = isEn
    ? "Elevator parts, cabins & projects in Egypt — Montra Marketplace"
    : "قطع غيار مصاعد وأسانسير وكبائن ومشاريع في مصر — مونترا";
  const description = isEn
    ? "Egypt's marketplace for elevator spare parts, cabin design and project sourcing. Fair pricing, verified suppliers, RFQ from your bill of materials, nationwide delivery."
    : "سوق قطع غيار المصاعد والأسانسير في مصر: أسعار عادلة، موردون معتمدون، تصميم كبائن، وطلب عروض أسعار من قائمة المواد، مع شحن لكل أنحاء الجمهورية.";

  return {
    // `absolute` opts out of the "%s | brand" template for the homepage.
    title: { absolute: title },
    description,
    alternates: { canonical: SITE_URL },
    openGraph: {
      type: "website",
      title,
      description,
      url: SITE_URL,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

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
