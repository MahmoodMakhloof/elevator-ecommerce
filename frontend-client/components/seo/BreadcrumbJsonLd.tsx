import { JsonLd } from "@/components/seo/JsonLd";

/**
 * BreadcrumbList structured data. Google renders it as the breadcrumb trail in
 * place of a raw URL in the result, which measurably helps click-through on
 * deep category pages.
 */
export function BreadcrumbJsonLd({
  trail,
}: {
  trail: Array<{ name: string; url: string }>;
}) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: trail.map((crumb, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      }}
    />
  );
}
