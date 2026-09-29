import type { CalculatorPageContent } from "./types";
import { calculatorPage } from "./calculator-page.data";
import { building4Floors } from "./building-4-floors.data";
import { building6Floors } from "./building-6-floors.data";
import { villaHomeElevator } from "./villa-home-elevator.data";
import { maintenanceMonthlyCost } from "./maintenance-monthly-cost.data";

export { calculatorPage };

/** /elevator-price/[slug] — latin slugs, matching the category pages. */
export const PRICE_SCENARIOS: CalculatorPageContent[] = [
  building4Floors,
  building6Floors,
  villaHomeElevator,
  maintenanceMonthlyCost,
];

export const scenarioBySlug = (slug: string): CalculatorPageContent | undefined =>
  PRICE_SCENARIOS.find((s) => s.slug === slug);

export const scenarioPath = (slug: string) => `/elevator-price/${slug}`;
