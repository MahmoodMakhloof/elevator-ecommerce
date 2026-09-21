import { getSiteConfig } from "@/lib/site-config";
import { SERVICE_TYPE_META, serviceFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";

const SITE = "https://montralift.com";

/**
 * `Service` JSON-LD for one or more `ServiceType`s on a services page.
 * Async server component: fetches site config itself (same as the fee panels
 * on the client content below it) so the page shell doesn't have to fetch
 * and thread it through. Omits `offers` entirely when no fee is configured
 * yet, rather than emitting a fabricated price.
 */
export async function ServiceJsonLd({ types, path }: { types: ServiceType[]; path: string }) {
  const config = await getSiteConfig();
  const url = `${SITE}${path}`;

  const graph = types.map((type) => {
    const meta = SERVICE_TYPE_META[type];
    const fee = serviceFee(config, type);
    return {
      "@type": "Service",
      serviceType: meta.ar,
      name: meta.ar,
      description: meta.descAr,
      provider: { "@type": "Organization", name: "Montra", url: SITE },
      areaServed: { "@type": "Country", name: "EG" },
      url,
      inLanguage: "ar",
      ...(fee != null
        ? { offers: { "@type": "Offer", price: fee, priceCurrency: "EGP", url } }
        : {}),
    };
  });

  const json = { "@context": "https://schema.org", "@graph": graph };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />;
}
