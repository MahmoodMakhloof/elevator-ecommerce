import type { Metadata } from "next";
import { CALCULATOR_PATH, CalculatorLanding } from "@/components/calculator/CalculatorLanding";
import { withYear } from "@/content/categories/types";
import { calculatorPage } from "@/content/calculator";
import { fetchCalculatorConfig } from "@/lib/calculator/server";
import { fetchAllCategories } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";

/**
 * "سعر اسانسير" / "تكلفة تركيب اسانسير" — the price calculator. Prices come
 * from the admin's rate card (5-minute revalidation), never from this file.
 */
export const revalidate = 300;

const CANONICAL = `${SITE_URL}${CALCULATOR_PATH}`;

export async function generateMetadata(): Promise<Metadata> {
  const title = withYear(calculatorPage.metaTitleAr);
  return {
    title: { absolute: title },
    description: calculatorPage.metaDescriptionAr,
    alternates: { canonical: CANONICAL },
    openGraph: { type: "website", title, description: calculatorPage.metaDescriptionAr, url: CANONICAL, locale: "ar_EG" },
  };
}

export default async function ElevatorPriceCalculatorPage() {
  const [config, categories] = await Promise.all([fetchCalculatorConfig(), fetchAllCategories()]);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, c.nameAr || c.name]));
  return (
    <CalculatorLanding content={calculatorPage} path={CALCULATOR_PATH} config={config} siblingNames={siblingNames} />
  );
}
