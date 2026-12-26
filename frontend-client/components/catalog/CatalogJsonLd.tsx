import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL } from "@/lib/seo/site";
import { productPath } from "@/lib/seo/site";
import type { Item } from "@/lib/types";

/**
 * CollectionPage + ItemList for a catalogue listing (the browse page and each
 * category landing page). Gives Google the products on the page and the order
 * they appear in, which is what earns product-carousel treatment for a
 * category query.
 */
export function CatalogJsonLd({
  items,
  url,
  name,
  description,
}: {
  items: Pick<Item, "id" | "slug" | "name" | "nameAr">[];
  url: string;
  name: string;
  description: string;
}) {
  const data = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    name,
    description,
    inLanguage: "ar",
    url,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: item.nameAr || item.name,
        url: `${SITE_URL}${productPath(item)}`,
      })),
    },
  };

  return <JsonLd data={data} />;
}
