"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { Boxes, FileText, ShoppingCart, Truck, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { useI18n } from "@/lib/i18n";
import { PRIMARY_CTA, pick } from "@/lib/navigation/site-nav";
import { AfterYouOrder } from "@/components/how-it-works/AfterYouOrder";
import { BenefitsSection } from "@/components/how-it-works/BenefitsSection";
import { BuySection } from "@/components/how-it-works/BuySection";
import { CabinSection } from "@/components/how-it-works/CabinSection";
import { FaqSection } from "@/components/how-it-works/FaqSection";
import { FinalCta } from "@/components/how-it-works/FinalCta";
import { ANCHOR_SCROLL_MARGIN, HowItWorksNav, type JourneyAnchor } from "@/components/how-it-works/HowItWorksNav";
import { OverviewSection } from "@/components/how-it-works/OverviewSection";
import { ProjectsSection } from "@/components/how-it-works/ProjectsSection";

export function HowItWorksContent() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // The i18n provider renders nothing until mounted, so the browser's native
  // anchor scroll misses deep links like /how-it-works#projects. Redo it once
  // the content exists (this page only mounts after the provider opens).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    document.getElementById(id)?.scrollIntoView();
  }, []);

  // Anchor ids are public deep links (/how-it-works#projects from the
  // projects pages) — never rename them.
  const journeys: JourneyAnchor[] = useMemo(
    () => [
      { id: "overview", icon: Workflow, label: locale === "ar" ? "نظرة عامة" : "Overview" },
      { id: "buy", icon: ShoppingCart, label: locale === "ar" ? "شراء القطع" : "Buy parts" },
      { id: "projects", icon: FileText, label: locale === "ar" ? "مشروع بقائمة احتياجات" : "Project with BOM" },
      { id: "cabin", icon: Boxes, label: locale === "ar" ? "تصميم كابينة" : "Design a cabin" },
      { id: "after", icon: Truck, label: locale === "ar" ? "بعد الطلب" : "After you order" },
    ],
    [locale]
  );

  return (
    <>
      <PageHero
        variant="navy"
        eyebrow={t.howItWorks.badge}
        title={L("إزاي مونترا بتخدمك", "How Montra works for you")}
        description={L(
          "تركيب مصعد جديد، صيانة وعقود شهرية، تصميم كابينتك، وقطع غيار أصلية — دي الطريقة اللي بنشتغل بيها معاك خطوة بخطوة، بسعر واضح وضمان مكتوب.",
          "A new elevator, maintenance and monthly contracts, your own cabin design and genuine spare parts — here is how we work with you, step by step, at a clear price with a written warranty."
        )}
        actions={
          <>
            <Button asChild size="touch" variant="electric">
              <Link href={PRIMARY_CTA.href}>{pick(PRIMARY_CTA.label, locale)}</Link>
            </Button>
            <Button
              asChild
              size="touch"
              variant="outline"
              className="border-navy-foreground/25 bg-navy-foreground/5 text-navy-foreground hover:bg-navy-foreground/10 hover:text-navy-foreground"
            >
              <Link href="/items">
                <ShoppingCart className="size-5" aria-hidden />
                {t.howItWorks.startShopping}
              </Link>
            </Button>
          </>
        }
      />

      <HowItWorksNav anchors={journeys} label={L("أقسام الصفحة", "On this page")} />

      <OverviewSection />
      <BuySection />
      <ProjectsSection />
      <CabinSection />

      <Section id="after" className={ANCHOR_SCROLL_MARGIN}>
        <AfterYouOrder locale={locale} isRTL={isRTL} />
      </Section>

      <BenefitsSection />
      <FaqSection />
      <FinalCta />
    </>
  );
}
