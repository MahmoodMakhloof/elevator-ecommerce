import { JsonLd } from "./JsonLd";
import { SITE_URL, SITE_NAME_AR, ORG_NAME_AR, LOGO_URL } from "@/lib/seo/site";
import { externalHref, type SiteConfig } from "@/lib/site-config";
import { hasPublicRating, type ReviewSummary } from "@/lib/trust/types";

/**
 * Site-wide Organization + WebSite structured data, Arabic-first. Mounted once
 * in the root layout so every crawled page carries brand + site identity.
 *
 * areaServed EG signals to Google that this is an Egypt-focused business — a
 * relevance cue for local elevator queries.
 */
export function SiteJsonLd({
  config,
  reviewSummary,
}: {
  config: SiteConfig;
  reviewSummary?: ReviewSummary | null;
}) {
  // Social profiles double as identity signals for Google's knowledge panel,
  // so they come from the same settings the footer renders.
  const sameAs = [
    config.social.facebook,
    config.social.instagram,
    config.social.tiktok,
    config.social.youtube,
    config.social.linkedin,
    config.social.x,
  ]
    .map((url) => externalHref(url))
    .filter((url): url is string => Boolean(url));

  const phone = config.contact.phonePrimary;
  const geo =
    config.contact.latitude && config.contact.longitude
      ? {
          "@type": "GeoCoordinates",
          latitude: config.contact.latitude,
          longitude: config.contact.longitude,
        }
      : undefined;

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
      sameAs,
      ...(phone
        ? {
            contactPoint: {
              "@type": "ContactPoint",
              telephone: phone,
              contactType: "customer service",
              areaServed: "EG",
              availableLanguage: ["ar", "en"],
            },
          }
        : {}),
      ...(config.contact.address
        ? {
            address: {
              "@type": "PostalAddress",
              addressCountry: "EG",
              streetAddress: config.contact.address,
              // Google flags a PostalAddress without a locality. Read it off
              // the admin's free-text address rather than assuming one.
              ...(addressLocality(config.contact.address)
                ? { addressLocality: addressLocality(config.contact.address) }
                : {}),
            },
          }
        : {}),
      ...(geo ? { geo } : {}),
      // Montra's own order reviews (never per product — they are not
      // item-specific), only once there are enough to mean something.
      ...(hasPublicRating(reviewSummary)
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: reviewSummary.average,
              reviewCount: reviewSummary.count,
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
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

/** The governorate named in a free-text Egyptian address, if any. */
const LOCALITIES: [RegExp, string][] = [
  [/القاهرة|cairo/i, "القاهرة"],
  [/الجيزة|giza/i, "الجيزة"],
  [/الإسكندرية|الاسكندرية|alexandria/i, "الإسكندرية"],
];

function addressLocality(address: string): string | null {
  return LOCALITIES.find(([re]) => re.test(address))?.[1] ?? null;
}
