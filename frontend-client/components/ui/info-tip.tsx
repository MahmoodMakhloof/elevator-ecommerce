"use client";

import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface InfoTipProps {
  text: string;
  className?: string;
  /** which side the tooltip opens on; use "bottom" when the trigger sits near a clipping edge */
  side?: "top" | "bottom";
}

export function InfoTip({ text, className, side = "top" }: InfoTipProps) {
  return (
    <span className={cn("group relative inline-flex", className)}>
      <button
        type="button"
        aria-label={text}
        className="rounded-full text-muted-foreground outline-none transition-colors hover:text-info focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute z-50 w-56 rounded-md border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
        )}
      >
        {text}
      </span>
    </span>
  );
}
