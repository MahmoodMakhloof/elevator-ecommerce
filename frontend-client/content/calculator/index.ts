import type { CalculatorPageContent } from "./types";
import { calculatorPage } from "./calculator-page.data";
import { building3Floors } from "./building-3-floors.data";
import { building4Floors } from "./building-4-floors.data";
import { building5Floors } from "./building-5-floors.data";
import { building6Floors } from "./building-6-floors.data";
import { building7Floors } from "./building-7-floors.data";
import { building8Floors } from "./building-8-floors.data";
import { building10Floors } from "./building-10-floors.data";
import { building12Floors } from "./building-12-floors.data";
import { persons4 } from "./persons-4.data";
import { persons6 } from "./persons-6.data";
import { villaHomeElevator } from "./villa-home-elevator.data";
import { maintenanceMonthlyCost } from "./maintenance-monthly-cost.data";

export { calculatorPage };

/** /elevator-price/[slug] — latin slugs, matching the category pages. */
export const PRICE_SCENARIOS: CalculatorPageContent[] = [
  building3Floors,
  building4Floors,
  building5Floors,
  building6Floors,
  building7Floors,
  building8Floors,
  building10Floors,
  building12Floors,
  persons4,
  persons6,
  villaHomeElevator,
  maintenanceMonthlyCost,
];

export const scenarioBySlug = (slug: string): CalculatorPageContent | undefined =>
  PRICE_SCENARIOS.find((s) => s.slug === slug);

export const scenarioPath = (slug: string) => `/elevator-price/${slug}`;

const pathOf = (slug: string): string | null => (scenarioBySlug(slug) ? scenarioPath(slug) : null);

/** The page of a building of `floors` floors, where there is one: the price table's rows lead to it. */
export const floorsPath = (floors: number): string | null => pathOf(`${floors}-floors-building`);

/** The page of a cabin for `persons` people, where there is one: the price table's columns lead to it. */
export const personsPath = (persons: number): string | null => pathOf(`${persons}-persons`);
