import type { ReactNode } from "react";

/** Numbered section header — one quiet marker per step, no icon stack. */
export function CheckoutStepHeader({
  step,
  title,
  description,
}: {
  step: number;
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-caption font-bold text-primary-foreground tabular-nums">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="text-h3 font-semibold text-foreground">{title}</h2>
        {description && (
          <p className="mt-1 text-small text-muted-foreground">{description}</p>
        )}
      </div>
    </div>
  );
}
