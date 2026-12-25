import Link from "next/link";
import { ElevatorCalculator } from "@/components/calculator/ElevatorCalculator";
import { ElevatorPriceTable } from "@/components/calculator/ElevatorPriceTable";
import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { PageContainer } from "@/components/layout/PageContainer";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { PRICE_SCENARIOS, calculatorPage, scenarioPath } from "@/content/calculator";
import type { CalculatorPageContent } from "@/content/calculator/types";
import { SITE_URL } from "@/lib/seo/site";
import type { CalculatorConfig } from "@/lib/calculator/types";
import { initialEstimateQuery } from "@/lib/calculator/estimate";
import { fetchCalculatorEstimate } from "@/lib/calculator/server";

export const CALCULATOR_PATH = "/elevator-price-calculator";

/**
 * Server shell shared by the calculator page and its scenario pages: H1 and
 * lead, the (client) calculator prefilled with the page's preset, the
 * authored explainer + FAQ, and links across the scenario set.
 */
export async function CalculatorLanding({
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
  const initial = config.enabled ? await fetchCalculatorEstimate(initialEstimateQuery(config, content.preset)) : null;
  const isHub = content.slug === calculatorPage.slug;
  const year = new Date().getFullYear();
  const trail = [
    { name: "الرئيسية", url: SITE_URL },
    { name: calculatorPage.breadcrumbAr, url: `${SITE_URL}${CALCULATOR_PATH}` },
    ...(isHub ? [] : [{ name: content.breadcrumbAr, url }]),
  ];
  const others = [
    ...(isHub ? [] : [{ href: CALCULATOR_PATH, label: calculatorPage.breadcrumbAr }]),
    ...PRICE_SCENARIOS.filter((s) => s.slug !== content.slug).map((s) => ({
      href: scenarioPath(s.slug),
      label: s.breadcrumbAr,
    })),
  ];

  return (
    <PageContainer>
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

      <nav aria-label="مسار التصفح" className="mb-4 text-sm text-muted-foreground">
        <ol className="flex flex-wrap gap-1.5">
          {trail.map((c, i) => (
            <li key={c.url} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden>/</span>}
              {i === trail.length - 1 ? (
                <span aria-current="page">{c.name}</span>
              ) : (
                <Link href={c.url.replace(SITE_URL, "") || "/"} className="hover:underline">
                  {c.name}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <header className="mb-6 grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-4xl">
            {content.h1Ar} {year}
          </h1>
          <p className="mt-3 max-w-3xl text-muted-foreground">{content.leadAr}</p>
        </div>
        {/* Client island, lazy: the floors → materials → price range scene. */}
        <FeatureScene scene="bom" className="max-md:hidden" />
      </header>

      <ElevatorCalculator config={config} preset={content.preset} initial={initial} />

      {content.preset.mode === "elevator" && <PriceTable content={content} isHub={isHub} />}

      <div className="mt-14 border-t pt-10">
        <CategoryGuide content={content} url={url} siblingNames={siblingNames} />
        <nav aria-label="حسابات أخرى" className="mx-auto mt-6 max-w-3xl">
          <h2 className="mb-3 text-base font-bold">احسب حالات أخرى</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {others.map((o) => (
              <li key={o.href}>
                <Link href={o.href} className="block rounded-lg border p-3 text-primary hover:bg-muted/50">
                  {o.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/services/installation" className="block rounded-lg border p-3 text-primary hover:bg-muted/50">
                تركيب مصعد جديد: عروض من شركات موثّقة
              </Link>
            </li>
            <li>
              <Link href="/prices" className="block rounded-lg border p-3 text-primary hover:bg-muted/50">
                أسعار قطع غيار المصاعد
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </PageContainer>
  );
}

/** The table that answers the page's own question, next to the calculator. */
function PriceTable({ content, isHub }: { content: CalculatorPageContent; isHub: boolean }) {
  const { buildingType, floors, capacity } = content.preset;
  const by = content.priceTable ?? (isHub ? "floors" : "building");
  const villa = buildingType === "VILLA";
  return (
    <ElevatorPriceTable
      buildingType={buildingType}
      floors={villa ? [1, 2, 3, 4] : undefined}
      focusFloors={by === "building" ? floors : undefined}
      focusCapacity={by === "capacity" ? capacity : undefined}
      className="mt-8"
    />
  );
}
