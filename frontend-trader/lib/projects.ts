/**
 * Supplier project-order helpers (projects list/detail, project order detail).
 * Pure module (no React, no axios) so it is unit-testable with tsx.
 *
 * Money rule: only supplier-side amounts are read here. A project order's
 * marked-up `total` / `commissionAmount` are never used.
 */

import type {
  DeliveryFailureCode,
  DeliveryFailureReason,
  ProjectBomItem,
  ProjectOrderDetail,
  ProjectOrderLine,
  ProjectOrderStatus,
  TraderProject,
} from "./types/projects";

type AppLocale = "ar" | "en";

export interface Named {
  name?: string | null;
  nameAr?: string | null;
}

/** Name in the active locale, falling back to the other language. */
export function localizedName(entity: Named | null | undefined, locale: AppLocale): string {
  if (!entity) return "";
  const ar = entity.nameAr?.trim() || "";
  const en = entity.name?.trim() || "";
  return locale === "ar" ? ar || en : en || ar;
}

/** "SEMI_AUTOMATIC" -> "Semi automatic". Readable fallback for unknown enum values. */
export function humanizeEnum(value: string | null | undefined): string {
  if (!value) return "";
  const words = String(value).trim().replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Localized label for an enum value; unknown values get a readable fallback, never blank. */
export function enumLabel(labels: Record<string, string>, value: string | null | undefined): string {
  if (!value) return "";
  return labels[value] ?? humanizeEnum(value);
}

// ---------------------------------------------------------------------------
// Status flow (backend VALID_STATUS_TRANSITIONS in project-orders.service)
//   PENDING -> CONFIRMED | CANCELLED
//   CONFIRMED -> SHIPPED | CANCELLED
//   PROCESSING (legacy) -> SHIPPED | CANCELLED
//   SHIPPED -> DELIVERED | CANCELLED   (+ delivery-failure, which cancels)
// ---------------------------------------------------------------------------

export const PROJECT_ORDER_STEPS = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED"] as const;
export type ProjectOrderStep = (typeof PROJECT_ORDER_STEPS)[number];

export const PROJECT_ORDER_FILTERS = [
  "PENDING",
  "CONFIRMED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
] as const;

const NEXT_STATUS: Partial<Record<string, ProjectOrderStatus>> = {
  PENDING: "CONFIRMED",
  CONFIRMED: "SHIPPED",
  PROCESSING: "SHIPPED",
  SHIPPED: "DELIVERED",
};

export function getNextProjectOrderStatus(status: string | null | undefined): ProjectOrderStatus | null {
  return (status && NEXT_STATUS[status]) || null;
}

export function canCancelProjectOrder(status: string | null | undefined): boolean {
  return status === "PENDING" || status === "CONFIRMED" || status === "PROCESSING" || status === "SHIPPED";
}

export function canReportDeliveryFailure(status: string | null | undefined): boolean {
  return status === "SHIPPED";
}

/** A delivery note only makes sense once the order is confirmed. */
export function canPrintDeliveryNote(status: string | null | undefined): boolean {
  return status === "CONFIRMED" || status === "PROCESSING" || status === "SHIPPED" || status === "DELIVERED";
}

/**
 * Stepper position. PROCESSING (legacy) sits on the CONFIRMED step.
 * `currentIndex` is -1 for unknown statuses; cancelled orders keep the index
 * of the last step they reached (from timestamps).
 */
export function getProjectOrderProgress(order: {
  status: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
}): { currentIndex: number; cancelled: boolean } {
  const status = order.status === "PROCESSING" ? "CONFIRMED" : order.status;
  if (status === "CANCELLED") {
    const reached = order.deliveredAt ? 3 : order.shippedAt ? 2 : 0;
    return { currentIndex: reached, cancelled: true };
  }
  return { currentIndex: PROJECT_ORDER_STEPS.indexOf(status as ProjectOrderStep), cancelled: false };
}

// ---------------------------------------------------------------------------
// Delivery failure / cancellation
// ---------------------------------------------------------------------------

export const DELIVERY_FAILURE_CODES: DeliveryFailureCode[] = [
  "CUSTOMER_UNREACHABLE",
  "CUSTOMER_REFUSED",
  "WRONG_ADDRESS",
  "DAMAGED_ITEMS",
  "OTHER",
];

function asFailureCode(value: unknown): DeliveryFailureCode | null {
  return typeof value === "string" && (DELIVERY_FAILURE_CODES as string[]).includes(value)
    ? (value as DeliveryFailureCode)
    : null;
}

/**
 * The failure arrives as JSON `{reason, notes}` on the order detail and as a
 * flattened "REASON — notes" string in project lists.
 */
export function parseDeliveryFailure(
  value: DeliveryFailureReason | undefined,
): { code: DeliveryFailureCode | null; notes: string } | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "object") {
    const code = asFailureCode(value.reason);
    const notes = (value.notes ?? "").trim();
    if (!code && !notes && !value.reason) return null;
    return { code, notes: notes || (code ? "" : String(value.reason ?? "")) };
  }
  const text = String(value).trim();
  const match = text.match(/^(?:Delivery failed:\s*)?([A-Z_]+)(?:\s*[—-]\s*([\s\S]*))?$/);
  const code = match ? asFailureCode(match[1]) : null;
  if (code) return { code, notes: (match?.[2] ?? "").trim() };
  return { code: null, notes: text };
}

/** Notes are required when the reason is OTHER (backend rejects it otherwise). */
export function isDeliveryFailureValid(code: string | null | undefined, notes: string): boolean {
  if (!asFailureCode(code)) return false;
  return code !== "OTHER" || notes.trim().length > 0;
}

/**
 * The supplier-typed cancellation reason, or null when there is nothing human
 * to show (the backend's English default, or a delivery-failure echo that the
 * failure block already shows).
 */
export function readableCancellationReason(reason: string | null | undefined): string | null {
  const text = reason?.trim();
  if (!text) return null;
  if (/^cancelled by trader$/i.test(text)) return null;
  if (/^delivery failed:/i.test(text)) return null;
  return text;
}

// ---------------------------------------------------------------------------
// Money (supplier side only)
// ---------------------------------------------------------------------------

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Supplier unit price: `supplierPrice`, else the legacy `unitPrice` (stored at supplier price). */
export function lineSupplierPrice(line: ProjectOrderLine): number | null {
  return num(line.supplierPrice) ?? num(line.unitPrice);
}

export function lineSupplierSubtotal(line: ProjectOrderLine): number | null {
  const explicit = num(line.supplierSubtotal) ?? num(line.totalPrice);
  if (explicit !== null) return explicit;
  const price = lineSupplierPrice(line);
  return price === null ? null : price * (line.quantity || 0);
}

/** What the platform owes the supplier for this order. */
export function orderAmountOwed(order: Pick<ProjectOrderDetail, "items" | "supplierView" | "supplierTotal">): number {
  return (
    num(order.supplierView?.amountOwedToSupplier) ??
    num(order.supplierTotal) ??
    (order.items ?? []).reduce((sum, line) => sum + (lineSupplierSubtotal(line) ?? 0), 0)
  );
}

/** Cash the supplier collects from the customer — only when the API says so. */
export function orderAmountToCollect(order: Pick<ProjectOrderDetail, "supplierView">): number | null {
  return num(order.supplierView?.amountToCollectFromCustomer);
}

// ---------------------------------------------------------------------------
// Supplier lines on a project (BOM line + the priced order line)
// ---------------------------------------------------------------------------

export interface SupplierProjectLine {
  key: string;
  item: Named | null;
  productRole: string | null;
  category: string | null;
  quantity: number;
  unit: string | null;
  unitPrice: number | null;
  subtotal: number | null;
}

/**
 * Joins this supplier's BOM lines with their order lines (by bomItemId, then
 * itemId for legacy rows) so each line has a unit and a price. Order lines
 * with no BOM line are appended so nothing awarded is hidden.
 */
export function buildSupplierLines(
  bomItems: ProjectBomItem[] | null | undefined,
  orderItems: ProjectOrderLine[] | null | undefined,
): SupplierProjectLine[] {
  const lines = orderItems ?? [];
  const used = new Set<string>();
  const rows: SupplierProjectLine[] = (bomItems ?? []).map((bom) => {
    const match =
      lines.find((l) => !used.has(l.id) && l.bomItemId && l.bomItemId === bom.id) ??
      lines.find((l) => !used.has(l.id) && !l.bomItemId && bom.itemId && l.itemId === bom.itemId);
    if (match) used.add(match.id);
    return {
      key: bom.id,
      item: bom.item ?? match?.item ?? null,
      productRole: bom.productRole ?? null,
      category: bom.category ?? null,
      quantity: match?.quantity ?? bom.quantity,
      unit: bom.unit ?? null,
      unitPrice: match ? lineSupplierPrice(match) : null,
      subtotal: match ? lineSupplierSubtotal(match) : null,
    };
  });
  for (const line of lines) {
    if (used.has(line.id)) continue;
    rows.push({
      key: line.id,
      item: line.item ?? null,
      productRole: null,
      category: null,
      quantity: line.quantity,
      unit: null,
      unitPrice: lineSupplierPrice(line),
      subtotal: lineSupplierSubtotal(line),
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export type ProjectOrderFilter = "all" | (typeof PROJECT_ORDER_FILTERS)[number];

/** PROCESSING is legacy and counted with CONFIRMED. */
export function projectOrderFilterOf(status: string | null | undefined): ProjectOrderFilter | null {
  if (!status) return null;
  if (status === "PROCESSING") return "CONFIRMED";
  return (PROJECT_ORDER_FILTERS as readonly string[]).includes(status)
    ? (status as ProjectOrderFilter)
    : null;
}

export function countProjectsByOrderStatus(projects: TraderProject[]): Record<ProjectOrderFilter, number> {
  const counts = { all: projects.length } as Record<ProjectOrderFilter, number>;
  for (const f of PROJECT_ORDER_FILTERS) counts[f] = 0;
  for (const p of projects) {
    const f = projectOrderFilterOf(p.order?.status);
    if (f) counts[f] += 1;
  }
  return counts;
}

export function filterProjects(
  projects: TraderProject[],
  { status, query }: { status: ProjectOrderFilter; query: string },
): TraderProject[] {
  const q = query.trim().toLowerCase();
  return projects.filter((p) => {
    if (status !== "all" && projectOrderFilterOf(p.order?.status) !== status) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.order?.orderNumber ?? "").toLowerCase().includes(q)
    );
  });
}

export function paginate<T>(rows: T[], page: number, pageSize: number): { rows: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safe = Math.min(Math.max(1, page), totalPages);
  return { rows: rows.slice((safe - 1) * pageSize, safe * pageSize), page: safe, totalPages };
}

/** City if the API provides one (project city or the order's delivery address). */
export function projectCity(project: TraderProject): string {
  const address = project.order?.shippingAddress as { city?: string; governorate?: string } | null | undefined;
  return (project.city || address?.city || address?.governorate || "").trim();
}

/** "street, city, governorate" from a JSON or string address. */
export function formatAddress(address: unknown): string {
  if (!address) return "";
  if (typeof address === "string") return address.trim();
  if (typeof address === "object") {
    const a = address as Record<string, unknown>;
    return [a.street, a.building, a.area, a.city, a.governorate]
      .filter((part) => typeof part === "string" && part.trim())
      .join("، ");
  }
  return "";
}
