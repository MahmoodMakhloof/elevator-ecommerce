import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchProviderProfile } from "../_lib/server";
import { ProviderProfileClient } from "./ProviderProfileClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await fetchProviderProfile(id);
  if (!p) return { title: "ملف مقدّم خدمة المصاعد", robots: { index: false, follow: true } };
  const services = p.categories.map((c) => c.nameAr).slice(0, 4).join("، ");
  const kind = p.kind === "COMPANY" ? "شركة مصاعد" : "فني مصاعد";
  const place = p.regions.length ? p.regions.map((r) => r.nameAr).slice(0, 2).join(" و") : p.country.nameAr;
  // The layout template adds the site name.
  const title = `${p.displayName} — ${kind} موثّق في ${place}`;
  const description = `${services}${p.ratingCount ? ` · تقييم ${p.rating.toFixed(1)} من ${p.ratingCount}` : ""}. اطلب عرضًا من ${p.displayName} عبر مونترا.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE}/technicians/${p.id}` },
    openGraph: { title, description, ...(p.logo ? { images: [p.logo] } : {}) },
  };
}

/**
 * SEO (owner 2026-12-21): the profile is read on the server and handed to the client,
 * so the HTML carries the name, services, areas and reviews, with a LocalBusiness
 * (and its rating) for search results. The client refreshes it for the signed-in view.
 */
export default async function ProviderProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await fetchProviderProfile(id);
  if (!p && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return (
    <>
      {p && (
        <>
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              "@id": `${SITE}/technicians/${p.id}`,
              name: p.displayName,
              url: `${SITE}/technicians/${p.id}`,
              ...(p.logo ? { image: p.logo, logo: p.logo } : {}),
              ...(p.bio ? { description: p.bio } : {}),
              address: { "@type": "PostalAddress", addressCountry: p.country.code },
              areaServed: p.regions.length ? p.regions.map((r) => ({ "@type": "AdministrativeArea", name: r.nameAr })) : { "@type": "Country", name: p.country.nameAr },
              knowsAbout: p.categories.map((c) => c.nameAr),
              ...(p.ratingCount > 0
                ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(p.rating.toFixed(1)), reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 } }
                : {}),
            }}
          />
          <BreadcrumbJsonLd
            trail={[
              { name: "الرئيسية", url: SITE },
              { name: "فنيو وشركات المصاعد", url: `${SITE}/technicians` },
              { name: p.displayName, url: `${SITE}/technicians/${p.id}` },
            ]}
          />
        </>
      )}
      <ProviderProfileClient initial={p} />
    </>
  );
}
