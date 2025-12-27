"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Item } from "@/lib/types";

export interface CartItem {
  item: Item;
  quantity: number;
  selectedSupplierId?: string; // Track which supplier listing was selected
  price: number; // Store the price at time of adding to cart
}

interface CartState {
  items: CartItem[];
  error: string | null;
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
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      error: null,

      addItem: (item, quantity = 1, supplierId, price) => {
        const { items } = get();
        const finalPrice = price || item.finalPrice || 0;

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

      clearCart: () => set({ items: [], error: null }),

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

      setError: (message) => set({ error: message }),
    }),
    {
      name: "cart-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);
