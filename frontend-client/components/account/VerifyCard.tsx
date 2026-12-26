"use client";

/**
 * The way in for a technician or a company that is not verified yet, said once per page (home,
 * account, provider area): what verification brings and one button. After applying it says the
 * review is running and what helps meanwhile (photos of past work); turned down, it gives the
 * reviewer's reason and the way to send it again. Nothing for guests, customers and verified
 * accounts. Same card as the app's (mobile/apps/customer/src/features/account/VerifyCard.tsx).
 */
import Link from "next/link";
import { BadgeCheck, Check, CircleAlert, Clock, Images } from "lucide-react";
import { useAccountCopy } from "@/lib/i18n/account";
import type { ProStatus } from "@/lib/hooks/useProStatus";
import { cn } from "@/lib/utils";

const FILLED = "focus-ring press flex h-12 items-center justify-center rounded-md bg-action px-6 text-[15px] font-semibold text-action-foreground hover:bg-action-hover";
const OUTLINE = "focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-action! px-6 text-[15px] font-semibold text-action-text hover:bg-action-soft";

/** `quiet`: another button on the page is the filled one. `compact`: one line, on a home that belongs to the work. */
export function VerifyCard({ pro, quiet = false, compact = false, className }: { pro: ProStatus; quiet?: boolean; compact?: boolean; className?: string }) {
  const c = useAccountCopy().verifyCard;
  const { role, state } = pro;
  if (!role || !pro.ready || state === "verified") return null;
  const own = c[role];
  const look =
    state === "pending"
      ? { Icon: Clock, tile: "bg-signal-soft text-signal-soft-foreground", title: c.pending.title, body: c.pending.body }
      : state === "rejected"
        ? { Icon: CircleAlert, tile: "bg-destructive-soft text-destructive", title: c.rejected.title, body: pro.reason ?? c.rejected.body }
        : { Icon: BadgeCheck, tile: "bg-action-soft text-action-text", title: own.title, body: null };

  if (compact)
    return (
      <section data-v2 data-testid="verify-card" className={cn("flex items-center gap-3 rounded-lg bg-card p-3 shadow-1 lg:px-5", className)}>
        <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-md", look.tile)}>
          <look.Icon className="size-[22px]" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[15px] font-bold leading-snug">{look.title}</h2>
          {state === "rejected" ? <p className="m-0 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{look.body}</p> : null}
        </div>
        <Link href={state === "pending" ? "/provider/works" : "/profile/verification"} className={cn(quiet || state === "pending" ? OUTLINE : FILLED, "h-11 shrink-0 px-4 text-sm lg:px-6")}>
          {c.short[state]}
        </Link>
      </section>
    );

  return (
    <section data-v2 data-testid="verify-card" className={cn("flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:p-5", className)}>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-md", look.tile)}>
            <look.Icon className="size-[22px]" strokeWidth={1.75} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="m-0 text-base font-bold leading-snug">{look.title}</h2>
            {look.body ? <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{look.body}</p> : null}
          </div>
        </div>
        {state === "none" ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0 lg:flex-row lg:flex-wrap lg:gap-x-6">
            {own.points.map((p) => (
              <li key={p} className="flex items-center gap-2 text-[13px]">
                <Check aria-hidden className="size-[18px] shrink-0 text-success" strokeWidth={2} />
                {p}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {state === "pending" ? (
        <div className="flex shrink-0 flex-col gap-1 lg:flex-row lg:items-center lg:gap-3">
          <Link href="/provider/works" className={OUTLINE}>
            <Images aria-hidden className="size-5" strokeWidth={1.75} />
            {c.pending.works}
          </Link>
          <Link href="/profile/verification" className="focus-ring flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-semibold text-action-text">
            {c.pending.view}
          </Link>
        </div>
      ) : (
        <Link href="/profile/verification" className={cn(quiet ? OUTLINE : FILLED, "shrink-0")}>
          {state === "rejected" ? c.rejected.action : own.action}
        </Link>
      )}
    </section>
  );
}
