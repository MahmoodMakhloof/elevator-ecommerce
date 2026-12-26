"use client";

/**
 * «دليل الصيانة» on the home, one block for every reader (the app's HomeGuide is its twin). An owner comes to it with a
 * complaint, so it opens on what he sees; a technician or a company works with it, so it opens on the lift itself. The
 * parts under it lead straight to their lessons: names and pictures are in the first HTML, for crawlers too.
 */
import Image from "next/image";
import Link from "next/link";
import { Boxes, ClipboardCheck, ShieldCheck, TriangleAlert } from "lucide-react";
import { guideHref } from "@/components/guides/href";
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from "@/content/guides/tech";
import { useHomeCopy } from "@/lib/i18n/home";
import { cn } from "@/lib/utils";
import { Band, SectionHead, liftClass } from "./parts";

export interface HomeGuide {
  parts: { slug: string; name: string; thumb: string }[];
  /** What owners see most, in their words. */
  complaints: { slug: string; label: string }[];
}

export function GuideSection({ guide, reader }: { guide: HomeGuide; reader: "owner" | "technician" | "company" }) {
  const c = useHomeCopy().guide;
  const copy = c[reader];
  const owner = reader === "owner";
  const chip = "focus-ring inline-flex min-h-11 items-center rounded-full bg-ink-2 px-4 text-sm font-semibold text-ink-foreground transition-colors hover:bg-ink-3";
  const links = [
    { href: "/guides#faults", icon: TriangleAlert, label: c.faults },
    { href: guideHref(SAFETY_GUIDE_SLUG), icon: ShieldCheck, label: c.chain },
    { href: guideHref(VISIT_GUIDE_SLUG), icon: ClipboardCheck, label: c.visit },
  ];
  return (
    <Band id="guide" labelledBy="guide-title" className="bg-background" inner="gap-4 py-6 lg:gap-8 lg:py-12">
      <SectionHead id="guide-title" title={copy.title} lead={copy.lead} link={{ href: "/guides", label: c.open }} compact />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-6">
        <div data-reveal className="flex flex-col overflow-hidden rounded-lg bg-ink text-ink-foreground">
          <div className="flex flex-1 gap-4 pe-3 ps-4 lg:pe-6 lg:ps-6">
            <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-2 py-5 lg:gap-3 lg:py-6">
              <h3 className="m-0 text-xl font-bold leading-[1.45] lg:text-2xl">{copy.head}</h3>
              <p className="m-0 text-sm leading-[1.7] text-on-ink-muted lg:text-base">{copy.body}</p>
              {owner ? null : (
                <Link href="/guides" className="focus-ring press mt-2 inline-flex h-12 items-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
                  <Boxes aria-hidden className="size-5" strokeWidth={1.75} />
                  {c.enter}
                </Link>
              )}
            </div>
            <Image src="/images/guides/lift.webp" alt={c.alt} width={334} height={760} className={cn("mt-3 w-auto shrink-0 self-end object-contain", owner ? "h-36 lg:h-80" : "h-52 lg:h-80")} />
          </div>
          {owner ? (
            <ul className="m-0 flex list-none flex-wrap gap-2 px-4 pb-4 lg:px-6 lg:pb-6">
              {guide.complaints.map((x) => (
                <li key={x.slug}>
                  <Link href={guideHref(x.slug)} className={chip}>
                    {x.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/guides#faults" className={chip}>
                  {c.other}
                </Link>
              </li>
            </ul>
          ) : (
            <ul className="m-0 grid list-none grid-cols-3 border-t border-ink-3! p-0">
              {links.map(({ href, icon: Icon, label }, i) => (
                <li key={href} className={i ? "border-s border-ink-3!" : undefined}>
                  <Link href={href} className="focus-ring flex min-h-16 flex-col items-center justify-center gap-1 px-2 text-center text-[13px] font-semibold hover:bg-ink-2 lg:flex-row lg:gap-2 lg:text-sm">
                    <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* Phones swipe one row; desktop: the grid stands beside the lift. */}
        <ul className="-mx-5 m-0 flex list-none gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible lg:px-0 lg:pb-0">
          {guide.parts.map((p, i) => (
            <li key={p.slug} data-reveal style={{ ["--i" as string]: i % 4 }} className="w-28 shrink-0 lg:w-auto">
              <Link href={guideHref(p.slug)} className={cn("focus-ring flex h-full flex-col overflow-hidden rounded-lg bg-card text-foreground shadow-1", liftClass)}>
                <span className="grid h-20 place-items-center bg-photo p-1 lg:h-auto lg:flex-1 lg:py-3">
                  <img src={p.thumb} alt="" width={320} height={240} loading="lazy" className="size-full max-h-24 object-contain" />
                </span>
                <span className="grid min-h-12 place-items-center px-2 py-2 text-center text-[13px] font-semibold leading-5 lg:text-sm">{p.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Band>
  );
}
