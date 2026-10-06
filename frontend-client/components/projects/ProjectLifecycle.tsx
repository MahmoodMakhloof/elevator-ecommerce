"use client";

import { Check, XCircle } from "lucide-react";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";
import { lifecycleLabels, lifecycleStep, projectCopy } from "@/lib/projects/project-meta";

interface ProjectLifecycleProps {
  project: Pick<Project, "status" | "bomConfirmedAt">;
  locale: "ar" | "en";
  /** `compact` = a slim segmented bar for cards; `full` = labelled stepper. */
  variant?: "compact" | "full";
  className?: string;
}

export function ProjectLifecycle({
  project,
  locale,
  variant = "full",
  className,
}: ProjectLifecycleProps) {
  const step = lifecycleStep(project);
  const labels = lifecycleLabels(locale);
  const cancelled = step === -1;

  if (variant === "compact") {
    return (
      <div className={cn("space-y-2", className)}>
        <div className="flex items-center justify-between text-caption">
          <span className="text-muted-foreground">
            {cancelled ? projectCopy(locale).cancelled : labels[step]}
          </span>
          {!cancelled && (
            <span className="font-semibold tabular-nums text-foreground">
              {step + 1}/{labels.length}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1" aria-hidden>
          {labels.map((label, i) => (
            <span
              key={label}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                cancelled
                  ? "bg-destructive/25"
                  : i <= step
                    ? "bg-primary"
                    : "bg-muted",
              )}
            />
          ))}
        </div>
      </div>
    );
  }

  if (cancelled) {
    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive-soft p-4 text-small font-medium text-destructive",
          className,
        )}
      >
        <XCircle className="size-5 shrink-0" />
        {projectCopy(locale).cancelled}
      </div>
    );
  }

  return (
    <ol className={cn("grid grid-cols-4 gap-2", className)}>
      {labels.map((label, i) => {
        const done = i < step;
        const current = i === step;
        return (
          <li key={label} className="relative flex flex-col items-center gap-2 text-center">
            {/* connector to the next step */}
            {i < labels.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-4 h-0.5 w-[calc(100%-2rem)] start-[calc(50%+1rem)]",
                  i < step ? "bg-primary" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-caption font-bold tabular-nums transition-colors",
                done && "border-primary bg-primary text-primary-foreground",
                current && "border-primary bg-background text-primary ring-4 ring-primary/15",
                !done && !current && "border-border bg-background text-muted-foreground",
              )}
              aria-current={current ? "step" : undefined}
            >
              {done ? <Check className="size-4" /> : i + 1}
            </span>
            <span
              className={cn(
                "text-caption leading-tight",
                current ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
