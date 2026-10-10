import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL, ORG_NAME_AR, brandPath, clampDescription, productCanonical, categoryPath } from "@/lib/seo/site";
import { isUnpriced } from "@/lib/utils";
import type { Item } from "@/lib/types";
import { realSpecs } from "@/lib/catalog/specs";
import { publicImageUrl } from "@/lib/media/trimmed";

/**
 * The return policy published on /warranty: returns and exchanges within 14
 * days of delivery, Egypt only. Return method and fees are not stated there,
 * so they are not claimed here either. No `shippingDetails`: shipping is
 * priced per governorate at checkout and finalised after preparation, so
 * there is no fixed rate or transit time that would be true for every buyer.
 */
export const MONTRA_RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "EG",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: 14,
  url: `${SITE_URL}/warranty`,
} as const;

/**
 * Product + BreadcrumbList structured data (Arabic-first). Server-rendered so
 * Google can build a rich product result (price, availability) directly from
 * the crawled HTML.
 *
 * `offers` is emitted only for priced items — an item no supplier lists has no
 * price and cannot be ordered, so advertising an offer would be misleading.
 */
export function ProductJsonLd({ item }: { item: Item }) {
  const name = item.nameAr || item.name;
  const description = clampDescription(
    item.descriptionAr || item.description || `${name} — قطع غيار مصاعد أصلية من مونترا.`,
    300,
  );
  const url = productCanonical(item);
  const images = (Array.isArray(item.images) ? item.images.filter(Boolean) : []).map((src) =>
    publicImageUrl(src, SITE_URL),
  );
  const categoryName = item.category?.nameAr || item.category?.name;
  const priced = !isUnpriced(item);
  const inStock = item.stockAvailability?.isAvailable;

  /**
   * Real specification data, surfaced to Google as PropertyValue pairs — the
   * same filtered rows the page's specs table shows. The raw map is mostly
   * parser noise (the English name echoed as `model`, the brand again, a
   * unitless `variant`), which must not be published as a "specification".
   * An item with no real specs emits no additionalProperty at all.
   */
  const additionalProperty = realSpecs(item.specifications, item, "ar").map((row) => ({
    "@type": "PropertyValue",
    name: row.label,
    value: row.value,
  }));

  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name,
    description,
    sku: item.id,
    url,
    inLanguage: "ar",
    ...(images.length ? { image: images } : {}),
    // Only a linked manufacturer: the bare `brand` text of an unlinked product
    // can still be the shop the catalogue was sourced from.
    ...(item.brandRef
      ? {
          brand: {
            "@type": "Brand",
            name: item.brandRef.name,
            url: `${SITE_URL}${brandPath(item.brandRef)}`,
          },
        }
      : {}),
    ...(categoryName ? { category: categoryName } : {}),
    ...(additionalProperty.length ? { additionalProperty } : {}),
  };

  if (priced) {
    /**
     * Google drops an offer whose price has no stated validity, so quote a
     * rolling 30-day window. Prices are recomputed by the pricing engine on
     * every request; this is a crawl-freshness hint, not a price guarantee.
     */
    const priceValidUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    product.offers = {
      "@type": "Offer",
      priceCurrency: "EGP",
      price: Number(item.finalPrice || 0).toFixed(2),
      priceValidUntil,
      // Spare parts are sold new; Google treats a missing condition as
      // ambiguous and suppresses the merchant listing.
      itemCondition: "https://schema.org/NewCondition",
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      url,
      seller: { "@type": "Organization", name: ORG_NAME_AR },
      hasMerchantReturnPolicy: MONTRA_RETURN_POLICY,
    };
  }

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "المنتجات", item: `${SITE_URL}/items` },
      ...(categoryName && item.category?.id
        ? [
            {
              "@type": "ListItem",
              position: 3,
              name: categoryName,
              item: `${SITE_URL}${categoryPath(item.category)}`,
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: categoryName && item.category?.id ? 4 : 3,
        name,
        item: url,
      },
    ],
  };

  return <JsonLd data={[product, breadcrumb]} />;
}
