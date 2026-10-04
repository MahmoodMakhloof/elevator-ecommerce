"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { arabicLabel } from "@/lib/i18n";
import { getStatusTone, TONE_SOFT_CLASSES, type Tone } from "@/lib/status/status-tones";

export interface StatusBadgeProps {
  status: string | null | undefined;
  /** Override the Arabic label (defaults to lib/i18n arabicLabel). */
  label?: React.ReactNode;
  /** Override the tone (defaults to the shared status-tones map). */
  tone?: Tone;
  /** Leading dot — on by default; turn off inside dense tables if needed. */
  dot?: boolean;
  className?: string;
}

/** The only way to render a backend status in the admin. Unknown values render raw, neutral. */
export function StatusBadge({ status, label, tone, dot = true, className }: StatusBadgeProps) {
  const t = tone ?? getStatusTone(status);
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONE_SOFT_CLASSES[t],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />}
      {label ?? (status ? arabicLabel(status) : "—")}
    </span>
  );
}
