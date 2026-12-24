/**
 * Reading a fault code off a seven-segment display: the bars, which codes they can be, and the search.
 * Pure and shared by the website, both apps and the admin form (docs/FAULT_CODES.md).
 */

export type BarId = "A" | "B" | "C" | "D" | "E" | "F" | "G";

export interface FaultShape {
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  /** Lit bars in order («ABF»); null when the display shows the code itself or something that moves. */
  segments?: string | null;
  displayNoteAr?: string | null;
  displayNoteEn?: string | null;
  topic?: string | null;
}

/** The display's drawing box, and how far the touch areas reach outside it. Every number below is in these units. */
export const DISPLAY_BOX = { width: 100, height: 176, touchX: 10, touchY: 14 } as const;

/** [x, y, width, height] of the bar, and of the larger area a finger may touch. */
export const BARS: ReadonlyArray<{ id: BarId; bar: readonly [number, number, number, number]; touch: readonly [number, number, number, number]; ar: string; en: string }> = [
  { id: "F", bar: [0, 19, 16, 58], touch: [-10, 16, 42, 68], ar: "العلوي الأيسر", en: "Upper left" },
  { id: "B", bar: [84, 19, 16, 58], touch: [68, 16, 42, 68], ar: "العلوي الأيمن", en: "Upper right" },
  { id: "E", bar: [0, 99, 16, 58], touch: [-10, 92, 42, 68], ar: "السفلي الأيسر", en: "Lower left" },
  { id: "C", bar: [84, 99, 16, 58], touch: [68, 92, 42, 68], ar: "السفلي الأيمن", en: "Lower right" },
  { id: "A", bar: [19, 0, 62, 16], touch: [10, -14, 80, 38], ar: "العلوي", en: "Top" },
  { id: "G", bar: [19, 80, 62, 16], touch: [20, 68, 60, 40], ar: "الأوسط", en: "Middle" },
  { id: "D", bar: [19, 160, 62, 16], touch: [10, 152, 80, 38], ar: "السفلي", en: "Bottom" },
];

/** A digit to blink where the display flashes the floor number instead of holding a shape. */
export const FLASHING_DIGIT = "ABCDG";

export const TOPICS: ReadonlyArray<{ id: string; ar: string; en: string }> = [
  { id: "SAFETY", ar: "الأمان والأبواب", en: "Safety and doors" },
  { id: "TRAVEL", ar: "الحركة والنهايات", en: "Travel and limits" },
  { id: "POWER", ar: "الكهرباء والماكينة", en: "Power and machine" },
  { id: "NOTICE", ar: "أوضاع وتنبيهات", en: "Modes and notices" },
  { id: "LINK", ar: "اتصال الكروت", en: "Links between cards" },
];

export const topicLabel = (id: string | null | undefined, lang: "ar" | "en"): string => TOPICS.find((t) => t.id === id)?.[lang] ?? "";

const sorted = (bars: Iterable<string>): string => [...new Set(bars)].sort().join("");

export const toggleBar = (lit: string, bar: BarId): string => sorted(lit.includes(bar) ? [...lit].filter((b) => b !== bar) : [...lit, bar]);

/** Bars that differ between two shapes. */
export function shapeDistance(a: string, b: string): number {
  return [...a].filter((x) => !b.includes(x)).length + [...b].filter((x) => !a.includes(x)).length;
}

export interface ShapeReading<T> {
  /** The code with exactly these bars. */
  exact: T | null;
  /** Codes that have these bars and more, the nearest first: the reader may not have pressed them all yet. */
  more: T[];
  /** Only when there is nothing above: the closest shapes, for a bar that is burnt out or misread. */
  near: T[];
}

export function readShape<T extends FaultShape>(codes: readonly T[], lit: string): ShapeReading<T> {
  if (!lit) return { exact: null, more: [], near: [] };
  const shaped = codes.filter((c) => c.segments);
  const byDistance = (list: T[]) => [...list].sort((a, b) => shapeDistance(a.segments!, lit) - shapeDistance(b.segments!, lit) || a.code.localeCompare(b.code));
  const exact = shaped.find((c) => c.segments === sorted(lit)) ?? null;
  const more = byDistance(shaped.filter((c) => c !== exact && [...lit].every((b) => c.segments!.includes(b))));
  if (exact || more.length) return { exact, more, near: [] };
  const near = byDistance(shaped);
  const best = near.length ? shapeDistance(near[0].segments!, lit) : 0;
  return { exact, more, near: near.filter((c) => shapeDistance(c.segments!, lit) === best).slice(0, 4) };
}

/** Letters and digits as people type them: no hamza, taa marbuta, diacritics or Arabic digits to match. */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function filterCodes<T extends FaultShape>(codes: readonly T[], by: { q?: string; topic?: string | null }): T[] {
  const inTopic = by.topic ? codes.filter((c) => c.topic === by.topic) : [...codes];
  const q = foldText(by.q ?? "");
  if (!q) return inTopic;
  if (/^\d+$/.test(q)) {
    // «4» is «04»; while typing «1», the codes that start with it stay in view after it.
    const same = inTopic.filter((c) => /^\d+$/.test(c.code) && Number(c.code) === Number(q));
    return [...same, ...inTopic.filter((c) => !same.includes(c) && foldText(c.code).startsWith(q))];
  }
  const words = q.split(" ");
  return inTopic.filter((c) => {
    const text = foldText([c.code, c.meaningAr, c.meaningEn, c.displayNoteAr, c.displayNoteEn, topicLabel(c.topic, "ar"), topicLabel(c.topic, "en")].filter(Boolean).join(" "));
    return words.every((w) => text.includes(w));
  });
}

/** «كارت كاس KAS» · «KAS control card v2». */
export function boardLabel(b: { brand: { name: string; nameAr?: string | null }; model: { name: string; nameAr?: string | null; version?: string | null } }, lang: "ar" | "en"): string {
  const parts =
    lang === "ar"
      ? b.model.nameAr
        ? [b.model.nameAr, b.brand.name, b.model.version]
        : [b.brand.nameAr || b.brand.name, b.model.name, b.model.version]
      : [b.brand.name, b.model.name, b.model.version];
  return parts.filter(Boolean).join(" ");
}
