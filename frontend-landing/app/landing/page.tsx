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
    // 🚀 التعديل: تغيير الخلفية الأساسية من "bg-white" إلى "bg-darker-bg"
    // يجب أن تكون هذه الخلفية هي نفسها أو قريبة جداً من خلفية الـ Hero والـ Header.
    <main className="min-h-screen bg-darker-bg">
      {/* ملاحظة: إذا كان الـ Header ليس جزءاً من الـ Layout الرئيسي، يجب وضعه هنا.
        <Header /> 
      */}

      {/* الـ HeroSection ستكون أول قسم وتستخدم خلفيتها الداكنة وتأثيراتها اللامعة 
      */}
      <HeroSection />

      {/* باقي الأقسام: 
        للحفاظ على جمالية الـ UI/UX، يجب أن تستخدم هذه الأقسام:
        - إما "bg-darker-bg" (مطابقة لـ Hero).
        - أو "bg-secondary-dark" (درجة أغمق قليلاً أو أفتح قليلاً من الداكن) لتحقيق التباين بين الأقسام.
      */}
      
      <ServicesSection />
      
      {/* مثال على التناوب في الخلفية لعمق بصري */}
      <div id="lift-types" className="bg-dark-accent">
        <LiftTypesSection />
      </div>

      <PortfolioSection />
      <BlogSection />
      
      {/* مثال آخر على التناوب */}
      <div id="testimonials" className="bg-dark-accent">
        <TestimonialsSection />
      </div>
      
      <CTASection />

      {/* ملاحظة: إذا كان الـ Footer ليس جزءاً من الـ Layout الرئيسي، يجب وضعه هنا.
        <Footer /> 
      */}
    </main>
  );
}