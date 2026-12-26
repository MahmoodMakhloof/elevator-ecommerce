import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import type { Item } from "@/lib/types";
import { fetchItem, fetchItemBySlug, fetchOrderGovernorateCount, fetchShelf, fetchSimilar } from "@/lib/catalog/server";
import { PartGuideCard } from "@/components/guides/PartGuideCard";
import { ItemChoices } from "@/components/product/ItemChoices";
import { ItemDetailClient } from "@/components/product/ItemDetailClient";
import { NeededFor } from "@/components/product/NeededFor";
import { ProductJsonLd } from "@/components/product/ProductJsonLd";
import { UsedAlternatives } from "@/components/used/StoreLink";
import { SITE_URL, productCanonical } from "@/lib/seo/site";
import { publicImageUrl } from "@/lib/media/trimmed";
import { productDescription, productTitle } from "@/lib/seo/product-meta";
import { fetchReviewSummary } from "@/lib/trust/server";

// Product data changes rarely between crawls; ISR keeps pages fast + fresh.
export const revalidate = 300;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolve the product from the URL segment. Tries the SEO slug first; if that
 * misses and the segment is a raw id (an old /items/{uuid} link), falls back to
 * an id lookup so those URLs still resolve (and get 301'd to the slug in the
 * page). Fetches are deduped by Next within a request.
 */
async function resolveItem(param: string): Promise<Item | null> {
  const bySlug = await fetchItemBySlug(param);
  if (bySlug) return bySlug;
  if (UUID_RE.test(param)) return fetchItem(param);
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await resolveItem(decodeURIComponent(slug));

  if (!item) {
    return {
      title: "المنتج غير موجود",
      robots: { index: false, follow: true },
    };
  }

  // Arabic only: the locale lived in a cookie, so this page's metadata varied
  // per visitor while its canonical URL did not — and reading it here (plus in
  // the root layout) forced the route dynamic, defeating the `revalidate`
  // above. Arabic is the indexable version.
  // Built from the item's own data (price, stock, category, brand): the stored
  // descriptions are one boilerplate sentence shared by the whole catalogue.
  const title = productTitle(item);
  const description = productDescription(item);
  // Canonical always points at the slug URL, so the id URL never competes.
  const canonical = productCanonical(item);
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];

  return {
    // Absolute: productTitle already carries a short brand suffix and keeps
    // within the ~60 characters Google shows; the site template would push the
    // product name out of view.
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(images.length ? { images: [{ url: publicImageUrl(images[0], SITE_URL) }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function ItemDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const param = decodeURIComponent(slug);
  const item = await resolveItem(param);

  if (!item) notFound();

  // 301 the id URL (and any stale slug) to the canonical slug URL, preserving
  // link equity as the catalog moves off /items/{uuid}. Items still awaiting a
  // slug backfill (slug undefined) keep serving on their id. The slug segment is
  // percent-encoded — a raw Arabic Location header is invalid and gets dropped.
  if (item.slug && item.slug !== param) {
    permanentRedirect(`/items/${encodeURIComponent(item.slug)}`);
  }

  const [governorateCount, montraRating, related, shelf] = await Promise.all([
    fetchOrderGovernorateCount(),
    fetchReviewSummary(),
    // The products nearest to this one, not the first few of the shelf: those were the same on every page of it, so
    // half the catalogue had no link from any other product (2026-12-26).
    fetchSimilar(item.id),
    item.category?.slug ? fetchShelf(item.category.slug).catch(() => null) : null,
  ]);

  return (
    <>
      <ProductJsonLd item={item} />
      <ItemDetailClient
        initialItem={item}
        initialRelated={related}
        governorateCount={governorateCount}
        montraRating={montraRating}
        belowDetails={<NeededFor name={item.nameAr || item.name} shelf={item.category?.slug} />}
        belowRelated={<ItemChoices itemId={item.id} shelf={shelf} />}
        belowBuy={
          <>
            {/* Store <-> used link: «بدائل مستعملة», shown only while the product is unavailable. */}
            {item.stockAvailability?.isAvailable === false ? <UsedAlternatives itemId={item.id} /> : null}
            <PartGuideCard name={item.nameAr || item.name} shelf={item.category?.slug} />
            {/* No «قارن بأسعار تجار آخرين» (v11 decision 1): a priced item has one path, buy from Montra. */}
          </>
        }
      />
    </>
  );
}
