"use client";

import { ReactNode, useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { I18nProvider } from "@/lib/i18n/context";

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  useEffect(() => {
    const root = document.documentElement;
    // Force dark theme regardless of prior persisted setting
    root.classList.add("dark");
    document.body.style.backgroundColor = "#0a0b0f";
    document.body.style.color = "#f8fafc";
  }, []);

  return (
    <I18nProvider>
      {children}
      <Toaster position="top-right" />
    </I18nProvider>
  );
}
