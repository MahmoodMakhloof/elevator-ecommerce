import { itemsForAlternative, parseAlternatives } from "./alternatives";
import { BomAlternative, CatalogItem } from "./bom-types";

export interface CoverageInput {
  pattern: { id: string; name: string; coverageExclusions: unknown; items: Array<{ id: string; label: string | null; productRole: string; alternatives: unknown }> };
  catalog: CatalogItem[];
  categories: Array<{ id: string; name: string; nameAr: string | null; parentId: string | null }>;
}

export interface CoverageReport {
  patternId: string;
  patternName: string;
  totals: { activeItems: number; covered: number; excluded: number; uncovered: number; coveredPct: number };
  uncovered: Array<{ categoryId: string; categoryName: string; items: Array<{ id: string; name: string }> }>;
  deadAlternatives: Array<{ lineId: string; lineLabel: string; index: number; label: string }>;
  unsuppliedLines: Array<{ lineId: string; lineLabel: string }>;
  exclusions: { categoryIds: string[]; itemIds: string[] };
}

export function normalizeExclusions(raw: unknown): { categoryIds: string[]; itemIds: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as any;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { categoryIds: strs(r.categoryIds), itemIds: strs(r.itemIds) };
}

const safeAlts = (raw: unknown): BomAlternative[] => {
  try {
    return parseAlternatives(raw);
  } catch {
    return [];
  }
};

/** Static coverage: `when` ignored, "=" spec values are wildcards. */
export function computeCoverage({ pattern, catalog, categories }: CoverageInput): CoverageReport {
  const exclusions = normalizeExclusions(pattern.coverageExclusions);
  const exCats = new Set(exclusions.categoryIds);
  const exItems = new Set(exclusions.itemIds);
  const catName = new Map(categories.map((c) => [c.id, c.nameAr || c.name]));

  const covered = new Set<string>();
  const deadAlternatives: CoverageReport["deadAlternatives"] = [];
  const unsuppliedLines: CoverageReport["unsuppliedLines"] = [];

  for (const line of pattern.items) {
    const lineLabel = line.label || line.productRole;
    const alts = safeAlts(line.alternatives);
    if (!alts.length) continue;
    let lineSupplied = false;
    alts.forEach((alt, index) => {
      const matched = itemsForAlternative(alt, null, catalog);
      if (!matched.length) {
        deadAlternatives.push({ lineId: line.id, lineLabel, index, label: alt.label ?? `بديل ${index + 1}` });
      }
      for (const m of matched) {
        covered.add(m.id);
        if (m.minSupplierPrice !== null) lineSupplied = true;
      }
    });
    if (!lineSupplied) unsuppliedLines.push({ lineId: line.id, lineLabel });
  }

  const isExcluded = (it: CatalogItem) =>
    exItems.has(it.id) || exCats.has(it.categoryId) || (it.categoryParentId !== null && exCats.has(it.categoryParentId));

  const groups = new Map<string, Array<{ id: string; name: string }>>();
  let excluded = 0;
  for (const it of catalog) {
    if (covered.has(it.id)) continue;
    if (isExcluded(it)) {
      excluded++;
      continue;
    }
    const arr = groups.get(it.categoryId) ?? [];
    arr.push({ id: it.id, name: it.name });
    groups.set(it.categoryId, arr);
  }

  const uncovered = [...groups.entries()]
    .map(([categoryId, items]) => ({ categoryId, categoryName: catName.get(categoryId) ?? categoryId, items }))
    .sort((a, b) => b.items.length - a.items.length);
  const uncoveredCount = uncovered.reduce((s, g) => s + g.items.length, 0);
  const denominator = catalog.length - excluded;

  return {
    patternId: pattern.id,
    patternName: pattern.name,
    totals: {
      activeItems: catalog.length,
      covered: covered.size,
      excluded,
      uncovered: uncoveredCount,
      coveredPct: denominator > 0 ? Math.round((covered.size / denominator) * 100) : 100,
    },
    uncovered,
    deadAlternatives,
    unsuppliedLines,
    exclusions,
  };
}
