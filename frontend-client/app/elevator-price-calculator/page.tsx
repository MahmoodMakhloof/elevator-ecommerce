import type { Metadata } from "next";
import { CALCULATOR_PATH, CalculatorLanding } from "@/components/calculator/CalculatorLanding";
import { calculatorPage } from "@/content/calculator";
import { fetchCalculatorConfig, fetchHeadline } from "@/lib/calculator/server";
import { fetchAllCategories } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/seo/site";

/**
 * "سعر اسانسير" / "تكلفة تركيب اسانسير" — the price calculator. Prices come
 * from the admin's rate card (5-minute revalidation), never from this file.
 */
export const revalidate = 300;

const CANONICAL = `${SITE_URL}${CALCULATOR_PATH}`;

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = await fetchHeadline(calculatorPage);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: CANONICAL },
    openGraph: { type: "website", title, description, url: CANONICAL, locale: "ar_EG" },
  };
}

export default async function ElevatorPriceCalculatorPage() {
  const [config, categories] = await Promise.all([fetchCalculatorConfig(), fetchAllCategories()]);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, c.nameAr || c.name]));
  return (
    <CalculatorLanding content={calculatorPage} path={CALCULATOR_PATH} config={config} siblingNames={siblingNames} />
  );
}
