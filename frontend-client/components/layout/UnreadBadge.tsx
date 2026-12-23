"use client";

import { arNew } from "@/lib/i18n/plural";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

/** «3» on a bell or a tab, read out as «3 جديدة». Nothing at zero. */
export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  const c = useV2();
  if (count <= 0) return null;
  return (
    <>
      <span
        aria-hidden
        data-testid="unread-badge"
        className={cn("grid h-[18px] min-w-[18px] place-items-center rounded-full bg-action px-1 text-xs font-bold leading-none text-action-foreground tabular", className)}
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">{c.ar ? `، ${arNew(count)}` : `, ${count} new`}</span>
    </>
  );
}
