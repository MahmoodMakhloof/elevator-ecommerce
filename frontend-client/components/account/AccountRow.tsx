"use client";

/**
 * One row of a grouped account list (ق٢: the group is one shadow-1 card, rows
 * are split by divider lines, never cards inside a card). Icon 20 on a soft
 * tile, title 15/500, one muted line, an optional value at the end, and a
 * chevron. Renders a link when `href` is set, otherwise a button; at least
 * 64px tall so the whole row is an easy target (ق٩).
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function AccountGroup({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("space-y-2", className)}>
      {title ? (
        <h2 id={id} className="px-1 text-[13px] font-medium text-text-muted">
          {title}
        </h2>
      ) : null}
      <div className="overflow-hidden rounded-lg bg-card shadow-1 [&>*+*]:border-t [&>*+*]:border-divider">{children}</div>
    </section>
  );
}

export interface AccountRowProps {
  icon: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shown at the end, before the chevron (a balance, a status). */
  value?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  /** Soft tile tone behind the icon. */
  tone?: "neutral" | "action" | "success" | "danger";
  id?: string;
  "data-testid"?: string;
}

const TONES = {
  neutral: "bg-well text-text-muted",
  action: "bg-action-soft text-action-text",
  success: "bg-success-soft text-success",
  danger: "bg-destructive-soft text-destructive",
} as const;

export function AccountRow({ icon: Icon, title, subtitle, value, href, onClick, tone = "neutral", id, ...rest }: AccountRowProps) {
  const body = (
    <>
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-md", TONES[tone])}>
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-start">
        <span className="truncate text-[15px] font-medium leading-snug text-foreground">{title}</span>
        {subtitle ? <span className="truncate text-[13px] leading-normal text-text-muted">{subtitle}</span> : null}
      </span>
      {value ? <span className="shrink-0 text-[13px] text-text-muted">{value}</span> : null}
      <ChevronLeft aria-hidden className="size-5 shrink-0 text-text-muted ltr:rotate-180" strokeWidth={1.75} />
    </>
  );
  const cls =
    "focus-ring flex min-h-16 w-full items-center gap-3 px-4 py-3 transition-colors duration-200 hover:bg-muted/50 focus-visible:relative";
  if (href) {
    return (
      <Link href={href} id={id} className={cls} data-testid={rest["data-testid"]}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" id={id} onClick={onClick} className={cls} data-testid={rest["data-testid"]}>
      {body}
    </button>
  );
}
