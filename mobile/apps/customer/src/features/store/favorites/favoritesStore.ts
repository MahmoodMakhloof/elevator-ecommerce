/**
 * Saved items («المفضلة», backend/src/favorites): the ids are kept in memory
 * so every heart button knows its state without one request per item. Loaded
 * once after sign-in (and refreshed by the favorites screen); toggles are
 * optimistic and rolled back on error. Guests have none (signing in first).
 */

import { create } from 'zustand';
import { storeApi } from '@montra/core';

interface FavoritesState {
  ids: Record<string, true>;
  loadedFor: string | null;
  load: (userId: string, force?: boolean) => Promise<void>;
  setFromList: (userId: string, rows: storeApi.FavoriteRow[]) => void;
  toggle: (itemId: string) => Promise<boolean>;
  reset: () => void;
}

export const useFavorites = create<FavoritesState>()((set, get) => ({
  ids: {},
  loadedFor: null,
  load: async (userId, force = false) => {
    if (!force && get().loadedFor === userId) return;
    try {
      get().setFromList(userId, await storeApi.listFavorites());
    } catch {
      // Hearts stay empty; the favorites screen shows the error with a retry.
    }
  },
  setFromList: (userId, rows) => {
    const ids: Record<string, true> = {};
    for (const r of rows) ids[r.itemId ?? r.item?.id] = true;
    set({ ids, loadedFor: userId });
  },
  toggle: async (itemId) => {
    const was = !!get().ids[itemId];
    const next = { ...get().ids };
    if (was) delete next[itemId];
    else next[itemId] = true;
    set({ ids: next });
    try {
      if (was) await storeApi.removeFavorite(itemId);
      else await storeApi.addFavorite(itemId);
      return !was;
    } catch (e) {
      const back = { ...get().ids };
      if (was) back[itemId] = true;
      else delete back[itemId];
      set({ ids: back });
      throw e;
    }
  },
  reset: () => set({ ids: {}, loadedFor: null }),
}));
