"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useI18n } from "@/lib/i18n";
import { WALLS } from "@/lib/cabin/geometry";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { WallId } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn } from "@/lib/utils";

/** `{ name, nameAr }` → the name for the active locale (Arabic falls back to English). */
export function useLocalizedName() {
  const { locale } = useI18n();
  return (item: { name: string; nameAr?: string | null }) =>
    locale === "ar" ? item.nameAr || item.name : item.name;
}

/**
 * A short notice with an Undo action. Bottom-centre so it never covers the
 * studio's top bar (price, Order) where the app's toaster usually stacks.
 */
export function undoToast(message: string, undoLabel: string) {
  let unsubscribe: (() => void) | null = null;
  const stop = () => {
    unsubscribe?.();
    unsubscribe = null;
  };
  const id = toast(message, {
    position: "bottom-center",
    action: { label: undoLabel, onClick: () => useCabinDesignStore.getState().undo() },
    onDismiss: stop,
    onAutoClose: stop,
  });
  // The Undo belongs to this one change: any later edit (a new history entry,
  // or an undo/redo from elsewhere) retires the toast so its Undo can't undo that.
  unsubscribe = useCabinDesignStore.subscribe((state, prev) => {
    if (state.past !== prev.past || state.future !== prev.future) {
      stop();
      toast.dismiss(id);
    }
  });
}

/**
 * Arrow-key handling for a `role="radiogroup"` of `role="radio"` buttons:
 * moves to the next/previous radio (mirrored horizontally in RTL), selects it
 * and focuses it. `current` is the checked index, or -1 when none is.
 */
export function rovingRadioKeyDown(
  e: KeyboardEvent<HTMLElement>,
  count: number,
  current: number,
  select: (index: number) => void,
  /** Which descendants count, in DOM order (e.g. only the enabled radios). */
  selector = '[role="radio"]',
) {
  const forward = ["ArrowRight", "ArrowDown"];
  const back = ["ArrowLeft", "ArrowUp"];
  if (count === 0 || ![...forward, ...back].includes(e.key)) return;
  e.preventDefault();
  const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
  let step = forward.includes(e.key) ? 1 : -1;
  if (rtl && (e.key === "ArrowLeft" || e.key === "ArrowRight")) step = -step;
  const next = current < 0 ? (step > 0 ? 0 : count - 1) : (current + step + count) % count;
  select(next);
  e.currentTarget.querySelectorAll<HTMLElement>(selector)[next]?.focus();
}

/** The roving tab stop: the checked radio, or the first when none is. */
export const rovingTabIndex = (index: number, current: number) => (index === Math.max(0, current) ? 0 : -1);

/** A titled block inside a panel. */
export function PanelSection({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2.5", className)}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-2">
          {title && (
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{title}</h3>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** A quiet dashed notice for "nothing here yet" states. */
export function PanelNote({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "destructive" }) {
  return (
    <p
      className={cn(
        "rounded-md border border-dashed px-3 py-2.5 text-xs leading-relaxed",
        tone === "destructive" ? "border-destructive/40 text-destructive" : "border-border-strong text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}

/**
 * Four-wall segmented radio group. `fits(wall)` disables the walls with no room
 * (the current wall always stays enabled).
 */
export function WallPicker({
  value,
  onChange,
  fits,
  label,
  noRoom,
  className,
}: {
  value: WallId | null;
  onChange: (wall: WallId) => void;
  fits?: (wall: WallId) => boolean;
  label: string;
  noRoom?: string;
  className?: string;
}) {
  const t = useStudioText();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        // Arrow keys skip the walls with no room (the disabled radios).
        const usable = WALLS.filter((w) => w === value || !fits || fits(w));
        rovingRadioKeyDown(e, usable.length, usable.indexOf(value as WallId), (i) => onChange(usable[i]), '[role="radio"]:not([disabled])');
      }}
      className={cn("inline-flex w-full rounded-md border border-border bg-muted/50 p-0.5", className)}
    >
      {WALLS.map((wall, i) => {
        const on = value === wall;
        const ok = on || !fits || fits(wall);
        return (
          <button
            key={wall}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={rovingTabIndex(i, WALLS.indexOf(value as WallId))}
            disabled={!ok}
            title={ok ? undefined : noRoom}
            onClick={() => onChange(wall)}
            className={cn(
              "h-7 flex-1 rounded-[7px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
              on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`wall.${wall}`)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A number input that commits only on blur or Enter (so typing never floods
 * undo history), clamped to [min, max]. Shows the allowed range as a hint.
 */
export function NumberField({
  label,
  value,
  min,
  max,
  step = 10,
  unit,
  onCommit,
  hint,
  alwaysCommit = false,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Commit even when the typed value equals `value` (e.g. pinning a shown default). */
  alwaysCommit?: boolean;
  step?: number;
  unit?: string;
  onCommit: (v: number) => void;
  hint?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  /** Bumped on every commit so the draft re-syncs even when the store kept the old value. */
  const [commits, setCommits] = useState(0);
  /** Set by Escape so the blur that follows discards the draft instead of committing it. */
  const cancelled = useRef(false);
  // After a commit the store may clamp further (door span, headroom): show what it kept.
  // Adjusted during render (not in an effect) so the field never paints a stale draft.
  const [synced, setSynced] = useState({ value, commits });
  if (synced.value !== value || synced.commits !== commits) {
    setSynced({ value, commits });
    setDraft(String(value));
  }

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(String(value));
      return;
    }
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const next = Math.round(Math.min(max, Math.max(min, n)));
    if (next !== value || alwaysCommit) onCommit(next);
    setCommits((c) => c + 1);
  };

  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <span className="relative block">
        <Input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          type="number"
          inputMode="numeric"
          dir="ltr"
          value={draft}
          min={min}
          max={max}
          step={step}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          className={cn("h-9 px-2.5 text-sm tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none", unit && "pr-9")}
        />
        {unit && (
          // The field is LTR (numbers), so its unit sits on the physical right in both locales.
          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-muted-foreground">
            {unit}
          </span>
        )}
      </span>
      {hint && (
        <span id={`${id}-hint`} className="mt-1 block text-[11px] text-muted-foreground" dir="ltr">
          {hint}
        </span>
      )}
    </div>
  );
}

/**
 * A drag slider for a position along a wall. One undo step per drag: it
 * checkpoints lazily on the first change that actually moves the value (so a
 * click that goes nowhere never wipes redo), streams `onMove` — which must
 * never checkpoint itself — and re-arms when the drag or key press commits.
 */
export function OffsetSlider({
  label,
  value,
  min,
  max,
  onMove,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onMove: (v: number) => void;
  className?: string;
}) {
  const t = useStudioText();
  const checkpoint = useCabinDesignStore((s) => s.checkpoint);
  const disabled = max <= min;
  /** Whether this drag already made its history entry. */
  const armed = useRef(false);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Slider
        dir="ltr"
        aria-label={label}
        min={min}
        max={Math.max(min, max)}
        step={10}
        value={[value]}
        disabled={disabled}
        onValueChange={([v]) => {
          if (disabled || v === value) return;
          if (!armed.current) {
            checkpoint();
            armed.current = true;
          }
          onMove(v);
        }}
        onValueCommit={() => {
          armed.current = false;
        }}
        className="flex-1 [&_[role=slider]]:size-4"
      />
      <span className="w-16 shrink-0 text-end text-xs tabular-nums text-muted-foreground" dir="ltr">
        {value} {t("unit.mm")}
      </span>
    </div>
  );
}
