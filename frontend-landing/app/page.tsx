import { Metadata } from "next";
import { HeroSection } from "@/components/sections/hero";
import { ServicesSection } from "@/components/sections/services";
import { LiftTypesSection } from "@/components/sections/lift-types";
import { WhyMontraSection } from "@/components/sections/why-montra";
import { ItemsSection } from "@/components/sections/items";
import { CTASection } from "@/components/sections/cta";
import { PortfolioSection } from "@/components/sections/portfolio";
import { TestimonialsSection } from "@/components/sections/testimonials";
import { BlogSection } from "@/components/sections/blog";

export const metadata: Metadata = {
  title: "مونترا للمصاعد | صيانة وقطع غيار أسانسيرات - شيراتون، مصر",
  description:
    "شركة مونترا للمصاعد بشيراتون. متخصصون في توريد قطع غيار المصاعد، الصيانة الدورية، وتركيب الأسانسيرات بأعلى معايير الأمان. خدمة عملاء مميزة في مصر للتعمير والقاهرة.",
  keywords: [
    "شركة مصاعد في شيراتون",
    "صيانة مصاعد مصر للتعمير",
    "قطع غيار مصاعد إيطالية",
    "تركيب أسانسيرات القاهرة",
    "Montra Lifts Egypt",
    "Elevator maintenance Sheraton",
    "مواتير أسانسير إيطالي",
    "شركات أسانسير في مصر",
  ],
  openGraph: {
    title: "Montra Lifts | مونترا للمصاعد والخدمات الهندسيّة",
    description:
      "توريد وتركيب وصيانة المصاعد بأحدث الأنظمة الإيطالية. مقرنا في شيراتون، القاهرة.",
    type: "website",
    url: "https://montralifts.com",
  },
};

export default async function HomePage() {
  const schemaData = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService", // تصنيف دقيق للخدمات الهندسية
    name: "Montra Lifts - مونترا للمصاعد",
    image: "https://montralifts.com/logo.png",
    url: "https://montralifts.com",
    telephone: "+201016180477",
    email: "info@montralifts.com",
    address: {
      "@type": "PostalAddress",
      streetAddress:
        "١٣ المنطقة الاولى عمارات مصر للتعمير، امام فندق راديسون بلو، داخل مسار سبيس الدور الخامس",
      addressLocality: "Sheraton Al Matar, Heliopolis",
      addressRegion: "Cairo",
      postalCode: "11799", // كود منطقة شيراتون التقريبي
      addressCountry: "EG",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: 30.1115, // إحداثيات منطقة شيراتون القريبة من راديسون بلو
      longitude: 31.3705,
    },
    description:
      "شركة رائدة في مجال المصاعد في مصر، نقدم خدمات التوريد، التركيب، الصيانة، وتوفير قطع الغيار الأصلية.",
    contactPoint: {
      "@type": "ContactPoint",
      telephone: "+201016180477",
      contactType: "customer service",
      areaServed: "EG",
      availableLanguage: ["Arabic", "English"],
    },
    sameAs: [
      "https://www.facebook.com/montralifts",
      "https://www.linkedin.com/company/montralifts",
    ],
    priceRange: "$$",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaData) }}
      />
      <main className="min-h-screen bg-[#0a0b0f] text-[#f8fafc]">
        <HeroSection />
        <ServicesSection />
        <LiftTypesSection />
        <WhyMontraSection />
        <ItemsSection />
        <CTASection variant="featured" />
        <PortfolioSection />
        <TestimonialsSection />
        <BlogSection />
        <CTASection variant="final" />
      </main>
    </>
  );
}
