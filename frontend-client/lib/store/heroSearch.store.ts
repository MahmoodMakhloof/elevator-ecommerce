"use client";

import { create } from "zustand";

/**
 * Lets the home hero and the header share one search. While the hero's
 * search box is on screen the header hides its own, so the page never
 * shows two search bars at once; the typed query follows the user from
 * one to the other.
 */
interface HeroSearchState {
  heroSearchVisible: boolean;
  query: string;
  setHeroSearchVisible: (visible: boolean) => void;
  setQuery: (query: string) => void;
}

export const useHeroSearchStore = create<HeroSearchState>((set) => ({
  heroSearchVisible: false,
  query: "",
  setHeroSearchVisible: (heroSearchVisible) => set({ heroSearchVisible }),
  setQuery: (query) => set({ query }),
}));
