import type { Metadata } from "next";
import { HomeContent } from "@/components/home/HomeContent";
import type { HomeGuideLink } from "@/components/home/v11/ToolsSection";
import type { TrustStats } from "@/components/home/v11/TrustSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { ALL_GUIDES } from "@/content/guides";
import { fetchFromApi } from "@/lib/api/server";
import { fetchBrands, fetchCategories } from "@/lib/catalog/server";
import { faqJsonLd, homeFaq } from "@/lib/home/faq";
import { isManagedMarket } from "@/lib/market-mode";
import { getSiteConfig } from "@/lib/site-config";
import { absoluteUploadUrl, publicApiBase, topBrands } from "@/lib/home/home-data";
import { SITE_URL } from "@/lib/seo/site";
import { fetchPublicTraderSlugs } from "@/lib/traders/server";
import { fetchReviewSummary, fetchShowcaseClients, fetchCompletedProjects } from "@/lib/trust/server";
import type { Item } from "@/lib/types";
import { fetchProvidersSitemap } from "./technicians/_lib/server";

/**
 * Five minutes of ISR: the home page is a CDN hit, rebuilt from its API calls
 * at most every 300 s. The HTML is the guest view (what crawlers index); the
 * signed-in role home is swapped in on the client (components/home/HomeContent).
 */
export const revalidate = 300;

const TITLE = "قطع غيار المصاعد بأفضل سعر من تجار موثّقين | مونترا";
const DESCRIPTION =
  "اطلب عروض أسعار قطع غيار المصاعد مجانًا: ماكينة، كنترول، أبواب، كابينة. تجار وفنيو مصاعد موثّقون، ومناقصات مصاعد بعطاءات مختومة، في مصر والعالم العربي.";
const OG_IMAGE = { url: "/og", width: 1200, height: 630, alt: "مونترا: قطع غيار المصاعد بأفضل سعر من تجار موثّقين" };

export const metadata: Metadata = {
  // `absolute` opts out of the "%s | brand" template for the homepage.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  // English is a client-side toggle on the same URL (app/layout.tsx), so the
  // Arabic page is the one indexable version: ar + x-default point to it.
  alternates: { canonical: SITE_URL, languages: { ar: SITE_URL, "x-default": SITE_URL } },
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: "مونترا",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE.url] },
};

/**
 * Fetch a homepage block, degrading to a fallback if the API fails: one
 * failing endpoint must never blank the whole page.
 */
async function safeFetch<T>(path: string, fallback: T): Promise<T> {
  try {
    return await fetchFromApi<T>(path);
  } catch (error) {
    console.error(`[home] failed to load ${path}:`, error);
    return fallback;
  }
}

/** Three symptom guides (what an owner searches when the lift stops), then any. */
function homeGuides(): HomeGuideLink[] {
  const symptom = ALL_GUIDES.filter((g) => g.category === "symptom");
  const pick = (symptom.length >= 3 ? symptom : ALL_GUIDES).slice(0, 3);
  return pick.map((g) => ({ slug: g.slug, title: g.titleAr }));
}

export default async function HomePage() {
  const [featured, itemsTotal, categories, allBrands, clients, reviews, traders, providers, siteConfig, completedProjects] = await Promise.all([
    safeFetch<{ items: Item[] }>("/client/items?limit=8&featured=true", { items: [] }),
    // One row is enough: only `total` is read, for the numbers.
    safeFetch<{ total?: number }>("/client/items?limit=1", {}),
    fetchCategories().catch(() => []),
    fetchBrands(),
    fetchShowcaseClients(),
    fetchReviewSummary(),
    fetchPublicTraderSlugs(),
    fetchProvidersSitemap(),
    getSiteConfig(),
    fetchCompletedProjects(),
  ]);

  const apiBase = publicApiBase({ NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL, API_URL: process.env.API_URL });
  const stats: TrustStats = {
    // Public verified listings (verified traders; verified, visible providers).
    traders: traders.length || undefined,
    providers: providers.length || undefined,
    products: typeof itemsTotal.total === "number" && itemsTotal.total > 0 ? itemsTotal.total : undefined,
    brands: allBrands.filter((b) => (b.productCount ?? 0) > 0).length || undefined,
  };

  return (
    <>
      {/* Same mode as the visible accordion (FaqSection), so the markup never contradicts the page. */}
      <JsonLd data={faqJsonLd(homeFaq(isManagedMarket(siteConfig)))} />
      <HomeContent
        featuredItems={featured.items ?? []}
        categories={categories}
        brands={topBrands(allBrands, 12, apiBase)}
        stats={stats}
        projects={completedProjects.slice(0, 3)}
        clients={clients.map((c) => ({ ...c, logo: absoluteUploadUrl(c.logo, apiBase) ?? "" })).filter((c) => c.logo)}
        reviews={reviews}
        guides={homeGuides()}
      />
    </>
  );
}
