import { withYear } from "@/content/categories/types";
import { LIFT_PERSONS, type LiftCapacity, type LiftRange } from "./price";
import { TABLE_FLOORS, type PriceRow } from "./price-table";
import { arFloors, arPeople } from "./words";
import { calculatorPage } from "@/content/calculator/calculator-page.data";
import type { CalculatorPageContent } from "@/content/calculator/types";

/**
 * What a price page is called in search: «تكلفة تركيب أسانسير 5 أدوار 2026: من 374 ألف جنيه». Whoever asks «بكام» chooses
 * the result that answers. The figures are the page's own table, from the owner's price list, so the two always agree;
 * without one the written title stands.
 */
export interface Headline {
  title: string;
  description: string;
}

/**
 * A title stays in search results for weeks after it is read, so only figures the owner has looked at lately go into one.
 * The page itself shows its table, with the date it was updated.
 */
export const REVIEWED_WITHIN_DAYS = 60;
export const isReviewed = (updatedAt: string | null | undefined, now = Date.now()): boolean =>
  !!updatedAt && now - Date.parse(updatedAt) < REVIEWED_WITHIN_DAYS * 24 * 60 * 60 * 1000;

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 155;

/** «374 ألف», «1.2 مليون». */
export function arThousands(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} مليون` : `${Math.round(n / 1000)} ألف`;
}
const span = (r: LiftRange) =>
  r.high < 1_000_000 ? `من ${Math.round(r.low / 1000)} إلى ${Math.round(r.high / 1000)} ألف جنيه` : `من ${arThousands(r.low)} إلى ${arThousands(r.high)} جنيه`;

/** What the page's table compares (CalculatorLanding's PriceTable asks the same). */
export const comparedBy = (content: Pick<CalculatorPageContent, "priceTable" | "slug">): "floors" | "building" | "capacity" =>
  content.priceTable ?? (content.slug === calculatorPage.slug ? "floors" : "building");

const fits = (words: string, description: string, content: CalculatorPageContent): Headline => ({
  // The name is the first to go when a figure is long.
  title: [`${words} | مونترا`, words].find((t) => t.length <= MAX_TITLE) ?? withYear(content.metaTitleAr),
  description: description.length <= MAX_DESCRIPTION ? description : content.metaDescriptionAr,
});

export function priceHeadline(content: CalculatorPageContent, rows: PriceRow[], year = new Date().getFullYear()): Headline {
  const written = { title: withYear(content.metaTitleAr, year), description: content.metaDescriptionAr };
  const { preset } = content;
  const at = (floors: number, capacity: LiftCapacity) => rows.find((r) => r.floors === floors && r.capacity === capacity && r.tier === "STANDARD");
  const least = (among: PriceRow[]) => (among.length ? among.reduce((a, b) => (b.low < a.low ? b : a)) : null);
  const by = comparedBy(content);

  if (by === "floors") {
    const from = least(rows);
    const usual = at(5, "450");
    if (!from || !usual) return written;
    return fits(
      `تكلفة تركيب أسانسير ${year}: من ${arThousands(from.low)} جنيه + حاسبة`,
      `سعر أسانسير 5 أدوار لستة أفراد ${span(usual)} بالتوريد والتركيب. جدول حسب الأدوار والحمولة، وحاسبة تعطيك سعر عمارتك في دقيقة دون رقم هاتف.`,
      content,
    );
  }

  if (by === "capacity") {
    const own = rows.filter((r) => r.capacity === preset.capacity);
    const from = least(own);
    const usual = at(5, preset.capacity);
    if (!from || !usual) return written;
    const persons = LIFT_PERSONS[preset.capacity];
    return fits(
      `سعر أسانسير ${persons} أفراد ${year}: من ${arThousands(from.low)} جنيه بالتركيب`,
      `سعر أسانسير ${persons} أفراد لعمارة 5 أدوار ${span(usual)} بالتوريد والتركيب. جدول من ${arFloors(own[0].floors)} إلى ${arFloors(own[own.length - 1].floors)} بثلاث فئات، ومقاس البئر المناسب.`,
      content,
    );
  }

  if (preset.building === "VILLA") {
    const from = least(rows);
    const usual = at(preset.floors, preset.capacity);
    if (!from || !usual) return written;
    return fits(
      `سعر أسانسير فيلا ومنزلي ${year}: من ${arThousands(from.low)} جنيه`,
      `أسانسير فيلا أرضي و${arFloors(preset.floors)} لأربعة أفراد ${span(usual)} بالتوريد والتركيب. قارن الحمولات والفئات وأنواع الأبواب، واحسب سعر بيتك فورًا.`,
      content,
    );
  }

  const here = rows.filter((r) => r.floors === preset.floors);
  const from = least(here);
  // Six people, or the page's own cabin where the building is too tall for theirs.
  const usual = at(preset.floors, "450") ?? at(preset.floors, preset.capacity);
  if (!from || !usual) return written;
  return fits(
    // «12 دور», as it is typed.
    `تكلفة تركيب أسانسير ${arFloors(preset.floors).replace("دورًا", "دور")} ${year}: من ${arThousands(from.low)} جنيه`,
    `سعر أسانسير ${arFloors(preset.floors)} ${usual.capacity === "450" ? "لستة أفراد" : `لعدد ${arPeople(usual.capacity)}`} ${span(usual)} بالتوريد والتركيب. جدول حسب الحمولة والفئة، وحاسبة تعطيك سعر عمارتك في دقيقة دون رقم هاتف.`,
    content,
  );
}

/** The heights a page's table is asked for: one request, the same the table itself makes. */
export function headlineFloors(content: CalculatorPageContent): number[] | null {
  if (content.preset.mode !== "elevator") return null;
  return comparedBy(content) === "building" ? [content.preset.floors] : TABLE_FLOORS;
}
