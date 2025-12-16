/**
 * SEO Meta Tags Component
 * Use this component in page heads for consistent SEO metadata
 */

interface MetaTagsProps {
  title: string;
  description: string;
  canonical?: string;
  ogImage?: string;
  ogType?: string;
  ogUrl?: string;
  twitterCard?: string;
}

export function MetaTags({
  title,
  description,
  canonical = "https://montralifts.com",
  ogImage = "/og-image.png",
  ogType = "website",
  ogUrl = "https://montralifts.com",
  twitterCard = "summary_large_image",
}: MetaTagsProps) {
  return (
    <>
      {/* Primary Meta Tags */}
      <meta charSet="UTF-8" />
      <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="description" content={description} />
      <meta name="robots" content="index, follow" />
      <meta name="language" content="Arabic" />
      <meta name="revisit-after" content="7 days" />
      <meta name="author" content="MontraLifts" />
      <link rel="canonical" href={canonical} />

      {/* Open Graph / Facebook */}
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={ogUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:locale" content="ar_AR" />

      {/* Twitter */}
      <meta property="twitter:card" content={twitterCard} />
      <meta property="twitter:url" content={ogUrl} />
      <meta property="twitter:title" content={title} />
      <meta property="twitter:description" content={description} />
      <meta property="twitter:image" content={ogImage} />
      <meta name="twitter:creator" content="@montralifts" />

      {/* Additional SEO Tags */}
      <meta
        name="keywords"
        content="elevator spare parts, maintenance, services"
      />
      <meta name="subject" content="Elevator Spare Parts & Services" />
      <meta name="distribution" content="global" />
      <meta name="rating" content="General" />
    </>
  );
}
