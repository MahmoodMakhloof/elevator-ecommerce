/** Pure helpers for the part-request form (components/market/PartRequestForm.tsx). */
import type { LineKind, RequestLineInput } from "./types";

export interface RequestDraftCore {
  title: string;
  brand: string;
  categoryId: string;
  quantity: number;
  lines: Array<{ kind: LineKind; name: string; quantity: number; unit: string; partNumber: string; notes: string }>;
}

/** The request name as sent: trimmed, and only when the API accepts it (≥ 2 characters). */
export function validTitle(raw: string): string | undefined {
  const t = raw.trim();
  return t.length >= 2 ? t : undefined;
}

/**
 * Lines of a multi-item request. With extra items the main item (name, brand,
 * quantity, category) is line 1; without a usable name the first extra item
 * takes that place instead of being sent twice.
 */
export function buildRequestLines(d: RequestDraftCore): RequestLineInput[] | undefined {
  const extra = d.lines
    .filter((l) => l.name.trim())
    .map<RequestLineInput>((l) => ({
      kind: l.kind,
      name: l.name.trim(),
      quantity: l.quantity,
      ...(l.unit.trim() ? { unit: l.unit.trim() } : {}),
      ...(l.partNumber.trim() ? { partNumber: l.partNumber.trim() } : {}),
      ...(l.notes.trim() ? { notes: l.notes.trim() } : {}),
    }));
  if (!extra.length) return undefined;
  const title = validTitle(d.title);
  const main = {
    quantity: d.quantity > 0 ? d.quantity : 1,
    ...(d.brand.trim() ? { brand: d.brand.trim() } : {}),
    ...(d.categoryId ? { categoryId: d.categoryId } : {}),
  };
  if (title) return [{ kind: "PART", name: title, ...main }, ...extra];
  const [first, ...rest] = extra;
  return [{ ...first, ...(d.brand.trim() ? { brand: d.brand.trim() } : {}), ...(d.categoryId ? { categoryId: d.categoryId } : {}) }, ...rest];
}
