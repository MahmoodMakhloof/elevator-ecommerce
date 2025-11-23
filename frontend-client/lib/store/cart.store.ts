"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Product } from "@/lib/types";

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  error: string | null;
  addItem: (product: Product, quantity?: number) => boolean | string;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
  getTraderId: () => string | null;
  validateSingleTrader: () => boolean;
  setError: (message: string | null) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      error: null,

      addItem: (product, quantity = 1) => {
        const { items, validateSingleTrader } = get();
        if (!validateSingleTrader() && product.traderId !== items[0]?.product.traderId) {
          const message =
            "Cart already contains items from another supplier. Please complete or clear it first.";
          set({ error: message });
          return message;
        }

        const existing = items.find((item) => item.product.id === product.id);
        if (existing) {
          set({
            items: items.map((item) =>
              item.product.id === product.id
                ? { ...item, quantity: item.quantity + quantity }
                : item
            ),
            error: null
          });
        } else {
          set({
            items: [...items, { product, quantity }],
            error: null
          });
        }
        return true;
      },

      removeItem: (productId) => {
        set({
          items: get().items.filter((item) => item.product.id !== productId)
        });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set({
          items: get().items.map((item) =>
            item.product.id === productId ? { ...item, quantity } : item
          )
        });
      },

      clearCart: () => set({ items: [], error: null }),

      getTotal: () =>
        get().items.reduce(
          (total, item) => total + item.product.price * item.quantity,
          0
        ),

      getItemCount: () =>
        get().items.reduce((count, item) => count + item.quantity, 0),

      getTraderId: () => get().items[0]?.product.traderId || null,

      validateSingleTrader: () => {
        const { items } = get();
        if (items.length <= 1) return true;
        const firstTrader = items[0].product.traderId;
        return items.every((item) => item.product.traderId === firstTrader);
      },

      setError: (message) => set({ error: message })
    }),
    {
      name: "cart-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items })
    }
  )
);

