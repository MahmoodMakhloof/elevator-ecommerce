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
import { MotionScene } from "@/components/motion/MotionScene";
import { ProjectCard } from "@/components/projects-gallery/ProjectCard";
import type { CompletedProject } from "@/lib/trust/types";
import { usePilot } from "@/components/providers/site-config-provider";
import { useHomeCopy } from "@/lib/i18n/home";
import { useMotionCopy } from "@/lib/i18n/motion";
import { isHrefOpen } from "@/lib/pilot";
import { cn } from "@/lib/utils";
import { BuildingArt, PartnerArt } from "./DesignArt";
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
    <li key={title} data-reveal style={{ ["--i" as string]: i }} className="flex items-center gap-4 rounded-lg bg-ink-2 p-4">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-ink-3 text-action-on-ink">
        <Icon className="size-6" strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-base font-bold leading-[1.45]">{title}</span>
        <span className="text-sm leading-[1.6] text-on-ink-muted">{body}</span>
      </span>
    </li>
  );
  return (
    <Band labelledBy="network-title" className="bg-ink text-ink-foreground">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
        <h2 id="network-title" className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[36px]">
          {c.network.title}
        </h2>
        <p className="m-0 text-base leading-[1.7] text-on-ink-muted">{c.network.lead}</p>
      </div>
      <div className="relative grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)] lg:gap-8">
        {/* The lines from Montra to each side of the trade (desktop). */}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block">
          {[36, 64].flatMap((x) =>
            [17, 50, 83].map((y) => (
              <line key={`${x}-${y}`} x1="50" y1="50" x2={x} y2={y} stroke="hsl(var(--action-on-ink))" strokeWidth="1.5" strokeDasharray="6 8" vectorEffect="non-scaling-stroke" className={flowClass} />
            )),
          )}
        </svg>
        <ul className="relative m-0 flex list-none flex-col gap-3 p-0">{nodes.slice(0, 3).map(node)}</ul>
        <div aria-hidden className="relative mx-auto hidden size-44 place-items-center rounded-full bg-ink-2 ring-[12px] ring-ink-3 lg:grid">
          <span className="grid size-28 place-items-center rounded-full bg-action text-xl font-bold text-action-foreground">{c.network.hub}</span>
        </div>
        <ul className="relative m-0 flex list-none flex-col gap-3 p-0">{nodes.slice(3).map((n, i) => node(n, i + 3))}</ul>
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
  return (
    <Band labelledBy="why-title" className="bg-background">
      <SectionHead id="why-title" title={c.why.title} lead={c.why.lead} />
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {c.why.items.map(([key, title, body, cta], i) => {
          const { href, icon: Icon } = WHY[key];
          return (
            <li key={key} data-reveal style={{ ["--i" as string]: i }} className="flex flex-col gap-3 rounded-lg bg-card p-5 lg:p-6">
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
 * «مشاريع تُنفَّذ عبر مونترا»: the latest real completed projects when the admin
 * has published some (with the gallery link), otherwise the three building
 * types as illustrations, each opening a new tender.
 */
export function ProjectsSection({ projects = [] }: { projects?: CompletedProject[] }) {
  const c = useHomeCopy();
  const pilot = usePilot();
  if (projects.length > 0) {
    return (
      <Band id="projects" labelledBy="projects-title" className="bg-card">
        <SectionHead
          id="projects-title"
          title={c.projects.title}
          lead={c.projects.lead}
          link={isHrefOpen(pilot, "/projects-gallery") ? { href: "/projects-gallery", label: c.projects.gallery } : undefined}
        />
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
          {projects.map((p, i) => (
            <li key={p.id} data-reveal style={{ ["--i" as string]: i }} className="min-w-0">
              <ProjectCard project={p} headingLevel="h3" />
            </li>
          ))}
        </ul>
      </Band>
    );
  }
  if (!isHrefOpen(pilot, "/tenders/new")) return null;
  return (
    <Band id="projects" labelledBy="projects-title" className="bg-card">
      <SectionHead
        id="projects-title"
        title={c.projects.title}
        lead={c.projects.lead}
        link={isHrefOpen(pilot, "/projects-gallery") ? { href: "/projects-gallery", label: c.projects.gallery } : undefined}
      />
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {c.projects.items.map(([kind, title, body], i) => (
          <li key={kind} data-reveal style={{ ["--i" as string]: i }} className="min-w-0">
            <Link href="/tenders/new" className={cn(liftClass, "focus-ring flex h-full flex-col overflow-hidden rounded-lg bg-background text-foreground")}>
              <BuildingArt kind={kind} className="block h-auto w-full" />
              <span className="flex flex-col gap-1 p-5">
                <span className="text-lg font-bold leading-[1.45]">{title}</span>
                <span className="text-sm leading-[1.7] text-muted-foreground">{body}</span>
                <span className="mt-2 text-sm font-semibold text-action-text">{c.projects.cta}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Band>
  );
}

/** «محتجز داخل المصعد الآن؟»: one calm line before the FAQ. */
export function EmergencyNote() {
  const c = useHomeCopy();
  return (
    <div className="mx-auto max-w-6xl px-5 lg:px-8">
      <p className="m-0 flex items-start gap-3 rounded-lg bg-warning-soft px-4 py-3 text-[15px] leading-[1.7]">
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
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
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
