"use client";

import * as React from "react";

import { useI18n } from "@/lib/i18n";
import { cn, formatDate, formatRelativeTime } from "@/lib/utils";

export interface DateTextProps {
  value: string | number | Date | null | undefined;
  /** Include the time. Default false. */
  withTime?: boolean;
  /** "من 5 دقايق" style; the full date is kept in the title tooltip. */
  relative?: boolean;
  /** Rendered when value is empty/invalid. Default "—". */
  fallback?: React.ReactNode;
  className?: string;
}

/** Locale-aware date in a <time> element. */
export function DateText({ value, withTime = false, relative = false, fallback, className }: DateTextProps) {
  const { locale, t } = useI18n();
  const full = formatDate(value, { locale, withTime: true });
  if (!full) return <span className={className}>{fallback ?? t.common.notAvailable}</span>;
  const date = value instanceof Date ? value : new Date(value as string | number);
  const text = relative ? formatRelativeTime(date, locale) : formatDate(date, { locale, withTime });
  return (
    <time dateTime={date.toISOString()} title={full} className={cn("whitespace-nowrap", className)}>
      {text}
    </time>
  );
}
