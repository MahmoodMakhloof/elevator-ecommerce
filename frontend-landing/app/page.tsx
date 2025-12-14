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
  title: 'Elevator Spare Parts & Maintenance | Montra Lifts',
  description: 'Premium quality elevator spare parts, maintenance, and consultation services. Your trusted partner for elevator solutions.',
  keywords: 'elevator parts, spare parts, maintenance, elevators',
  openGraph: {
    title: 'Elevator Spare Parts & Maintenance | Montra Lifts',
    description: 'Premium quality elevator spare parts, maintenance, and consultation services.',
    type: 'website',
  },
};

export default async function HomePage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <HeroSection />
      <ServicesSection />
      <ItemsSection />
      <CTASection variant="dark" />
      <LiftTypesSection />
      <WhyMontraSection />
      <CTASection variant="featured" />
      <PortfolioSection />
      <BlogSection />
      <TestimonialsSection />
      <CTASection variant="final" />
    </main>
  );
}
