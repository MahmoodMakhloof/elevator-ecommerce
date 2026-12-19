"use client";

/**
 * The navy hero of the technician's and the company's home (2026-12-19):
 * greeting and badge, the role's line, three live numbers, the role's main
 * job as one big action (nearby jobs for a technician, a whole-project
 * request for a company) with three smaller ones, and «اسأل مساعد مونترا»
 * with questions this role actually asks. Numbers come from the role's home
 * summary; while it loads they show a skeleton.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Bell, ChevronLeft, ChevronRight } from "lucide-react";
import { AskAssistant } from "@/components/home/v11/AskAssistant";
import { usePilot } from "@/components/providers/site-config-provider";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import { isHrefOpen } from "@/lib/pilot";
import { openChat } from "@/lib/chat/open";
import { cn } from "@/lib/utils";

export interface HeroStat {
  value: number | undefined;
  label: string;
  href: string;
  /** Highlighted (something new is waiting). */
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
  tagline,
  stats,
  error,
  primary,
  actions,
  askPlaceholder,
  prompts,
}: {
  id: string;
  title: string;
  badge?: ReactNode;
  tagline: string;
  stats: HeroStat[];
  error: boolean;
  primary: HeroAction & { body: string };
  actions: HeroAction[];
  askPlaceholder: string;
  prompts: string[];
}) {
  const c = useV2();
  const pilot = usePilot();
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  const open = actions.filter((a) => isHrefOpen(pilot, a.href));
  const PrimaryIcon = primary.icon;

  return (
    <header className="relative overflow-hidden bg-ink text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(var(--color-ink-2)_1px,transparent_1px),linear-gradient(90deg,var(--color-ink-2)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="relative mx-auto grid max-w-6xl gap-5 px-4 pb-6 pt-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:px-8 lg:py-10">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="m-0 truncate text-xl font-bold lg:text-3xl">{title}</h1>
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-on-ink-muted lg:text-sm">
                {badge}
                {tagline}
              </span>
            </div>
            <Link href="/notifications" aria-label={c.home.notifications} className="focus-ring grid size-11 shrink-0 place-items-center rounded-md bg-ink-2 lg:hidden">
              <Bell aria-hidden className="size-5" strokeWidth={1.75} />
            </Link>
          </div>

          <dl className="m-0 grid grid-cols-3 gap-2">
            {stats.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className={cn(
                  "focus-ring press flex flex-col gap-1 rounded-md border px-3 py-2 lg:px-4 lg:py-3",
                  s.hot && s.value ? "border-action bg-action/20" : "border-on-ink-line bg-ink-2",
                )}
              >
                <dt className="order-2 truncate text-xs text-on-ink-muted">{s.label}</dt>
                <dd className="order-1 m-0 text-xl font-bold tabular lg:text-2xl">
                  {s.value ?? (error ? "—" : <span className="skeleton inline-block h-6 w-8 rounded-xs align-middle" />)}
                </dd>
              </Link>
            ))}
          </dl>

          <div className="hidden flex-col gap-3 lg:flex">
            <AskAssistant id={`${id}-ask-desktop`} size="md" placeholder={askPlaceholder} />
            <Prompts prompts={prompts} />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Link href={primary.href} className="focus-ring press group flex items-center gap-4 rounded-lg bg-action p-4 text-white shadow-2 lg:p-6">
            <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-md bg-action-hover lg:size-14">
              <PrimaryIcon className="size-6 lg:size-7" strokeWidth={1.75} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-base font-bold lg:text-lg">{primary.label}</span>
              <span className="text-[13px] text-action-foreground opacity-80">{primary.body}</span>
            </span>
            <Chevron aria-hidden className="size-5 shrink-0 transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" strokeWidth={1.75} />
          </Link>
          <div className={cn("grid gap-2", open.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
            {open.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="focus-ring press flex h-[84px] flex-col items-center justify-center gap-2 rounded-md bg-ink-2 px-2 text-center text-[13px] font-semibold hover:bg-ink-3">
                <Icon aria-hidden className="size-[22px] text-action-on-ink" strokeWidth={1.75} />
                {label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:hidden">
          <AskAssistant id={`${id}-ask`} size="md" placeholder={askPlaceholder} />
          <Prompts prompts={prompts} />
        </div>
      </div>
    </header>
  );
}

/** Questions this role asks, one tap to send to the assistant. */
function Prompts({ prompts }: { prompts: string[] }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
      {prompts.map((p) => (
        <AskChip key={p} text={p} />
      ))}
    </div>
  );
}

function AskChip({ text }: { text: string }) {
  return (
    <button
      type="button"
      onClick={() => openChat(text)}
      className="focus-ring press shrink-0 whitespace-nowrap rounded-full border border-on-ink-line bg-ink-2 px-3 py-2 text-[13px] text-white hover:border-action"
    >
      {text}
    </button>
  );
}
