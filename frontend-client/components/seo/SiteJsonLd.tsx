import { JsonLd } from "./JsonLd";
import { SITE_URL, SITE_NAME_AR, ORG_NAME_AR, LOGO_URL } from "@/lib/seo/site";

/**
 * Site-wide Organization + WebSite structured data, Arabic-first. Mounted once
 * in the root layout so every crawled page carries brand + site identity.
 *
 * areaServed EG signals to Google that this is an Egypt-focused business — a
 * relevance cue for local elevator queries.
 */
export function SiteJsonLd() {
  const graph = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: ORG_NAME_AR,
      alternateName: "Montra",
      url: SITE_URL,
      logo: LOGO_URL,
      image: LOGO_URL,
      description:
        "سوق إلكتروني لقطع غيار المصاعد والكبائن ومشاريع الأسانسير في مصر — أسعار عادلة وموردون معتمدون.",
      areaServed: {
        "@type": "Country",
        name: "Egypt",
      },
      knowsLanguage: ["ar", "en"],
      sameAs: [] as string[],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME_AR,
      inLanguage: "ar",
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/items?search={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ];

  return <JsonLd data={graph} />;
}
