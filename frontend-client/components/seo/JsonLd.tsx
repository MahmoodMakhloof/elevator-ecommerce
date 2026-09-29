import { serializeJsonLd } from "@/lib/seo/json-ld";

/**
 * Renders a JSON-LD structured-data script. Server component — the markup is
 * emitted in the initial HTML so crawlers read it without executing JS.
 */
export function JsonLd({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      // Escaped so a "</script>" inside any string value cannot break out.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
