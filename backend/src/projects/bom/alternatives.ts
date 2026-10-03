import { Logger } from "@nestjs/common";
import { evaluateSafeExpression } from "../../common/safe-expression";
import { BomAlternative, CatalogItem, ResolvedSpecCondition, SpecCondition, SpecOp } from "./bom-types";
import { matchSpec } from "./spec-match";

const logger = new Logger("BomAlternatives");
const OPS: SpecOp[] = ["eq", "in", "gte", "lte"];

const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Validate admin input into typed alternatives. Throws Error(Arabic message). */
export function parseAlternatives(raw: unknown): BomAlternative[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error("البدائل لازم تكون قائمة");
  return raw.map((a: any, i: number) => {
    const n = i + 1;
    if (!a || typeof a !== "object") throw new Error(`البديل رقم ${n} غير صالح`);
    if (typeof a.categoryId !== "string" || !a.categoryId) throw new Error(`البديل رقم ${n}: القسم مطلوب`);
    if (a.when !== undefined && typeof a.when !== "string") throw new Error(`البديل رقم ${n}: الشرط لازم يكون نص`);
    if (a.brandIds !== undefined && !isStrArray(a.brandIds)) throw new Error(`البديل رقم ${n}: الماركات غير صالحة`);
    if (a.pinnedItemIds !== undefined && !isStrArray(a.pinnedItemIds)) throw new Error(`البديل رقم ${n}: الأصناف المثبتة غير صالحة`);
    let specs: SpecCondition[] | undefined;
    if (a.specs !== undefined) {
      if (!Array.isArray(a.specs)) throw new Error(`البديل رقم ${n}: المواصفات لازم تكون قائمة`);
      specs = a.specs.map((s: any) => {
        if (!s || typeof s.key !== "string" || !s.key) throw new Error(`البديل رقم ${n}: اسم المواصفة مطلوب`);
        if (!OPS.includes(s.op)) throw new Error(`البديل رقم ${n}: عملية المقارنة "${s.op}" غير معروفة`);
        const okVal = typeof s.value === "string" || typeof s.value === "number" || isStrArray(s.value);
        if (!okVal) throw new Error(`البديل رقم ${n}: قيمة المواصفة "${s.key}" غير صالحة`);
        if (s.unit !== undefined && typeof s.unit !== "string") throw new Error(`البديل رقم ${n}: الوحدة غير صالحة`);
        return { key: s.key, op: s.op, value: s.value, ...(s.unit ? { unit: s.unit } : {}) };
      });
    }
    return {
      ...(typeof a.label === "string" && a.label ? { label: a.label } : {}),
      ...(a.when ? { when: a.when } : {}),
      categoryId: a.categoryId,
      ...(a.brandIds?.length ? { brandIds: a.brandIds } : {}),
      ...(specs?.length ? { specs } : {}),
      ...(a.pinnedItemIds?.length ? { pinnedItemIds: a.pinnedItemIds } : {}),
    };
  });
}

/** Evaluate "=expr" values; ctx null → wildcard (undefined). Throws on a bad expression. */
function resolveCondition(cond: SpecCondition, ctx: Record<string, any> | null): ResolvedSpecCondition {
  if (typeof cond.value === "string" && cond.value.startsWith("=")) {
    if (ctx === null) return { ...cond, value: undefined };
    const v = evaluateSafeExpression(cond.value.slice(1), ctx);
    return { ...cond, value: v === undefined ? null : (v as any) };
  }
  return cond;
}

const byPriceThenName = (a: CatalogItem, b: CatalogItem) => {
  const pa = a.minSupplierPrice ?? Number.POSITIVE_INFINITY;
  const pb = b.minSupplierPrice ?? Number.POSITIVE_INFINITY;
  return pa !== pb ? pa - pb : a.name.localeCompare(b.name);
};

/** Catalogue items one alternative matches, pinned first. Throws on bad expressions. */
export function itemsForAlternative(
  alt: BomAlternative,
  ctx: Record<string, any> | null,
  catalog: CatalogItem[],
): CatalogItem[] {
  const conds = (alt.specs ?? []).map((c) => resolveCondition(c, ctx));
  const brands = alt.brandIds?.length ? new Set(alt.brandIds) : null;
  const inScope = (it: CatalogItem) =>
    (it.categoryId === alt.categoryId || it.categoryParentId === alt.categoryId) &&
    (!brands || (it.brandId !== null && brands.has(it.brandId))) &&
    conds.every((c) => matchSpec(it.specifications, c));

  const byId = new Map(catalog.map((it) => [it.id, it]));
  const pinned = (alt.pinnedItemIds ?? [])
    .map((id) => byId.get(id))
    .filter((it): it is CatalogItem => !!it);
  const pinnedIds = new Set(pinned.map((p) => p.id));
  const rest = catalog.filter((it) => !pinnedIds.has(it.id) && inScope(it)).sort(byPriceThenName);
  return [...pinned, ...rest];
}

/** Ordered, de-duplicated candidate ids for a project line. Bad alternatives are skipped. */
export function expandCandidates(
  alts: BomAlternative[],
  ctx: Record<string, any>,
  catalog: CatalogItem[],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  alts.forEach((alt, i) => {
    try {
      if (alt.when && !evaluateSafeExpression(alt.when, ctx)) return;
      for (const it of itemsForAlternative(alt, ctx, catalog)) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          out.push(it.id);
        }
      }
    } catch (err) {
      logger.warn(`Skipping BOM alternative #${i + 1} (${alt.label ?? alt.categoryId}): ${(err as Error).message}`);
    }
  });
  return out;
}
