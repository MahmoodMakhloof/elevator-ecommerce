import { ResolvedSpecCondition } from "./bom-types";

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";

/** Normalise Arabic text for comparison: digits, alef/yaa/taa forms, spaces, case. */
export function normalizeAr(input: string): string {
  return String(input)
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** First number in the string (after normalisation), or null. */
export function leadingNumber(input: string): number | null {
  const m = normalizeAr(input).match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function unitOk(raw: string, unit?: string): boolean {
  if (!unit) return true;
  return normalizeAr(raw).includes(normalizeAr(unit));
}

/**
 * Does an item's specifications map satisfy one resolved condition?
 * - value undefined → wildcard: key must exist (coverage mode).
 * - value null → matches nothing (an expression that had no answer).
 */
export function matchSpec(
  specs: Record<string, unknown> | null | undefined,
  cond: ResolvedSpecCondition,
): boolean {
  if (!specs || typeof specs !== "object") return false;
  const rawVal = (specs as Record<string, unknown>)[cond.key];
  if (rawVal === undefined || rawVal === null || rawVal === "") return false;
  const raw = String(rawVal);
  if (cond.value === undefined) return true;
  if (cond.value === null) return false;

  switch (cond.op) {
    case "eq": {
      if (typeof cond.value === "number") {
        return unitOk(raw, cond.unit) && leadingNumber(raw) === cond.value;
      }
      return normalizeAr(raw) === normalizeAr(String(cond.value));
    }
    case "in": {
      const list = Array.isArray(cond.value) ? cond.value : [cond.value];
      const n = normalizeAr(raw);
      return list.some((v) => normalizeAr(String(v)) === n);
    }
    case "gte":
    case "lte": {
      if (!unitOk(raw, cond.unit)) return false;
      const have = leadingNumber(raw);
      const want = typeof cond.value === "number" ? cond.value : leadingNumber(String(cond.value));
      if (have === null || want === null) return false;
      return cond.op === "gte" ? have >= want : have <= want;
    }
    default:
      return false;
  }
}
