"use client";

import { HelpCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";

/** The eight how-it-works FAQs from translations, as a two-column card grid. */
export function FaqSection() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const faqs = [
    t.howItWorks.faq1,
    t.howItWorks.faq2,
    t.howItWorks.faq3,
    t.howItWorks.faq4,
    t.howItWorks.faq5,
    t.howItWorks.faq6,
    t.howItWorks.faq7,
    t.howItWorks.faq8,
  ];

  return (
    <Section>
      <SectionHeader
        eyebrow={L("الأسئلة الشائعة", "FAQ")}
        title={t.howItWorks.faqTitle}
        description={t.howItWorks.faqDescription}
      />
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {faqs.map((f) => (
          <li key={f.question}>
            <Card className="h-full p-5 md:p-6">
              <div className="flex items-start gap-3">
                <HelpCircle className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <h3 className="text-body font-semibold text-foreground">{f.question}</h3>
              </div>
              <p className="mt-2.5 text-small text-muted-foreground">{f.answer}</p>
            </Card>
          </li>
        ))}
      </ul>
    </Section>
  );
}
