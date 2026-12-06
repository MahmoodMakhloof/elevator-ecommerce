"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Eye, Factory, Palette, Truck, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CABIN_SHOTS } from "@/lib/home/cabin-shots";
import { offerRequestHref } from "@/lib/services/offer-request";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Montra Cabin Studio on the home page (redesign, 2026-12-06): a showroom.
 *
 * One ink panel (the section's hero, the only navy surface here) holds the
 * pitch and a large photo stage with a style switcher; under both, the
 * journey as a four-step strip (design · see the price · order from a
 * verified factory · track manufacturing and shipping). One primary action
 * («ابدأ التصميم»), one secondary («تصميمات جاهزة»), and the single
 * reassurance line: the factory makes and ships the cabin, the customer's
 * own technician installs it, with a link to request one.
 *
 * Photos only (lib/home/cabin-shots.ts); no three.js on the home page. The
 * switcher crossfades in 300ms; reduced motion makes it instant (globals.css).
 * Desktop: pitch on the start side, stage on the end side. Phone: pitch,
 * stage, switcher, steps, then the actions in the thumb zone.
 */
export function CabinShowcaseSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const lang = locale === "ar" ? "ar" : "en";
  const [activeId, setActiveId] = useState(CABIN_SHOTS[0].id);

  const steps: { icon: LucideIcon; title: string }[] = [
    { icon: Palette, title: L("صمّم", "Design") },
    { icon: Eye, title: L("شاهد السعر", "See the price") },
    { icon: Factory, title: L("اطلب من مصنع موثّق", "Order from a verified factory") },
    { icon: Truck, title: L("تتبّع التصنيع والشحن", "Track manufacturing and shipping") },
  ];

  const actions = (
    <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
      <Button size="lg" variant="electric" asChild className="w-full sm:w-auto">
        <Link href="/studio">
          {L("ابدأ التصميم", "Start designing")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </Button>
      <Button
        size="lg"
        variant="outline"
        asChild
        className="w-full border-on-ink-line bg-transparent text-ink-foreground hover:border-on-ink-muted hover:bg-ink-2 sm:w-auto"
      >
        <Link href="/studio?tool=references">{L("تصميمات جاهزة", "Ready designs")}</Link>
      </Button>
    </div>
  );

  const installNote = (
    <p className="flex items-start gap-2 text-[13px] leading-relaxed text-on-ink-muted">
      <Wrench className="mt-1 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span>
        {L(
          "يصنّع المصنع الكابينة ويشحنها إليك، ويركّبها فنيّك أو شركتك بعد الاستلام.",
          "The factory builds and ships the cabin; your technician or company installs it on delivery.",
        )}{" "}
        <Link
          href={offerRequestHref("installation", { title: L("تركيب كابينة مصعد", "Installing an elevator cabin") })}
          className="focus-ring inline-flex min-h-11 items-center rounded-sm font-medium text-action-on-ink underline underline-offset-4 hover:text-ink-foreground"
        >
          {L("اطلب فني للتركيب", "Request an installer")}
        </Link>
      </span>
    </p>
  );

  return (
    <section id="cabin-studio" aria-labelledby="cabin-studio-title" className="py-12">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="overflow-hidden rounded-xl bg-ink text-ink-foreground shadow-2">
          <div className="grid grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:p-12">
            {/* Pitch */}
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-action-on-ink">{L("استوديو مونترا للكبائن", "Montra Cabin Studio")}</p>
              <h2 id="cabin-studio-title" className="mt-2 text-2xl font-bold leading-[1.35] md:text-[28px]">
                {L("صمّم كابينة مصعدك، واطلبها من مصنع موثّق", "Design your elevator cabin, then order it from a verified factory")}
              </h2>
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-on-ink-muted">
                {L(
                  "اختر النمط والخامات وشاهد السعر يتغيّر أمامك، ثم اطلبها من مصانع الكبائن الموثّقة على مونترا وتابع تصنيعها وشحنها.",
                  "Pick the style and finishes and watch the price update, then order from verified cabin factories on Montra and follow its manufacturing and shipping.",
                )}
              </p>
              <div className="mt-8 hidden lg:block">{actions}</div>
              <div className="mt-4 hidden lg:block">{installNote}</div>
            </div>

            {/* Stage: the photo is the hero; the switcher sits over its foot from sm up. */}
            <div className="lg:col-span-7">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ink-2 sm:aspect-[16/11]">
                {CABIN_SHOTS.map((shot, index) => {
                  const active = shot.id === activeId;
                  return (
                    <Image
                      key={shot.id}
                      src={shot.src}
                      alt={active ? shot.alt[lang] : ""}
                      fill
                      sizes="(min-width: 1024px) 55vw, 100vw"
                      loading={index === 0 ? "eager" : "lazy"}
                      aria-hidden={!active}
                      className={cn(
                        "object-cover transition-opacity duration-300 ease-out",
                        active ? "opacity-100" : "opacity-0",
                      )}
                    />
                  );
                })}
                <div
                  role="group"
                  aria-label={L("جرّب نمطًا", "Try a style")}
                  className="absolute inset-x-4 bottom-4 hidden gap-1 rounded-md bg-ink/70 p-1 backdrop-blur-md sm:flex"
                >
                  <StyleButtons activeId={activeId} onPick={setActiveId} lang={lang} />
                </div>
              </div>
              <div
                role="group"
                aria-label={L("جرّب نمطًا", "Try a style")}
                className="mt-3 flex gap-1 rounded-md bg-ink-2 p-1 sm:hidden"
              >
                <StyleButtons activeId={activeId} onPick={setActiveId} lang={lang} />
              </div>
            </div>

            {/* The journey, under both columns. */}
            <ol
              aria-label={L("كيف يعمل الاستوديو", "How the studio works")}
              className="grid grid-cols-2 gap-4 border-t border-on-ink-line pt-6 sm:grid-cols-4 lg:col-span-12"
            >
              {steps.map(({ icon: Icon, title }, i) => (
                <li key={title} className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-ink-2 text-action-on-ink">
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="tabular block text-xs text-on-ink-muted">{i + 1}</span>
                    <span className="block text-sm font-semibold leading-snug">{title}</span>
                  </span>
                </li>
              ))}
            </ol>

            <div className="lg:hidden">
              {actions}
              <div className="mt-4">{installNote}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StyleButtons({
  activeId,
  onPick,
  lang,
}: {
  activeId: string;
  onPick: (id: string) => void;
  lang: "ar" | "en";
}) {
  return (
    <>
      {CABIN_SHOTS.map((shot) => {
        const active = shot.id === activeId;
        return (
          <button
            key={shot.id}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(shot.id)}
            className={cn(
              "press focus-ring flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-sm px-3 text-sm font-semibold",
              active ? "bg-card text-ink" : "text-on-ink-muted hover:text-ink-foreground",
            )}
          >
            {shot.label[lang]}
          </button>
        );
      })}
    </>
  );
}
