"use client";

import { currentStoreCurrency } from "@/lib/store/store-currency";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import type { Item } from "@/lib/types";
import { lineNeedsQuote } from "@/lib/quotes/quote-request";
import {
  buyLines,
  cleanDetails,
  isBuyLine,
  isQuoteLine,
  nextMode,
  parseMode,
  type CartLineMode,
  type QuoteLineDetails,
} from "@/lib/quotes/cart-mode";

export interface CartItem {
  item: Item;
  quantity: number;
  selectedSupplierId?: string; // Track which supplier listing was selected
  price: number; // Store the price at time of adding to cart
  /**
   * v11 quote cart: BUY → section A (checkout), QUOTE → section B (one batch
   * quote request). Absent on carts saved before v11: read as BUY. A line with
   * no price is always QUOTE (lib/quotes/cart-mode).
   */
  mode?: CartLineMode;
  /** Section B only: condition, note and extra photos the customer added. */
  quote?: QuoteLineDetails;
}

/** Live stock for one cart line, refreshed from the server (never persisted). */
export interface CartItemStock {
  /** Units the platform can actually ship right now. */
  available: number;
  /** False once a product is deleted or de-listed under a live cart. */
  exists: boolean;
}

/** A line whose unit price moved since it was added (e.g. supplier repriced). */
export interface CartPriceChange {
  from: number;
  to: number;
}

/** A cart line the current stock cannot cover, with the quantity that would. */
export interface CartStockIssue {
  itemId: string;
  requested: number;
  available: number;
  exists: boolean;
}

interface CartState {
  items: CartItem[];
  error: string | null;
  /** itemId → live stock. Empty until checkAvailability() has run. */
  stock: Record<string, CartItemStock>;
  stockChecked: boolean;
  checkingStock: boolean;
  /**
   * itemId → price movement found by the last checks (never persisted). The
   * cart's prices are already updated; this is only so the customer is told.
   */
  priceChanges: Record<string, CartPriceChange>;
  /** The customer has seen the new prices — hide the notice. */
  dismissPriceChanges: () => void;
  addItem: (
    item: Item,
    quantity?: number,
    supplierId?: string,
    price?: number,
    mode?: CartLineMode
  ) => boolean | string;
  removeItem: (itemId: string) => void;
  /** Move a line between A and B; a quote-only line stays in B. */
  setLineMode: (itemId: string, mode: CartLineMode) => void;
  /** Section B: edit a line's condition / note / extra photos. */
  updateQuoteDetails: (itemId: string, patch: QuoteLineDetails) => void;
  /** Drop several lines at once (after the batch request succeeds). */
  removeLines: (itemIds: string[]) => void;
  /** After an order: drop section A, keep the quote lines. */
  clearBuyLines: () => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  /** Section A total only: quote lines have no price to charge. */
  getTotal: () => number;
  getItemCount: () => number;
  validateSingleTrader: () => boolean;
  setError: (message: string | null) => void;
  /**
   * Refresh live stock and price for every line. Prices are snapshotted at add
   * time, so a line repriced since then is updated in place and recorded in
   * `priceChanges` — the cart must never show a total the order won't charge. Returns the lines that can no longer be
   * fulfilled, so callers can block checkout before the order is rejected.
   * A network failure resolves to [] — an unreachable stock check must never
   * be the reason a customer cannot buy.
   */
  checkAvailability: () => Promise<CartStockIssue[]>;
  /** Lines the last check found short, derived against current quantities. */
  getStockIssues: () => CartStockIssue[];
  /** Drop what is gone, clamp what is short — one tap to make the cart valid. */
  resolveStockIssues: () => void;
  /** Record shortfalls reported by the server when an order is rejected. */
  applyServerShortfalls: (
    shortfalls: Array<{ itemId: string; available: number }>
  ) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      error: null,
      stock: {},
      stockChecked: false,
      checkingStock: false,
      priceChanges: {},

      dismissPriceChanges: () => set({ priceChanges: {} }),

      addItem: (item, quantity = 1, supplierId, price, mode) => {
        const { items } = get();
        const finalPrice = price || item.finalPrice || 0;
        // Unpriced → always QUOTE; otherwise what the caller asked, BUY by default.
        const lineMode = nextMode({ price: finalPrice }, parseMode(mode) ?? "BUY");
        trackEvent(CONVERSION_EVENTS.addToCart, {
          currency: currentStoreCurrency(),
          value: finalPrice ? finalPrice * quantity : undefined,
          items: [toGaItem(item, quantity, finalPrice)],
        });

        const existing = items.find((cartItem) => cartItem.item.id === item.id);
        if (existing) {
          set({
            items: items.map((cartItem) =>
              cartItem.item.id === item.id
                ? { ...cartItem, quantity: cartItem.quantity + quantity }
                : cartItem
            ),
            error: null,
          });
        } else {
          set({
            items: [
              ...items,
              {
                item,
                quantity,
                selectedSupplierId: supplierId,
                price: finalPrice,
                mode: lineMode,
              },
            ],
            error: null,
          });
        }
        return true;
      },

      removeItem: (itemId) => {
        const priceChanges = { ...get().priceChanges };
        delete priceChanges[itemId];
        set({
          items: get().items.filter((cartItem) => cartItem.item.id !== itemId),
          priceChanges,
        });
      },

      setLineMode: (itemId, mode) =>
        set({
          items: get().items.map((ci) =>
            ci.item.id === itemId ? { ...ci, mode: nextMode(ci, mode) } : ci
          ),
        }),

      updateQuoteDetails: (itemId, patch) =>
        set({
          items: get().items.map((ci) =>
            ci.item.id === itemId
              ? { ...ci, quote: cleanDetails({ ...ci.quote, ...patch }) }
              : ci
          ),
        }),

      removeLines: (itemIds) => {
        const drop = new Set(itemIds);
        const priceChanges = { ...get().priceChanges };
        itemIds.forEach((id) => delete priceChanges[id]);
        set({
          items: get().items.filter((ci) => !drop.has(ci.item.id)),
          priceChanges,
        });
      },

      clearBuyLines: () => {
        const keep = get().items.filter(isQuoteLine);
        if (keep.length === 0) {
          get().clearCart();
          return;
        }
        set({ items: keep, error: null, priceChanges: {} });
      },

      updateQuantity: (itemId, quantity) => {
        // Prevent quantity from being less than 1 (don't auto-remove)
        if (quantity <= 0 || isNaN(quantity)) {
          // Set to minimum of 1 instead of removing
          quantity = 1;
        }
        set({
          items: get().items.map((cartItem) =>
            cartItem.item.id === itemId ? { ...cartItem, quantity } : cartItem
          ),
        });
      },

      clearCart: () =>
        set({
          items: [],
          error: null,
          stock: {},
          stockChecked: false,
          priceChanges: {},
        }),

      getTotal: () =>
        buyLines<CartItem>(get().items).reduce(
          (total, cartItem) => total + cartItem.price * cartItem.quantity,
          0
        ),

      getItemCount: () =>
        get().items.reduce((count, cartItem) => count + cartItem.quantity, 0),

      validateSingleTrader: () => {
        try {
          const items = get().items.filter(isBuyLine);
          if (!items || items.length === 0) return true;
          if (items.length === 1) return true;

          const supplierIds = items.map((ci) => ci.selectedSupplierId ?? null);
          const hasNull = supplierIds.some((id) => !id);
          const hasNonNull = supplierIds.some((id) => !!id);

          if (hasNonNull && hasNull) {
            set({
              error: "Please select a supplier for all items before checkout",
            });
            return false;
          }

          const nonNullIds = supplierIds.filter(Boolean) as string[];
          const distinct = Array.from(new Set(nonNullIds));
          if (distinct.length > 1) {
            set({
              error: "All items must be from a single supplier to checkout",
            });
            return false;
          }

          set({ error: null });
          return true;
        } catch (err) {
          console.error("Error in validateSingleTrader:", err);
          set({ error: "Error validating cart" });
          return false;
        }
      },

      checkAvailability: async () => {
        const { items } = get();
        if (items.length === 0) {
          set({ stock: {}, stockChecked: true, checkingStock: false });
          return [];
        }

        set({ checkingStock: true });
        try {
          const res = await apiClient.checkCartAvailability(
            items.map((ci) => ({
              itemId: ci.item.id,
              quantity: ci.quantity,
            }))
          );
          const stock: Record<string, CartItemStock> = {};
          const livePrice = new Map<string, number>();
          // Verified pro price per line (server-authoritative): set when the
          // live price is a pro price, null when it is not (clears a stale badge).
          const livePro = new Map<string, Pick<Item, "regularPrice" | "proDiscountType"> | null>();
          for (const line of res.items || []) {
            stock[line.itemId] = {
              available: line.available,
              exists: line.exists,
            };
            if (typeof line.price === "number" && line.price > 0) {
              livePrice.set(line.itemId, line.price);
              livePro.set(
                line.itemId,
                line.proDiscountType && typeof line.regularPrice === "number" && line.regularPrice > line.price
                  ? { regularPrice: line.regularPrice, proDiscountType: line.proDiscountType }
                  : null,
              );
            }
          }

          // Re-read the cart: it may have been edited while the request ran.
          const priceChanges = { ...get().priceChanges };
          const nextItems = get().items.map((ci) => {
            const live = livePrice.get(ci.item.id);
            if (live === undefined) return ci;
            const pro = livePro.get(ci.item.id) ?? null;
            const samePro =
              pro?.regularPrice === ci.item.regularPrice &&
              pro?.proDiscountType === ci.item.proDiscountType;
            if (live === ci.price && samePro) return ci;
            if (live !== ci.price) {
              // Keep the price the customer originally saw across repeat changes.
              const from = priceChanges[ci.item.id]?.from ?? ci.price;
              // Signing in as a verified pro turns the regular price into the
              // pro price: the badge explains it, it is not a change to flag.
              if (from === live || (pro && from === pro.regularPrice)) delete priceChanges[ci.item.id];
              else priceChanges[ci.item.id] = { from, to: live };
            }
            return {
              ...ci,
              price: live,
              item: {
                ...ci.item,
                finalPrice: live,
                regularPrice: pro?.regularPrice,
                proDiscountType: pro?.proDiscountType,
              },
            };
          });

          set({
            items: nextItems,
            priceChanges,
            stock,
            stockChecked: true,
            checkingStock: false,
          });
          return get().getStockIssues();
        } catch {
          // Stock service unreachable: leave the cart usable and let the order
          // endpoint be the authority. Nothing is marked unavailable on a
          // failed lookup, so a blip cannot strand a customer at the cart.
          set({ checkingStock: false });
          return [];
        }
      },

      getStockIssues: () => {
        const { items, stock } = get();
        const issues: CartStockIssue[] = [];
        for (const ci of items) {
          const known = stock[ci.item.id];
          if (!known) continue; // never checked — not an issue we can claim
          // An unpriced line is sourced by the Montra team on a quote, not
          // from stock: only a product gone from the catalogue is an issue.
          if ((lineNeedsQuote(ci) || isQuoteLine(ci)) && known.exists) continue;
          if (known.exists && known.available >= ci.quantity) continue;
          issues.push({
            itemId: ci.item.id,
            requested: ci.quantity,
            available: known.exists ? known.available : 0,
            exists: known.exists,
          });
        }
        return issues;
      },

      resolveStockIssues: () => {
        const { items, stock } = get();
        const next: CartItem[] = [];
        for (const ci of items) {
          const known = stock[ci.item.id];
          if (!known || ((lineNeedsQuote(ci) || isQuoteLine(ci)) && known.exists)) {
            next.push(ci);
            continue;
          }
          // Gone or sold out → drop it. Partially available → keep what ships.
          if (!known.exists || known.available <= 0) continue;
          next.push(
            known.available < ci.quantity
              ? { ...ci, quantity: known.available }
              : ci
          );
        }
        set({ items: next, error: null });
      },

      applyServerShortfalls: (shortfalls) => {
        if (!shortfalls?.length) return;
        const stock = { ...get().stock };
        for (const s of shortfalls) {
          stock[s.itemId] = {
            available: Math.max(0, s.available ?? 0),
            exists: true,
          };
        }
        set({ stock, stockChecked: true });
      },

      setError: (message) => set({ error: message }),
    }),
    {
      name: "cart-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);
