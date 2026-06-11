"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Package,
  FileText,
  Boxes,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Banner {
  id: string;
  title: string;
  description?: string;
  image: string;
  link?: string;
  titleAr?: string;
  descriptionAr?: string;
}

interface HeroBannerSliderProps {
  banners: Banner[];
}

/**
 * Full-bleed home hero for visitors: admin-managed banners as an
 * auto-playing slider under a fixed dark scrim, with the banner CTA and
 * the three marketplace entry points overlaid. Falls back to nothing —
 * the caller renders the static hero when there are no banners.
 */
export function HeroBannerSlider({ banners }: HeroBannerSliderProps) {
  const { t, locale } = useI18n();
  const [current, setCurrent] = useState(0);
  const [isPlaying, setPlaying] = useState(true);

  useEffect(() => {
    if (!isPlaying || banners.length <= 1) return;
    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPlaying, banners.length]);

  if (banners.length === 0) return null;

  const goTo = (idx: number) => {
    setCurrent(idx);
    setPlaying(false);
    setTimeout(() => setPlaying(true), 7000);
  };

  const banner = banners[current];
  const title = locale === "ar" && banner.titleAr ? banner.titleAr : banner.title;
  const description =
    locale === "ar" && banner.descriptionAr
      ? banner.descriptionAr
      : banner.description;

  const entryLinks = [
    { href: "/items", icon: Package, label: t.home.hero2.shopParts },
    { href: "/projects/new", icon: FileText, label: t.home.hero2.startProject },
    { href: "/design-cabin", icon: Boxes, label: t.home.hero2.designCabin },
  ];

  return (
    <section
      aria-label={title}
      className="group/hero relative overflow-hidden bg-scrim text-scrim-foreground"
    >
      <div className="relative min-h-[420px] w-full md:min-h-[500px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={banner.id}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="absolute inset-0"
          >
            <img
              src={banner.image}
              alt={title}
              className="absolute inset-0 h-full w-full object-cover"
            />
            {/* fixed dark scrim so text stays readable in both themes */}
            <div className="absolute inset-0 bg-gradient-to-r from-scrim/95 via-scrim/65 to-scrim/15 rtl:bg-gradient-to-l" />
            <div className="absolute inset-0 bg-gradient-to-t from-scrim/85 via-scrim/20 to-transparent" />
          </motion.div>
        </AnimatePresence>

        <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-30" />

        {/* slide content */}
        <div className="container relative z-10 mx-auto flex min-h-[420px] flex-col justify-center gap-4 px-4 py-14 sm:px-6 md:min-h-[500px] lg:px-8">
          <motion.h1
            key={`title-${banner.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut", delay: 0.15 }}
            className="max-w-2xl text-balance text-3xl font-bold leading-[1.1] tracking-tight md:text-5xl"
          >
            {title}
          </motion.h1>

          {description && (
            <motion.p
              key={`desc-${banner.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.25 }}
              className="max-w-xl text-sm leading-relaxed text-scrim-foreground/80 md:text-lg"
            >
              {description}
            </motion.p>
          )}

          {banner.link && (
            <motion.div
              key={`cta-${banner.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.35 }}
            >
              <Button variant="electric" size="lg" asChild className="mt-2 w-fit">
                <Link href={banner.link}>
                  {locale === "ar" ? "اكتشف المزيد" : "Discover more"}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </motion.div>
          )}

          {/* persistent marketplace entry points */}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {entryLinks.map((entry) => {
              const Icon = entry.icon;
              return (
                <Link
                  key={entry.href}
                  href={entry.href}
                  className="flex items-center gap-2 rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 px-4 py-2 text-sm font-semibold text-scrim-foreground backdrop-blur-sm transition-colors hover:border-electric/60 hover:bg-scrim-foreground/20"
                >
                  <Icon className="h-4 w-4 text-electric" />
                  {entry.label}
                </Link>
              );
            })}
          </div>
        </div>

        {/* arrows */}
        {banners.length > 1 && (
          <>
            <button
              className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground opacity-0 backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/hero:opacity-100 start-4"
              aria-label={locale === "ar" ? "السابق" : "Previous banner"}
              onClick={() => goTo((current - 1 + banners.length) % banners.length)}
            >
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
            </button>
            <button
              className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground opacity-0 backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/hero:opacity-100 end-4"
              aria-label={locale === "ar" ? "التالي" : "Next banner"}
              onClick={() => goTo((current + 1) % banners.length)}
            >
              <ChevronRight className="h-5 w-5 rtl:rotate-180" />
            </button>
          </>
        )}

        {/* dots */}
        {banners.length > 1 && (
          <div className="absolute inset-x-0 bottom-4 z-20 flex items-center justify-center gap-2">
            {banners.map((b, idx) => (
              <button
                key={b.id}
                className={cn(
                  "h-2 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  current === idx
                    ? "w-8 bg-electric"
                    : "w-3 bg-scrim-foreground/40 hover:bg-scrim-foreground/65"
                )}
                aria-label={`${locale === "ar" ? "انتقل إلى الشريحة" : "Go to slide"} ${idx + 1}`}
                onClick={() => goTo(idx)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
