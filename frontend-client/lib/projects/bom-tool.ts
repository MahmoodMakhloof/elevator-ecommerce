/**
 * Free BOM tool (docs/BOM_TOOL.md) — shared types, the guest's local draft,
 * and the hand-over to the tender form.
 *
 * Hand-over contract with the tenders module (read by /tenders/new):
 * - `/tenders/new?fromProject=<projectId>` — signed-in, saved project. The
 *   form calls `apiClient.getTenderPrefill(projectId)` (POST
 *   /projects/:id/tender-prefill) and pre-fills title, description, services
 *   (['SUPPLY']), optional items and attachments (the BOM sheet).
 * - `/tenders/new?fromDraft=<token>` — a pre-fill kept in this browser
 *   (sessionStorage key `montra.tenderDraft.<token>`, see
 *   `stashTenderDraft` / `readTenderDraft`), used when the guest BOM tool
 *   hands its lines over after sign-in. Same TenderPrefill shape, without
 *   sourceProjectId/attachments.
 */


export interface BomPreviewLine {
  key: string;
  category: string;
  productRole: string;
  quantity: number;
  unit: string;
  requiredAttributes: Record<string, unknown>;
  itemId: string | null;
  item: {
    id: string;
    name: string;
    nameAr: string | null;
    image: string | null;
    category?: { id: string; name: string; nameAr?: string | null } | null;
  } | null;
}

/** A line the guest edits locally and sends to POST /projects/bom/export-excel. */
export interface GuestBomLine {
  /** Raw catalog item id from the preview (public); drives the estimate and «اشتري من المتجر». */
  itemId?: string | null;
  productRole: string;
  itemName?: string;
  category?: string;
  quantity: number;
  unit: string;
  specs?: string;
  requiredAttributes?: Record<string, unknown>;
}

export interface TenderAttachmentRef {
  /** TenderFile id (tenders module). */
  id?: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

export interface TenderPrefill {
  sourceProjectId?: string;
  title: string;
  description: string;
  services: string[];
  items: Array<{ itemId?: string; name: string; specs?: string; quantity: number; unit?: string }>;
  attachments: TenderAttachmentRef[];
  bomExcel?: { downloadPath: string; name: string; mime: string };
}

export const TENDER_NEW_ROUTE = "/tenders/new";

export function tenderFromProjectHref(projectId: string): string {
  return `${TENDER_NEW_ROUTE}?fromProject=${encodeURIComponent(projectId)}`;
}

const DRAFT_PREFIX = "montra.tenderDraft.";

/** Keeps a pre-fill in this tab's session and returns the token for `?fromDraft=`. */
export function stashTenderDraft(prefill: TenderPrefill): string {
  const token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  try {
    window.sessionStorage.setItem(DRAFT_PREFIX + token, JSON.stringify(prefill));
  } catch {
    /* storage full / disabled: the form simply opens empty */
  }
  return token;
}

export function tenderFromDraftHref(token: string): string {
  return `${TENDER_NEW_ROUTE}?fromDraft=${encodeURIComponent(token)}`;
}

/** For the tender form: the stashed pre-fill (removed once read), or null. */
export function readTenderDraft(token: string | null | undefined): TenderPrefill | null {
  if (!token || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_PREFIX + token);
    if (!raw) return null;
    window.sessionStorage.removeItem(DRAFT_PREFIX + token);
    return JSON.parse(raw) as TenderPrefill;
  } catch {
    return null;
  }
}

// ── Guest BOM draft (local only) ──

const GUEST_KEY = "montra.bomTool.guest";

export interface GuestBomDraft {
  name: string;
  lines: GuestBomLine[];
  updatedAt: string;
}

export function loadGuestDraft(): GuestBomDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_KEY);
    return raw ? (JSON.parse(raw) as GuestBomDraft) : null;
  } catch {
    return null;
  }
}

export function saveGuestDraft(draft: GuestBomDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (draft) window.localStorage.setItem(GUEST_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

/** Preview lines → editable guest lines (names in the UI language). */
export function previewToGuestLines(lines: BomPreviewLine[], locale: "ar" | "en"): GuestBomLine[] {
  return lines.map((l) => ({
    itemId: l.item?.id ?? l.itemId ?? null,
    productRole: l.productRole,
    itemName: l.item ? (locale === "ar" ? l.item.nameAr || l.item.name : l.item.name) : undefined,
    category: l.category,
    quantity: l.quantity,
    unit: l.unit,
    requiredAttributes: l.requiredAttributes,
  }));
}

/** Guest lines → tender items for a `?fromDraft=` hand-over. */
export function guestLinesToTenderItems(lines: GuestBomLine[]): TenderPrefill["items"] {
  return lines
    .filter((l) => l.quantity > 0 && (l.itemName || l.productRole))
    .map((l) => ({
      name: (l.itemName || l.productRole).slice(0, 200),
      ...(l.itemName && l.productRole && l.itemName !== l.productRole ? { specs: l.productRole } : {}),
      quantity: Math.max(1, Math.round(l.quantity)),
      unit: l.unit,
    }));
}

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Outputs: estimate («تقديري»), store cart, open-market quote request ──

export type EstimateSource = "CATALOG" | "NONE";

/** POST /projects/bom/estimate, GET /projects/:id/bom-estimate (backend bom-tool/bom-estimate.ts). */
export interface BomEstimate {
  lines: Array<{
    key: string;
    itemId: string | null;
    source: EstimateSource;
    unitPrice: number | null;
    total: number | null;
    inStock: boolean;
  }>;
  summary: {
    currency: string;
    subtotal: number;
    low: number;
    high: number;
    spread: number;
    pricedLines: number;
    unpricedLines: number;
    totalLines: number;
    marketHistory: "UNAVAILABLE";
  };
}

/** Guest lines are keyed by position for the estimate call. */
export function guestEstimateKey(index: number): string {
  return `g${index}`;
}

/** A BOM line as the outputs need it (guest line or saved bom item). */
export interface OutputLine {
  key: string;
  name: string;
  quantity: number;
  unit?: string | null;
  specs?: string | null;
}

export interface StorePlan {
  /** Lines to put in the cart: catalog item + whole quantity. */
  add: Array<{ key: string; itemId: string; quantity: number; name: string; limitedStock: boolean }>;
  /** Lines left out, with why. */
  skipped: Array<{ key: string; name: string; reason: "noMatch" | "noPrice" }>;
}

/**
 * Which lines «اشتري البنود المتوفرة من المتجر» can add: only lines matched
 * to a catalog item with a store price. Quantities are rounded up to whole
 * units (a cart line is in pieces). Short stock is added and flagged: the
 * cart's own stock check clamps it before checkout.
 */
export function planStoreLines(lines: OutputLine[], estimate: BomEstimate | null): StorePlan {
  const byKey = new Map((estimate?.lines ?? []).map((l) => [l.key, l]));
  const plan: StorePlan = { add: [], skipped: [] };
  for (const line of lines) {
    const est = byKey.get(line.key);
    if (!est?.itemId) plan.skipped.push({ key: line.key, name: line.name, reason: "noMatch" });
    else if (est.source !== "CATALOG" || !(Number(est.unitPrice) > 0)) plan.skipped.push({ key: line.key, name: line.name, reason: "noPrice" });
    else
      plan.add.push({
        key: line.key,
        itemId: est.itemId,
        quantity: Math.max(1, Math.ceil(Number(line.quantity) || 1)),
        name: line.name,
        limitedStock: !est.inStock,
      });
  }
  return plan;
}

/** Open-market multi-line request limit (backend open-market/market-lines.ts MAX_LINES). */
export const MAX_MARKET_LINES = 30;

export interface MarketRequestPrefill {
  /** Line 1 (the request title). */
  title: string;
  quantity: number;
  /** Lines 2..n, all PART. */
  lines: Array<{ name: string; quantity: number; unit: string; notes: string }>;
  /** Lines left out beyond MAX_MARKET_LINES. */
  dropped: number;
}

/**
 * BOM (or the selected lines) → an open-market multi-line quote request:
 * first line = title, the rest PART lines, at most 30 in total. Names are
 * capped at 200 chars (market-lines.ts), quantities rounded up to ≥ 1, the
 * unit label and specs go to the line (notes ≤ 1000).
 */
export function toMarketRequest(lines: OutputLine[], unitLabel: (u: string) => string = (u) => u): MarketRequestPrefill | null {
  const usable = lines.filter((l) => l.name.trim() && Number(l.quantity) > 0);
  if (!usable.length) return null;
  const kept = usable.slice(0, MAX_MARKET_LINES);
  const qty = (q: number) => Math.min(100_000, Math.max(1, Math.ceil(Number(q) || 1)));
  const [first, ...rest] = kept;
  return {
    title: first.name.trim().slice(0, 200),
    quantity: qty(first.quantity),
    lines: rest.map((l) => ({
      name: l.name.trim().slice(0, 200),
      quantity: qty(l.quantity),
      unit: l.unit ? unitLabel(l.unit).slice(0, 20) : "",
      notes: (l.specs ?? "").trim().slice(0, 1000),
    })),
    dropped: usable.length - kept.length,
  };
}

const MARKET_DRAFT_KEY = "montra.market.draft"; // components/market/PartRequestForm.tsx
export const MARKET_FORM_ROUTE = "/market";

/** Is there an unsent open-market draft in this tab (so we ask before replacing it)? */
export function hasMarketDraft(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.sessionStorage.getItem(MARKET_DRAFT_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    return !!(d?.title?.trim?.() || d?.description?.trim?.() || d?.images?.length || d?.lines?.length);
  } catch {
    return false;
  }
}

/**
 * Opens the existing request form pre-filled: the form keeps its draft in
 * sessionStorage and reads it on mount, so we write that draft (same shape)
 * and navigate to MARKET_FORM_ROUTE. The customer reviews it, picks the
 * delivery country and sends (sign-in is asked there).
 */
export function stashMarketDraft(prefill: MarketRequestPrefill, description = ""): string {
  const stamp = Date.now().toString(36);
  const draft = {
    title: prefill.title,
    description,
    brand: "",
    categoryId: "",
    quantity: prefill.quantity,
    horsepower: "",
    speed: "",
    agentOnly: false,
    withInstallation: false,
    images: [],
    files: [],
    lines: prefill.lines.map((l, i) => ({ key: `bom${stamp}${i}`, kind: "PART", name: l.name, quantity: l.quantity, unit: l.unit, partNumber: "", notes: l.notes })),
  };
  try {
    window.sessionStorage.setItem(MARKET_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* storage unavailable: the form opens empty */
  }
  return MARKET_FORM_ROUTE;
}

/** "12,300 – 15,000 EGP" */
export function formatEstimateRange(est: BomEstimate["summary"], locale: string): string {
  const fmt = new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 0 });
  return `${fmt.format(est.low)} – ${fmt.format(est.high)} ${est.currency === "EGP" ? (locale === "ar" ? "ج.م" : "EGP") : est.currency}`;
}

export function formatEstimateMoney(value: number | null | undefined, locale: string): string | null {
  if (typeof value !== "number" || !(value > 0)) return null;
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 2 }).format(value);
}

