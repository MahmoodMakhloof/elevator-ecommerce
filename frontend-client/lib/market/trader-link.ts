/**
 * The trader's signed reply link (/r/<token>, no account): API calls and the form → payload
 * mapping. The page talks to GET/PUT/POST /public/market/r/:token with plain fetch (no auth
 * token, no cookies). Backend rules: docs/OPEN_MARKET.md «رد التاجر بالرابط».
 */

export interface LinkLine {
  no: number;
  name: string;
  quantity: number;
  unit: string | null;
  brand: string | null;
  partNumber: string | null;
  notes: string | null;
}

export interface LinkRequest {
  id: string;
  reference?: string | null;
  title: string;
  description: string | null;
  images: string[];
  voiceNoteUrl: string | null;
  brand: string | null;
  quantity: number | null;
  lineCount: number;
  lines: LinkLine[];
  customerNote: string | null;
  city: string | null;
  region: { nameAr: string; nameEn: string } | null;
  country: { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number };
  expiresAt: string;
  myOffer: null | {
    minPrice?: number | null;
    deliveryDays?: number | null;
    note?: string | null;
    options?: Array<{ label: string; price: number }>;
    lineItems?: Array<{ line: number; unitPrice: number; note?: string | null }> | null;
  };
}

export interface LinkState {
  status: "READY" | "EDITABLE" | "DONE";
  repliesUsed: number;
  repliesLeft: number;
  editUntil: string | null;
  expiresAt: string;
  answered: "OFFER" | "DECLINE" | null;
}

export interface LinkView {
  request: LinkRequest;
  link: LinkState;
  trader: { name: string; light: boolean };
  appUrl: string;
}

export const DECLINE_REASONS = ["OUT_OF_STOCK", "NOT_MY_CATEGORY", "PRICE_UNKNOWN", "OTHER"] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

/** A failure the page explains in words (never a raw error). */
export class LinkError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "LinkError";
  }
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1").replace(/\/+$/, "");

async function call<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/public/market/r/${encodeURIComponent(token)}${path}`, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new LinkError("NETWORK", 0, "network");
  }
  const body = (await res.json().catch(() => ({}))) as { code?: string; message?: unknown };
  if (!res.ok) {
    const message = Array.isArray(body.message) ? body.message.join(" · ") : typeof body.message === "string" ? body.message : "";
    throw new LinkError(body.code || `HTTP_${res.status}`, res.status, message);
  }
  return body as T;
}

export const fetchLink = (token: string) => call<LinkView>(token, "");
export const sendOffer = (token: string, payload: OfferPayload) => call<{ link: LinkState }>(token, "/offer", { method: "PUT", body: JSON.stringify(payload) });
export const sendDecline = (token: string, reason: DeclineReason, note?: string) =>
  call<{ link: LinkState }>(token, "/decline", { method: "POST", body: JSON.stringify({ reason, ...(note?.trim() ? { note: note.trim() } : {}) }) });

export interface OfferPayload {
  options?: Array<{ label: string; price: number }>;
  lines?: Array<{ line: number; unitPrice: number; note?: string }>;
  deliveryDays?: number;
  note?: string;
}

export interface OfferForm {
  /** Price per line number (single-line request: the one price under line 1); text as typed. */
  prices: Record<number, string>;
  notes: Record<number, string>;
  /** "now" = available now · "days" = needs `days` days. */
  availability: "now" | "days";
  days: string;
  note: string;
}

/** "١٢٠٠" / "1,200" / "1200.5" → 1200.5; null when it is not a positive number. */
export function parsePrice(raw: string): number | null {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٬,\s]/g, "")
    .replace(/٫/g, ".");
  if (!/^\d+(\.\d+)?$/.test(latin)) return null;
  const n = Number(latin);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * The offer body for the API, or the problem to show. A single-line request sends one price
 * (`options`); several lines send the priced ones (`lines`, partial offers are allowed).
 */
export function buildOffer(request: Pick<LinkRequest, "lineCount" | "lines">, f: OfferForm): { ok: true; payload: OfferPayload } | { ok: false; error: "NO_PRICE" | "BAD_PRICE" | "BAD_DAYS" } {
  const payload: OfferPayload = {};
  const filled = request.lines.filter((l) => (f.prices[l.no] ?? "").trim() !== "");
  if (!filled.length) return { ok: false, error: "NO_PRICE" };
  if (request.lineCount <= 1) {
    const price = parsePrice(f.prices[filled[0].no]);
    if (price == null) return { ok: false, error: "BAD_PRICE" };
    payload.options = [{ label: "", price }];
  } else {
    const lines: NonNullable<OfferPayload["lines"]> = [];
    for (const l of filled) {
      const unitPrice = parsePrice(f.prices[l.no]);
      if (unitPrice == null) return { ok: false, error: "BAD_PRICE" };
      const note = (f.notes[l.no] ?? "").trim();
      lines.push({ line: l.no, unitPrice, ...(note ? { note } : {}) });
    }
    payload.lines = lines;
  }
  if (f.availability === "days") {
    const d = Number(f.days.replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x))));
    if (!Number.isInteger(d) || d < 1 || d > 365) return { ok: false, error: "BAD_DAYS" };
    payload.deliveryDays = d;
  } else {
    payload.deliveryDays = 0;
  }
  const note = f.note.trim();
  if (note) payload.note = note.slice(0, 2000);
  return { ok: true, payload };
}

/** Form values from an offer already sent (the edit window). */
export function formFromOffer(request: Pick<LinkRequest, "lines" | "lineCount" | "myOffer">): OfferForm {
  const o = request.myOffer;
  const prices: Record<number, string> = {};
  const notes: Record<number, string> = {};
  if (o?.lineItems?.length) {
    for (const it of o.lineItems) {
      prices[it.line] = String(it.unitPrice);
      if (it.note) notes[it.line] = it.note;
    }
  } else if (o?.options?.length && request.lines[0]) {
    prices[request.lines[0].no] = String(o.options[0].price);
  }
  const days = o?.deliveryDays ?? 0;
  return { prices, notes, availability: days > 0 ? "days" : "now", days: days > 0 ? String(days) : "", note: o?.note ?? "" };
}

export const emptyForm = (): OfferForm => ({ prices: {}, notes: {}, availability: "now", days: "", note: "" });
