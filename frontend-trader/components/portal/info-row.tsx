"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface InfoRowProps {
  /** Translated label. */
  label: React.ReactNode;
  /** Value; null/undefined/"" renders "—". */
  value: React.ReactNode;
  icon?: React.ReactNode;
  /** Adds a copy button (copies `copyText` or the value if it's a string/number). */
  copyable?: boolean;
  copyText?: string;
  /** Force LTR for phone numbers, emails, codes inside Arabic layouts. */
  ltr?: boolean;
  /** Stack label above value (for long values). Default: side-by-side from sm. */
  stacked?: boolean;
  className?: string;
}

/** Label/value line for detail sections. Wrap several in <InfoList>. */
export function InfoRow({
  label,
  value,
  icon,
  copyable = false,
  copyText,
  ltr = false,
  stacked = false,
  className,
}: InfoRowProps) {
  const { t } = useI18n();
  const [copied, setCopied] = React.useState(false);
  const empty = value === null || value === undefined || value === "";
  const textToCopy =
    copyText ?? (typeof value === "string" || typeof value === "number" ? String(value) : undefined);

  const copy = async () => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };

  return (
    <div
      className={cn(
        "flex gap-1 py-2.5 text-sm",
        stacked ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-4",
        className
      )}
    >
      <dt className="flex items-center gap-2 text-muted-foreground [&_svg]:size-4">
        {icon ? <span aria-hidden="true">{icon}</span> : null}
        {label}
      </dt>
      <dd
        className={cn(
          "flex min-w-0 items-center gap-1.5 font-medium text-foreground",
          !stacked && "sm:justify-end sm:text-end"
        )}
      >
        {empty ? (
          <span className="text-muted-foreground">{t.common.notAvailable}</span>
        ) : ltr ? (
          <bdi dir="ltr" className="break-all">{value}</bdi>
        ) : (
          <span className="break-words">{value}</span>
        )}
        {copyable && textToCopy && !empty ? (
          <button
            type="button"
            onClick={copy}
            aria-label={copied ? t.common.copied : t.common.copy}
            className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          </button>
        ) : null}
      </dd>
    </div>
  );
}

/** <dl> wrapper with hairline dividers between InfoRows. */
export function InfoList({ className, children }: { className?: string; children: React.ReactNode }) {
  return <dl className={cn("divide-y divide-border", className)}>{children}</dl>;
}
