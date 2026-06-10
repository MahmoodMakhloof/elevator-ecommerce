"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type TabsContextValue = {
  value: string | null;
  setValue: (v: string) => void;
};

const TabsContext = React.createContext<TabsContextValue | undefined>(
  undefined
);

function Tabs({ children, defaultValue }: { children: React.ReactNode; defaultValue?: string }) {
  const [value, setValue] = React.useState<string | null>(defaultValue ?? null);
  return (
    <TabsContext.Provider value={{ value, setValue }}>{children}</TabsContext.Provider>
  );
}

function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("inline-flex h-12 items-center justify-center rounded-full border border-border bg-muted p-1", className)}>{children}</div>;
}

function TabsTrigger({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  const ctx = React.useContext(TabsContext);
  if (!ctx) return null;
  const active = ctx.value === value;
  return (
    <button
      type="button"
      data-state={active ? "active" : "inactive"}
      onClick={() => ctx.setValue(value)}
      className={cn(
        "inline-flex min-w-[120px] items-center justify-center whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
        className
      )}
    >
      {children}
    </button>
  );
}

function TabsContent({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  const ctx = React.useContext(TabsContext);
  if (!ctx) return null;
  if (ctx.value !== value) return null;
  return <div className={cn("mt-4 rounded-md border border-border bg-card p-6", className)}>{children}</div>;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };

