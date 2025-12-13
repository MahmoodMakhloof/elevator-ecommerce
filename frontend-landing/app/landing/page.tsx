import { Metadata } from 'next';
import { HeroSection } from '@/components/sections/hero';
import { ServicesSection } from '@/components/sections/services';
import { LiftTypesSection } from '@/components/sections/lift-types';
import { PortfolioSection } from '@/components/sections/portfolio';
import { BlogSection } from '@/components/sections/blog';
import { TestimonialsSection } from '@/components/sections/testimonials';
import { CTASection } from '@/components/sections/cta';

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

export default async function LandingPage() {
  return (
    <main className="min-h-screen bg-white">
      <HeroSection />
      <ServicesSection />
      <LiftTypesSection />
      <PortfolioSection />
      <BlogSection />
      <TestimonialsSection />
      <CTASection />
    </main>
  );
}
