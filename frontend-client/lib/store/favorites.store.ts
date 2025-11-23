"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";

interface FavoritesState {
  favoriteIds: string[];
  loading: boolean;
  toggleFavorite: (productId: string) => Promise<boolean>;
  isFavorite: (productId: string) => boolean;
  setFavorites: (ids: string[]) => void;
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      favoriteIds: [],
      loading: false,

      toggleFavorite: async (productId) => {
        set({ loading: true });
        try {
          if (get().favoriteIds.includes(productId)) {
            await apiClient.removeFavorite(productId);
            set({
              favoriteIds: get().favoriteIds.filter((id) => id !== productId)
            });
            return false;
          }
          await apiClient.addFavorite(productId);
          set({ favoriteIds: [...get().favoriteIds, productId] });
          return true;
        } finally {
          set({ loading: false });
        }
      },

      isFavorite: (productId) => get().favoriteIds.includes(productId),

      setFavorites: (ids) => set({ favoriteIds: ids })
    }),
    {
      name: "favorites-storage",
      storage: createJSONStorage(() => localStorage)
    }
  )
);

