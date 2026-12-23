"use client";

/**
 * On a page that lists what the person asked for («طلباتي»): the way to what customers ask of them.
 * A technician's or a company's jobs, and the open tenders for companies, have their own lists.
 */
import Link from "next/link";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function WorkDoor({ href, icon: Icon, title, body }: { href: string; icon: LucideIcon; title: string; body: string }) {
  const { dir } = useI18n();
  const Chevron = dir === "rtl" ? ChevronLeft : ChevronRight;
  return (
    <Link href={href} className="focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
        <Icon className="size-[22px]" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-muted-foreground">{body}</span>
      </span>
      <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
    </Link>
  );
}
