"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import type { V2Copy } from "@/lib/i18n/v2";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

/** «صباح الخير يا أحمد» before noon, «مساء الخير» after 5 pm, «أهلًا» between. */
export function greet(c: V2Copy, fullName: string): string {
  const first = (fullName || "").trim().split(/\s+/)[0] || "";
  const h = new Date().getHours();
  return h < 12 ? c.home.morning(first) : h >= 17 ? c.home.evening(first) : c.home.hello(first);
}

/** A home section: 17/700 title (+ «الكل»), a skeleton while loading, retry on error. */
export function HomeSection({
  title,
  action,
  loading,
  error,
  onRetry,
  children,
  className,
}: {
  title: string;
  action?: { href: string; label: string };
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  children: ReactNode;
  className?: string;
}) {
  const c = useV2();
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-[17px] font-bold leading-6">{title}</h2>
        {action ? (
          <Link href={action.href} className="focus-ring -my-3 flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text">
            {action.label}
          </Link>
        ) : null}
      </div>
      {loading ? (
        <div aria-busy className="flex flex-col gap-3">
          <div className="skeleton h-[120px] rounded-lg" />
          <div className="skeleton h-[72px] rounded-lg" />
        </div>
      ) : error ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-destructive-soft px-4 py-3 text-[13px] text-destructive">
          {c.home.loadError}
          <button type="button" onClick={onRetry} className="focus-ring min-h-11 rounded-xs font-semibold">
            {c.states.retry}
          </button>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** «فني أو شركة؟ وثّق حسابك» — for the unverified. */
export function VerifyBanner({ className }: { className?: string }) {
  const c = useV2();
  return (
    <Link href="/profile/verification" className={cn("focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 shadow-1", className)}>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
        <BadgeCheck className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[15px] font-semibold">{c.home.verifyBannerTitle}</span>
        <span className="text-[13px] text-muted-foreground">{c.home.verifyBannerBody}</span>
      </span>
      <span className="shrink-0 text-[13px] font-semibold text-action-text">{c.home.verifyBannerCta}</span>
    </Link>
  );
}
