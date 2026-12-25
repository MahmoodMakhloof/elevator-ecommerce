import type { Metadata } from "next";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { fetchCatalogPage } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";

/**
 * The catalogue browse page.
 *
 * This was a bare `"use client"` component with no generateMetadata and no
 * server-rendered content, so the second most important page on the site
 * reached Googlebot as an empty div carrying the site-wide default title. It
 * is now a server page: real metadata, a canonical, an <h1>, ItemList
 * structured data and the first page of products in the HTML, with the
 * interactive browser hydrating on top.
 */
export const revalidate = 300;

const TITLE = "كتالوج قطع غيار المصاعد والأسانسير بالصور | مونترا";
const HEADING = "قطع غيار المصاعد والأسانسير";
const DESCRIPTION =
  "كتالوج قطع غيار المصاعد في مصر بالصور والمواصفات: ماكينات، أبواب، كروت كنترول، كوالين، كابلات وأكثر من ألف قطعة. اختر القطعة واطلب عروض أسعار مجانية من التجار.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/items` },
  openGraph: {
    type: "website",
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/items`,
  },
};

export default async function ItemsPage() {
  // Degrades to an empty seed if the API is unreachable — the client browser
  // fetches on mount regardless, so the page still works.
  const { items } = await fetchCatalogPage({ limit: 24 });

  return (
    <PageContainer>
      <CatalogJsonLd
        items={items}
        url={`${SITE_URL}/items`}
        name={HEADING}
        description={DESCRIPTION}
      />
      <h1 className="mb-1 text-3xl font-bold tracking-tight md:text-4xl">{HEADING}</h1>
      <CatalogBrowser initialItems={items} pageOwnsTitle />
    </PageContainer>
  );
}
