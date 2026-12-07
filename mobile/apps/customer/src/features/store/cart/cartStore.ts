/**
 * OWNER: agent "customer-store".
 * The store cart lives on the device, like the web's localStorage cart: the
 * backend has no cart endpoints, so guests can fill a cart and only sign in
 * at checkout — no merge step is needed because nothing is server-side.
 *
 * Persistence: core storage is SecureStore (no AsyncStorage dependency), whose
 * values should stay under ~2 KB. So each line is its own small key and an
 * index key holds only the ids; MAX_CART_LINES keeps the index under the limit
 * (and matches the 50-line cap of POST /client/items/availability).
 *
 * Prices are snapshotted at add time; `checkAvailability()` refreshes live
 * stock + price so the cart never shows a total the order endpoint won't charge.
 *
 * v11 quote cart (owner decisions 2026-12-07): every line has a mode.
 *  - BUY   → section A «اشترِ من مونترا», checked out as an order;
 *  - QUOTE → section B «اطلب عروض أسعار», sent as ONE batch quote request.
 * A quote-only item (no online price) is always QUOTE; a priced line may be
 * moved to QUOTE and back. Carts saved before v11 have no mode: read as BUY
 * (an unpriced old line still reads as QUOTE, through `lineMode`).
 */

import { create } from 'zustand';
import { getItem, getJson, setItem, setJson, storeApi } from '@montra/core';

export const MAX_CART_LINES = 40;
/** Backend MAX_ORDER_LINE_QUANTITY. */
export const MAX_LINE_QUANTITY = 10000;
const MAX_NOTES = 500;

const INDEX_KEY = 'montra.cart.index';
const NOTES_KEY = 'montra.cart.notes';
const lineKey = (id: string) => `montra.cart.line.${id.replace(/[^A-Za-z0-9_-]/g, '')}`;

export type CartMode = 'BUY' | 'QUOTE';

export interface CartLine {
  itemId: string;
  /** v11: absent on carts saved before v11 → BUY (see lineMode). */
  mode?: CartMode;
  slug?: string | null;
  name: string;
  nameAr?: string | null;
  image?: string | null;
  /** Unit price at add time, refreshed by checkAvailability. 0 = unpriced (quote). */
  price: number;
  quantity: number;
  /**
   * Verified pro price (backend pro-discount.ts): set when `price` is the pro
   * price, from the item at add time and then from every availability check
   * (the server is authoritative: a check without it clears it).
   */
  regularPrice?: number;
  proDiscountType?: 'TECHNICIAN' | 'COMPANY';
}

export interface LineStock {
  available: number;
  exists: boolean;
}

export interface StockIssue {
  itemId: string;
  requested: number;
  available: number;
  exists: boolean;
}

export type AddResult = 'added' | 'full';

interface CartState {
  hydrated: boolean;
  lines: CartLine[];
  notes: string;
  /** itemId → live stock from the last check (never persisted). */
  stock: Record<string, LineStock>;
  checking: boolean;
  /** itemId → price movement the customer has not acknowledged. */
  priceChanges: Record<string, { from: number; to: number }>;
  hydrate: () => Promise<void>;
  /** `mode` defaults to the line's current mode (BUY for a new priced line); unpriced is always QUOTE. */
  add: (item: storeApi.StoreItem, quantity: number, mode?: CartMode) => AddResult;
  setQuantity: (itemId: string, quantity: number) => void;
  /** Move a priced line between «اشترِ من مونترا» and «اطلب عروض أسعار» (unpriced lines stay QUOTE). */
  setMode: (itemId: string, mode: CartMode) => void;
  remove: (itemId: string) => void;
  /** Drop several lines at once (after a batch quote request was sent). */
  removeMany: (itemIds: string[]) => void;
  clear: () => void;
  /** After an order: drop the bought (BUY) lines and the order notes; quote lines stay. */
  clearBought: () => void;
  setNotes: (notes: string) => void;
  dismissPriceChanges: () => void;
  /** Refresh stock + prices; returns lines that can no longer be fulfilled. Never throws. */
  checkAvailability: () => Promise<StockIssue[]>;
  stockIssues: () => StockIssue[];
  /** Drop what is gone, clamp what is short. */
  resolveStockIssues: () => void;
  applyServerShortfalls: (list: Array<{ itemId: string; available: number }>) => void;
}

/** An unpriced line cannot be bought directly: it can only be sent for quotes. */
export const lineNeedsQuote = (line: Pick<CartLine, 'price'>) => !(line.price > 0);
/** The line's section: unpriced → QUOTE always; otherwise its saved mode, BUY when none (pre-v11 carts). */
export const lineMode = (line: Pick<CartLine, 'price' | 'mode'>): CartMode => (lineNeedsQuote(line) || line.mode === 'QUOTE' ? 'QUOTE' : 'BUY');
export const isBuyLine = (line: Pick<CartLine, 'price' | 'mode'>) => lineMode(line) === 'BUY';
export const isQuoteLine = (line: Pick<CartLine, 'price' | 'mode'>) => lineMode(line) === 'QUOTE';
/** Section A «اشترِ من مونترا»: the only lines checkout takes. */
export const buyLines = (lines: CartLine[]) => lines.filter(isBuyLine);
/** Section B «اطلب عروض أسعار»: sent as one batch quote request. */
export const quoteLines = (lines: CartLine[]) => lines.filter(isQuoteLine);
/** True when the cart holds anything for the quote request. */
export const cartNeedsQuote = (lines: CartLine[]) => lines.some(isQuoteLine);
/** Σ price × quantity of the BUY lines (quote lines have no price to pay). */
export const cartSubtotal = (lines: CartLine[]) => buyLines(lines).reduce((sum, l) => sum + l.price * l.quantity, 0);
/** The line's pro price info, only when it really is below the regular price. */
export function linePro(line: Pick<CartLine, 'price' | 'regularPrice' | 'proDiscountType'>): { regularPrice: number; type: 'TECHNICIAN' | 'COMPANY' } | null {
  if (!line.proDiscountType || typeof line.regularPrice !== 'number') return null;
  if (!(line.price > 0) || !(line.regularPrice > line.price)) return null;
  return { regularPrice: line.regularPrice, type: line.proDiscountType };
}
/** Σ (regular − pro price) × quantity: the «وفّرت X» line in the totals. */
export const cartProSavings = (lines: CartLine[]) =>
  buyLines(lines).reduce((sum, l) => {
    const pro = linePro(l);
    return pro ? sum + (pro.regularPrice - l.price) * l.quantity : sum;
  }, 0);
/** The pro type the savings were made with (one account, so one type). */
export const cartProType = (lines: CartLine[]) => buyLines(lines).map(linePro).find((p) => p)?.type ?? null;
export const cartCount = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.quantity, 0);

/**
 * Lines the last check found short. A pure function (not a store selector)
 * so screens can derive it from `lines` + `stock` without returning a fresh
 * array from a zustand selector, which would re-render forever.
 */
export function computeStockIssues(lines: CartLine[], stock: Record<string, LineStock>): StockIssue[] {
  const issues: StockIssue[] = [];
  for (const l of lines) {
    const known = stock[l.itemId];
    if (!known) continue;
    // Quote lines are answered by traders, not from stock, and never block checkout.
    if (isQuoteLine(l)) continue;
    if (known.exists && known.available >= l.quantity) continue;
    issues.push({ itemId: l.itemId, requested: l.quantity, available: known.exists ? known.available : 0, exists: known.exists });
  }
  return issues;
}

function clampQty(q: number): number {
  if (!Number.isFinite(q)) return 1;
  return Math.min(MAX_LINE_QUANTITY, Math.max(1, Math.round(q)));
}

/** Stored mode → a valid one (anything else, or none, is BUY). */
export function normalizeMode(mode: unknown): CartMode {
  return mode === 'QUOTE' ? 'QUOTE' : 'BUY';
}

function snapshot(item: storeApi.StoreItem, quantity: number, previous?: CartLine, mode?: CartMode): CartLine {
  const price = Number(item.finalPrice) || 0;
  return {
    itemId: item.id,
    mode: !(price > 0) ? 'QUOTE' : mode ?? (previous ? normalizeMode(previous.mode) : 'BUY'),
    slug: item.slug ?? null,
    // Trimmed so one line stays well under the SecureStore value limit.
    name: (item.name || '').slice(0, 160),
    nameAr: item.nameAr ? item.nameAr.slice(0, 160) : null,
    image: item.images?.[0] ?? null,
    price: Number(item.finalPrice) || 0,
    quantity: clampQty((previous?.quantity ?? 0) + quantity),
    ...(item.proDiscountType && typeof item.regularPrice === 'number' && item.regularPrice > (Number(item.finalPrice) || 0)
      ? { regularPrice: item.regularPrice, proDiscountType: item.proDiscountType }
      : {}),
  };
}

// ── persistence (best effort: a failed write keeps the in-memory cart) ──
function persistIndex(lines: CartLine[]): void {
  void setJson(INDEX_KEY, lines.map((l) => l.itemId));
}
function persistLine(line: CartLine): void {
  void setJson(lineKey(line.itemId), line);
}
function dropLine(itemId: string): void {
  void setItem(lineKey(itemId), null);
}

let hydrating: Promise<void> | null = null;

export const useCart = create<CartState>()((set, get) => ({
  hydrated: false,
  lines: [],
  notes: '',
  stock: {},
  checking: false,
  priceChanges: {},

  hydrate: () => {
    if (hydrating) return hydrating;
    hydrating = (async () => {
      const ids = (await getJson<string[]>(INDEX_KEY)) ?? [];
      const loaded = await Promise.all(ids.slice(0, MAX_CART_LINES).map((id) => getJson<CartLine>(lineKey(id))));
      const lines = loaded
        .filter((l): l is CartLine => !!l && typeof l.itemId === 'string')
        // Pre-v11 lines have no mode: BUY (an unpriced one still reads as QUOTE via lineMode).
        .map((l) => ({ ...l, mode: normalizeMode(l.mode) }));
      const notes = (await getItem(NOTES_KEY)) ?? '';
      // Lines added before hydration finished (fast tap) win over stored ones.
      const current = get().lines;
      const merged = [...current, ...lines.filter((l) => !current.some((c) => c.itemId === l.itemId))];
      set({ lines: merged, notes: get().notes || notes, hydrated: true });
    })();
    return hydrating;
  },

  add: (item, quantity, mode) => {
    const { lines } = get();
    const existing = lines.find((l) => l.itemId === item.id);
    if (!existing && lines.length >= MAX_CART_LINES) return 'full';
    const line = snapshot(item, quantity, existing, mode);
    const next = existing ? lines.map((l) => (l.itemId === item.id ? line : l)) : [...lines, line];
    set({ lines: next });
    persistLine(line);
    if (!existing) persistIndex(next);
    return 'added';
  },

  setQuantity: (itemId, quantity) => {
    const next = get().lines.map((l) => (l.itemId === itemId ? { ...l, quantity: clampQty(quantity) } : l));
    set({ lines: next });
    const line = next.find((l) => l.itemId === itemId);
    if (line) persistLine(line);
  },

  setMode: (itemId, mode) => {
    let changed: CartLine | null = null;
    const next = get().lines.map((l) => {
      if (l.itemId !== itemId) return l;
      // Quote-only lines cannot move to «اشترِ من مونترا».
      const target: CartMode = lineNeedsQuote(l) ? 'QUOTE' : mode;
      if (normalizeMode(l.mode) === target) return l;
      changed = { ...l, mode: target };
      return changed;
    });
    if (!changed) return;
    set({ lines: next });
    persistLine(changed);
  },

  removeMany: (itemIds) => {
    if (!itemIds.length) return;
    const drop = new Set(itemIds);
    const next = get().lines.filter((l) => !drop.has(l.itemId));
    const priceChanges = { ...get().priceChanges };
    for (const id of drop) {
      delete priceChanges[id];
      dropLine(id);
    }
    set({ lines: next, priceChanges });
    persistIndex(next);
  },

  clearBought: () => {
    const { lines } = get();
    const keep = quoteLines(lines);
    for (const l of lines) if (!keep.includes(l)) dropLine(l.itemId);
    set({ lines: keep, notes: '', stock: {}, priceChanges: {} });
    persistIndex(keep);
    void setItem(NOTES_KEY, null);
  },

  remove: (itemId) => {
    const next = get().lines.filter((l) => l.itemId !== itemId);
    const priceChanges = { ...get().priceChanges };
    delete priceChanges[itemId];
    set({ lines: next, priceChanges });
    dropLine(itemId);
    persistIndex(next);
  },

  clear: () => {
    for (const l of get().lines) dropLine(l.itemId);
    set({ lines: [], notes: '', stock: {}, priceChanges: {} });
    void setItem(INDEX_KEY, null);
    void setItem(NOTES_KEY, null);
  },

  setNotes: (notes) => {
    const v = notes.slice(0, MAX_NOTES);
    set({ notes: v });
    void setItem(NOTES_KEY, v || null);
  },

  dismissPriceChanges: () => set({ priceChanges: {} }),

  checkAvailability: async () => {
    const { lines } = get();
    if (lines.length === 0) {
      set({ stock: {} });
      return [];
    }
    set({ checking: true });
    try {
      const res = await storeApi.checkAvailability(lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })));
      const stock: Record<string, LineStock> = {};
      const live = new Map<string, number>();
      const livePro = new Map<string, { regularPrice: number; proDiscountType: 'TECHNICIAN' | 'COMPANY' } | null>();
      for (const r of res.items ?? []) {
        stock[r.itemId] = { available: r.available, exists: r.exists };
        if (typeof r.price === 'number' && r.price > 0) {
          live.set(r.itemId, r.price);
          livePro.set(
            r.itemId,
            r.proDiscountType && typeof r.regularPrice === 'number' && r.regularPrice > r.price
              ? { regularPrice: r.regularPrice, proDiscountType: r.proDiscountType }
              : null,
          );
        }
      }
      // Re-read: the cart may have changed while the request ran.
      const priceChanges = { ...get().priceChanges };
      const next = get().lines.map((l) => {
        const price = live.get(l.itemId);
        if (price === undefined) return l;
        const pro = livePro.get(l.itemId) ?? null;
        const samePro = (pro?.regularPrice ?? undefined) === l.regularPrice && (pro?.proDiscountType ?? undefined) === l.proDiscountType;
        if (price === l.price && samePro) return l;
        const updated: CartLine = { ...l, price };
        delete updated.regularPrice;
        delete updated.proDiscountType;
        if (pro) Object.assign(updated, pro);
        // Quote lines are not paid at checkout: a new price there is no change to flag.
        if (price !== l.price && isQuoteLine(l)) delete priceChanges[l.itemId];
        else if (price !== l.price) {
          const from = priceChanges[l.itemId]?.from ?? l.price;
          // Signing in as a verified pro turns the regular price into the pro
          // price: the badge explains that, it is not a price change to flag.
          if (from === price || (pro && from === pro.regularPrice)) delete priceChanges[l.itemId];
          else priceChanges[l.itemId] = { from, to: price };
        }
        persistLine(updated);
        return updated;
      });
      set({ lines: next, stock, priceChanges, checking: false });
      return get().stockIssues();
    } catch {
      // An unreachable stock check must never be why a customer cannot buy:
      // the order endpoint stays the authority.
      set({ checking: false });
      return [];
    }
  },

  stockIssues: () => computeStockIssues(get().lines, get().stock),

  resolveStockIssues: () => {
    const { lines, stock } = get();
    const next: CartLine[] = [];
    for (const l of lines) {
      const known = stock[l.itemId];
      if (!known || isQuoteLine(l)) {
        next.push(l);
        continue;
      }
      if (!known.exists || known.available <= 0) {
        dropLine(l.itemId);
        continue;
      }
      if (known.available < l.quantity) {
        const clamped = { ...l, quantity: known.available };
        persistLine(clamped);
        next.push(clamped);
      } else {
        next.push(l);
      }
    }
    set({ lines: next });
    persistIndex(next);
  },

  applyServerShortfalls: (list) => {
    if (!list.length) return;
    const stock = { ...get().stock };
    for (const s of list) stock[s.itemId] = { available: Math.max(0, s.available ?? 0), exists: true };
    set({ stock });
  },
}));
