"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * − qty + control for a return line. Every change goes through the page's
 * `onChange` (handleQuantityChange), which clamps to 1…max — the field stays
 * typeable for big quantities, the buttons are 44px tap targets.
 */
export function ReturnQuantityStepper({
  id,
  value,
  max,
  onChange,
  locale,
}: {
  id: string;
  value: number;
  max: number;
  onChange: (quantity: number) => void;
  locale: string;
}) {
  const isAr = locale === "ar";
  return (
    <div className="inline-flex h-11 items-center rounded border border-border bg-surface">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        className="h-11 w-11 text-muted-foreground hover:text-foreground"
        aria-label={isAr ? "إنقاص" : "Decrease"}
      >
        <Minus />
      </Button>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value) || 1)}
        className="h-11 w-16 rounded-none border-0 bg-transparent px-1 text-center font-semibold tabular-nums shadow-none [appearance:textfield] focus-visible:ring-inset [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        className="h-11 w-11 text-muted-foreground hover:text-foreground"
        aria-label={isAr ? "زيادة" : "Increase"}
      >
        <Plus />
      </Button>
    </div>
  );
}
