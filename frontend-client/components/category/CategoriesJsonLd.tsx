import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL, categoryPath } from "@/lib/seo/site";
import type { Category } from "@/lib/types";

/**
 * CollectionPage + ItemList structured data for the categories hub (Arabic).
 * Each category becomes a ListItem so Google understands the catalog taxonomy
 * and can surface category links as sitelinks.
 */
export function CategoriesJsonLd({ categories }: { categories: Category[] }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/categories#collection`,
    name: "فئات قطع غيار المصاعد",
    inLanguage: "ar",
    url: `${SITE_URL}/categories`,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: categories.length,
      itemListElement: categories.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.nameAr || c.name,
        url: `${SITE_URL}${categoryPath(c)}`,
      })),
    },
  };

  return <JsonLd data={data} />;
}
