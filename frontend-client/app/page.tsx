import type { Metadata } from "next";
import { HomeContent } from "@/components/home/HomeContent";
import { HelpSection } from "@/components/home/sections/HelpSection";
import { fetchFromApi } from "@/lib/api/server";
import { pickHeroBanner } from "@/lib/home/hero-banner";
import { absoluteUploadUrl, buildHomeStats, publicApiBase, showcaseProjects, topBrands } from "@/lib/home/home-data";
import { fetchBrands, fetchCategories } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";
import type { Item } from "@/lib/types";
import { fetchCompletedProjects, fetchReviewSummary, fetchShowcaseClients } from "@/lib/trust/server";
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
  const [bannersResponse, featuredItemsResponse, itemsTotalResponse, categories, allBrands, allProjects, allClients] =
    await Promise.all([
      safeFetch<unknown>("/banners?activeOnly=true", []),
      safeFetch<{ items: Item[]; total: number; page: number; limit: number }>(
        "/client/items?limit=8&featured=true",
        { items: [], total: 0, page: 1, limit: 8 },
      ),
      // One row is enough: only `total` is read, for the numbers row.
      safeFetch<{ total?: number }>("/client/items?limit=1", {}),
      fetchCategories().catch(() => []),
      fetchBrands(),
      fetchCompletedProjects(),
      fetchShowcaseClients(),
    ]);

  const apiBase = publicApiBase({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    API_URL: process.env.API_URL,
  });
  const banner = pickHeroBanner(bannersResponse);

  return {
    // One banner, no slider: the first active one feeds the hero. Its image
    // may be stored as a relative upload path; the browser needs it absolute.
    banner: banner ? { ...banner, image: absoluteUploadUrl(banner.image, apiBase) } : null,
    featuredItems: featuredItemsResponse.items ?? [],
    categories,
    stats: buildHomeStats({ itemsTotal: itemsTotalResponse.total, categories, brands: allBrands }),
    brands: topBrands(allBrands, 12, apiBase),
    // Up to two rows of four tall cards (the "latest works" band).
    projects: showcaseProjects(allProjects, 3, 8),
    clients: allClients
      .map((c) => ({ ...c, logo: absoluteUploadUrl(c.logo, apiBase) ?? "" }))
      .filter((c) => c.logo),
  };
}

export default async function HomePage() {
  const [data, reviewSummary] = await Promise.all([getData(), fetchReviewSummary()]);

  return (
    <div>
      <HomeContent
        banner={data.banner}
        featuredItems={data.featuredItems}
        categories={data.categories}
        stats={data.stats}
        brands={data.brands}
        projects={data.projects}
        clients={data.clients}
      />
      <MontraReviewsSection summary={reviewSummary} />
      <HelpSection />
    </div>
  );
}
