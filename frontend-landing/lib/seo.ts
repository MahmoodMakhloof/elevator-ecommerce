import type { Metadata } from 'next';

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
    canonical = 'https://montralifts.com',
    ogImage = 'https://montralifts.com/og-image.png',
    ogType = 'website',
    twitterCard = 'summary_large_image',
    twitterCreator = '@montralifts',
    robots = 'index, follow',
  } = props;

  return {
    title,
    description,
    keywords,
    robots,
    authors: [{ name: 'MontraLifts', url: 'https://montralifts.com' }],
    creator: 'MontraLifts',
    publisher: 'MontraLifts',
    openGraph: {
      title,
      description,
      type: ogType as any,
      url: canonical,
      siteName: 'MontraLifts',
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

interface StructuredDataProps {\n  '@context': string;\n  '@type': string;\n  [key: string]: any;\n}\n\nexport function generateStructuredData(data: StructuredDataProps): string {\n  return JSON.stringify(data);\n}\n\nexport const structuredDataTypes = {\n  organization: {\n    '@context': 'https://schema.org',\n    '@type': 'Organization',\n    name: 'MontraLifts',\n    url: 'https://montralifts.com',\n    logo: 'https://montralifts.com/logo.png',\n    description: 'Premium elevator spare parts and maintenance services',\n    sameAs: [\n      'https://www.facebook.com/montralifts',\n      'https://www.linkedin.com/company/montralifts',\n    ],\n    contactPoint: {\n      '@type': 'ContactPoint',\n      contactType: 'Customer Service',\n      email: 'info@montralifts.com',\n    },\n  },\n  localBusiness: {\n    '@context': 'https://schema.org',\n    '@type': 'LocalBusiness',\n    name: 'MontraLifts',\n    url: 'https://montralifts.com',\n    logo: 'https://montralifts.com/logo.png',\n    description: 'Premium elevator spare parts and maintenance services',\n    address: {\n      '@type': 'PostalAddress',\n      addressCountry: 'EG',\n    },\n    areaServed: 'EG',\n    priceRange: '$$',\n  },\n};\n