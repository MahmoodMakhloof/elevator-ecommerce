"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import type { Item } from "@/lib/types";

export interface CartItem {
  item: Item;
  quantity: number;
  selectedSupplierId?: string; // Track which supplier listing was selected
  price: number; // Store the price at time of adding to cart
}

/** Live stock for one cart line, refreshed from the server (never persisted). */
export interface CartItemStock {
  /** Units the platform can actually ship right now. */
  available: number;
  /** False once a product is deleted or de-listed under a live cart. */
  exists: boolean;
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
  addItem: (
    item: Item,
    quantity?: number,
    supplierId?: string,
    price?: number
  ) => boolean | string;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
  validateSingleTrader: () => boolean;
  setError: (message: string | null) => void;
  /**
   * Refresh live stock for every line. Returns the lines that can no longer be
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

      addItem: (item, quantity = 1, supplierId, price) => {
        const { items } = get();
        const finalPrice = price || item.finalPrice || 0;
        trackEvent(CONVERSION_EVENTS.addToCart, {
          currency: "EGP",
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
              },
            ],
            error: null,
          });
        }
        return true;
      },

      removeItem: (itemId) => {
        set({
          items: get().items.filter((cartItem) => cartItem.item.id !== itemId),
        });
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
        set({ items: [], error: null, stock: {}, stockChecked: false }),

      getTotal: () =>
        get().items.reduce(
          (total, cartItem) => total + cartItem.price * cartItem.quantity,
          0
        ),

      getItemCount: () =>
        get().items.reduce((count, cartItem) => count + cartItem.quantity, 0),

      validateSingleTrader: () => {
        try {
          const items = get().items;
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
          for (const line of res.items || []) {
            stock[line.itemId] = {
              available: line.available,
              exists: line.exists,
            };
          }
          set({ stock, stockChecked: true, checkingStock: false });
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
          if (!known) {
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
