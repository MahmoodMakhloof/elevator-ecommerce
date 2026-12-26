import type { CategoryContent } from "../categories/types";
import type { LiftCapacity, LiftTier } from "@/lib/calculator/price";
import type { LiftBuilding } from "@/lib/calculator/wish";

/**
 * Authored content for the elevator price calculator and its scenario pages
 * (/elevator-price-calculator, /elevator-price/[slug]).
 *
 * Same shape and quality gate as the category buying guides — and the same
 * rule: no price is ever typed here. Every number on these pages comes from
 * the owner's price list at render time.
 */
export interface CalculatorPreset {
  /** "elevator" prices a new lift; "maintenance" prices the monthly contract. */
  mode: "elevator" | "maintenance";
  building: LiftBuilding;
  /** Floors above ground. */
  floors: number;
  capacity: LiftCapacity;
  tier: LiftTier;
}

export interface CalculatorPageContent extends CategoryContent {
  /** Short name for breadcrumbs and link lists. */
  breadcrumbAr: string;
  preset: CalculatorPreset;
  /**
   * What the page's price table compares: every height (the calculator page),
   * the preset's height (building pages) or the preset's capacity (person
   * pages). Building pages leave it out.
   */
  priceTable?: "floors" | "building" | "capacity";
}

const ARABIC_WORD = /[؀-ۿ]/;

/** Distinct Arabic words (diacritics and punctuation stripped). */
export function uniqueArabicWords(c: CategoryContent): number {
  const text = [
    c.leadAr,
    ...c.sections.flatMap((s) => [
      s.headingAr,
      ...s.paragraphs,
      ...(s.bullets ?? []),
      ...(s.table ? [...s.table.headers, ...s.table.rows.flat()] : []),
    ]),
    ...c.faq.flatMap((f) => [f.q, f.a]),
  ].join(" ");
  const words = text
    .replace(/[ً-ْ]/g, "")
    .split(/[\s،,.؛:!?؟()«»"\-—/]+/)
    .filter((w) => ARABIC_WORD.test(w));
  return new Set(words).size;
}

/**
 * Hand-typed money: a currency word, a big figure or a thousands-grouped
 * number. Capacities (320–1000 kg), floors and percentages stay allowed.
 */
export const HAND_TYPED_MONEY = /(ج\.م|جنيه|EGP|LE\b|\$|مليون|\d{5,}|\d{1,3}[,٬]\d{3})/;
