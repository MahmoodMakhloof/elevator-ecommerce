/**
 * Text matching shared by the no-response rescue (catalog items and used
 * listings similar to a request), the store link («القطعة دي موجودة في المتجر»),
 * «أقبل قطع مستعملة» and price intelligence. Pure, Arabic-aware, no I/O
 * (spec: market-match.spec.ts).
 */
import { isQuietHours, type QuietWindow } from '../common/quiet-hours';

const DIACRITICS = /[ً-ٰٟـ]/g;
const STOP = new Set([
  'في', 'من', 'على', 'الى', 'إلى', 'عن', 'مع', 'او', 'أو', 'و', 'ال', 'لل', 'قطعه', 'قطعة', 'مطلوب', 'عايز', 'محتاج', 'اريد', 'أريد',
  'for', 'the', 'a', 'an', 'of', 'and', 'or', 'with', 'to', 'need', 'part',
]);

/** Lower-case, no diacritics/tatweel, unified alef/ya/ta marbuta, Arabic-Indic digits → Western, single spaces. */
export function normalizeText(s: string | null | undefined): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Meaningful tokens (≥ 2 chars, no stop words); a leading «ال» is dropped from Arabic words. */
export function tokens(s: string | null | undefined): string[] {
  const out: string[] = [];
  for (let w of normalizeText(s).split(' ')) {
    if (/^ال\p{L}{2,}/u.test(w)) w = w.slice(2);
    if (w.length < 2 || STOP.has(w)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** A part name as a grouping key for price intelligence: its tokens in order, max 6. */
export function partKey(name: string | null | undefined): string {
  return tokens(name).slice(0, 6).join(' ');
}

/** Share of the query tokens found in the text (0..1); a token matches when one contains the other (≥ 3 chars). */
export function matchScore(query: string | string[], text: string | null | undefined): number {
  const q = Array.isArray(query) ? query : tokens(query);
  if (!q.length) return 0;
  const t = tokens(text);
  if (!t.length) return 0;
  let hit = 0;
  for (const a of q) {
    if (t.some((b) => a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))))) hit++;
  }
  return hit / q.length;
}

/** Search phrases for a request: each line name (PART lines first), then the title; unique, ≤ `max`. */
export function searchPhrases(title: string, lines: Array<{ kind?: string; name: string }>, max = 3): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const parts = [...lines.filter((l) => l.kind !== 'SERVICE'), ...lines.filter((l) => l.kind === 'SERVICE')].map((l) => l.name);
  for (const raw of [...parts, title]) {
    const p = String(raw ?? '').trim().slice(0, 80);
    const key = normalizeText(p);
    if (!p || !key || seen.has(key) || tokens(p).length === 0) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/** Keeps candidates scoring ≥ `min` against any phrase, best first, at most `limit`. */
export function bestMatches<T>(phrases: string[], candidates: T[], textOf: (c: T) => string, min = 0.5, limit = 5): Array<T & { score: number }> {
  const qs = phrases.map((p) => tokens(p)).filter((q) => q.length);
  const scored: Array<T & { score: number }> = [];
  for (const c of candidates) {
    const text = textOf(c);
    const score = Math.max(0, ...qs.map((q) => matchScore(q, text)));
    if (score >= min) scored.push({ ...c, score: Math.round(score * 100) / 100 });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ── no-response rescue ──────────────────────────────────────────────────────

const STEP_MS = 5 * 60_000;
const MAX_SPAN_MS = 14 * 86_400_000;

/** Milliseconds between `from` and `to` that fall outside the quiet-hours `window` in `timezone` (5-min resolution). */
export function awakeMsBetween(from: Date, to: Date, timezone: string | null | undefined, window: QuietWindow): number {
  const start = from.getTime();
  const end = Math.min(to.getTime(), start + MAX_SPAN_MS);
  let awake = 0;
  for (let t = start; t < end; t += STEP_MS) {
    if (!isQuietHours(timezone, new Date(t), window)) awake += Math.min(STEP_MS, end - t);
  }
  return awake;
}

/**
 * The rescue is due when an open, visible request still has no offer after
 * `rescueHours` of daytime in its country (a request posted at 23:00 is not
 * "ignored" at 05:00), and has not been rescued yet.
 */
export function rescueDue(
  r: { status: string; offersCount: number; hiddenAt: Date | null; expiresAt: Date; createdAt: Date; staleAlertedAt: Date | null },
  timezone: string | null | undefined,
  rescueHours: number,
  now: Date,
  window: QuietWindow,
): boolean {
  if (r.status !== 'OPEN' || r.offersCount > 0 || r.hiddenAt || r.staleAlertedAt || r.expiresAt <= now) return false;
  // Cheap pre-check: not even the wall-clock time has passed.
  if (now.getTime() - r.createdAt.getTime() < rescueHours * 3_600_000) return false;
  return awakeMsBetween(r.createdAt, now, timezone, window) >= rescueHours * 3_600_000;
}

// ── price intelligence ──────────────────────────────────────────────────────

export interface PricePoint {
  key: string;
  name: string;
  unitPrice: number;
  currency: string;
  at: Date;
  countryCode: string;
  requestId: string;
  reference: string;
  traderId: string;
  traderName: string | null;
}

export interface OfferForPrices {
  id: string;
  traderId: string;
  traderName?: string | null;
  currency: string;
  createdAt: Date;
  options: unknown;
  lineItems: unknown;
  request: { id: string; reference: string; title: string; quantity: number; lines: unknown; countryCode: string };
}

/** Unit-price data points of one offer: one per priced line (line offers) or the cheapest option ÷ quantity (single-part offers). */
export function pricePointsOf(o: OfferForPrices): PricePoint[] {
  const base = {
    currency: o.currency,
    at: o.createdAt,
    countryCode: o.request.countryCode,
    requestId: o.request.id,
    reference: o.request.reference,
    traderId: o.traderId,
    traderName: o.traderName ?? null,
  };
  const lines = Array.isArray(o.request.lines) ? (o.request.lines as Array<{ no: number; name: string }>) : null;
  const items = Array.isArray(o.lineItems) ? (o.lineItems as Array<{ line: number; unitPrice: number; alternative?: string | null }>) : null;
  const out: PricePoint[] = [];
  if (items?.length) {
    for (const it of items) {
      // An alternative is another part: its price says nothing about the requested one.
      if (it.alternative) continue;
      const name = lines?.find((l) => l.no === it.line)?.name ?? (lines ? null : o.request.title);
      const price = Number(it.unitPrice);
      if (!name || !(price > 0)) continue;
      const key = partKey(name);
      if (key) out.push({ ...base, key, name, unitPrice: price });
    }
    return out;
  }
  const opts = Array.isArray(o.options) ? (o.options as Array<{ price: number }>) : [];
  const min = Math.min(...opts.map((x) => Number(x.price)).filter((n) => n > 0));
  if (!Number.isFinite(min)) return out;
  const name = lines?.[0]?.name ?? o.request.title;
  const key = partKey(name);
  if (key) out.push({ ...base, key, name, unitPrice: Math.round((min / Math.max(1, o.request.quantity || 1)) * 1000) / 1000 });
  return out;
}

export function medianOfNumbers(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 1000) / 1000;
}

export interface PriceStats {
  key: string;
  name: string;
  currency: string;
  count: number;
  offers: number;
  min: number;
  median: number;
  max: number;
}

/** Groups points by (part key, currency): count, distinct offers, min/median/max; most data first. */
export function priceStats(points: PricePoint[]): PriceStats[] {
  const groups = new Map<string, PricePoint[]>();
  for (const p of points) {
    const g = groups.get(`${p.key}|${p.currency}`) ?? [];
    g.push(p);
    groups.set(`${p.key}|${p.currency}`, g);
  }
  return [...groups.values()]
    .map((g) => {
      const prices = g.map((p) => p.unitPrice);
      // The most common original spelling names the group.
      const names = new Map<string, number>();
      for (const p of g) names.set(p.name, (names.get(p.name) ?? 0) + 1);
      const name = [...names.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return {
        key: g[0].key,
        name,
        currency: g[0].currency,
        count: g.length,
        offers: new Set(g.map((p) => `${p.requestId}:${p.traderId}`)).size,
        min: Math.min(...prices),
        median: medianOfNumbers(prices)!,
        max: Math.max(...prices),
      };
    })
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Points whose part name matches a query (catalog item name or free text). */
export function filterPoints(points: PricePoint[], query: string, min = 0.6): PricePoint[] {
  const q = tokens(query);
  if (!q.length) return points;
  return points.filter((p) => matchScore(q, p.name) >= min);
}

/** Minimum data points before the customer sees «السعر ده قريب من متوسط السوق». */
export const PRICE_HINT_MIN_POINTS = 5;
/** "Near" = within this share of the median. */
export const PRICE_HINT_TOLERANCE = 0.15;

/** The compare-view hint for one unit price, or null when there is too little data or it is not near. */
export function marketHint(unitPrice: number, stats: { median: number; count: number } | null | undefined) {
  if (!stats || stats.count < PRICE_HINT_MIN_POINTS || !(stats.median > 0) || !(unitPrice > 0)) return null;
  const near = Math.abs(unitPrice - stats.median) / stats.median <= PRICE_HINT_TOLERANCE;
  return near ? { near: true as const, median: stats.median, count: stats.count } : null;
}

/** RFC 4180 CSV with a UTF-8 BOM (Excel opens Arabic correctly). */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    // Formula injection guard for spreadsheet apps.
    const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
