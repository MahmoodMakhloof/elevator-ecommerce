/**
 * Renders a JSON-LD structured-data script. Server component — the markup is
 * emitted in the initial HTML so crawlers read it without executing JS.
 */
export function JsonLd({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output is safe to inline; no user HTML is interpolated.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
