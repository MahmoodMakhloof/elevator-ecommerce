"use client";

import * as React from "react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { TONE_SOFT_CLASSES, TONE_TEXT_CLASSES, type Tone } from "@/lib/status/status-tones";

export interface StatCardProps {
  /** Translated metric name. */
  label: React.ReactNode;
  /** Already formatted value — e.g. <Money amount={x} /> or formatNumber(n). */
  value: React.ReactNode;
  /** Translated helper line under the value. */
  hint?: React.ReactNode;
  /** lucide icon element, shown in a soft tinted square. */
  icon?: React.ReactNode;
  /** Colours the icon square (and the value when `emphasis`). Default "neutral". */
  tone?: Tone;
  /** Colour the value with the tone (e.g. an amount you owe in danger). */
  emphasis?: boolean;
  /** Makes the whole card a link. */
  href?: string;
  /** Show a skeleton for the value. */
  loading?: boolean;
  className?: string;
}

/** Compact KPI tile for dashboards and summary rows. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  emphasis = false,
  href,
  loading = false,
  className,
}: StatCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {icon ? (
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded [&_svg]:size-4",
              TONE_SOFT_CLASSES[tone]
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
      </div>
      {loading ? (
        <Skeleton className="h-8 w-28" />
      ) : (
        <span
          className={cn(
            "numeric text-2xl font-bold leading-none tracking-tight md:text-[1.75rem]",
            emphasis ? TONE_TEXT_CLASSES[tone] : "text-foreground"
          )}
        >
          {value}
        </span>
      )}
      {hint ? <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span> : null}
    </>
  );

  const classes = cn(
    "flex flex-col gap-2.5 rounded-md border border-border bg-card p-4 text-start shadow-sm sm:p-5",
    href &&
      "transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className
  );

  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
