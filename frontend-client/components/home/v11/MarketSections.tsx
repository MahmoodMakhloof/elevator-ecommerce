"use client";

/**
 * Three v12 bands of the home page:
 *   - UsedSection: the used market in its own band, with its approved motion scene.
 *   - NetworkSection: «مونترا تربط مجال المصاعد كله», the six sides of the trade around Montra.
 *   - PartnersSection: one card per partner (trader, cabin factory, installation
 *     company, technician) and its own way in (#partners, the hero's «انضم كشريك»).
 */
import Link from "next/link";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Factory,
  Home,
  Store,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { MotionScene } from "@/components/motion/MotionScene";
import { usePilot } from "@/components/providers/site-config-provider";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import { isHrefOpen } from "@/lib/pilot";
import { cn } from "@/lib/utils";
import { Band, SectionHead, goClass } from "./parts";

export function UsedSection() {
  const c = useHomeCopy();
  const m = useMotionCopy();
  const pilot = usePilot();
  if (!isHrefOpen(pilot, "/used")) return null;
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  return (
    <Band id="used" labelledBy="used-title" className="bg-action-soft">
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <span className="rounded-sm bg-card px-2 py-1 text-[13px] font-semibold text-action-text">{c.used.eyebrow}</span>
          <h2 id="used-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[32px]">
            {c.used.title}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {c.used.points.map((p) => (
              <li key={p} className="flex items-start gap-2 text-[15px] leading-[1.7] text-muted-foreground">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" strokeWidth={2.5} />
                {p}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/used"
              data-testid="power-cta-used"
              className="focus-ring press inline-flex h-12 items-center justify-center gap-2 rounded-md bg-action px-6 text-[15px] font-semibold text-action-foreground hover:bg-action-hover"
            >
              {c.used.cta}
              <Arrow aria-hidden className="size-[18px]" strokeWidth={2} />
            </Link>
            {isHrefOpen(pilot, "/used/new") ? (
              <Link
                href="/used/new"
                className="focus-ring press inline-flex h-12 items-center justify-center rounded-md border border-border-strong bg-card px-6 text-[15px] font-semibold text-foreground hover:border-action hover:text-action-text"
              >
                {c.used.alt}
              </Link>
            ) : null}
          </div>
        </div>
        <div data-reveal className="overflow-hidden rounded-lg bg-card">
          <MotionScene scene="used" label={m.features.used.alt} />
        </div>
      </div>
    </Band>
  );
}

const NODE_ICONS: LucideIcon[] = [Home, Briefcase, Building2, Wrench, Store, Factory];

export function NetworkSection() {
  const c = useHomeCopy();
  return (
    <Band labelledBy="network-title" className="bg-ink text-ink-foreground">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
        <div className="flex flex-col gap-4">
          <h2 id="network-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[36px]">
            {c.network.title}
          </h2>
          <p className="m-0 text-base leading-[1.7] text-on-ink-muted">{c.network.lead}</p>
          <span aria-hidden className="mt-4 hidden size-28 place-items-center rounded-full bg-ink-2 ring-8 ring-ink-3 lg:grid">
            <span className="text-lg font-bold">{c.network.hub}</span>
          </span>
        </div>
        <ul className="m-0 grid list-none gap-x-8 p-0 sm:grid-cols-2">
          {c.network.nodes.map(([title, body], i) => {
            const Icon = NODE_ICONS[i] ?? BadgeCheck;
            return (
              <li key={title} data-reveal style={{ ["--i" as string]: i }} className="flex gap-4 border-t border-on-ink-line py-5">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-ink-2 text-action-on-ink">
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-base font-bold leading-[1.45]">{title}</span>
                  <span className="text-sm leading-[1.7] text-on-ink-muted">{body}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Band>
  );
}

type PartnerKey = "trader" | "factory" | "company" | "tech";
const PARTNERS: Array<{ key: PartnerKey; href: string; icon: LucideIcon; testId?: string }> = [
  { key: "trader", href: "/join", icon: Store, testId: "home-traders-cta" },
  { key: "factory", href: "/join", icon: Factory },
  { key: "company", href: "/register", icon: Building2 },
  { key: "tech", href: "/register", icon: Wrench },
];

export function PartnersSection() {
  const c = useHomeCopy();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  return (
    <Band id="partners" labelledBy="partners-title" className="bg-card">
      <SectionHead id="partners-title" title={c.partners.title} lead={c.partners.lead} />
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
        {PARTNERS.map(({ key, href, icon: Icon, testId }, i) => {
          const copy = c.partners[key];
          return (
            <li key={key} data-reveal style={{ ["--i" as string]: i }} className="min-w-0">
              <article aria-labelledby={`partner-${key}`} className="flex h-full flex-col gap-3 rounded-lg bg-background p-5 lg:p-6">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-action-text">
                  <span aria-hidden className="grid size-9 place-items-center rounded-md bg-action-soft">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  {copy.tag}
                </span>
                <h3 id={`partner-${key}`} className="m-0 text-lg font-bold leading-[1.45] lg:text-xl">
                  {copy.title}
                </h3>
                <ul className="m-0 flex flex-1 list-none flex-col gap-1 p-0">
                  {copy.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-[15px] leading-[1.7] text-muted-foreground">
                      <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" strokeWidth={2.5} />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link
                  href={href}
                  data-testid={testId}
                  className="focus-ring press group mt-2 inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ink px-6 text-[15px] font-semibold text-ink-foreground hover:bg-ink-2"
                >
                  {copy.cta}
                  <Arrow aria-hidden className={cn(goClass, "size-[18px]")} strokeWidth={2} />
                </Link>
              </article>
            </li>
          );
        })}
      </ul>
    </Band>
  );
}
