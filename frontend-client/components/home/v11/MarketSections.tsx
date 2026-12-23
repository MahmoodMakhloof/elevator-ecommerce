"use client";

/**
 * Three v12 bands of the home page:
 *   - UsedSection: the used market in its own band, with its approved motion scene.
 *   - NetworkSection: «سوق المصاعد كله على مونترا», the six sides of the trade around Montra.
 *   - PartnersSection: one card per partner (trader, cabin factory, installation
 *     company, technician) and its own way in (#partners, the hero's «انضم كشريك»).
 */
import Link from "next/link";
import { useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  Gift,
  ShieldCheck,
  Siren,
  Tag,
  ChevronRight,
  Factory,
  Home,
  Store,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { MontraMarkMono } from "@/components/brand/MontraLogo";
import { MotionScene } from "@/components/motion/MotionScene";
import { usePilot } from "@/components/providers/site-config-provider";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import { isHrefOpen } from "@/lib/pilot";
import { cn } from "@/lib/utils";
import { BuildingArt, PartnerArt } from "./DesignArt";
import s from "./home.module.css";
import { Band, SectionHead, TextLink, flowClass, goClass, liftClass } from "./parts";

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
  const nodes = c.network.nodes.map(([title, body], i) => ({ title, body, Icon: NODE_ICONS[i] ?? BadgeCheck }));
  const node = ({ title, body, Icon }: (typeof nodes)[number], i: number) => (
    <li key={title} data-reveal style={{ ["--i" as string]: i }} className="flex items-center gap-4 rounded-lg bg-card p-4 shadow-1">
      <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
        <Icon className="size-6" strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-[17px] font-bold leading-[1.5]">{title}</span>
        <span className="text-sm leading-[1.7] text-muted-foreground">{body}</span>
      </span>
    </li>
  );
  const hub = (size: "md" | "lg") => (
    <span aria-hidden className={cn("relative grid place-items-center", size === "lg" ? "size-48" : "size-24")}>
      <span className={cn("absolute inset-0 rounded-full bg-action-soft", s.twinkle)} />
      <span className={cn("absolute rounded-full bg-action-soft brightness-95", size === "lg" ? "inset-6" : "inset-3")} />
      <span className={cn("relative flex flex-col items-center justify-center gap-1 rounded-full bg-ink text-ink-foreground shadow-2", size === "lg" ? "size-28" : "size-16")}>
        <MontraMarkMono className={size === "lg" ? "h-8 w-auto" : "h-5 w-auto"} />
        <span className={cn("font-bold", size === "lg" ? "text-sm" : "text-xs")}>{c.network.hub}</span>
      </span>
    </span>
  );
  // Phones: the six sides on a ring around Montra, joined to it (a network).
  const ring = [-90, -30, 30, 90, 150, 210].map((deg) => {
    const r = (deg * Math.PI) / 180;
    return { x: 50 + 37 * Math.cos(r), y: 50 + 37 * Math.sin(r) };
  });
  return (
    <Band labelledBy="network-title" className="bg-background">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
        <h2 id="network-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[30px]">
          {c.network.title}
        </h2>
        <p className="m-0 text-base leading-[1.7] text-muted-foreground">{c.network.lead}</p>
      </div>

      <div className="relative mx-auto my-4 aspect-square w-full max-w-[22rem] lg:hidden">
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full">
          <circle cx="50" cy="50" r="37" fill="none" stroke="hsl(var(--action))" strokeOpacity="0.18" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {ring.map((p, i) => (
            <line key={i} x1="50" y1="50" x2={p.x} y2={p.y} stroke="hsl(var(--action))" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" className={flowClass} />
          ))}
        </svg>
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">{hub("md")}</span>
        <ul className="m-0 list-none p-0">
          {nodes.map(({ title, Icon }, i) => (
            <li
              key={title}
              data-reveal
              style={{ ["--i" as string]: i, left: `${ring[i].x}%`, top: `${ring[i].y}%` }}
              className="absolute size-12 -translate-x-1/2 -translate-y-1/2"
            >
              <span aria-hidden className="grid size-12 place-items-center rounded-full bg-card text-action-text shadow-2">
                <Icon className="size-5" strokeWidth={1.75} />
              </span>
              {/* The name sits on the outer side, away from the lines. */}
              <span
                className={cn(
                  "absolute left-1/2 w-24 -translate-x-1/2 rounded-xs bg-card px-1 text-center text-xs font-bold leading-snug",
                  ring[i].y < 50 ? "bottom-full mb-1" : "top-full mt-1",
                )}
              >
                {title}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative hidden items-center gap-14 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {/* The lines from Montra to each side of the trade. */}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          {[36, 64].flatMap((x) =>
            [17, 50, 83].map((y) => (
              <line key={`${x}-${y}`} x1="50" y1="50" x2={x} y2={y} stroke="hsl(var(--action))" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="6 8" vectorEffect="non-scaling-stroke" className={flowClass} />
            )),
          )}
        </svg>
        <ul className="relative m-0 flex list-none flex-col gap-4 p-0">{nodes.slice(0, 3).map(node)}</ul>
        {hub("lg")}
        <ul className="relative m-0 flex list-none flex-col gap-4 p-0">{nodes.slice(3).map((n, i) => node(n, i + 3))}</ul>
      </div>
    </Band>
  );
}

const WHY: Record<"warranty" | "rewards" | "pro", { href: string; icon: LucideIcon }> = {
  warranty: { href: "/warranty", icon: ShieldCheck },
  rewards: { href: "/rewards", icon: Gift },
  pro: { href: "/register", icon: Tag },
};

export function WhySection() {
  const c = useHomeCopy();
  const pilot = usePilot();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  return (
    <Band labelledBy="why-title" className="bg-background" inner="gap-5 pt-0 lg:gap-8 lg:pt-4">
      <SectionHead id="why-title" title={c.why.title} lead={c.why.lead} compact />
      {/* Phones: three rows of one card. */}
      <ul className="m-0 list-none rounded-lg bg-card p-0 shadow-1 md:hidden">
        {c.why.items.map(([key, title, , , short], i) => {
          const { href, icon: Icon } = WHY[key];
          if (!isHrefOpen(pilot, href)) return null;
          return (
            <li key={key} className={cn(i > 0 && "border-t border-divider!")}>
              <Link href={href} className="focus-ring flex min-h-[72px] items-center gap-3 rounded-lg px-4 py-3">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                  <Icon className="size-[22px]" strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold leading-[1.6]">{title}</span>
                  <span className="text-sm leading-[1.6] text-muted-foreground">{short}</span>
                </span>
                <Arrow aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
              </Link>
            </li>
          );
        })}
      </ul>
      <ul className="m-0 hidden list-none gap-4 p-0 md:grid md:grid-cols-3">
        {c.why.items.map(([key, title, body, cta], i) => {
          const { href, icon: Icon } = WHY[key];
          return (
            <li key={key} data-reveal style={{ ["--i" as string]: i }} className="flex flex-col gap-3 rounded-lg bg-card p-5 shadow-1 lg:p-6">
              <span aria-hidden className="grid size-12 place-items-center rounded-lg bg-action-soft text-action-text">
                <Icon className="size-6" strokeWidth={1.5} />
              </span>
              <h3 className="m-0 text-lg font-bold leading-[1.45]">{title}</h3>
              <p className="m-0 flex-1 text-[15px] leading-[1.7] text-muted-foreground">{body}</p>
              {isHrefOpen(pilot, href) ? <TextLink href={href}>{cta}</TextLink> : null}
            </li>
          );
        })}
      </ul>
    </Band>
  );
}

/**
 * «مشاريع تُنفَّذ عبر مونترا» (design canvas): the three building types as
 * illustrations, each opening a new tender, and the gallery link. Phones
 * swipe them as a row; wider screens show the three side by side.
 */
export function ProjectsSection() {
  const c = useHomeCopy();
  const pilot = usePilot();
  if (!isHrefOpen(pilot, "/tenders/new")) return null;
  return (
    <Band id="projects" labelledBy="projects-title" className="bg-card">
      <SectionHead
        id="projects-title"
        title={c.projects.title}
        lead={c.projects.lead}
        link={isHrefOpen(pilot, "/projects-gallery") ? { href: "/projects-gallery", label: c.projects.gallery } : undefined}
      />
      <ul className="-mx-5 m-0 flex list-none gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
        {c.projects.items.map(([kind, title, body], i) => (
          <li key={kind} data-reveal style={{ ["--i" as string]: i }} className="w-[232px] min-w-0 shrink-0 md:w-auto">
            <Link href="/tenders/new" className={cn(liftClass, "focus-ring flex h-full flex-col overflow-hidden rounded-lg bg-background text-foreground")}>
              <BuildingArt kind={kind} className="block h-auto w-full" />
              <span className="flex flex-col gap-1 px-3 pb-3 pt-2 md:p-5">
                <span className="text-sm font-bold leading-[1.45] md:text-lg">{title}</span>
                <span className="hidden text-sm leading-[1.7] text-muted-foreground md:block">{body}</span>
                <span className="mt-2 hidden text-sm font-semibold text-action-text md:block">{c.projects.cta}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Band>
  );
}

/** «محتجز داخل المصعد الآن؟»: one calm line closing the FAQ band. */
export function EmergencyNote() {
  const c = useHomeCopy();
  return (
    <div>
      <p className="m-0 flex items-start gap-3 rounded-lg bg-warning-soft px-4 py-3 text-sm leading-[1.7]">
        <Siren aria-hidden className="mt-1 size-5 shrink-0 text-warning-text" strokeWidth={1.75} />
        <span>
          <strong className="font-bold">{c.emergency.title}</strong> <span className="text-muted-foreground">{c.emergency.body}</span>
        </span>
      </p>
    </div>
  );
}

type PartnerKey = "trader" | "factory" | "company" | "tech";
const PARTNER_ART = { trader: "trader", factory: "factory", company: "installer", tech: "tech" } as const;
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
    <Band id="partners" labelledBy="partners-title" className="bg-ink text-ink-foreground">
      <div className="flex flex-col gap-2">
        <h2 id="partners-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[32px]">
          {c.partners.title}
        </h2>
        <p className="m-0 text-base leading-[1.7] text-on-ink-muted">{c.partners.lead}</p>
      </div>
      <PartnerTabs />
      <ul className="m-0 hidden list-none gap-4 p-0 md:grid md:grid-cols-2">
        {PARTNERS.map(({ key, href, icon: Icon, testId }, i) => {
          const copy = c.partners[key];
          return (
            <li key={key} data-reveal style={{ ["--i" as string]: i }} className="min-w-0">
              <article aria-labelledby={`partner-${key}`} className="grid h-full items-center gap-5 rounded-lg bg-ink-2 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:p-6">
                <PartnerArt kind={PARTNER_ART[key]} className="block h-auto w-full rounded-md max-sm:hidden" />
                <div className="flex h-full flex-col gap-3">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-action-on-ink">
                  <span aria-hidden className="grid size-9 place-items-center rounded-md bg-ink-3">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  {copy.tag}
                </span>
                <h3 id={`partner-${key}`} className="m-0 text-lg font-bold leading-[1.45] lg:text-xl">
                  {copy.title}
                </h3>
                <ul className="m-0 flex flex-1 list-none flex-col gap-1 p-0">
                  {copy.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-[15px] leading-[1.7] text-on-ink-muted">
                      <Check aria-hidden className="mt-1 size-4 shrink-0 text-action-on-ink" strokeWidth={2.5} />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link
                  href={href}
                  data-testid={testId}
                  className="focus-ring press group mt-2 inline-flex h-12 items-center justify-center gap-2 rounded-md bg-card px-6 text-[15px] font-semibold text-foreground hover:bg-action-soft"
                >
                  {copy.cta}
                  <Arrow aria-hidden className={cn(goClass, "size-[18px]")} strokeWidth={2} />
                </Link>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </Band>
  );
}

/** Phones (design canvas): one partner at a time, picked from four tabs. */
function PartnerTabs() {
  const c = useHomeCopy();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  const [key, setKey] = useState<PartnerKey>("trader");
  const partner = PARTNERS.find((p) => p.key === key) ?? PARTNERS[0];
  const copy = c.partners[partner.key];
  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div role="tablist" aria-label={c.partners.title} className="grid grid-cols-4 gap-1 rounded-lg bg-ink-3 p-1">
        {PARTNERS.map((p) => (
          <button
            key={p.key}
            type="button"
            role="tab"
            id={`partner-tab-${p.key}`}
            aria-selected={p.key === key}
            aria-controls="partner-panel"
            onClick={() => setKey(p.key)}
            className={cn(
              "focus-ring min-h-11 rounded-md px-1 text-[13px] font-semibold",
              p.key === key ? "bg-card text-foreground" : "text-on-ink-muted",
            )}
          >
            {c.partners[p.key].tab}
          </button>
        ))}
      </div>
      <div id="partner-panel" role="tabpanel" aria-labelledby={`partner-tab-${partner.key}`} className="flex flex-col gap-3 rounded-lg bg-ink-2 p-4">
        <PartnerArt kind={PARTNER_ART[partner.key]} className="block h-auto w-full rounded-md" />
        <h3 className="m-0 mt-1 text-lg font-bold leading-[1.45]">{copy.title}</h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {copy.points.map((pt) => (
            <li key={pt} className="flex items-start gap-2 text-sm leading-[1.7] text-on-ink-muted">
              <Check aria-hidden className="mt-1 size-4 shrink-0 text-action-on-ink" strokeWidth={2.5} />
              {pt}
            </li>
          ))}
        </ul>
        <Link
          href={partner.href}
          data-testid={partner.testId ? `${partner.testId}-phone` : undefined}
          className="focus-ring press mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-md bg-card text-[15px] font-semibold text-foreground"
        >
          {copy.cta}
          <Arrow aria-hidden className="size-[18px]" strokeWidth={2} />
        </Link>
      </div>
    </div>
  );
}
