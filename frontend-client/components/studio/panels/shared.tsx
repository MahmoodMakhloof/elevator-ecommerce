"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, CircleX, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useI18n } from "@/lib/i18n";
import { WALLS } from "@/lib/cabin/geometry";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { toLatinDigits } from "@/lib/join/digits";
import type { WallId } from "@/lib/cabin/types";
import type { LayoutIssue } from "@/lib/cabin/layout";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore, type StudioFocusTarget } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { PreciseInput } from "./ProGroup";

/** `{ name, nameAr }` → the name for the active locale (Arabic falls back to English), in Latin digits like the rest of the site. */
export function useLocalizedName() {
  const { locale } = useI18n();
  return (item: { name: string; nameAr?: string | null }) =>
    toLatinDigits(locale === "ar" ? item.nameAr || item.name : item.name);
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
    <section className={cn("space-y-3", className)}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-2">
          {title && (
            <h3 className="text-[13px] font-medium text-text-muted">{title}</h3>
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
        "rounded-md border border-dashed px-3 py-3 text-[13px] leading-relaxed",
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
      className={cn("inline-flex h-11 w-full rounded-md border border-border bg-muted/50 p-1", className)}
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
              "h-full flex-1 rounded-sm px-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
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
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-text-muted">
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
          // The digits read left to right but stand under their label, the unit after them.
          className={cn("h-11 px-3 text-sm tabular-nums [appearance:textfield] rtl:text-right [&::-webkit-inner-spin-button]:appearance-none", unit && "ltr:pr-10 rtl:pl-10")}
        />
        {unit && (
          <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-text-muted">
            {unit}
          </span>
        )}
      </span>
      {hint && (
        <span id={`${id}-hint`} className="mt-1 block text-xs tabular-nums text-text-muted">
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
  // Pro: the value is an exact-mm box beside the slider (design control v2).
  const pro = useStudioUiStore((s) => s.mode === "pro");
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
      {pro && !disabled ? (
        <PreciseInput
          label={label}
          value={value}
          min={min}
          max={Math.max(min, max)}
          unit={t("unit.mm")}
          onCommit={(v) => {
            checkpoint();
            onMove(v);
          }}
        />
      ) : (
        <span className="w-16 shrink-0 text-end text-xs tabular-nums text-muted-foreground">
          {value} {t("unit.mm")}
        </span>
      )}
    </div>
  );
}

/**
 * A drag slider for any value (a two-tone height, a brightness). Same history
 * rule as OffsetSlider: one undo step per drag, checkpointed lazily on the
 * first real move; `onMove` must never checkpoint itself.
 */
export function ValueSlider({
  label,
  value,
  min,
  max,
  step = 10,
  unit,
  onMove,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onMove: (v: number) => void;
  className?: string;
}) {
  const checkpoint = useCabinDesignStore((s) => s.checkpoint);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const disabled = max <= min;
  const armed = useRef(false);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Slider
        dir="ltr"
        aria-label={label}
        min={min}
        max={Math.max(min, max)}
        step={step}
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
        className="flex-1 [&_[role=slider]]:size-5"
      />
      {pro && !disabled ? (
        <PreciseInput
          label={label}
          value={value}
          min={min}
          max={Math.max(min, max)}
          // Millimetres to the millimetre; other units keep the slider's step.
          step={unit === "mm" || unit === "مم" ? 1 : step}
          unit={unit}
          onCommit={(v) => {
            checkpoint();
            onMove(v);
          }}
        />
      ) : (
        <span className="w-16 shrink-0 text-end text-xs tabular-nums text-muted-foreground">
          {value} {unit}
        </span>
      )}
    </div>
  );
}

/** A small segmented radio group (2–4 short choices), arrow keys move and select. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T | null;
  options: Array<{ value: T; label: ReactNode; title?: string }>;
  onChange: (v: T) => void;
  className?: string;
}) {
  const current = options.findIndex((o) => o.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => rovingRadioKeyDown(e, options.length, current, (i) => onChange(options[i].value))}
      className={cn("inline-flex min-h-11 w-full rounded-md border border-border bg-muted/50 p-1", className)}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            tabIndex={rovingTabIndex(i, current)}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-9 flex-1 items-center justify-center gap-2 rounded-sm px-2 py-1 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** An on/off row: a label (and a one-line hint), a switch on the end. */
export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
  reason,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** Why it is disabled, shown under the label. */
  reason?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-3", disabled && "opacity-70")}>
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[13px] font-medium text-foreground">
          {label}
        </label>
        {(reason || hint) && (
          <p id={`${id}-hint`} className={cn("mt-1 text-xs leading-relaxed", reason ? "text-warning" : "text-text-muted")}>
            {reason ?? hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={reason || hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent transition-colors before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
          checked ? "bg-action" : "bg-border-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "block size-5 rounded-full bg-card shadow-xs transition-transform",
            checked ? "translate-x-[18px] rtl:-translate-x-[18px]" : "translate-x-0.5 rtl:-translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

/** One layout issue: its message and, when it has one, a Fix button. */
export function IssueRow({ issue }: { issue: LayoutIssue }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const setLayout = useCabinDesignStore((s) => s.setLayout);
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs",
        issue.level === "error" ? "border-destructive/30 bg-destructive-soft text-destructive" : "border-warning/30 bg-warning-soft text-foreground",
      )}
    >
      {issue.level === "error" ? <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />}
      <span className="flex-1 leading-relaxed">{locale === "ar" ? issue.message.ar : issue.message.en}</span>
      {issue.fix && (
        <Button type="button" size="sm" variant="outline" className="h-9 shrink-0 bg-card px-3 text-xs" onClick={() => setLayout(issue.fix!)}>
          <Wand2 aria-hidden className="size-4" />
          {t("layout.fix")}
        </Button>
      )}
    </div>
  );
}

/**
 * Brings a panel section into view when a click on the cabin (or a link)
 * focuses it, and reports whether it is the focused one (for an outline).
 */
export function useStudioFocus<T extends HTMLElement>(target: StudioFocusTarget) {
  const ref = useRef<T>(null);
  const focus = useStudioUiStore((s) => s.focus);
  const on = focus?.target === target;
  useEffect(() => {
    if (!on || !ref.current) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return { ref, focused: on };
}
