"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A pill toggle for the booking wizard's single-choice rows (building type,
 * capacity, preferred slot). 44px tall for thumbs; `aria-pressed` carries the
 * selected state for assistive tech.
 */
export function ChoiceChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      size="lg"
      variant={selected ? "default" : "outline"}
      aria-pressed={selected}
      onClick={onClick}
      className={cn("rounded-full px-4 text-small font-medium", !selected && "shadow-none")}
    >
      {children}
    </Button>
  );
}
