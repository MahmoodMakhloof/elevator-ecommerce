import type { Metadata } from "next";
import { HomeContent } from "@/components/home/HomeContent";
import type { HeroBanner } from "@/components/home/HomeHero";
import { fetchFromApi } from "@/lib/api/server";
import { fetchCategories } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";
import type { Item } from "@/lib/types";
import { fetchReviewSummary } from "@/lib/trust/server";
import { MontraReviewsSection } from "@/components/trust/MontraReviewsSection";

/**
 * The homepage was force-dynamic and read the locale cookie, so it was
 * rebuilt from its API calls on every single visit and crawl and could not
 * be cached anywhere. Banners and featured items do not change by the
 * second; five minutes of ISR is ample and turns the busiest page in the
 * site into a CDN hit.
 */
export const revalidate = 300;

const TITLE = "قطع غيار مصاعد وأسانسير وكبائن ومشاريع في مصر — مونترا";
const DESCRIPTION =
  "سوق قطع غيار المصاعد والأسانسير في مصر: أسعار عادلة، موردون معتمدون، تصميم كبائن، وطلب عروض أسعار من قائمة المواد، مع شحن لكل أنحاء الجمهورية.";

export const metadata: Metadata = {
  // `absolute` opts out of the "%s | brand" template for the homepage.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: "website",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};


/**
 * Fetch a homepage section, degrading to a fallback if the API fails.
 * The homepage is composed of independent widgets — one failing endpoint
 * must never blank the whole page.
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
  const [bannersResponse, featuredItemsResponse] = await Promise.all([
    safeFetch<{ data?: HeroBanner[] } | HeroBanner[]>("/banners?activeOnly=true", []),
    safeFetch<{ items: Item[]; total: number; page: number; limit: number }>(
      "/client/items?limit=8&featured=true",
      { items: [], total: 0, page: 1, limit: 8 },
    ),
  ]);

  return {
    banners: Array.isArray(bannersResponse)
      ? bannersResponse
      : bannersResponse.data ?? [],
    featuredItems: featuredItemsResponse.items ?? [],
  };
}

export default async function HomePage() {
  const [data, reviewSummary, categories] = await Promise.all([
    getData(),
    fetchReviewSummary(),
    fetchCategories().catch(() => []),
  ]);

  return (
    <div>
      <HomeContent banners={data.banners} featuredItems={data.featuredItems} categories={categories} />
      <MontraReviewsSection summary={reviewSummary} />
    </div>
  );
}
