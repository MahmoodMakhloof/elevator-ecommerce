/**
 * Pure helpers of the free BOM tool (docs/BOM_TOOL.md): turning stored BOM
 * rows (or guest lines) into export rows and tender line items. No I/O.
 */

import type { BomSheetLang, BomSheetLine } from "../../excel/excel.service";

export const BOM_UNITS = ["PCS", "SET", "M", "KG"] as const;
export type BomUnitCode = (typeof BOM_UNITS)[number];

const UNIT_LABEL: Record<BomSheetLang, Record<string, string>> = {
  ar: { PCS: "قطعة", SET: "طقم", M: "متر", KG: "كجم" },
  en: { PCS: "pcs", SET: "set", M: "m", KG: "kg" },
};

const CATEGORY_LABEL: Record<BomSheetLang, Record<string, string>> = {
  ar: {
    DOOR: "الأبواب",
    MACHINE: "الماكينة",
    CONTROLLER: "لوحة التحكم",
    RAIL: "السكك",
    CABLE: "الحبال والكابلات",
    ACCESSORY: "الملحقات",
    SAFETY: "معدات الأمان",
    ELECTRICAL: "الكهرباء",
    CABIN_FIXTURES: "تجهيزات الكابينة",
  },
  en: {
    DOOR: "Doors",
    MACHINE: "Machine",
    CONTROLLER: "Controller",
    RAIL: "Rails",
    CABLE: "Ropes & cables",
    ACCESSORY: "Accessories",
    SAFETY: "Safety",
    ELECTRICAL: "Electrical",
    CABIN_FIXTURES: "Cabin fixtures",
  },
};

export function unitLabel(unit: string | null | undefined, lang: BomSheetLang): string {
  const code = String(unit ?? "").toUpperCase();
  return UNIT_LABEL[lang][code] ?? String(unit ?? "");
}

export function categoryLabel(category: string | null | undefined, lang: BomSheetLang): string {
  const code = String(category ?? "");
  return CATEGORY_LABEL[lang][code] ?? code;
}

/** "key: value; key: value" from a requiredAttributes JSON (scalars and arrays only). */
export function flattenSpecs(attrs: unknown, maxLength = 500): string {
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return "";
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(attrs as Record<string, unknown>)) {
    if (raw === null || raw === undefined || raw === "") continue;
    const value = Array.isArray(raw)
      ? raw.filter((v) => v !== null && v !== undefined && typeof v !== "object").join(" / ")
      : typeof raw === "object"
        ? ""
        : String(raw);
    if (!value) continue;
    parts.push(key ? `${key}: ${value}` : value);
  }
  const text = parts.join("; ");
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** A BOM row as stored (projects.bomItems with `item` included) or sent by a guest. */
export interface BomRowLike {
  category?: string | null;
  productRole?: string | null;
  quantity: number;
  unit: string;
  requiredAttributes?: unknown;
  itemId?: string | null;
  item?: { id?: string; name?: string | null; nameAr?: string | null } | null;
}

function itemName(row: BomRowLike, lang: BomSheetLang): string {
  const item = row.item;
  if (!item) return "";
  return (lang === "ar" ? item.nameAr || item.name : item.name || item.nameAr) || "";
}

export function toSheetLines(rows: BomRowLike[], lang: BomSheetLang): BomSheetLine[] {
  return rows.map((row) => ({
    role: String(row.productRole ?? "").trim() || itemName(row, lang) || categoryLabel(row.category, lang),
    itemName: itemName(row, lang),
    category: categoryLabel(row.category, lang),
    quantity: Number(row.quantity) || 0,
    unit: unitLabel(row.unit, lang),
    specs: flattenSpecs(row.requiredAttributes),
  }));
}

/** Tender line item, per the shared B/C contract (services-plan.md). */
export interface TenderLineItem {
  itemId?: string;
  name: string;
  specs?: string;
  quantity: number;
  unit?: string;
}

/**
 * Tender items from BOM rows. `itemId` is the RAW catalog id (only when the
 * row resolved to an item): Montra no longer awards projects, so the
 * pre-award masking of project-privacy.ts has nothing left to protect here
 * and the tender module needs real ids. Names are capped at 200 chars.
 */
export function toTenderItems(rows: BomRowLike[], lang: BomSheetLang): TenderLineItem[] {
  return rows
    .filter((row) => Number(row.quantity) > 0)
    .map((row) => {
      const name = (itemName(row, lang) || String(row.productRole ?? "").trim() || categoryLabel(row.category, lang)).slice(0, 200);
      const role = String(row.productRole ?? "").trim();
      const specs = [role && role !== name ? role : "", flattenSpecs(row.requiredAttributes)].filter(Boolean).join(" — ");
      const id = row.item?.id ?? row.itemId ?? undefined;
      return {
        ...(id ? { itemId: id } : {}),
        name,
        ...(specs ? { specs } : {}),
        quantity: Math.max(1, Math.round(Number(row.quantity))),
        unit: String(row.unit ?? "").toUpperCase() || undefined,
      };
    });
}

/** "PRJ-1A2B3C4D" — same shape the web/app show (lib/projects/project-meta projectRef). */
export function projectReference(id: string): string {
  return `PRJ-${String(id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

/** File name for a project's BOM export: ASCII-safe for Content-Disposition. */
export function bomFileName(reference: string): string {
  return `montra-bom-${reference.replace(/[^A-Za-z0-9-]/g, "").toLowerCase() || "project"}.xlsx`;
}

/** Validates/normalises guest lines sent to the export endpoint. Throws a message on bad input. */
export function normalizeGuestLines(raw: unknown, max: number): BomRowLike[] {
  if (!Array.isArray(raw)) throw new Error("lines must be an array");
  if (raw.length === 0) throw new Error("lines must not be empty");
  if (raw.length > max) throw new Error(`at most ${max} lines`);
  return raw.map((entry, i) => {
    if (!entry || typeof entry !== "object") throw new Error(`line ${i + 1} is not an object`);
    const e = entry as Record<string, unknown>;
    const quantity = Number(e.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
      throw new Error(`line ${i + 1}: quantity must be a positive number`);
    }
    const text = (v: unknown, cap: number) => (typeof v === "string" ? v.trim().slice(0, cap) : "");
    const role = text(e.productRole ?? e.name, 200);
    const itemNameText = text(e.itemName, 200);
    if (!role && !itemNameText) throw new Error(`line ${i + 1}: a name is required`);
    const attrs = e.requiredAttributes && typeof e.requiredAttributes === "object" && !Array.isArray(e.requiredAttributes)
      ? e.requiredAttributes
      : text(e.specs, 500)
        ? { "": text(e.specs, 500) }
        : undefined;
    return {
      category: text(e.category, 40) || null,
      productRole: role || itemNameText,
      quantity,
      unit: text(e.unit, 20) || "PCS",
      requiredAttributes: attrs,
      // Raw catalog id from the guest preview (catalog ids are public); used for the estimate only.
      itemId: typeof e.itemId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(e.itemId) ? e.itemId : null,
      item: itemNameText ? { name: itemNameText, nameAr: itemNameText } : null,
    };
  });
}
