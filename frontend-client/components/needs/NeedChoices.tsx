"use client";

/**
 * «ماذا تحتاج؟»: every choice on one page, grouped (parts, a technician or company, a project
 * or a cabin). Each is a plain link to the existing form, with the service already picked, so it
 * works before the page's code loads and search engines follow it. It was two questions, one
 * after the other. The answers and the destination are tracked (docs/ANALYTICS.md, needs.*).
 */

import { useEffect } from "react";
import Link from "next/link";
import { ArrowUpCircle, Boxes, Building2, Camera, ChevronLeft, ChevronRight, ClipboardCheck, Gavel, MessageCircle, Wrench, type LucideIcon } from "lucide-react";
import { usePilot } from "@/components/providers/site-config-provider";
import { trackUsage } from "@/lib/analytics/usage";
import { openChat } from "@/lib/chat/open";
import { useI18n } from "@/lib/i18n";
import { isHrefOpen } from "@/lib/pilot";
import { proRole } from "@/lib/home/pro";
import { needAnswers, needDestination, needGroups, needHref, type NeedChoice } from "@/lib/needs/route-need";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

const ICON: Record<NeedChoice, LucideIcon> = {
  PARTS: Camera,
  REPAIR: Wrench,
  MAINTENANCE: ClipboardCheck,
  INSTALLATION: Building2,
  MODERNIZATION: ArrowUpCircle,
  PROJECT: Gavel,
  CABIN: Boxes,
};

function track(choice: NeedChoice) {
  for (const answer of needAnswers(choice)) trackUsage("needs.answered", answer);
  trackUsage("needs.routed", { destination: needDestination(choice) });
}

export function NeedChoices() {
  const { t, dir } = useI18n();
  const pilot = usePilot();
  const n = t.needs;
  const Chevron = dir === "rtl" ? ChevronLeft : ChevronRight;

  useEffect(() => {
    trackUsage("needs.opened");
  }, []);

  const trade = useAuthStore((s) => s.sessionState === "authenticated" && !!proRole(s.user));
  // A choice whose section is closed in the pilot area is hidden, as on the home page.
  const groups = needGroups(trade)
    .map((g) => ({ ...g, choices: g.choices.filter((choice) => isHrefOpen(pilot, needHref(choice))) }))
    .filter((g) => g.choices.length > 0);

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 lg:py-10">
      <h1 className="m-0 text-2xl font-bold leading-[1.35] lg:text-[28px]">{n.title}</h1>
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`need-${g.key}`} className="flex flex-col gap-3">
          <h2 id={`need-${g.key}`} className="m-0 text-lg font-bold leading-[1.4]">
            {n.groups[g.key]}
          </h2>
          <ul className={cn("m-0 grid list-none overflow-hidden rounded-lg bg-card p-0 shadow-1", g.choices.length > 1 && "sm:grid-cols-2")}>
            {g.choices.map((choice, i) => {
              const Icon = ICON[choice];
              const copy = n.choices[choice];
              return (
                <li
                  key={choice}
                  className={cn(
                    "flex border-divider!",
                    i > 0 && "border-t",
                    i === 1 && "sm:border-t-0",
                    g.choices.length > 1 && i % 2 === 1 && "sm:border-s",
                  )}
                >
                  <Link
                    href={needHref(choice)}
                    data-testid={`need-choice-${choice.toLowerCase()}`}
                    onClick={() => track(choice)}
                    className="focus-ring flex min-h-[76px] w-full items-center gap-3 px-4 py-3 text-foreground transition-colors hover:bg-background"
                  >
                    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-md bg-action-soft text-action-text">
                      <Icon className="size-[22px]" strokeWidth={1.75} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base font-semibold leading-[1.5]">{copy.title}</span>
                      <span className="text-[13px] leading-[1.6] text-muted-foreground">{copy.hint}</span>
                    </span>
                    <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <button
        type="button"
        onClick={() => openChat()}
        className="focus-ring inline-flex min-h-11 items-center gap-2 self-center rounded-xs text-[15px] font-semibold text-action-text"
      >
        <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
        {n.unsure}
      </button>
    </div>
  );
}
