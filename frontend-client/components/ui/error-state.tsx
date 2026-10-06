"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/context";

export interface ErrorStateProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Already-translated title (falls back to a localized default). */
  title?: React.ReactNode;
  /** Already-translated description (falls back to a localized default). */
  description?: React.ReactNode;
  /** Retry handler; renders a retry button when provided. */
  onRetry?: () => void;
  /** Already-translated retry label (falls back to a localized default). */
  retryLabel?: React.ReactNode;
}

const ErrorState = React.forwardRef<HTMLDivElement, ErrorStateProps>(
  ({ title, description, onRetry, retryLabel, className, ...props }, ref) => {
    const { locale } = useI18n();
    const isAr = locale === "ar";

    const resolvedTitle = title ?? (isAr ? "حدث خطأ ما" : "Something went wrong");
    const resolvedDescription =
      description ??
      (isAr
        ? "تعذّر تحميل البيانات. يرجى المحاولة مرة أخرى."
        : "We couldn't load this data. Please try again.");
    const resolvedRetry = retryLabel ?? (isAr ? "إعادة المحاولة" : "Try again");

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          "flex flex-col items-center justify-center gap-4 rounded-md bg-destructive-soft p-6 text-center",
          className
        )}
        {...props}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive [&_svg]:size-6">
          <AlertTriangle />
        </div>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-lg font-semibold tracking-tight text-destructive">
            {resolvedTitle}
          </h3>
          {resolvedDescription ? (
            <p className="mx-auto max-w-md text-sm leading-relaxed text-destructive/80">
              {resolvedDescription}
            </p>
          ) : null}
        </div>
        {onRetry ? (
          <Button variant="outline" size="touch" onClick={onRetry}>
            <RotateCcw className="rtl:rotate-180" />
            {resolvedRetry}
          </Button>
        ) : null}
      </div>
    );
  }
);
ErrorState.displayName = "ErrorState";

export { ErrorState };
