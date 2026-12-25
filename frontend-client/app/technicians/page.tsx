import type { Metadata } from "next";
import { DirectoryClient } from "./DirectoryClient";
import { HubGuide } from "@/components/seo/HubGuide";
import { techniciansHub } from "@/content/pages/technicians-hub.data";
import { fetchDirectoryFirstPage } from "./_lib/server";
import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL } from "@/lib/seo/site";

// The layout template adds the site name; the title carries only the page's words.
export const metadata: Metadata = {
  title: { absolute: techniciansHub.metaTitleAr },
  description: techniciansHub.metaDescriptionAr,
  alternates: { canonical: `${SITE_URL}/technicians` },
  openGraph: { type: "website", title: techniciansHub.metaTitleAr, description: techniciansHub.metaDescriptionAr, url: `${SITE_URL}/technicians` },
};

export const revalidate = 300;

/**
 * SEO (owner 2026-12-21): the first page of verified providers is read on the server,
 * so the HTML lists their names and links (and an ItemList) instead of an empty shell.
 */
export default async function TechniciansPage() {
  const initial = await fetchDirectoryFirstPage();
  const items = initial?.items ?? [];
  return (
    <>
      {items.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "فنيو وشركات المصاعد الموثّقون",
            itemListElement: items.map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${SITE_URL}/technicians/${p.id}`,
              name: p.displayName,
            })),
          }}
        />
      )}
      <DirectoryClient initial={initial} />
      <HubGuide content={techniciansHub} url={`${SITE_URL}/technicians`} title="شركات مصاعد وفنيين صيانة أسانسير في مصر: كيف تختار؟" />
    </>
  );
}
