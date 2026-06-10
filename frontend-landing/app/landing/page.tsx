import { Metadata } from 'next';
import { HeroSection } from '@/components/sections/hero';
import { ServicesSection } from '@/components/sections/services';
import { LiftTypesSection } from '@/components/sections/lift-types';
import { PortfolioSection } from '@/components/sections/portfolio';
import { BlogSection } from '@/components/sections/blog';
import { TestimonialsSection } from '@/components/sections/testimonials';
import { CTASection } from '@/components/sections/cta';
// يجب عليك استيراد الـ Header والـ Footer هنا إذا لم تكن مضمنة في الـ Layout
// import { Header } from '@/components/layout/header';
// import { Footer } from '@/components/layout/footer';


export const metadata: Metadata = {
  title: 'قطع غيار وصيانة المصاعد | Montra Lifts', // تم تعريب العنوان
  description: 'قطع غيار مصاعد عالية الجودة، خدمات صيانة واستشارات متخصصة. شريكك الموثوق لحلول المصاعد الحديثة.', // تم تعريب الوصف
  keywords: 'elevator parts, spare parts, maintenance, elevators, قطع غيار مصاعد, صيانة مصاعد',
  openGraph: {
    title: 'قطع غيار وصيانة المصاعد | Montra Lifts',
    description: 'قطع غيار مصاعد عالية الجودة، خدمات صيانة واستشارات متخصصة.',
    type: 'website',
  },
};

export default async function LandingPage() {
  return (
    // Token-driven canvas — sections manage their own surface tone (light + dark).
    <main className="min-h-screen bg-background text-foreground">
      {/* Hero is the cinematic ink panel; each subsequent section alternates
          background / surface tones internally for engineered visual rhythm. */}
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