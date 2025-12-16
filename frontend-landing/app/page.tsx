import { Metadata } from 'next';
import { HeroSection } from '@/components/sections/hero';
import { ServicesSection } from '@/components/sections/services';
import { LiftTypesSection } from '@/components/sections/lift-types';
import { PortfolioSection } from '@/components/sections/portfolio';
import { BlogSection } from '@/components/sections/blog';
import { TestimonialsSection } from '@/components/sections/testimonials';
import { CTASection } from '@/components/sections/cta';
import { ItemsSection } from "@/components/sections/items";
import { WhyMontraSection } from "@/components/sections/why-montra";

export const metadata: Metadata = {
  title: 'Elevator Spare Parts & Maintenance | Montra Lifts - Egypt',
  description: 'Premium quality elevator spare parts, professional maintenance, and expert consultation services. Your trusted partner for elevator solutions in Egypt. Fast delivery & reliable support.',
  keywords: [
    'elevator spare parts',
    'lift maintenance',
    'elevator components',
    'professional service',
    'Egypt',
  ],
  openGraph: {
    title: 'Elevator Spare Parts & Maintenance | Montra Lifts',
    description: 'Premium quality elevator spare parts, maintenance, and consultation services.',
    type: 'website',
    url: 'https://montralifts.com',
  },
  alternates: {
    canonical: 'https://montralifts.com',
  },
};

export default async function HomePage() {
  const schemaData = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'MontraLifts',
    url: 'https://montralifts.com',
    logo: 'https://montralifts.com/logo.png',
    description: 'Premium elevator spare parts and maintenance services',
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'EG',
    },
    sameAs: [
      'https://www.facebook.com/montralifts',
      'https://www.linkedin.com/company/montralifts',
    ],
    priceRange: '$$',
    areaServed: 'EG',
    serviceType: [
      'Elevator Parts Supply',
      'Maintenance Services',
      'Technical Consultation',
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemaData),
        }}
      />
      <div
        className="min-h-screen bg-darker-bg text-foreground"
        style={{ backgroundColor: '#09090b', color: '#e5e7eb' }}
      >
        <HeroSection />
        <WhyMontraSection />
        <ServicesSection />
        <LiftTypesSection />
        <ItemsSection />
        <CTASection variant="featured" />
        <PortfolioSection />
        <TestimonialsSection />
        <BlogSection />
        <CTASection variant="final" />
      </div>
    </>
  );
}
