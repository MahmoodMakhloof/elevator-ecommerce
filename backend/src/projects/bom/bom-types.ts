/** Spec condition operators for BOM alternatives. */
export type SpecOp = "eq" | "in" | "gte" | "lte";

/**
 * One AND-ed condition on Item.specifications (Arabic keys, e.g. "القدرة").
 * `value` starting with "=" is a safe-expression evaluated against the
 * formula context; otherwise it is a literal.
 */
export interface SpecCondition {
  key: string;
  op: SpecOp;
  value: string | number | string[];
  unit?: string;
}

/** A condition whose value has been evaluated. `undefined` = wildcard (coverage mode). */
export interface ResolvedSpecCondition {
  key: string;
  op: SpecOp;
  value: string | number | string[] | null | undefined;
  unit?: string;
}

/** One OR-alternative of a BOM pattern line; array index = priority. */
export interface BomAlternative {
  label?: string;
  when?: string;
  categoryId: string;
  brandIds?: string[];
  specs?: SpecCondition[];
  pinnedItemIds?: string[];
}

/** Active catalogue row as the resolver sees it. */
export interface CatalogItem {
  id: string;
  name: string;
  categoryId: string;
  categoryParentId: string | null;
  brandId: string | null;
  specifications: Record<string, unknown> | null;
  /** Cheapest eligible supplier price, null when nobody lists it. */
  minSupplierPrice: number | null;
}

/** Eligible listing (ACTIVE, supplier active + verified). */
export interface ListingLite {
  itemId: string;
  supplierId: string;
  stock: number;
  supplierPrice: number;
  leadTimeDays: number;
}

export type LineStatus = "AVAILABLE" | "NEEDS_FOLLOW_UP" | "UNAVAILABLE";

export interface LinePick {
  itemId: string | null;
  status: LineStatus;
  supplierId?: string;
}
