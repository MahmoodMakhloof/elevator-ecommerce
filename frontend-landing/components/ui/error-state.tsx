"use client";

import * as React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/context";

export interface ErrorStateProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  onRetry?: () => void;
}

const ErrorState = React.forwardRef<HTMLDivElement, ErrorStateProps>(
  ({ className, title, description, onRetry, ...props }, ref) => {
    const { locale } = useI18n();
    const fallbackTitle = locale === "ar" ? "حدث خطأ ما" : "Something went wrong";
    const retryLabel = locale === "ar" ? "إعادة المحاولة" : "Try again";

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          "flex flex-col items-center justify-center gap-4 rounded-md border border-destructive/20 bg-destructive-soft px-6 py-12 text-center",
          className
        )}
        {...props}
      >
        <span className="flex items-center justify-center rounded-full bg-destructive/10 p-3 text-destructive">
          <AlertTriangle className="size-6" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-lg font-semibold tracking-tight text-foreground">
            {title ?? fallbackTitle}
          </h3>
          {description ? (
            <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry} className="mt-1">
            <RefreshCw className="size-4" />
            {retryLabel}
          </Button>
        ) : null}
      </div>
    );
  }
);
ErrorState.displayName = "ErrorState";

export { ErrorState };
