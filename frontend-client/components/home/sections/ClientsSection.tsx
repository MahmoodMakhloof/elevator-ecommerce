"use client";

import { useI18n } from "@/lib/i18n";
import { clientName, type ShowcaseClient } from "@/lib/trust/types";

/** Logos per half-track: short lists are repeated so the strip fills even a 2560px screen (14 × 13rem slots). */
const MIN_PER_TRACK = 14;

/**
 * "أهم عملائنا": client logos managed from the admin dashboard, scrolling in
 * an endless strip (paused on hover; static for reduced motion). The logos
 * stand on their own: no tile, border or background (owner's call, 2026-10-16).
 * Each slot is 24vw wide (capped at 13rem; logos up to 7rem tall on desktop, enlarged at the owner's request 2026-12-06), so about four whole logos are on
 * screen at any width, with small gaps between them.
 * Renders nothing until at least one logo is published.
 */
export function ClientsSection({ clients }: { clients: ShowcaseClient[] }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  if (clients.length === 0) return null;

  const repeat = Math.max(1, Math.ceil(MIN_PER_TRACK / clients.length));
  const half = Array.from({ length: repeat }, () => clients).flat();

  const tile = (c: ShowcaseClient, i: number, hidden: boolean) => {
    const name = clientName(c, locale);
    const logo = (
      <img src={c.logo} alt={hidden ? "" : name} loading="lazy" className="max-h-16 w-auto max-w-full object-contain sm:max-h-28" />
    );
    return (
      <li key={`${c.id}-${i}`} aria-hidden={hidden || undefined} className="w-[24vw] max-w-[13rem] shrink-0 px-2 sm:px-4">
        {c.website && !hidden ? (
          <a
            href={c.website}
            target="_blank"
            rel="noopener noreferrer"
            title={name}
            className="flex h-20 items-center justify-center transition-opacity hover:opacity-80 sm:h-32"
          >
            {logo}
          </a>
        ) : (
          <div
            title={name}
            className="flex h-20 items-center justify-center sm:h-32"
          >
            {logo}
          </div>
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="clients-title" className="py-9 md:py-14">
      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <div className="mx-auto mb-6 max-w-2xl text-center md:mb-8">
          <p className="text-sm font-semibold text-electric md:text-base">
            {L("ثقتهم دليل تميّزنا", "Their trust is our proof")}
          </p>
          <h2 id="clients-title" className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl md:text-4xl">
            {L("أهم عملائنا", "Our key clients")}
          </h2>
          <p className="mt-3 text-muted-foreground">
            {L("جهات وشركات كبيرة اختارت مونترا لمصاعد مشاريعها.", "Major institutions and developers chose Montra for their elevators.")}
          </p>
        </div>
      </div>

      <div className="clients-marquee group relative overflow-hidden" dir={locale === "ar" ? "rtl" : "ltr"}>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 start-0 z-10 w-6 bg-gradient-to-r from-background to-transparent rtl:bg-gradient-to-l sm:w-24" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 end-0 z-10 w-6 bg-gradient-to-l from-background to-transparent rtl:bg-gradient-to-r sm:w-24" />
        <ul className="clients-marquee-track flex w-max py-2 group-hover:[animation-play-state:paused]">
          {half.map((c, i) => tile(c, i, i >= clients.length))}
          {half.map((c, i) => tile(c, i + half.length, true))}
        </ul>
      </div>
    </section>
  );
}
