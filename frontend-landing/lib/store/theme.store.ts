"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "light" | "dark";

interface ThemeState {
  theme: Theme;
  isDark: boolean;
  toggle: () => void;
  /** Backward-compatible alias for `toggle`. */
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => {
      const toggle = () => {
        const next: Theme = get().theme === "dark" ? "light" : "dark";
        set({ theme: next, isDark: next === "dark" });
      };
      return {
        theme: "light",
        isDark: false,
        toggle,
        toggleTheme: toggle,
        setTheme: (t: Theme) => set({ theme: t, isDark: t === "dark" }),
      };
    },
    { name: "montra-theme" }
  )
);
