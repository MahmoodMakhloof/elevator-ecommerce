import Link from "next/link";
import { ArrowRight, Building2, ClipboardCheck, House, Receipt, Wrench, type LucideIcon } from "lucide-react";
import { ElevatorCalculator } from "@/components/calculator/ElevatorCalculator";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { TrustRow } from "@/components/ui/trust-row";
import { PRICE_SCENARIOS, calculatorPage, scenarioPath } from "@/content/calculator";
import type { CalculatorPageContent } from "@/content/calculator/types";
import { SITE_URL } from "@/lib/seo/site";
import type { CalculatorConfig } from "@/lib/calculator/types";

export const CALCULATOR_PATH = "/elevator-price-calculator";

/** Icon for a scenario card, read from the scenario's own preset. */
function scenarioIcon(s: CalculatorPageContent): LucideIcon {
  if (s.preset.mode === "maintenance") return Wrench;
  return s.preset.buildingType === "VILLA" ? House : Building2;
}

/**
 * Server shell shared by the calculator page and its scenario pages: H1 and
 * lead, the (client) calculator prefilled with the page's preset, links across
 * the scenario set, and the authored explainer + FAQ.
 */
export function CalculatorLanding({
  content,
  path,
  config,
  siblingNames,
}: {
  content: CalculatorPageContent;
  path: string;
  config: CalculatorConfig;
  siblingNames: Record<string, string>;
}) {
  const url = `${SITE_URL}${path}`;
  const isHub = content.slug === calculatorPage.slug;
  const year = new Date().getFullYear();
  const trail = [
    { name: "الرئيسية", url: SITE_URL },
    { name: calculatorPage.breadcrumbAr, url: `${SITE_URL}${CALCULATOR_PATH}` },
    ...(isHub ? [] : [{ name: content.breadcrumbAr, url }]),
  ];
  // Every /elevator-price/* scenario, from the same list generateStaticParams uses.
  const scenarios = PRICE_SCENARIOS.map((s) => ({
    href: scenarioPath(s.slug),
    title: s.breadcrumbAr,
    description: s.metaDescriptionAr,
    icon: scenarioIcon(s),
    current: s.slug === content.slug,
  }));
  const more = [
    ...(isHub ? [] : [{ href: CALCULATOR_PATH, label: calculatorPage.breadcrumbAr }]),
    { href: "/services/installation", label: "خدمة تركيب أسانسير جديد" },
    { href: "/prices", label: "أسعار قطع غيار المصاعد" },
  ];

  return (
    <>
      <BreadcrumbJsonLd trail={trail} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "@id": `${url}#app`,
          name: `${content.h1Ar} ${year}`,
          url,
          inLanguage: "ar",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Any",
          isAccessibleForFree: true,
          description: content.metaDescriptionAr,
          provider: { "@type": "Organization", name: "Montra", url: SITE_URL },
        }}
      />

      <div className="border-b border-border bg-background">
        <div className="container px-4 py-3 sm:px-6 lg:px-8">
          <Breadcrumbs items={trail.map((c) => ({ name: c.name, href: c.url.replace(SITE_URL, "") || "/" }))} />
        </div>
      </div>

      <PageHero
        variant="navy"
        eyebrow={isHub ? "حاسبة مونترا" : calculatorPage.breadcrumbAr}
        title={
          <>
            {content.h1Ar} {year}
          </>
        }
        description={content.leadAr}
      >
        {/* Phones: keep the calculator close to the fold; the result card repeats these points. */}
        <TrustRow
          tone="onNavy"
          className="hidden sm:flex"
          items={[
            { icon: Receipt, label: "أسعار من جدول مونترا الحالي" },
            { icon: ClipboardCheck, label: "السعر النهائي في عرض مكتوب بعد المعاينة" },
            { icon: Wrench, label: "تركيب وتسليم بفريق مونترا" },
          ]}
        />
      </PageHero>

      <Section id="calculator" className="scroll-mt-24">
        <ElevatorCalculator config={config} preset={content.preset} />
      </Section>

      <Section tone="surface" className="border-y border-border" aria-label="أسعار حسب نوع المبنى">
        <SectionHeader
          title="أسعار حسب نوع المبنى"
          description="كل حالة ليها صفحة بشرح وحاسبة مضبوطة عليها، والأسعار كلها من نفس جدول مونترا."
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {scenarios.map(({ href, title, description, icon: Icon, current }) => (
            <li key={href} className="flex">
              <Card className="relative flex w-full flex-col gap-3 p-5 transition-shadow hover:shadow-md md:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {current ? <Badge variant="primary">الصفحة الحالية</Badge> : null}
                </div>
                <h3 className="text-h3 text-foreground">
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    className="after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {title}
                  </Link>
                </h3>
                <p className="line-clamp-3 text-small text-muted-foreground">{description}</p>
                <span aria-hidden className="mt-auto inline-flex items-center gap-1.5 text-small font-semibold text-primary">
                  احسب السعر
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </span>
              </Card>
            </li>
          ))}
        </ul>
        <nav aria-label="روابط تانية" className="mt-6">
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {more.map((o) => (
              <li key={o.href}>
                <Link
                  href={o.href}
                  className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-primary hover:underline"
                >
                  {o.label}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Section>

      <Section>
        <CategoryGuide content={content} url={url} siblingNames={siblingNames} />
      </Section>
    </>
  );
}
