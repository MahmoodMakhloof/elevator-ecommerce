"use client";

import { ReactNode, useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { useThemeStore } from "@/lib/store/theme.store";
import { I18nProvider } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const { theme } = useThemeStore();

  // Resolve the session once, for every page. The user store is not persisted,
  // so without this a refresh on the home, items or cart page left `user` null
  // and the header showed "Login" to a customer whose cookie was still valid —
  // which looked exactly like being logged out.
  useEffect(() => {
    void useAuthStore.getState().fetchUser();
  }, []);

  // Sync the DOM class only — persistence is owned by the zustand store
  // (persist middleware writes JSON under the "montra-theme" key).
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  return (
    <I18nProvider>
      {children}
      <Toaster position="top-right" />
    </I18nProvider>
  );
}

