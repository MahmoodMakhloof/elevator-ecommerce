"use client";

import { useCallback, useMemo } from "react";
import { Factory, Package } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";
import type { PartnerKind } from "@/lib/join/application";

/** Locale helpers every /join component uses: L(ar, en), money, plain numbers. */
export function useJoinFormat() {
  const { locale } = useI18n();
  const L = useCallback((ar: string, en: string) => (locale === "ar" ? ar : en), [locale]);
  const numberFormat = useMemo(
    () => new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG", { maximumFractionDigits: 2 }),
    [locale]
  );
  const money = useCallback((n: number) => formatCurrency(n, locale), [locale]);
  const num = useCallback((n: number) => numberFormat.format(n), [numberFormat]);
  return { L, money, num, locale };
}

/** Smooth-scroll to a section, instantly when the visitor prefers reduced motion. */
export function scrollToSection(id: string) {
  if (typeof window === "undefined") return;
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/**
 * Supplier | cabin-factory switch. One state drives the "why" cards, the demo
 * and the form's kind, so it can be rendered in several places.
 */
export function TrackSwitch({
  value,
  onChange,
  className,
  tone = "default",
}: {
  value: PartnerKind;
  onChange: (kind: PartnerKind) => void;
  className?: string;
  /** "ink" for the dark hero band. */
  tone?: "default" | "ink";
}) {
  const { L } = useJoinFormat();
  const options: Array<{ kind: PartnerKind; label: string; Icon: typeof Package }> = [
    { kind: "SUPPLIER", label: L("مورد قطع غيار", "Parts supplier"), Icon: Package },
    { kind: "CABIN_FACTORY", label: L("مصنع كبائن", "Cabin factory"), Icon: Factory },
  ];
  return (
    <div
      role="group"
      aria-label={L("اختر نوع نشاطك", "Choose your business type")}
      className={cn(
        "inline-grid w-full max-w-sm grid-cols-2 gap-1 rounded-full border p-1",
        tone === "ink" ? "border-ink-foreground/15 bg-ink-foreground/5" : "border-border bg-surface",
        className
      )}
    >
      {options.map(({ kind, label, Icon }) => {
        const active = value === kind;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(kind)}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : tone === "ink"
                  ? "text-ink-foreground/75 hover:bg-ink-foreground/10"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Accessible on/off switch (no Switch primitive in components/ui). */
export function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name. */
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        checked ? "border-primary bg-primary" : "border-border-strong bg-muted"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-1/2 size-4 -translate-y-1/2 rounded-full bg-card shadow-sm transition-[inset-inline-start]",
          checked ? "start-[calc(100%-1.25rem)]" : "start-1"
        )}
      />
    </button>
  );
}

/** A phone-style WhatsApp notification, as partners receive them. */
export function WhatsAppBubble({
  children,
  time,
  action,
}: {
  children: React.ReactNode;
  time: string;
  action?: React.ReactNode;
}) {
  const { L } = useJoinFormat();
  return (
    <div className="mx-auto w-full max-w-sm overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <div className="flex items-center gap-2 bg-success px-3 py-2 text-success-foreground">
        <span className="grid size-7 place-items-center rounded-full bg-success-foreground/20 text-xs font-bold">
          M
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{L("مونترا", "Montra")}</p>
          <p className="text-[11px] opacity-80">{L("واتساب · حساب رسمي", "WhatsApp · official account")}</p>
        </div>
      </div>
      <div className="p-3">
        <div className="max-w-[92%] rounded-lg rounded-ss-none border border-border bg-card p-3 text-sm leading-relaxed text-card-foreground shadow-xs">
          {children}
          {action ? <div className="mt-3">{action}</div> : null}
          <p className="mt-1 text-end text-[11px] text-muted-foreground" dir="ltr">
            {time}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Status line inside the mock portal (an in-frame "toast"). */
export function DemoStatus({
  children,
  tone = "success",
}: {
  children: React.ReactNode;
  tone?: "success" | "info" | "warning";
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-md px-3 py-2 text-sm font-medium",
        tone === "success" && "bg-success-soft text-success",
        tone === "info" && "bg-info-soft text-info",
        tone === "warning" && "bg-warning-soft text-warning"
      )}
    >
      {children}
    </div>
  );
}
