"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "light" | "dark";

// Migrate the legacy bare-string value ("dark"/"light") that an older
// provider wrote under the same key, so zustand-persist can rehydrate it.
if (typeof window !== "undefined") {
  try {
    const raw = localStorage.getItem("montra-theme");
    if (raw === "dark" || raw === "light") {
      localStorage.setItem(
        "montra-theme",
        JSON.stringify({
          state: { theme: raw, isDark: raw === "dark" },
          version: 0,
        })
      );
    }
  } catch {}
}

interface ThemeState {
  theme: Theme;
  isDark: boolean;
  toggle: () => void;
  setTheme: (t: Theme) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: "light",
      isDark: false,
      toggle: () => {
        const next: Theme = get().theme === "dark" ? "light" : "dark";
        set({ theme: next, isDark: next === "dark" });
      },
      setTheme: (t: Theme) => set({ theme: t, isDark: t === "dark" }),
    }),
    { name: "montra-theme" }
  )
);
