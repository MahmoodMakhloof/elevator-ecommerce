"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { arabicErrorMessage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface ErrorStateProps {
  /** Defaults to "تعذّر تحميل البيانات". */
  title?: React.ReactNode;
  /**
   * Defaults to a friendly message derived from `error` (via getErrorMessage)
   * or "حدثت مشكلة أثناء تحميل الصفحة. أعد المحاولة بعد قليل.".
   */
  description?: React.ReactNode;
  /** The caught error; used only to pick a friendly description. */
  error?: unknown;
  /** Renders a "Try again" button. */
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
}

/** Quiet destructive panel for a failed load, with retry. */
export function ErrorState({
  title,
  description,
  error,
  onRetry,
  compact = false,
  className,
}: ErrorStateProps) {
  const resolvedDescription =
    description ??
    (error !== undefined ? arabicErrorMessage(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (error as any)?.response?.data?.message ?? (error as Error)?.message,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (error as any)?.response?.status,
        ) || "حدثت مشكلة أثناء تحميل الصفحة. أعد المحاولة بعد قليل." : "حدثت مشكلة أثناء تحميل الصفحة. أعد المحاولة بعد قليل.");

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-md border border-destructive/20 bg-destructive-soft px-4 text-center",
        compact ? "py-6" : "py-10 sm:py-12",
        className
      )}
    >
      <div
        className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive [&_svg]:size-5"
        aria-hidden="true"
      >
        <AlertTriangle />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="text-base font-semibold tracking-tight text-destructive">
          {title ?? "تعذّر تحميل البيانات"}
        </h3>
        <p className="text-sm leading-relaxed text-foreground/80">{resolvedDescription}</p>
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {"إعادة المحاولة"}
        </Button>
      ) : null}
    </div>
  );
}
