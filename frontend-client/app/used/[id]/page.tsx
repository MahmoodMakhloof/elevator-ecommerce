import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { NewEquivalentLink } from "@/components/used/StoreLink";
import { UsedListingView } from "@/components/used/UsedListingView";
import { SITE_URL, clampDescription } from "@/lib/seo/site";
import { assetUrl } from "@/lib/used/asset";
import { fetchPublicListing } from "@/lib/used/server";
import type { Listing } from "@/lib/used/types";

/**
 * Public used-market listing (SEO): photos, price, kind, condition, place,
 * seller badge. The server render is anonymous, so contact details in the text
 * are masked and no phone is ever in the HTML; «تواصل» runs client-side.
 */
export const revalidate = 120;

const CONDITION_SCHEMA: Record<string, string> = {
  WORKING_TESTED: "https://schema.org/UsedCondition",
  NEEDS_SERVICE: "https://schema.org/DamagedCondition",
  FOR_PARTS: "https://schema.org/DamagedCondition",
  NEW_SURPLUS: "https://schema.org/NewCondition",
};

function describe(l: Listing) {
  return clampDescription(l.description || `${l.title} — ${l.category?.nameAr ?? ""} ${l.brand ?? ""} مستعمل في ${l.country?.nameAr ?? l.countryCode} على سوق المستعمل في مونترا.`);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const l = await fetchPublicListing(id);
  if (!l) return { title: "الإعلان غير موجود", robots: { index: false, follow: true } };
  const url = `${SITE_URL}/used/${l.id}`;
  const indexable = l.status === "ACTIVE" || l.status === "RESERVED";
  return {
    // Absolute: the site's own suffix after this one said the name twice.
    title: { absolute: `${l.title} — سوق المستعمل | مونترا` },
    description: describe(l),
    alternates: { canonical: url },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: { type: "website", title: l.title, description: describe(l), url, images: l.images.slice(0, 1).map((u) => ({ url: assetUrl(u) })) },
  };
}

export default async function UsedListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = await fetchPublicListing(id);
  if (!l) return notFound();
  const offer =
    l.price != null
      ? {
          "@type": "Offer",
          price: l.price,
          priceCurrency: l.currency,
          availability: l.status === "ACTIVE" ? "https://schema.org/InStock" : "https://schema.org/LimitedAvailability",
          itemCondition: l.condition ? CONDITION_SCHEMA[l.condition] : undefined,
          url: `${SITE_URL}/used/${l.id}`,
        }
      : undefined;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: l.title,
          description: describe(l),
          image: l.images.map((u) => assetUrl(u)),
          sku: l.reference,
          ...(l.brand ? { brand: { "@type": "Brand", name: l.brand } } : {}),
          itemCondition: l.condition ? CONDITION_SCHEMA[l.condition] : undefined,
          ...(offer ? { offers: offer } : {}),
        }}
      />
      <UsedListingView id={l.id} initial={l} />
      {l.status === "ACTIVE" || l.status === "RESERVED" ? <NewEquivalentLink listingId={l.id} /> : null}
    </>
  );
}
