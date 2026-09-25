"use client";

import { create } from "zustand";

/**
 * The typed search query, shared by the home hero's search box and the
 * header's, so the text follows the visitor from one to the other.
 */
interface HeroSearchState {
  query: string;
  setQuery: (query: string) => void;
}

export const useHeroSearchStore = create<HeroSearchState>((set) => ({
  query: "",
  setQuery: (query) => set({ query }),
}));
