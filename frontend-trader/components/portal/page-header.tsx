"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface PageHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Translated page title (rendered as the page's only <h1>). */
  title: React.ReactNode;
  /** Translated one-line explanation under the title. */
  description?: React.ReactNode;
  /** Buttons/links; wrap below the title on phones, end-aligned from sm. */
  actions?: React.ReactNode;
  /** Shows a back link above the title (arrow flips in RTL). */
  backHref?: string;
  /** Back link text. Defaults to t.ui.back. */
  backLabel?: React.ReactNode;
  /** Small node next to the title, e.g. a <StatusBadge>. */
  meta?: React.ReactNode;
}

/** Top of every portal page. */
export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel,
  meta,
  className,
  ...props
}: PageHeaderProps) {
  const { t } = useI18n();
  return (
    <div className={cn("mb-6 flex flex-col gap-4 md:mb-8", className)} {...props}>
      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          {backLabel ?? t.ui.back}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              {title}
            </h1>
            {meta}
          </div>
          {description ? (
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
