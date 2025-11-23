"use client";

import { ReactNode, useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { useThemeStore } from "@/lib/store/theme.store";

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const { isDark } = useThemeStore();

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  return (
    <>
      {children}
      <Toaster position="top-right" />
    </>
  );
}

