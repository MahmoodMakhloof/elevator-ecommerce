"use client";

import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { amountOf } from "@/lib/calculator/editor";
import type { LiftAmount } from "@/lib/calculator/price";

const shown = (v: LiftAmount) => (v === null ? "" : v.toLocaleString("en-US"));
const digitsIn = (s: string) => s.replace(/[^\d٠-٩]/g, "").length;

/** An amount in pounds, with its thousands marked while it is typed; the caret stays by the digit it was at. */
export function PriceField({
  value,
  onChange,
  label,
  placeholder = "—",
  odd,
  suggested,
}: {
  value: LiftAmount;
  onChange: (v: LiftAmount) => void;
  label: string;
  placeholder?: string;
  /** Marked: a customer would find this number odd. */
  odd?: boolean;
  /** A proposed amount under the field; pressing it takes it. */
  suggested?: LiftAmount;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const digitsBefore = useRef<number | null>(null);
  const text = shown(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || digitsBefore.current === null || document.activeElement !== el) return;
    let at = 0;
    for (let seen = 0; at < text.length && seen < digitsBefore.current; at++) if (/\d/.test(text[at])) seen++;
    el.setSelectionRange(at, at);
    digitsBefore.current = null;
  }, [text]);

  return (
    <>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        dir="ltr"
        autoComplete="off"
        aria-label={label}
        aria-invalid={odd || undefined}
        placeholder={placeholder}
        value={text}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const el = e.currentTarget;
          digitsBefore.current = digitsIn(el.value.slice(0, el.selectionStart ?? el.value.length));
          onChange(amountOf(el.value));
        }}
        className={cn(
          "h-11 w-full min-w-0 rounded border border-input bg-card px-1 text-center text-sm font-medium tabular-nums text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground sm:px-2",
          "focus-visible:border-electric/50 focus-visible:ring-2 focus-visible:ring-ring/40",
          "aria-invalid:border-warning aria-invalid:bg-warning/10",
        )}
      />
      {suggested != null ? (
        <button
          type="button"
          disabled={suggested === value}
          aria-label={`${label}: خذ المقترح ${shown(suggested)}`}
          onClick={() => onChange(suggested)}
          className="flex min-h-8 w-full items-center justify-center rounded-sm text-xs tabular-nums text-primary outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:text-success disabled:hover:bg-transparent"
        >
          {suggested === value ? <Check className="size-4" /> : shown(suggested)}
        </button>
      ) : null}
    </>
  );
}
