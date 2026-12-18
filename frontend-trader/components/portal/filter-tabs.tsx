"use client";

import * as React from "react";

import { cn, formatNumber } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { useScrollFade } from "@/lib/use-scroll-fade";

export interface FilterOption<V extends string = string> {
  value: V;
  label: React.ReactNode;
  /** Optional count shown in a small pill. */
  count?: number;
}

export interface FilterTabsProps<V extends string = string> {
  value: V;
  onChange: (value: V) => void;
  options: FilterOption<V>[];
  /** Accessible name for the group, e.g. t.common.filter. */
  ariaLabel?: string;
  /** "tabs" = underline row (page-level status filter); "segmented" = pill group. */
  variant?: "tabs" | "segmented";
  className?: string;
}

/**
 * Status filter row / segmented control. Scrolls horizontally on phones
 * instead of wrapping or overflowing the page. Use for list filters; use
 * <Tabs> (components/ui) when switching whole panels of content.
 */
export function FilterTabs<V extends string = string>({
  value,
  onChange,
  options,
  ariaLabel,
  variant = "tabs",
  className,
}: FilterTabsProps<V>) {
  const { locale } = useI18n();
  const segmented = variant === "segmented";
  const [attach, fadeStyle] = useScrollFade<HTMLDivElement>('[aria-selected="true"]');
  return (
    <div
      ref={attach}
      style={fadeStyle}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "scrollbar-hide flex max-w-full items-center overflow-x-auto",
        segmented
          ? "w-fit gap-1 rounded-md border border-border bg-muted p-1"
          : "gap-1 border-b border-border",
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              segmented
                ? cn(
                    "h-8 rounded-sm px-3",
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )
                : cn(
                    "-mb-px h-10 border-b-2 px-3",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className={cn(
                  "numeric min-w-5 rounded-full px-2 text-center text-xs font-semibold leading-5",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}
              >
                {formatNumber(option.count, locale)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Alias: same component, pill style by default. */
export function SegmentedControl<V extends string = string>(props: FilterTabsProps<V>) {
  return <FilterTabs {...props} variant={props.variant ?? "segmented"} />;
}
