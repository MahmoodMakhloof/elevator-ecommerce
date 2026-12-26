"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Which Pro groups the customer opened this visit (survives switching tools). */
const opened = new Set<string>();

/**
 * A collapsible block of Pro controls: a one-line header (title and a summary
 * of what is set) that opens the controls under it. Keeps a Pro panel short:
 * the depth is one tap away, never in the way.
 */
export function ProGroup({
  id,
  title,
  summary,
  children,
  defaultOpen = false,
  className,
}: {
  /** Stable id: the open state is remembered by it for the visit. */
  id: string;
  title: ReactNode;
  /** What is set now, e.g. "3 panels · V-groove". */
  summary?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(() => defaultOpen || opened.has(id));
  const contentId = useId();
  return (
    <section data-pro-group={id} className={cn("rounded-lg border border-border bg-card", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => {
          const next = !open;
          if (next) opened.add(id);
          else opened.delete(id);
          setOpen(next);
        }}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform rtl:rotate-180", open && "rotate-90 rtl:rotate-90")}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-foreground">{title}</span>
          {summary && <span className="block truncate text-xs text-muted-foreground">{summary}</span>}
        </span>
      </button>
      {open && (
        <div id={contentId} className="space-y-3 border-t border-border p-3">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The exact-value box beside a Pro slider: type a number, Enter (or leaving
 * the box) commits it clamped to [min, max] and rounded to `step`; Escape
 * puts the shown value back. One undo step per commit (the caller's
 * `onCommit` checkpoints).
 */
export function PreciseInput({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onCommit,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onCommit: (v: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const commit = () => {
    const text = draft;
    setDraft(null);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (text === null || text.trim() === "") return;
    const n = Number(text);
    if (!Number.isFinite(n)) return;
    const stepped = Math.round(n / step) * step;
    const next = Math.min(max, Math.max(min, stepped));
    if (next !== value) onCommit(next);
  };
  return (
    <span className={cn("relative inline-flex w-[5.5rem] shrink-0", className)}>
      <Input
        aria-label={label}
        type="number"
        inputMode="numeric"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        className="h-10 px-2 text-[13px] tabular-nums [appearance:textfield] ltr:pr-8 rtl:pl-8 rtl:text-right [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="pointer-events-none absolute inset-y-0 end-2 flex items-center text-xs text-text-muted">{unit}</span>
    </span>
  );
}
