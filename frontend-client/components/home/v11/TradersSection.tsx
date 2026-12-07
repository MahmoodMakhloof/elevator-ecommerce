"use client";

/**
 * For the supply side: parts traders and cabin factories. What they get, in
 * four lines, and one action into /join (the page's second filled button,
 * alone on its screen).
 */
import Link from "next/link";
import { BadgeCheck, Factory, FileStack, Inbox, type LucideIcon } from "lucide-react";
import { useHomeCopy } from "@/lib/i18n/home";
import { Band } from "./parts";

const ICONS: LucideIcon[] = [Inbox, FileStack, Factory, BadgeCheck];

export function TradersSection() {
  const c = useHomeCopy();
  return (
    <Band id="traders" labelledBy="traders-title" className="bg-card">
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <h2 id="traders-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[32px]">
            {c.traders.title}
          </h2>
          <p className="m-0 max-w-[34rem] text-base leading-[1.7] text-muted-foreground">{c.traders.body}</p>
          <Link
            href="/join"
            data-testid="home-traders-cta"
            className="focus-ring press mt-2 inline-flex h-12 w-full items-center justify-center rounded-md bg-action px-6 text-[15px] font-semibold text-action-foreground hover:bg-action-hover sm:w-auto"
          >
            {c.traders.cta}
          </Link>
        </div>
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {c.traders.points.map((p, i) => {
            const Icon = ICONS[i] ?? BadgeCheck;
            return (
              <li key={p} data-reveal style={{ ["--i" as string]: i }} className="flex items-center gap-3 rounded-lg bg-background p-4">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                <span className="text-[15px] font-medium leading-snug">{p}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Band>
  );
}
