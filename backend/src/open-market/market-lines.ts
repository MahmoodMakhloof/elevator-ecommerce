/**
 * Multi-line quote requests (طلب عرض سعر بعدة بنود): a request holds 1..30
 * lines (parts or services); a trader prices any subset of them and gives a
 * total. Pure rules, with specs in market-lines.spec.ts.
 *
 * Compatibility: requests posted before lines existed have `lines = null`.
 * They are read through `requestLines()` as one line built from title,
 * quantity, brand and category (read-time adapter, no backfill: old app
 * versions keep posting single-part requests during the rollout and they are
 * read the same way).
 *
 * Offers: a request with one line may still be answered with `options`
 * (several prices for the same part, e.g. Italian / Chinese); a request with
 * more lines needs per-line prices (`lines`) plus a total. For a line offer
 * `options` is stored as one option holding the total, so older apps still
 * show a price, and `minPrice` holds the total (sorting, price history).
 */

import { maskText } from './contact-mask';

export const MAX_LINES = 30;
export const MAX_LINE_IMAGES = 3;
/** Union of the request and line categories used for matching. */
export const MAX_REQUEST_CATEGORIES = 10;

export type LineKind = 'PART' | 'SERVICE';

export interface LineInput {
  kind?: LineKind;
  name: string;
  quantity?: number;
  unit?: string | null;
  brand?: string | null;
  partNumber?: string | null;
  notes?: string | null;
  images?: string[] | null;
  categoryId?: string | null;
}

export interface RequestLine {
  /** 1-based position; offers refer to lines by it. */
  no: number;
  kind: LineKind;
  name: string;
  quantity: number;
  unit: string | null;
  brand: string | null;
  partNumber: string | null;
  notes: string | null;
  images: string[];
  categoryId: string | null;
}

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.trim().slice(0, max);
  return s ? s : null;
};

const qty = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100_000) : 1;
};

/** Trims every field, drops lines without a name, numbers them 1..n (at most MAX_LINES). */
export function cleanLines(raw: LineInput[] | null | undefined): RequestLine[] {
  return (raw ?? [])
    .map((l) => ({
      kind: (l?.kind === 'SERVICE' ? 'SERVICE' : 'PART') as LineKind,
      name: str(l?.name, 200) ?? '',
      quantity: qty(l?.quantity),
      unit: str(l?.unit, 20),
      brand: str(l?.brand, 100),
      partNumber: str(l?.partNumber, 80),
      notes: str(l?.notes, 1000),
      images: (Array.isArray(l?.images) ? l!.images! : []).filter((u) => typeof u === 'string' && !!u).slice(0, MAX_LINE_IMAGES),
      categoryId: str(l?.categoryId, 64),
    }))
    .filter((l) => l.name)
    .slice(0, MAX_LINES)
    .map((l, i) => ({ no: i + 1, ...l }));
}

/** What a stored request row needs for the adapter. */
export interface LineSource {
  lines?: unknown;
  title: string;
  quantity?: number | null;
  brand?: string | null;
  categoryId?: string | null;
}

/**
 * The lines of a request. Rows from before multi-line requests (lines null)
 * read as a single PART line: name = title, the request's quantity, brand and
 * category. The general photos stay on the request.
 */
export function requestLines(r: LineSource): RequestLine[] {
  if (Array.isArray(r.lines) && r.lines.length) {
    const lines = cleanLines(r.lines as LineInput[]);
    if (lines.length) return lines;
  }
  return [
    {
      no: 1,
      kind: 'PART',
      name: r.title,
      quantity: qty(r.quantity ?? 1),
      unit: null,
      brand: r.brand ?? null,
      partNumber: null,
      notes: null,
      images: [],
      categoryId: r.categoryId ?? null,
    },
  ];
}

/** Title when the customer gave none: the first line's name. */
export function autoTitle(lines: RequestLine[]): string {
  return (lines[0]?.name ?? '').slice(0, 200);
}

/**
 * Neutral MSA title for a request posted with only a photo and/or a voice note
 * (no title, no lines). Stored as data, so it is Arabic for every reader, like
 * a title the customer typed. '' when there is no media (the caller then asks
 * for a title). docs/API_V2.md «Part request title».
 */
export const MEDIA_TITLES = {
  photos: 'طلب قطعة غيار (مرفق صور)',
  voice: 'طلب قطعة غيار (رسالة صوتية)',
  both: 'طلب قطعة غيار (صور ورسالة صوتية)',
} as const;

export function mediaTitle(hasPhotos: boolean, hasVoice: boolean): string {
  if (hasPhotos && hasVoice) return MEDIA_TITLES.both;
  if (hasPhotos) return MEDIA_TITLES.photos;
  if (hasVoice) return MEDIA_TITLES.voice;
  return '';
}

/** Every photo URL of the lines (for the media allow-list). */
export function lineImages(lines: RequestLine[]): string[] {
  return lines.flatMap((l) => l.images);
}

/** The request category plus every line category, without repeats, at most MAX_REQUEST_CATEGORIES. */
export function unionCategoryIds(categoryId: string | null | undefined, lines: Array<{ categoryId?: string | null }>): string[] {
  const all = [categoryId, ...lines.map((l) => l.categoryId)].filter((c): c is string => typeof c === 'string' && !!c);
  return [...new Set(all)].slice(0, MAX_REQUEST_CATEGORIES);
}

/**
 * On edit, matching stays as it was (category and country decide who was
 * notified): a line category outside the request's current set is dropped.
 */
export function keepKnownCategories(lines: RequestLine[], known: string[]): RequestLine[] {
  const set = new Set(known);
  return lines.map((l) => (l.categoryId && !set.has(l.categoryId) ? { ...l, categoryId: null } : l));
}

/** A line as a trader sees it: contact details in the free text masked. */
export function maskLine(l: RequestLine, placeholder: string): RequestLine {
  return {
    ...l,
    name: maskText(l.name, placeholder) ?? '',
    unit: maskText(l.unit, placeholder),
    brand: maskText(l.brand, placeholder),
    partNumber: maskText(l.partNumber, placeholder),
    notes: maskText(l.notes, placeholder),
  };
}

// ── offers ──────────────────────────────────────────────────────────────────

export interface OfferLineInput {
  line: number;
  unitPrice: number;
  /** The trader offers an alternative (another brand/model) rather than the exact item. */
  alternative?: boolean;
  note?: string | null;
  leadTimeDays?: number | null;
}

export interface OfferLine {
  line: number;
  unitPrice: number;
  quantity: number;
  /** unitPrice × the request line's quantity, in the currency's minor units. */
  subtotal: number;
  alternative: boolean;
  note: string | null;
  leadTimeDays: number | null;
}

export type LineError = 'NO_PRICES' | 'UNKNOWN_LINE' | 'DUPLICATE_LINE' | 'BAD_PRICE';
export type TotalError = 'BAD_TOTAL' | 'TOTAL_ABOVE_SUM';
export type ModeError = 'LINES_REQUIRED' | 'ONE_PRICING_MODE' | 'NO_PRICES';

const round = (n: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};

/**
 * How a trader prices a request: `options` (several prices for the one part)
 * only on single-line requests; `lines` on any request; never both.
 */
export function pricingMode(lineCount: number, hasOptions: boolean, hasLines: boolean): { ok: true; mode: 'OPTIONS' | 'LINES' } | { ok: false; code: ModeError } {
  if (hasOptions && hasLines) return { ok: false, code: 'ONE_PRICING_MODE' };
  if (hasLines) return { ok: true, mode: 'LINES' };
  if (lineCount > 1) return { ok: false, code: 'LINES_REQUIRED' };
  if (hasOptions) return { ok: true, mode: 'OPTIONS' };
  return { ok: false, code: 'NO_PRICES' };
}

/**
 * Checks and rounds the per-line prices of an offer against the request's
 * lines: every line number must exist and appear once; prices > 0 after
 * rounding to the currency. Any subset of lines may be priced (partial offer).
 */
export function cleanOfferLines(
  raw: OfferLineInput[] | null | undefined,
  lines: RequestLine[],
  currencyDecimals = 2,
): { ok: true; items: OfferLine[] } | { ok: false; code: LineError; line?: number } {
  const list = raw ?? [];
  if (!list.length) return { ok: false, code: 'NO_PRICES' };
  const byNo = new Map(lines.map((l) => [l.no, l]));
  const seen = new Set<number>();
  const items: OfferLine[] = [];
  for (const r of list) {
    const no = Number(r?.line);
    const reqLine = byNo.get(no);
    if (!reqLine) return { ok: false, code: 'UNKNOWN_LINE', line: no };
    if (seen.has(no)) return { ok: false, code: 'DUPLICATE_LINE', line: no };
    seen.add(no);
    const unitPrice = round(Number(r.unitPrice), currencyDecimals);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return { ok: false, code: 'BAD_PRICE', line: no };
    const lead = r.leadTimeDays == null ? null : Math.floor(Number(r.leadTimeDays));
    items.push({
      line: no,
      unitPrice,
      quantity: reqLine.quantity,
      subtotal: round(unitPrice * reqLine.quantity, currencyDecimals),
      alternative: r.alternative === true,
      note: str(r.note, 300),
      leadTimeDays: lead != null && Number.isFinite(lead) && lead >= 0 ? Math.min(lead, 365) : null,
    });
  }
  items.sort((a, b) => a.line - b.line);
  return { ok: true, items };
}

/**
 * The offer total. By default the sum of the priced lines' subtotals; the
 * trader may enter a lower total (bundle discount), never a higher one
 * (delivery or extras go in the note), and never zero.
 */
export function offerTotal(
  items: OfferLine[],
  requested: number | null | undefined,
  currencyDecimals = 2,
): { ok: true; linesSum: number; total: number; discount: number; edited: boolean } | { ok: false; code: TotalError; linesSum: number } {
  const linesSum = round(items.reduce((s, i) => s + i.subtotal, 0), currencyDecimals);
  if (requested == null) return { ok: true, linesSum, total: linesSum, discount: 0, edited: false };
  const total = round(Number(requested), currencyDecimals);
  if (!Number.isFinite(total) || total <= 0) return { ok: false, code: 'BAD_TOTAL', linesSum };
  if (total > linesSum) return { ok: false, code: 'TOTAL_ABOVE_SUM', linesSum };
  return { ok: true, linesSum, total, discount: round(linesSum - total, currencyDecimals), edited: total !== linesSum };
}

/** Stored offer lines, tolerant of old/odd JSON. */
export function storedOfferLines(v: unknown): OfferLine[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((i) => i && typeof i.line === 'number' && typeof i.unitPrice === 'number') as OfferLine[];
}

/** "covers N of M lines". An options offer (single-line request) covers its one line. */
export function coverage(lineItems: unknown, lineCount: number): { priced: number; of: number; full: boolean } {
  const of = Math.max(1, lineCount || 1);
  const items = storedOfferLines(lineItems);
  const priced = items ? Math.min(new Set(items.map((i) => i.line)).size, of) : 1;
  return { priced, of, full: priced >= of };
}

/** Same per-line prices (line numbers and unit prices)? */
export function sameLinePrices(a: unknown, b: OfferLine[] | null): boolean {
  const x = storedOfferLines(a);
  if (!x && !b) return true;
  if (!x || !b || x.length !== b.length) return false;
  return x.every((i, k) => i.line === b[k].line && Number(i.unitPrice) === Number(b[k].unitPrice));
}

/** Sum of the priced lines' subtotals of a stored offer (for "discount" on read). */
export function linesSumOf(lineItems: unknown, currencyDecimals = 3): number | null {
  const items = storedOfferLines(lineItems);
  if (!items) return null;
  return round(items.reduce((s, i) => s + Number(i.subtotal || 0), 0), currencyDecimals);
}

/** Offer lines as the customer sees them before contact: notes masked. */
export function maskOfferLines(lineItems: unknown, placeholder: string): { items: OfferLine[] | null; masked: boolean } {
  const items = storedOfferLines(lineItems);
  if (!items) return { items: null, masked: false };
  let masked = false;
  const out = items.map((i) => {
    const note = maskText(i.note, placeholder);
    if (note !== (i.note ?? null)) masked = true;
    return { ...i, note };
  });
  return { items: out, masked };
}
