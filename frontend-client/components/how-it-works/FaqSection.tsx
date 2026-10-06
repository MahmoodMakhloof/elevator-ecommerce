"use client";

import { HelpCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";

/** The eight how-it-works FAQs, as a two-column card grid. */
export function FaqSection() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // faq2/6/7 come from translations as-is. faq1/3/4/5/8 are overridden inline:
  // their translation copy has customers comparing or contacting suppliers,
  // and customers only ever deal with Montra (the keys stay for cleanup later).
  const faqs = [
    {
      question: t.howItWorks.faq1.question,
      answer: L(
        "التسوق العادي للطلبات السريعة، والمشاريع للتركيبات الكاملة واستلام عرض سعر من مونترا، ومصمم الكابينة للتصميمات المخصصة بالكامل.",
        "Regular shopping for quick orders, projects for complete installations with a quote from Montra, and the cabin designer for fully custom designs."
      ),
    },
    t.howItWorks.faq2,
    {
      question: L("إمتى هستلم عرض السعر؟", "When will I get my quote?"),
      answer: L(
        "في المشاريع، فريق مونترا بيراجع قائمة المواد ويبعتلك عرض سعر نهائي واحد تراجعه وتوافق عليه. أما في مصمم الكابينة فالتقدير فوري.",
        "For projects, Montra's team reviews your BOM and sends you one final quote to review and accept. In the cabin designer, the estimate is instant."
      ),
    },
    {
      question: t.howItWorks.faq4.question,
      answer: L(
        "تقدر تعدّل التصميم قبل تأكيد الطلب. وبعد التأكيد تقدر تتواصل مع فريق مونترا لأي تعديل.",
        "You can change the design before confirming the order. After confirmation, contact Montra's team for any change."
      ),
    },
    {
      question: L("مين بيورّد القطع؟", "Who supplies the parts?"),
      answer: L(
        "مونترا بتختار من شبكة موردين ومصنّعين معتمدين، وبتفحص تراخيصهم ومعايير الجودة عندهم — ومونترا هي المسؤولة قدامك عن الجودة والضمان.",
        "Montra selects from its vetted network of suppliers and manufacturers, checking their licences and quality standards — and Montra is the one responsible to you for quality and warranty."
      ),
    },
    t.howItWorks.faq6,
    t.howItWorks.faq7,
    {
      question: t.howItWorks.faq8.question,
      answer: L(
        "تقدر تطلب الإرجاع أو الاستبدال من صفحة طلباتك خلال فترة الإرجاع، وإحنا بنتابع الأمر لحد ما يتحل.",
        "You can request a return or exchange from your orders page within the return window, and we follow it through until it's resolved."
      ),
    },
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
