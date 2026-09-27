"use client";

import { cn } from "@/lib/utils";

interface TipProps {
  label: string;
  children: React.ReactNode;
  /** `bottom` opens under the trigger; `end` opens beside it (towards the inline end). */
  side?: "bottom" | "end";
  /** For `bottom`: centre on the trigger, or line up with its inline end (near a screen edge). */
  align?: "center" | "end";
  id?: string;
  className?: string;
}

/**
 * A quiet hover/focus label. The wrapper takes the hover, so it still works
 * around a disabled button (disabled buttons get `pointer-events: none`).
 */
export function Tip({ label, children, side = "bottom", align = "center", id, className }: TipProps) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span
        id={id}
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute z-50 w-max max-w-64 rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs font-medium leading-snug text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-focus-within/tip:visible group-focus-within/tip:opacity-100 group-hover/tip:visible group-hover/tip:opacity-100",
          side === "end" && "start-full top-1/2 ms-2 -translate-y-1/2",
          side === "bottom" && "top-full mt-2",
          side === "bottom" && align === "center" && "start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2",
          side === "bottom" && align === "end" && "end-0",
        )}
      >
        {label}
      </span>
    </span>
  );
}
