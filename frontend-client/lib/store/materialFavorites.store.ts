"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Finishes a visitor starred, kept in this browser only. */
interface MaterialFavoritesState {
  ids: string[];
  toggle: (optionId: string) => void;
}

export const useMaterialFavorites = create<MaterialFavoritesState>()(
  persist(
    (set) => ({
      ids: [],
      toggle: (optionId) =>
        set((s) => ({
          ids: s.ids.includes(optionId) ? s.ids.filter((id) => id !== optionId) : [...s.ids, optionId].slice(-200),
        })),
    }),
    {
      name: "montra-studio-favorites",
      storage: createJSONStorage(() => ({
        getItem: (k) => {
          try {
            return typeof window === "undefined" ? null : localStorage.getItem(k);
          } catch {
            return null;
          }
        },
        setItem: (k, v) => {
          try {
            if (typeof window !== "undefined") localStorage.setItem(k, v);
          } catch {
            /* private mode or quota: favourites stay in memory */
          }
        },
        removeItem: (k) => {
          try {
            if (typeof window !== "undefined") localStorage.removeItem(k);
          } catch {
            /* storage disabled */
          }
        },
      })),
    },
  ),
);
