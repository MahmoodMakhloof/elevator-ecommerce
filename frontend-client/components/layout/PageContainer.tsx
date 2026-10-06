"use client";

import { createContext, useContext } from "react";

/**
 * True while the account shell's chrome (sidebar, tabs) is on screen. The
 * shell already supplies the padded container, so pages rendered inside it
 * must not add a second one.
 */
export const InsideAccountShell = createContext(false);

export function PageContainer({ children }: { children: React.ReactNode }) {
  const inside = useContext(InsideAccountShell);
  if (inside) return <div className="space-y-6">{children}</div>;
  return (
    <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      {children}
    </div>
  );
}
