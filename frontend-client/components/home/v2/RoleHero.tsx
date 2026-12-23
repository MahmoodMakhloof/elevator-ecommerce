"use client";

/**
 * The hero of every signed-in home: a compact band (a photo under a navy veil:
 * greeting + badge, «اسأل مساعد مونترا» with the role's own hint). For a
 * technician and a company, one white card overlaps it with the four shortcuts
 * the role uses every day; what waits is a count on its own shortcut, so the
 * offers and the nearby jobs start on the first screen.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Bell } from "lucide-react";
import { AskAssistant } from "@/components/home/v11/AskAssistant";
import { usePilot } from "@/components/providers/site-config-provider";
import { UnreadBadge } from "@/components/layout/UnreadBadge";
import { useV2 } from "@/lib/i18n/v2";
import { isHrefOpen } from "@/lib/pilot";
import { useUnread } from "@/lib/store/unread.store";
import { cn } from "@/lib/utils";

export interface HeroAction {
  href: string;
  label: string;
  icon: LucideIcon;
  /** How many wait behind it («طلبات الشغل» 3). */
  count?: number;
}

export function RoleHero({
  id,
  title,
  badge,
  actions,
  askPlaceholder,
}: {
  id: string;
  title: string;
  badge?: ReactNode;
  actions?: HeroAction[];
  askPlaceholder: string;
}) {
  const c = useV2();
  const pilot = usePilot();
  const unread = useUnread();
  const open = (actions ?? []).filter((a) => isHrefOpen(pilot, a.href));

  return (
    <header>
      <div className="relative isolate overflow-hidden bg-ink text-white">
        <Image src="/media/cabin-panoramic-glass.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/85" />
        <div
          className={cn(
            "mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-5 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-8 lg:pt-10",
            open.length ? "pb-[68px] lg:pb-24" : "pb-6 lg:pb-10",
          )}
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="m-0 truncate text-[22px] font-bold leading-[1.4] lg:text-2xl">{title}</h1>
              {badge ? <span className="flex flex-wrap items-center gap-2 text-sm text-on-ink-muted">{badge}</span> : null}
            </div>
            <Link href="/notifications" className="focus-ring relative grid size-11 shrink-0 place-items-center rounded-md bg-ink-2 lg:hidden">
              <Bell aria-hidden className="size-5" strokeWidth={1.75} />
              <span className="sr-only">{c.home.notifications}</span>
              <UnreadBadge count={unread} className="absolute -end-1 -top-1 ring-2 ring-ink" />
            </Link>
          </div>
          <AskAssistant id={`${id}-ask`} size="md" placeholder={askPlaceholder} className="lg:max-w-[34rem]" />
        </div>
      </div>

      {open.length ? (
        <div className="relative mx-auto -mt-12 max-w-6xl px-4 lg:-mt-14 lg:px-8">
          <nav aria-label={title} className="grid grid-cols-4 overflow-hidden rounded-lg bg-card px-0.5 shadow-2">
            {open.map(({ href, label, icon: Icon, count }) => (
              <Link
                key={href}
                href={href}
                className="focus-ring press flex flex-col items-center gap-1.5 pb-3 pt-4 text-center text-xs font-semibold leading-snug hover:bg-background min-[380px]:text-[13px] lg:flex-row lg:justify-center lg:gap-3 lg:py-4 lg:text-[15px]"
              >
                <span aria-hidden className="relative grid size-11 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
                  <Icon className="size-[22px]" strokeWidth={1.75} />
                  {count ? (
                    <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-card! bg-action px-1 text-xs font-bold leading-none text-action-foreground tabular">
                      {count > 99 ? "99+" : count}
                    </span>
                  ) : null}
                </span>
                {label}
                {count ? <span className="sr-only">{`، ${count}`}</span> : null}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
