"use client";

import { ReactNode, useEffect } from "react";
import { Toaster } from "react-hot-toast";

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  useEffect(() => {
    const root = document.documentElement;
    // Force dark theme regardless of prior persisted setting
    root.classList.add("dark");
    document.body.style.backgroundColor = "#09090b";
    document.body.style.color = "#e5e7eb";
  }, []);

  return (
    <>
      {children}
      <Toaster position="top-right" />
    </>
  );
}
