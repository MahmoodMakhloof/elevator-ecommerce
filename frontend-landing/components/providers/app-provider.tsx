"use client";

import { ReactNode, useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { useThemeStore } from "@/lib/store/theme.store";
import { I18nProvider } from "@/lib/i18n/context";

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const { theme } = useThemeStore();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("montra-theme", theme);
    } catch {}
  }, [theme]);

  return (
    <I18nProvider>
      {children}
      <Toaster position="top-right" />
    </I18nProvider>
  );
}
