"use client";

/**
 * «أدوات مجانية تساعدك قبل أن تطلب» (v12): the free tools a visitor can use
 * before any request: the price calculator, the spec → bill of materials tool,
 * the fault codes and the maintenance guides (with three real guides as
 * links). Then the directory band: browse verified technicians and companies
 * before asking.
 */
import Link from "next/link";
import { BadgeCheck, BookOpen, Building2, Calculator, ChevronLeft, ChevronRight, Cpu, ListChecks, PanelsTopLeft, Search, Wrench, type LucideIcon } from "lucide-react";
import { usePilot } from "@/components/providers/site-config-provider";
import { proRole } from "@/lib/home/pro";
import { useHomeCopy } from "@/lib/i18n/home";
import { isHrefOpen } from "@/lib/pilot";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";
import { ToolArt } from "./DesignArt";
import { Band, SectionHead, goClass, liftClass } from "./parts";

const ART = { calc: "calc", bom: "bom", faults: "codes", guides: "guide" } as const;

export interface HomeGuideLink {
  slug: string;
  title: string;
}

type ToolKey = "calc" | "bom" | "faults" | "guides";
const TOOLS: Array<{ key: ToolKey; href: string; icon: LucideIcon }> = [
  { key: "calc", href: "/elevator-price-calculator", icon: Calculator },
  { key: "bom", href: "/projects/tool", icon: ListChecks },
  { key: "faults", href: "/fault-codes", icon: Cpu },
  { key: "guides", href: "/guides", icon: BookOpen },
];

export function ToolsSection({ guides }: { guides: HomeGuideLink[] }) {
  const c = useHomeCopy();
  const pilot = usePilot();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  const tools = TOOLS.filter((t) => isHrefOpen(pilot, t.href));
  // A technician or a company works with them; the rest use them before asking.
  const trade = useAuthStore((s) => (s.sessionState === "authenticated" ? proRole(s.user) : null));
  return (
    <Band id="tools" labelledBy="tools-title" className="bg-background">
      <SectionHead id="tools-title" title={trade ? c.tools.trade[trade] : c.tools.title} lead={trade ? undefined : c.tools.lead} />
      {/* Design canvas: white cards with their picture on a light band; phones swipe a row. */}
      <ul className="-mx-5 m-0 flex list-none gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 lg:gap-5">
        {tools.map(({ key, href }, i) => {
          const copy = c.tools[key];
          return (
            <li key={key} data-reveal style={{ ["--i" as string]: i }} className="w-[176px] min-w-0 shrink-0 sm:w-auto">
              <Link
                href={href}
                data-testid={`home-tool-${key}`}
                className={cn(liftClass, "focus-ring flex h-full flex-col overflow-hidden rounded-lg bg-card text-foreground shadow-1")}
              >
                <ToolArt kind={ART[key]} className="block h-auto w-full" />
                <span className="flex min-w-0 flex-1 flex-col gap-1 px-3 pb-3 pt-2 sm:p-4">
                  <span className="text-sm font-bold leading-[1.5] sm:text-[17px]">{copy.title}</span>
                  <span className="hidden text-sm leading-[1.7] text-muted-foreground sm:block">{copy.body}</span>
                  <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[13px] font-semibold text-action-text sm:text-sm">
                    {copy.cta}
                    <Arrow aria-hidden className={cn(goClass, "size-4")} strokeWidth={2} />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {guides.length > 0 && isHrefOpen(pilot, "/guides") ? (
        <ul aria-label={c.tools.guides.title} className="m-0 flex list-none flex-wrap gap-2 p-0">
          {guides.map((g) => (
            <li key={g.slug}>
              <Link
                href={`/guides/${encodeURIComponent(g.slug)}`}
                className="focus-ring press inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-sm font-medium hover:border-action hover:text-action-text"
              >
                <BookOpen aria-hidden className="size-4 text-action-text" strokeWidth={1.75} />
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Band>
  );
}

const KINDS: LucideIcon[] = [Wrench, Building2, PanelsTopLeft];

/** «تصفّح الموثّقين قبل أن تطلب»: the directory of verified technicians and companies. */
export function DirectorySection() {
  const c = useHomeCopy();
  const pilot = usePilot();
  if (!isHrefOpen(pilot, "/technicians")) return null;
  return (
    <section aria-labelledby="directory-title" className="bg-card">
      <div className="mx-auto max-w-6xl px-5 py-12 lg:px-8">
        <div className="grid items-center gap-6 rounded-xl bg-background p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-8 lg:p-8">
          <div className="flex flex-col items-start gap-3">
            <span className="text-[13px] font-semibold text-action-text">{c.directory.eyebrow}</span>
            <h2 id="directory-title" className="m-0 text-balance text-[22px] font-bold leading-[1.4] lg:text-[28px]">
              {c.directory.title}
            </h2>
            <p className="m-0 text-[15px] leading-[1.7] text-muted-foreground">{c.directory.body}</p>
            <Link
              href="/technicians"
              data-testid="home-directory-cta"
              className="focus-ring press mt-1 inline-flex h-12 items-center gap-2 rounded-md bg-ink px-6 text-[15px] font-semibold text-ink-foreground hover:bg-ink-2"
            >
              <Search aria-hidden className="size-[18px]" strokeWidth={2} />
              {c.directory.cta}
            </Link>
          </div>
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 lg:gap-3">
            {c.directory.kinds.map((k, i) => {
              const Icon = KINDS[i] ?? Wrench;
              return (
                <li key={k} data-reveal style={{ ["--i" as string]: i }} className="flex flex-col items-center gap-2 rounded-lg bg-background px-2 py-4 text-center">
                  <span aria-hidden className="relative grid size-14 place-items-center rounded-full bg-action-soft text-action-text">
                    <Icon className="size-7" strokeWidth={1.5} />
                    <BadgeCheck className="absolute -bottom-1 -end-1 size-6 rounded-full bg-card text-action" strokeWidth={2} />
                  </span>
                  <span className="text-[13px] font-bold leading-[1.5] lg:text-sm">{k}</span>
                  <span className="sr-only">{c.directory.verified}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

