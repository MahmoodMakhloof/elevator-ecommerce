import { getSiteConfig } from "@/lib/site-config";
import { SERVICE_TYPE_META, serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { serializeJsonLd } from "@/lib/seo/json-ld";

const SITE = "https://montralift.com";

/**
 * `Service` JSON-LD for one or more `ServiceType`s on a services page.
 * Async server component: fetches site config itself (same as the fee panels
 * on the client content below it) so the page shell doesn't have to fetch
 * and thread it through. The exact inspection fee depends on the customer's
 * governorate (governorate coverage, 2026-09-22), so the offer is an
 * `AggregateOffer` with `lowPrice` set to the min fee across covered
 * governorates — omitted entirely when the type has no coverage, rather than
 * emitting a fabricated price.
 */
export async function ServiceJsonLd({ types, path }: { types: ServiceType[]; path: string }) {
  const config = await getSiteConfig();
  const url = `${SITE}${path}`;

  const graph = types.map((type) => {
    const meta = SERVICE_TYPE_META[type];
    const minFee = serviceMinFee(config, type);
    return {
      "@type": "Service",
      serviceType: meta.ar,
      name: meta.ar,
      description: meta.descAr,
      provider: { "@type": "Organization", name: "Montra", url: SITE },
      areaServed: { "@type": "Country", name: "EG" },
      url,
      inLanguage: "ar",
      ...(minFee != null
        ? { offers: { "@type": "AggregateOffer", lowPrice: minFee, priceCurrency: "EGP", url } }
        : {}),
    };
  });

  const json = { "@context": "https://schema.org", "@graph": graph };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(json) }} />;
}
