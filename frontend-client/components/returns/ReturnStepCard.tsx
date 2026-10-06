"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** A numbered section of the return form (type → items → reason → review). */
export function ReturnStepCard({
  n,
  title,
  description,
  children,
  contentClassName,
}: {
  n: number;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  contentClassName?: string;
}) {
  return (
    <Card>
      <CardHeader className="p-4 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-caption font-semibold tabular-nums text-primary-foreground">
            {n}
          </span>
          <CardTitle className="text-h3">{title}</CardTitle>
        </div>
        {description ? (
          <p className="ps-9 text-small text-muted-foreground">{description}</p>
        ) : null}
      </CardHeader>
      <CardContent className={contentClassName ?? "p-4 pt-0 sm:p-6 sm:pt-0"}>{children}</CardContent>
    </Card>
  );
}
