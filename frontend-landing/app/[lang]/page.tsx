"use client";
import type { Locale } from "@/lib/i18n/config";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ItemsSection } from "@/components/sections/items";
import { BlogSection } from "@/components/sections/blog";
import { CTASection } from "@/components/sections/cta";
import { WhyMontraSection } from "@/components/sections/why-montra";

export default function LangHome({ params }: { params: { lang: Locale } }) {
  const locale = params.lang;
  return (
    <main className="bg-background text-foreground">
      <Header locale={locale} />
      {/* Keep existing hero/services composed inside Header or specific components */}
      <ItemsSection locale={locale} />
      <CTASection variant="dark" />
      <WhyMontraSection locale={locale} />
      <BlogSection />
      <CTASection variant="final" />
      <Footer locale={locale} />
    </main>
  );
}
