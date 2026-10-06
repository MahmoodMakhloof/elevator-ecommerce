"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** − qty + control. Each button is a 44px tap target. */
export function QuantityStepper({
  value,
  onChange,
  isAr,
  className,
}: {
  value: number;
  onChange: (updater: (q: number) => number) => void;
  isAr: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded border border-border bg-surface",
        className
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange((q) => Math.max(1, q - 1))}
        disabled={value <= 1}
        className="h-11 w-11 text-muted-foreground hover:text-foreground"
        aria-label={isAr ? "إنقاص" : "Decrease"}
      >
        <Minus />
      </Button>
      <span className="w-8 text-center text-small font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange((q) => q + 1)}
        className="h-11 w-11 text-muted-foreground hover:text-foreground"
        aria-label={isAr ? "زيادة" : "Increase"}
      >
        <Plus />
      </Button>
    </div>
  );
}
