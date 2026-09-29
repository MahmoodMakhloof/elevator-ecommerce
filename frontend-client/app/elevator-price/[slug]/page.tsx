import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalculatorLanding } from "@/components/calculator/CalculatorLanding";
import { withYear } from "@/content/categories/types";
import { PRICE_SCENARIOS, scenarioBySlug, scenarioPath } from "@/content/calculator";
import { fetchCalculatorConfig } from "@/lib/calculator/server";
import { fetchAllCategories } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";

/**
 * Scenario pages ("سعر اسانسير عمارة 4 أدوار", "تكلفة صيانة الاسانسير
 * الشهرية"…): authored explainer + the calculator prefilled for the case,
 * priced live from the admin's rate card.
 */
export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return PRICE_SCENARIOS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const content = scenarioBySlug(decodeURIComponent(slug));
  if (!content) return {};
  const url = `${SITE_URL}${scenarioPath(content.slug)}`;
  const title = withYear(content.metaTitleAr);
  return {
    title: { absolute: title },
    description: content.metaDescriptionAr,
    alternates: { canonical: url },
    openGraph: { type: "website", title, description: content.metaDescriptionAr, url, locale: "ar_EG" },
  };
}

export default async function ElevatorPriceScenarioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const content = scenarioBySlug(decodeURIComponent(slug));
  if (!content) notFound();
  const [config, categories] = await Promise.all([fetchCalculatorConfig(), fetchAllCategories()]);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, c.nameAr || c.name]));
  return (
    <CalculatorLanding
      content={content}
      path={scenarioPath(content.slug)}
      config={config}
      siblingNames={siblingNames}
    />
  );
}
