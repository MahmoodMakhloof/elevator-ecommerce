import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function TrustRow({ items, tone = "default", className }: { items: { icon: LucideIcon; label: React.ReactNode }[]; tone?: "default" | "onNavy"; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-5 gap-y-2 text-small", tone === "onNavy" ? "text-navy-foreground/85" : "text-muted-foreground", className)}>
      {items.map(({ icon: Icon, label }, i) => (
        <li key={i} className="inline-flex items-center gap-1.5">
          <Icon className={cn("h-4 w-4", tone === "onNavy" ? "text-navy-foreground" : "text-primary")} aria-hidden />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
