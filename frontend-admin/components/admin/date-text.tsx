"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { formatDateText, formatRelativeTime } from "@/lib/format/format";

export interface DateTextProps {
  value: string | number | Date | null | undefined;
  /** Include the time. Default false. */
  withTime?: boolean;
  /** "منذ ٥ دقائق" style; the full date is kept in the title tooltip. */
  relative?: boolean;
  /** Rendered when value is empty/invalid. Default "—". */
  fallback?: React.ReactNode;
  className?: string;
}

/** Locale-aware date in a <time> element. */
export function DateText({ value, withTime = false, relative = false, fallback, className }: DateTextProps) {
  const full = formatDateText(value, { withTime: true });
  if (!full) return <span className={className}>{fallback ?? "—"}</span>;
  const date = value instanceof Date ? value : new Date(value as string | number);
  const text = relative ? formatRelativeTime(date) : formatDateText(date, { withTime });
  return (
    <time dateTime={date.toISOString()} title={full} className={cn("whitespace-nowrap", className)}>
      {text}
    </time>
  );
}
