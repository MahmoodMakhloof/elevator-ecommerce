"use client";

/**
 * The hero of the technician's and the company's home (2026-12-19, v2):
 * kept short and clean. A compact band (a photo under a navy veil: greeting +
 * badge, «اسأل مساعد مونترا» with the role's own hint), then one white card
 * overlapping it: up to three live numbers and four shortcuts the role uses
 * every day.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Bell } from "lucide-react";
import { AskAssistant } from "@/components/home/v11/AskAssistant";
import { usePilot } from "@/components/providers/site-config-provider";
import { useV2 } from "@/lib/i18n/v2";
import { isHrefOpen } from "@/lib/pilot";
import { cn } from "@/lib/utils";

export interface HeroStat {
  value: number | undefined;
  label: string;
  href: string;
  /** Shown in the action colour when above zero (something new waits). */
  hot?: boolean;
}

export interface HeroAction {
  href: string;
  label: string;
  icon: LucideIcon;
}

export function RoleHero({
  id,
  title,
  badge,
  stats,
  error,
  loading = true,
  actions,
  askPlaceholder,
}: {
  id: string;
  title: string;
  badge?: ReactNode;
  stats?: HeroStat[];
  error?: boolean;
  /** Numbers still loading (skeletons); once done, a missing number shows «—». */
  loading?: boolean;
  actions: HeroAction[];
  askPlaceholder: string;
}) {
  const c = useV2();
  const pilot = usePilot();
  const open = actions.filter((a) => isHrefOpen(pilot, a.href));

  return (
    <header>
      <div className="relative isolate overflow-hidden bg-ink text-white">
        <Image src="/media/cabin-panoramic-glass.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/85" />
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-20 pt-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-8 lg:pb-24 lg:pt-10">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="m-0 truncate text-xl font-bold lg:text-2xl">{title}</h1>
              {badge ? <span className="flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted">{badge}</span> : null}
            </div>
            <Link href="/notifications" aria-label={c.home.notifications} className="focus-ring grid size-11 shrink-0 place-items-center rounded-md bg-ink-2 lg:hidden">
              <Bell aria-hidden className="size-5" strokeWidth={1.75} />
            </Link>
          </div>
          <AskAssistant id={`${id}-ask`} size="md" placeholder={askPlaceholder} className="lg:max-w-[34rem]" />
        </div>
      </div>

      <div className="relative mx-auto -mt-14 max-w-6xl px-4 lg:-mt-14 lg:px-8">
        <div className={cn("grid grid-cols-1 overflow-hidden rounded-lg bg-card shadow-2", stats?.length && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]")}>
          {stats?.length ? (
          <dl className="m-0 grid grid-cols-3 border-b border-divider lg:border-b-0 lg:border-e">
            {stats.map((s, i) => (
              <Link key={s.label} href={s.href} className={cn("focus-ring flex flex-col items-center gap-1 px-2 py-4 text-center hover:bg-background", i > 0 && "border-s border-divider")}>
                <dt className="order-2 text-xs text-muted-foreground">{s.label}</dt>
                <dd className={cn("order-1 m-0 text-xl font-bold tabular lg:text-2xl", s.hot && s.value ? "text-action-text" : "text-foreground")}>
                  {s.value ?? (error || !loading ? "—" : <span className="skeleton inline-block h-6 w-8 rounded-xs align-middle" />)}
                </dd>
              </Link>
            ))}
          </dl>
          ) : null}
          <nav aria-label={title} className="grid grid-cols-4 gap-y-1">
            {open.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="focus-ring press flex flex-col items-center gap-2 px-1 py-4 text-center text-xs font-semibold leading-snug hover:bg-background">
                <span aria-hidden className="grid size-11 place-items-center rounded-full bg-action-soft text-action-text">
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
