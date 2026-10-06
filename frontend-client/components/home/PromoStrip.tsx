"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** An admin banner from `GET /banners?activeOnly=true`. */
export interface HeroBanner {
  id: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  eyebrow?: string | null;
  eyebrowAr?: string | null;
  image?: string | null;
  link?: string | null;
  /** Legacy hero service keys; the promo strip no longer renders them. */
  services?: unknown;
}

/**
 * Promo strip (spec §4.3): the admin banners that used to rotate in the hero,
 * now a slim row of offer cards. It never moves on its own — the visitor
 * swipes (scroll-snap) on phones or uses the arrow buttons from md up — so
 * there is nothing to pause and nothing that ignores reduced motion. Renders
 * nothing when there are no active banners.
 */
export function PromoStrip({ banners }: { banners: HeroBanner[] }) {
  const { locale, dir } = useI18n();
  const track = useRef<HTMLUListElement>(null);
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  // Arrows only when the cards really overflow the track (measured, not guessed
  // from the count). They overlay the track, so showing them never shifts layout.
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [banners.length]);

  if (banners.length === 0) return null;

  // With no linked card there is nothing focusable inside, so the scroller
  // itself takes focus and scrolls with the arrow keys.
  const hasLinks = banners.some((b) => Boolean(b.link));

  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en) || undefined;

  /** Page by one card width; "next" runs toward the inline end in either direction. */
  const page = (step: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const width = (card?.offsetWidth ?? el.clientWidth) + 16;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: step * width * (dir === "rtl" ? -1 : 1), behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <section aria-label={L("العروض", "Offers")} className="border-y border-border bg-surface py-5 md:py-6">
      <div className="container px-4 sm:px-6 lg:px-8">
        <div className="relative">
          <ul
            ref={track}
            {...(hasLinks ? {} : { tabIndex: 0, "aria-label": L("العروض، اسحب أو استخدم الأسهم", "Offers, swipe or use the arrow keys") })}
            className="scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:scroll-px-0 sm:px-0 sm:focus-visible:ring-offset-2 sm:focus-visible:ring-offset-surface"
          >
            {banners.map((banner) => {
              const title = pick(banner.title, banner.titleAr) ?? "";
              const description = pick(banner.description, banner.descriptionAr);
              const eyebrow = pick(banner.eyebrow, banner.eyebrowAr);
              const body = (
                <Card className="flex h-full items-center gap-4 p-3 transition-shadow group-hover:shadow-md md:p-4">
                  {banner.image ? (
                    // Admin uploads can live on any host, so this stays a plain <img>.
                    <img
                      src={banner.image}
                      alt=""
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="size-16 shrink-0 rounded object-cover md:size-20"
                    />
                  ) : (
                    <span className="flex size-16 shrink-0 items-center justify-center rounded bg-accent text-primary md:size-20" aria-hidden>
                      <Megaphone className="size-6" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    {eyebrow ? <span className="block truncate text-caption font-medium text-primary">{eyebrow}</span> : null}
                    <span className="line-clamp-2 text-body font-semibold text-foreground">{title}</span>
                    {description ? (
                      <span className="mt-0.5 line-clamp-1 text-small text-muted-foreground">{description}</span>
                    ) : null}
                  </span>
                  {banner.link ? (
                    <ChevronLeft className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden />
                  ) : null}
                </Card>
              );
              return (
                <li
                  key={banner.id}
                  className={cn(
                    "shrink-0 snap-start",
                    banners.length === 1 ? "w-full" : "w-[85%] sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.667rem)]",
                  )}
                >
                  {banner.link ? (
                    <Link
                      href={banner.link}
                      className="group block h-full rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
          {overflows ? (
            <>
              <Button
                variant="outline"
                size="icon"
                className="absolute -start-4 top-1/2 z-10 hidden size-11 -translate-y-1/2 rounded-full shadow-md md:inline-flex lg:-start-5"
                onClick={() => page(-1)}
                aria-label={L("العرض السابق", "Previous offer")}
              >
                <ChevronRight className="size-5 ltr:rotate-180" aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="absolute -end-4 top-1/2 z-10 hidden size-11 -translate-y-1/2 rounded-full shadow-md md:inline-flex lg:-end-5"
                onClick={() => page(1)}
                aria-label={L("العرض التالي", "Next offer")}
              >
                <ChevronLeft className="size-5 ltr:rotate-180" aria-hidden />
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
