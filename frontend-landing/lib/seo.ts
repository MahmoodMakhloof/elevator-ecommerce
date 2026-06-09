import type { Metadata } from "next";

interface SEOMetaProps {
  title: string;
  description: string;
  keywords?: string[];
  canonical?: string;
  ogImage?: string;
  ogType?: string;
  twitterCard?: string;
  twitterCreator?: string;
  robots?: string;
}

export function generateSEOMetadata(props: SEOMetaProps): Metadata {
  const {
    title,
    description,
    keywords = [],
    canonical = "https://montralift.com",
    ogImage = "https://montralift.com/og-image.png",
    ogType = "website",
    twitterCard = "summary_large_image",
    twitterCreator = "@montralift",
    robots = "index, follow",
  } = props;

  return {
    title,
    description,
    keywords,
    robots,
    authors: [{ name: "MontraLift", url: "https://montralift.com" }],
    creator: "MontraLift",
    publisher: "MontraLift",
    openGraph: {
      title,
      description,
      type: ogType as any,
      url: canonical,
      siteName: "MontraLift",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: twitterCard as any,
      title,
      description,
      creator: twitterCreator,
      images: [ogImage],
    },
    alternates: {
      canonical,
    },
    formatDetection: {
      email: false,
      telephone: false,
    },
  };
}

interface StructuredDataProps {
  "@context": string;
  "@type": string;
  [key: string]: any;
}

export function generateStructuredData(data: StructuredDataProps): string {
  return JSON.stringify(data);
}

export const structuredDataTypes = {
  organization: {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "MontraLift",
    url: "https://montralift.com",
    logo: "https://montralift.com/logo.png",
    description: "Premium elevator spare parts and maintenance services",
    sameAs: [
      "https://www.facebook.com/montralift",
      "https://www.linkedin.com/company/montralift",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "Customer Service",
      email: "info@montralift.com",
    },
  },
  localBusiness: {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "MontraLift",
    url: "https://montralift.com",
    logo: "https://montralift.com/logo.png",
    description: "Premium elevator spare parts and maintenance services",
    address: {
      "@type": "PostalAddress",
      addressCountry: "EG",
    },
    areaServed: "EG",
    priceRange: "$$",
  },
};
