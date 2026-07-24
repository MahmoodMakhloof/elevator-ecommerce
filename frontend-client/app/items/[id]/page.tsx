import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { fetchItem } from "@/lib/catalog/server";
import { ItemDetailClient } from "@/components/product/ItemDetailClient";
import { ProductJsonLd } from "@/components/product/ProductJsonLd";
import { SITE_URL, SITE_NAME_AR, clampDescription } from "@/lib/seo/site";

// Product data changes rarely between crawls; ISR keeps pages fast + fresh.
export const revalidate = 300;

async function getLocale(): Promise<"ar" | "en"> {
  const store = await cookies();
  return store.get("preferred-locale")?.value === "en" ? "en" : "ar";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await fetchItem(id);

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
  const canonical = `${SITE_URL}/items/${item.id}`;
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
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await fetchItem(id);

  if (!item) notFound();

  return (
    <>
      <ProductJsonLd item={item} />
      <ItemDetailClient initialItem={item} />
    </>
  );
}
