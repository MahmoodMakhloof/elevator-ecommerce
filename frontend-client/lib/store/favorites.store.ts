"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";

interface FavoritesState {
  favoriteIds: string[];
  loading: boolean;
  toggleFavorite: (itemId: string) => Promise<boolean>;
  isFavorite: (itemId: string) => boolean;
  setFavorites: (ids: string[]) => void;
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      favoriteIds: [],
      loading: false,

      toggleFavorite: async (itemId) => {
        set({ loading: true });
        try {
          if (get().favoriteIds.includes(itemId)) {
            await apiClient.removeFavorite(itemId);
            set({
              favoriteIds: get().favoriteIds.filter((id) => id !== itemId),
            });
            return false;
          }
          await apiClient.addFavorite(itemId);
          set({ favoriteIds: [...get().favoriteIds, itemId] });
          return true;
        } finally {
          set({ loading: false });
        }
      },

      isFavorite: (itemId) => get().favoriteIds.includes(itemId),

      setFavorites: (ids) => set({ favoriteIds: ids }),
    }),
    {
      name: "favorites-storage",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
