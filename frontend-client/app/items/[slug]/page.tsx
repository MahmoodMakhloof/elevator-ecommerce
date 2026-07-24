import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import type { Item } from "@/lib/types";
import { fetchItem, fetchItemBySlug } from "@/lib/catalog/server";
import { ItemDetailClient } from "@/components/product/ItemDetailClient";
import { ProductJsonLd } from "@/components/product/ProductJsonLd";
import {
  SITE_NAME_AR,
  clampDescription,
  productCanonical,
} from "@/lib/seo/site";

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

async function getLocale(): Promise<"ar" | "en"> {
  const store = await cookies();
  return store.get("preferred-locale")?.value === "en" ? "en" : "ar";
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

  const locale = await getLocale();
  const isEn = locale === "en";
  const name = isEn ? item.name : item.nameAr || item.name;
  const category = isEn
    ? item.category?.name
    : item.category?.nameAr || item.category?.name;
  const rawDesc = isEn
    ? item.description
    : item.descriptionAr || item.description;

  const title = category ? `${name} — ${category}` : name;
  const description = clampDescription(
    rawDesc ||
      (isEn
        ? `${name} — genuine elevator spare part from ${SITE_NAME_AR}. Fair pricing, verified suppliers, nationwide delivery in Egypt.`
        : `${name} — قطع غيار مصاعد أصلية من مونترا بأسعار عادلة وموردين معتمدين وشحن لكل أنحاء مصر.`),
  );
  // Canonical always points at the slug URL, so the id URL never competes.
  const canonical = productCanonical(item);
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(images.length ? { images: [{ url: images[0] }] } : {}),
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

  return (
    <>
      <ProductJsonLd item={item} />
      <ItemDetailClient initialItem={item} />
    </>
  );
}
