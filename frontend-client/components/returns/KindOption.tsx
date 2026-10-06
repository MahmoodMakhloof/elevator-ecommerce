"use client";

import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Big, obvious card radio for the refund-vs-exchange decision. */
export function KindOption({
  selected,
  onSelect,
  icon,
  title,
  body,
  testId,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  body: string;
  testId: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-testid={testId}
      className={cn(
        "flex h-full min-h-11 flex-col items-stretch justify-start gap-2 whitespace-normal rounded-md p-4 text-start font-normal shadow-none active:translate-y-0",
        selected
          ? "border-primary bg-accent/50 ring-1 ring-primary/25 hover:border-primary hover:bg-accent/50"
          : "border-border bg-card hover:border-border-strong hover:bg-surface/50"
      )}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md [&_svg]:size-5",
            selected ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"
          )}
        >
          {icon}
        </span>
        <span className="text-body font-semibold text-foreground">{title}</span>
        {selected && <CheckCircle2 className="ms-auto text-primary" />}
      </span>
      <span className="text-caption leading-relaxed text-muted-foreground">{body}</span>
    </Button>
  );
}
