import { SERVICE_TYPE_META } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { serializeJsonLd } from "@/lib/seo/json-ld";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;

/**
 * `Service` JSON-LD for one or more `ServiceType`s on a services page.
 *
 * Open market (owner decision, 2026-12-06): Montra does not do the work, it
 * brings the customer and verified providers together, so Montra is the
 * `broker`, not the `provider`, and there is no Montra price to publish
 * (each provider states its own visit fee and price in its offer).
 */
export function ServiceJsonLd({ types, path }: { types: ServiceType[]; path: string }) {
  const url = `${SITE}${path}`;

  const graph = types.map((type) => {
    const meta = SERVICE_TYPE_META[type];
    return {
      "@type": "Service",
      serviceType: meta.ar,
      name: meta.ar,
      description: meta.descAr,
      broker: { "@type": "Organization", name: "Montra", url: SITE },
      areaServed: { "@type": "Country", name: "EG" },
      url,
      inLanguage: "ar",
    };
  });

  const json = { "@context": "https://schema.org", "@graph": graph };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(json) }} />;
}
