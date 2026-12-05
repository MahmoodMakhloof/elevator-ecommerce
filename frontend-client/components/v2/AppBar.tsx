"use client";

/**
 * Screen header of the focused journeys on phones (T-Request, T-Offer,
 * T-Contact, auth): 60px, a 44px back target, the title at 17/700, an
 * optional trailing element. `tone="ink"` is the navy header of T-Offers.
 * From lg up the site header takes over, so callers usually add lg:hidden.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function BackButton({ href, onClick, label, tone = "light" }: { href?: string; onClick?: () => void; label: string; tone?: "light" | "ink" }) {
  const { dir } = useI18n();
  // Back points to the reading start: right in Arabic, left in English.
  const Icon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const cls = cn(
    "focus-ring grid size-11 shrink-0 place-items-center rounded-md transition-colors duration-200",
    tone === "ink" ? "text-white hover:bg-ink-2" : "text-foreground hover:bg-muted",
  );
  const icon = <Icon aria-hidden className="size-[22px]" strokeWidth={1.75} />;
  if (href) {
    return (
      <Link href={href} aria-label={label} className={cls}>
        {icon}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      {icon}
    </button>
  );
}

export function AppBar({
  title,
  back,
  trailing,
  tone = "light",
  border = true,
  className,
  children,
  as: Tag = "h1",
}: {
  title?: React.ReactNode;
  back?: { href?: string; onClick?: () => void; label: string };
  trailing?: React.ReactNode;
  tone?: "light" | "ink" | "plain";
  border?: boolean;
  className?: string;
  children?: React.ReactNode;
  as?: "h1" | "h2" | "p";
}) {
  return (
    <header
      className={cn(
        tone === "ink" ? "bg-ink text-white" : tone === "plain" ? "bg-transparent" : "bg-card",
        tone === "light" && border && "border-b border-border",
        className,
      )}
    >
      <div className="flex h-[60px] items-center gap-1 pe-4 ps-2">
        {back ? <BackButton {...back} tone={tone === "ink" ? "ink" : "light"} /> : <span className="w-2" />}
        {title ? <Tag className="m-0 min-w-0 flex-1 truncate text-[17px] font-bold">{title}</Tag> : <span className="flex-1" />}
        {trailing}
      </div>
      {children}
    </header>
  );
}
