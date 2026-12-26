import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL, categoryPath } from "@/lib/seo/site";
import { publicImageUrl } from "@/lib/media/trimmed";
import type { Category } from "@/lib/types";

/**
 * CollectionPage + ItemList structured data for the categories hub (Arabic).
 * Each place of the lift and each of its parts becomes a ListItem, in the
 * order the page shows them, with its own picture for image search.
 */
export function CategoriesJsonLd({ categories }: { categories: Category[] }) {
  const all = categories.flatMap((c) => [c, ...(c.children ?? [])]);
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
      numberOfItems: all.length,
      itemListElement: all.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.nameAr || c.name,
        url: `${SITE_URL}${categoryPath(c)}`,
        ...(c.image ? { image: publicImageUrl(c.image, SITE_URL) } : {}),
      })),
    },
  };

  return <JsonLd data={data} />;
}
