/**
 * Rating as the premium rules write it (ق٦/ق٨): a Lucide star, then "4.8",
 * then "(31)". Latin digits, tabular. The star is amber but does not count
 * against the amber budget.
 */
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Rating({ value, count, className, label }: { value: number; count?: number | null; className?: string; label?: string }) {
  if (!value) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 tabular", className)} aria-label={label}>
      <Star aria-hidden className="size-[13px] fill-signal text-signal" strokeWidth={1.75} />
      <span dir="ltr">{value.toFixed(1)}</span>
      {count ? <span dir="ltr">({count})</span> : null}
    </span>
  );
}

/** 1–5 star picker (T-Deal): 44px touch targets, radiogroup semantics. */
export function StarPicker({
  value,
  onChange,
  label,
  starLabel,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  starLabel: (n: number) => string;
  disabled?: boolean;
}) {
  return (
    <span role="radiogroup" aria-label={label} className="flex h-12 items-center" dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={starLabel(n)}
          disabled={disabled}
          onClick={() => onChange(n)}
          className="focus-ring press grid h-11 w-9 place-items-center rounded-md disabled:opacity-40"
        >
          <Star
            aria-hidden
            className={cn("size-[26px]", n <= value ? "fill-signal text-signal" : "fill-border text-border")}
            strokeWidth={1.5}
          />
        </button>
      ))}
    </span>
  );
}
